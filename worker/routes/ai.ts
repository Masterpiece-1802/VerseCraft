import { Hono } from "hono";
import { z } from "zod";
import {
  analyzeCraft,
  extractJsonObject,
  generateBackdropImage,
  generateNeuralSpeech,
  recommendStyle,
  runTextAI,
} from "../ai";
import { checkRateLimit, getClientIp, getSessionUser, logError, sha256Hex } from "../utils";
import { consumeAiCredit, getEntitlement } from "../entitlements";

/**
 * Checks hourly Durable Object quota (boosted 2x–3x for Atelier Pro poets)
 * and transparently spends 1 bonus AI credit if the hourly free limit is exhausted.
 */
async function allowAiCall(
  env: Env,
  request: Request,
  bucketPrefix: string,
  baseLimit: number,
  proLimit: number
): Promise<{ allowed: boolean; remaining: number; usedCredit: boolean; creditsLeft: number | null; errorMsg?: string }> {
  const ip = getClientIp(request);
  const user = await getSessionUser(request, env.DB);
  const ent = user ? await getEntitlement(env.DB, user.id, user.handle) : null;
  const effectiveLimit = ent?.isActivePro ? proLimit : baseLimit;
  const key = user ? `${bucketPrefix}:u:${user.id}` : `${bucketPrefix}:ip:${ip}`;

  const rl = await checkRateLimit(env, key, effectiveLimit, 3_600_000);
  if (rl.allowed) {
    return {
      allowed: true,
      remaining: rl.remaining,
      usedCredit: false,
      creditsLeft: ent ? ent.aiCredits : null,
    };
  }

  if (user && ent && ent.aiCredits > 0) {
    const spent = await consumeAiCredit(env.DB, user.id);
    if (spent.ok) {
      return {
        allowed: true,
        remaining: 0,
        usedCredit: true,
        creditsLeft: spent.remaining,
      };
    }
  }

  return {
    allowed: false,
    remaining: 0,
    usedCredit: false,
    creditsLeft: ent ? ent.aiCredits : null,
    errorMsg: ent?.isActivePro
      ? "Hourly Pro quota reached. Grab a ₹49 AI Spark Pack (+40 never-expiring credits) to keep creating!"
      : "Hourly free AI quota reached. Upgrade to Atelier Pro (₹299/yr) for 3× quota or grab a ₹49 AI Spark Pack!",
  };
}

export const aiRoutes = new Hono<{ Bindings: Env }>();

const composeSchema = z.object({
  prompt: z.string().trim().min(2).max(400),
  form: z.enum(["shayari", "ghazal", "nazm", "haiku", "tanka", "quote", "sonnet"]).default("shayari"),
  language: z.enum(["english", "hinglish", "hindi", "urdu", "marathi", "punjabi", "french", "spanish"]).default("english"),
  theme: z.enum(["nocturne", "ishq", "dard", "sufi", "rise", "baarish"]).default("nocturne"),
  tone: z.string().trim().max(40).optional().default("lyrical"),
});

const transformSchema = z.object({
  content: z.string().trim().min(2).max(2000),
  mode: z.enum(["elevate", "rhyme", "shorten", "deepen", "continue", "tags"]),
  language: z.string().default("english"),
});

const transcreateSchema = z.object({
  content: z.string().trim().min(2).max(2000),
  targetLanguage: z.enum(["english", "hinglish", "hindi", "urdu", "marathi", "punjabi", "french", "spanish"]),
});

const transliterateSchema = z.object({
  content: z.string().trim().min(2).max(2000),
  targetScript: z.enum(["devanagari", "urdu", "latin"]),
});

const craftSchema = z.object({
  content: z.string().trim().min(2).max(2000),
  language: z.string().default("english"),
});

const imageSchema = z.object({
  prompt: z.string().trim().min(4).max(450),
  theme: z.string().optional(),
});

const ttsSchema = z.object({
  text: z.string().trim().min(2).max(650),
  speaker: z.enum(["asteria", "luna", "orion", "arcas", "angus", "stella"]).default("asteria"),
});

aiRoutes.post("/compose", async (c) => {
  const rl = await allowAiCall(c.env, c.req.raw, "ai-text", 45, 135);
  if (!rl.allowed) return c.json({ error: rl.errorMsg, needsUpgrade: true }, 429);

  const parsed = composeSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Please enter a brief topic or feeling." }, 400);

  const { prompt, form, language, theme, tone } = parsed.data;
  const langGuide: Record<string, string> = {
    english: "English",
    hinglish: "Hinglish (poetic Hindi/Urdu written in Roman Latin script, natural and idiomatic)",
    hindi: "Hindi written strictly in Devanagari script with rich poetic vocabulary",
    urdu: "Urdu written strictly in Urdu Nastaliq Arabic script (graceful classical diction)",
    marathi: "Marathi written strictly in Devanagari script with lyrical imagery",
    punjabi: "Punjabi written in Roman or Gurmukhi script with soulful warmth",
    french: "French",
    spanish: "Spanish",
  };
  const formGuide: Record<string, string> = {
    shayari: "a memorable 2-line or 4-line shayari couplet",
    ghazal: "a classic ghazal excerpt of 3 rhyming couplets (6 lines, separated by blank lines between couplets)",
    nazm: "a 4-to-6-line evocative nazm / free verse poem",
    haiku: "a crisp 3-line haiku (5-7-5 rhythm)",
    tanka: "a 5-line tanka capturing a fleeting emotion",
    quote: "a single unforgettable poetic line or 2-line aphorism",
    sonnet: "a musical 4-line quatrain stanza with gentle rhyme",
  };

  try {
    const raw = await runTextAI(
      c.env,
      [
        {
          role: "system",
          content:
            "You are VerseCraft Muse, an extraordinary literary poet fluent in English, Hinglish, Hindi, Urdu, and Marathi poetry. Write original, vivid, cliché-free verse with tactile imagery and emotional depth. Never copy famous copyrighted lines. Output JSON only: {\"title\":string,\"verse\":string,\"translation\":string(English poetic translation if verse is non-English, else empty string),\"tags\":string[](3-4 lowercase tags)}.",
        },
        {
          role: "user",
          content: `Write ${formGuide[form]} in ${langGuide[language]}.\nMood theme: ${theme}. Tone: ${tone}.\nInspiration / topic: ${prompt}`,
        },
      ],
      { maxTokens: 420, temperature: 0.9 }
    );

    const obj = extractJsonObject<{ title?: string; verse?: string; translation?: string; tags?: string[] }>(raw);
    if (!obj?.verse) {
      return c.json({
        title: "",
        verse: raw.replace(/^["']|["']$/g, "").trim(),
        translation: "",
        tags: [theme],
        remaining: rl.remaining,
        usedCredit: rl.usedCredit,
        creditsLeft: rl.creditsLeft,
      });
    }
    return c.json({
      title: (obj.title || "").slice(0, 60),
      verse: obj.verse.trim(),
      translation: (obj.translation || "").trim(),
      tags: Array.isArray(obj.tags) ? obj.tags.slice(0, 5) : [theme],
      remaining: rl.remaining,
      usedCredit: rl.usedCredit,
      creditsLeft: rl.creditsLeft,
    });
  } catch (err) {
    logError("ai compose failed", err);
    return c.json({ error: "Muse AI is resting right now. Please try again in a moment." }, 502);
  }
});

aiRoutes.post("/transform", async (c) => {
  const rl = await allowAiCall(c.env, c.req.raw, "ai-text", 45, 135);
  if (!rl.allowed) return c.json({ error: rl.errorMsg, needsUpgrade: true }, 429);

  const parsed = transformSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Provide text to refine." }, 400);

  const { content, mode, language } = parsed.data;
  const instructions: Record<string, string> = {
    elevate: "Elevate the imagery and word choice while preserving the exact meaning, language, script, and line count. Replace weak clichés with crisp sensory metaphors. Return ONLY the rewritten poem.",
    rhyme: "Gently refine the line endings so they share a natural, musical rhyme (kaafiya) while keeping the language, script, and core feeling. Return ONLY the rewritten poem.",
    shorten: "Distill this verse into a punchy 2-line couplet worthy of a 9:16 Instagram Reel. Preserve language and script. Return ONLY the distilled couplet.",
    deepen: "Deepen the emotional resonance and quiet poignancy of this verse. Keep the language and script intact. Return ONLY the refined poem.",
    continue: "Write the NEXT matching couplet (2 lines) that continues this poem seamlessly in the same language, script, rhythm, and mood. Return ONLY the new couplet.",
    tags: "Return ONLY a JSON array of 4 to 6 short lowercase thematic tags for this poem (no markdown).",
  };

  try {
    const out = await runTextAI(
      c.env,
      [
        { role: "system", content: "You are a master poet and editor. Follow instructions strictly with zero preamble." },
        { role: "user", content: `${instructions[mode]}\n\nLanguage hint: ${language}\nPoem:\n"""\n${content}\n"""` },
      ],
      { maxTokens: 360, temperature: mode === "tags" ? 0.3 : 0.78 }
    );

    if (mode === "tags") {
      const cleaned = out.replace(/^```(?:json)?|```$/gi, "").trim();
      let tags: string[] = [];
      try {
        const arr = JSON.parse(cleaned);
        if (Array.isArray(arr)) tags = arr.map((t) => String(t).toLowerCase().trim()).filter(Boolean).slice(0, 6);
      } catch {
        tags = cleaned.split(/[,\n]/).map((s) => s.replace(/["'[\]]/g, "").trim().toLowerCase()).filter(Boolean).slice(0, 6);
      }
      return c.json({ tags, remaining: rl.remaining, usedCredit: rl.usedCredit, creditsLeft: rl.creditsLeft });
    }

    return c.json({ result: out.replace(/^["']|["']$/g, "").trim(), remaining: rl.remaining, usedCredit: rl.usedCredit, creditsLeft: rl.creditsLeft });
  } catch (err) {
    logError("ai transform failed", err);
    return c.json({ error: "Could not refine text right now." }, 502);
  }
});

aiRoutes.post("/transcreate", async (c) => {
  const rl = await allowAiCall(c.env, c.req.raw, "ai-text", 45, 135);
  if (!rl.allowed) return c.json({ error: rl.errorMsg, needsUpgrade: true }, 429);

  const parsed = transcreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Provide text and target language." }, 400);

  const targetMap: Record<string, string> = {
    english: "lyrical English",
    hinglish: "poetic Hinglish (Roman script)",
    hindi: "poetic Hindi strictly in Devanagari script",
    urdu: "poetic Urdu strictly in Urdu Nastaliq Arabic script",
    marathi: "poetic Marathi strictly in Devanagari script",
    punjabi: "poetic Punjabi",
    french: "poetic French",
    spanish: "poetic Spanish",
  };

  try {
    const out = await runTextAI(
      c.env,
      [
        {
          role: "system",
          content:
            "You are a literary translator. Transcreate poetry preserving metaphor, emotion, and cadence rather than rigid word-for-word translation. Return ONLY the translated verse.",
        },
        {
          role: "user",
          content: `Transcreate this poem into ${targetMap[parsed.data.targetLanguage]}:\n"""\n${parsed.data.content}\n"""`,
        },
      ],
      { maxTokens: 380, temperature: 0.6 }
    );
    return c.json({ translation: out.trim(), remaining: rl.remaining, usedCredit: rl.usedCredit, creditsLeft: rl.creditsLeft });
  } catch (err) {
    logError("ai transcreate failed", err);
    return c.json({ error: "Translation service is briefly unavailable." }, 502);
  }
});

/** Exact-word script transliteration (Roman ↔ Devanagari Hindi ↔ Urdu Nastaliq) without translating */
aiRoutes.post("/transliterate", async (c) => {
  const rl = await allowAiCall(c.env, c.req.raw, "ai-text", 45, 135);
  if (!rl.allowed) return c.json({ error: rl.errorMsg, needsUpgrade: true }, 429);

  const parsed = transliterateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Provide text and target script." }, 400);

  const scriptDesc: Record<string, string> = {
    devanagari: "Hindi Devanagari script (use natural nuktas where appropriate like ख़, ज़, फ़ for Urdu/Hinglish words)",
    urdu: "authentic Urdu Nastaliq Arabic script with proper Urdu spellings",
    latin: "clean, natural Roman Hinglish (Latin alphabet, standard poetic spelling)",
  };

  try {
    const out = await runTextAI(
      c.env,
      [
        {
          role: "system",
          content:
            "You are a precise script transliterator for South Asian poetry (Hindi, Urdu, Hinglish). Convert ONLY the writing script of the exact words given — NEVER translate, paraphrase, or explain. Preserve line breaks and stanza spacing verbatim. Return ONLY the transliterated poem.",
        },
        {
          role: "user",
          content: `Transliterate (do NOT translate) this poem into ${scriptDesc[parsed.data.targetScript]}:\n"""\n${parsed.data.content}\n"""`,
        },
      ],
      { maxTokens: 420, temperature: 0.15 }
    );
    return c.json({
      result: out.replace(/^```[\s\S]*?\n|```$/g, "").replace(/^["']|["']$/g, "").trim(),
      remaining: rl.remaining,
      usedCredit: rl.usedCredit,
      creditsLeft: rl.creditsLeft,
    });
  } catch (err) {
    logError("ai transliterate failed", err);
    return c.json({ error: "Script converter is briefly unavailable." }, 502);
  }
});

aiRoutes.post("/craft", async (c) => {
  const rl = await allowAiCall(c.env, c.req.raw, "ai-text", 45, 135);
  if (!rl.allowed) return c.json({ error: rl.errorMsg, needsUpgrade: true }, 429);

  const parsed = craftSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Provide a poem to analyze." }, 400);

  try {
    const analysis = await analyzeCraft(c.env, parsed.data.content, parsed.data.language);
    return c.json({ analysis, remaining: rl.remaining, usedCredit: rl.usedCredit, creditsLeft: rl.creditsLeft });
  } catch (err) {
    logError("ai craft failed", err);
    return c.json({ error: "Craft coach is resting. Please retry." }, 502);
  }
});

aiRoutes.post("/style-pair", async (c) => {
  const rl = await allowAiCall(c.env, c.req.raw, "ai-text", 45, 135);
  if (!rl.allowed) return c.json({ error: rl.errorMsg, needsUpgrade: true }, 429);

  const parsed = craftSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Write a verse first." }, 400);

  try {
    const recommendation = await recommendStyle(c.env, parsed.data.content, parsed.data.language);
    return c.json({ recommendation, remaining: rl.remaining, usedCredit: rl.usedCredit, creditsLeft: rl.creditsLeft });
  } catch (err) {
    logError("ai style-pair failed", err);
    return c.json({ error: "Style pairing unavailable right now." }, 502);
  }
});

aiRoutes.post("/backdrop", async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await allowAiCall(c.env, c.req.raw, "ai-img", 8, 16);
  if (!rl.allowed) return c.json({ error: rl.errorMsg, needsUpgrade: true }, 429);

  const parsed = imageSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Please enter a backdrop prompt." }, 400);

  const hash = (await sha256Hex(parsed.data.prompt.toLowerCase())).slice(0, 16);
  const kvKey = `bg:${hash}`;

  // Serve cached artwork if identical prompt was already painted! Zero neurons!
  const cached = await c.env.KV.get(kvKey, { type: "arrayBuffer" });
  if (cached) {
    return c.json({ key: kvKey, url: `/api/media/${kvKey}`, cached: true, remaining: rl.remaining, usedCredit: rl.usedCredit, creditsLeft: rl.creditsLeft });
  }

  try {
    const { bytes, contentType } = await generateBackdropImage(c.env, parsed.data.prompt);
    await c.env.KV.put(kvKey, bytes, {
      expirationTtl: 60 * 60 * 24 * 30,
      metadata: { contentType, prompt: parsed.data.prompt.slice(0, 120) },
    });
    c.executionCtx.waitUntil(
      c.env.DB.prepare(
        "INSERT OR IGNORE INTO ai_assets (key, kind, prompt, model, created_by, created_at) VALUES (?, 'backdrop', ?, ?, ?, ?)"
      )
        .bind(kvKey, parsed.data.prompt.slice(0, 240), c.env.AI_IMAGE_MODEL || "flux-1-schnell", ip.slice(0, 32), Date.now())
        .run()
    );
    return c.json({ key: kvKey, url: `/api/media/${kvKey}`, cached: false, remaining: rl.remaining, usedCredit: rl.usedCredit, creditsLeft: rl.creditsLeft });
  } catch (err) {
    logError("ai backdrop generation failed", err);
    return c.json({ error: "AI Backdrop generator is busy or daily free neurons are resting. Curated fine-art presets remain instant & unlimited!" }, 502);
  }
});

/** List recently generated community AI backdrops so users can reuse them for 0 neurons! */
aiRoutes.get("/backdrops/recent", async (c) => {
  const rows = await c.env.DB.prepare(
    "SELECT key, prompt, created_at FROM ai_assets WHERE kind = 'backdrop' ORDER BY created_at DESC LIMIT 12"
  ).all<{ key: string; prompt: string; created_at: number }>();
  return c.json({
    backdrops: (rows.results || []).map((r) => ({
      key: r.key,
      prompt: r.prompt,
      url: `/api/media/${r.key}`,
      createdAt: r.created_at,
    })),
  });
});

/** Neural TTS via Deepgram Aura-1, cached in KV by hash */
aiRoutes.post("/tts", async (c) => {
  const rl = await allowAiCall(c.env, c.req.raw, "ai-tts", 15, 30);
  if (!rl.allowed) return c.json({ error: rl.errorMsg, needsUpgrade: true }, 429);

  const parsed = ttsSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Provide text for narration." }, 400);

  const hash = (await sha256Hex(`${parsed.data.speaker}:${parsed.data.text}`)).slice(0, 20);
  const kvKey = `tts:${hash}`;

  const cached = await c.env.KV.get(kvKey, { type: "arrayBuffer" });
  if (cached) {
    return new Response(cached, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=604800",
        "X-VerseCraft-Cache": "HIT",
        "X-VC-Used-Credit": rl.usedCredit ? "1" : "0",
        ...(rl.creditsLeft !== null ? { "X-VC-Credits-Left": String(rl.creditsLeft) } : {}),
      },
    });
  }

  try {
    const { bytes, contentType } = await generateNeuralSpeech(c.env, parsed.data.text, parsed.data.speaker);
    if (bytes.byteLength < 100) {
      throw new Error("Empty audio buffer returned");
    }
    c.executionCtx.waitUntil(
      c.env.KV.put(kvKey, bytes, {
        expirationTtl: 60 * 60 * 24 * 14,
        metadata: { contentType },
      })
    );
    return new Response(bytes, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=604800",
        "X-VerseCraft-Cache": "MISS",
        "X-VC-Used-Credit": rl.usedCredit ? "1" : "0",
        ...(rl.creditsLeft !== null ? { "X-VC-Credits-Left": String(rl.creditsLeft) } : {}),
      },
    });
  } catch (err) {
    logError("ai tts failed", err);
    return c.json({ error: "Neural narration unavailable; use Browser Voice." }, 502);
  }
});
