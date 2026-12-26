import type { CraftAnalysis, StyleRecommendation } from "@shared/types";
import { BACKDROP_PRESETS, FONTS, THEMES } from "@shared/catalog";
import { logError, safeJsonParse } from "./utils";

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface GemmaChoiceResponse {
  choices?: Array<{ message?: { content?: string | null; reasoning_content?: string | null } }>;
  response?: string;
}

/**
 * Calls Workers AI text model (@cf/google/gemma-4-26b-a4b-it) with thinking disabled
 * so each request costs ~0.8–4 neurons out of the 10,000 daily free neurons.
 */
export async function runTextAI(
  env: Env,
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number } = {}
): Promise<string> {
  const model = env.AI_TEXT_MODEL || "@cf/google/gemma-4-26b-a4b-it";
  const result = (await env.AI.run(
    model as Parameters<Ai["run"]>[0],
    {
      messages,
      chat_template_kwargs: { enable_thinking: false },
      max_completion_tokens: opts.maxTokens ?? 420,
      temperature: opts.temperature ?? 0.85,
    } as Record<string, unknown>
  )) as GemmaChoiceResponse;

  const text =
    result?.choices?.[0]?.message?.content ??
    result?.response ??
    "";
  return text.trim();
}

export function extractJsonObject<T>(raw: string): T | null {
  const stripped = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const direct = safeJsonParse<T | null>(stripped, null);
  if (direct !== null) return direct;
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start !== -1 && end > start) {
    return safeJsonParse<T | null>(stripped.slice(start, end + 1), null);
  }
  return null;
}

export async function embedText(env: Env, text: string): Promise<number[] | null> {
  try {
    const model = env.AI_EMBED_MODEL || "@cf/baai/bge-m3";
    const result = (await env.AI.run(
      model as Parameters<Ai["run"]>[0],
      { text: [text.slice(0, 1500)] } as Record<string, unknown>
    )) as { data?: number[][] };
    const vec = result?.data?.[0];
    return Array.isArray(vec) && vec.length === 1024 ? vec : null;
  } catch (err) {
    logError("embedding generation failed", err);
    return null;
  }
}

export async function upsertVerseVector(
  env: Env,
  verse: { id: string; title: string; content: string; translation: string; theme: string; language: string; tags: string[] }
): Promise<boolean> {
  const combined = [verse.title, verse.content, verse.translation, verse.theme, verse.language, verse.tags.join(" ")]
    .filter(Boolean)
    .join("\n");
  const values = await embedText(env, combined);
  if (!values) return false;
  try {
    await env.VECTORIZE.upsert([
      {
        id: verse.id,
        values,
        metadata: {
          theme: verse.theme,
          language: verse.language,
          title: verse.title.slice(0, 100),
        },
      },
    ]);
    return true;
  } catch (err) {
    logError("vectorize upsert failed", err, { verseId: verse.id });
    return false;
  }
}

export async function generateBackdropImage(env: Env, prompt: string): Promise<{ bytes: Uint8Array; contentType: string }> {
  const model = env.AI_IMAGE_MODEL || "@cf/black-forest-labs/flux-1-schnell";
  const result = (await env.AI.run(
    model as Parameters<Ai["run"]>[0],
    {
      prompt: `${prompt}. Atmospheric fine art, rich negative space for centered poetry text, no text, no letters, no signatures, no watermark.`,
      steps: 4,
    } as Record<string, unknown>
  )) as { image?: string } | ReadableStream<Uint8Array>;

  if (result && typeof result === "object" && "image" in result && typeof result.image === "string") {
    const bin = atob(result.image);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, contentType: "image/jpeg" };
  }

  if (result instanceof ReadableStream) {
    const arr = await new Response(result).arrayBuffer();
    return { bytes: new Uint8Array(arr), contentType: "image/png" };
  }

  throw new Error("Unexpected image response format from Workers AI");
}

export async function generateNeuralSpeech(
  env: Env,
  text: string,
  speaker = "asteria"
): Promise<{ bytes: Uint8Array; contentType: string }> {
  const model = env.AI_TTS_MODEL || "@cf/deepgram/aura-1";
  const cleanText = text.replace(/\n+/g, ". ").slice(0, 650);
  const result = (await env.AI.run(
    model as Parameters<Ai["run"]>[0],
    {
      text: cleanText,
      speaker,
      encoding: "mp3",
      container: "none",
    } as Record<string, unknown>
  )) as ReadableStream<Uint8Array> | { audio?: string } | ArrayBuffer;

  if (result instanceof ReadableStream) {
    const buf = await new Response(result).arrayBuffer();
    return { bytes: new Uint8Array(buf), contentType: "audio/mpeg" };
  }
  if (result instanceof ArrayBuffer) {
    return { bytes: new Uint8Array(result), contentType: "audio/mpeg" };
  }
  if (result && typeof result === "object" && "audio" in result && typeof result.audio === "string") {
    const bin = atob(result.audio);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, contentType: "audio/mpeg" };
  }
  if (result instanceof Response) {
    const buf = await result.arrayBuffer();
    return { bytes: new Uint8Array(buf), contentType: result.headers.get("content-type") || "audio/mpeg" };
  }

  throw new Error("Unexpected audio response format from Workers AI");
}

export async function analyzeCraft(env: Env, content: string, language: string): Promise<CraftAnalysis> {
  const raw = await runTextAI(
    env,
    [
      {
        role: "system",
        content:
          "You are a master poet, critic, and ustad of Urdu/Hindi shayari and English verse. Return ONLY valid JSON matching the requested schema, with no markdown fences or commentary.",
      },
      {
        role: "user",
        content: `Analyze this ${language} poem/shayari:\n"""\n${content.slice(0, 1200)}\n"""\n\nReturn JSON with exact keys:\n{"mood":string,"emotionalResonance":number(1-100),"imageryScore":number(1-100),"rhythmNotes":string(concise 1-2 sentences),"rhymeScheme":string,"kaafiyaSuggestions":string[](8 rhyming words matching language/script),"strongestLine":string,"elevationTip":string(1 concise actionable suggestion),"syllablesPerLine":number[],"poeticDevices":string[](2-4 devices)}`,
      },
    ],
    { maxTokens: 480, temperature: 0.4 }
  );

  const parsed = extractJsonObject<Partial<CraftAnalysis>>(raw);
  const lines = content.split("\n").map((l) => l.trim()).filter(Boolean);
  return {
    mood: parsed?.mood || "Reflective & Lyrical",
    emotionalResonance: Math.max(1, Math.min(100, Number(parsed?.emotionalResonance) || 82)),
    imageryScore: Math.max(1, Math.min(100, Number(parsed?.imageryScore) || 78)),
    rhythmNotes: parsed?.rhythmNotes || "Gentle cadence with natural pauses at the line breaks.",
    rhymeScheme: parsed?.rhymeScheme || "Free verse / evocative internal rhyme",
    kaafiyaSuggestions: Array.isArray(parsed?.kaafiyaSuggestions) ? parsed.kaafiyaSuggestions.slice(0, 10) : [],
    strongestLine: parsed?.strongestLine || lines[0] || "",
    elevationTip: parsed?.elevationTip || "Try replacing one abstract word with a tactile image like rain, ash, glass, or silk.",
    syllablesPerLine: Array.isArray(parsed?.syllablesPerLine) && parsed.syllablesPerLine.length > 0
      ? parsed.syllablesPerLine.map((n) => Math.max(1, Math.round(Number(n) || 6)))
      : lines.map((l) => Math.max(1, Math.round(l.split(/\s+/).length * 1.4))),
    poeticDevices: Array.isArray(parsed?.poeticDevices) ? parsed.poeticDevices.slice(0, 4) : ["Imagery"],
  };
}

export async function recommendStyle(env: Env, content: string, language: string): Promise<StyleRecommendation> {
  const themeIds = THEMES.map((t) => t.id).join(", ");
  const fontIds = FONTS.map((f) => `${f.id}(${f.script})`).join(", ");
  const presetIds = BACKDROP_PRESETS.map((p) => p.id).join(", ");

  const raw = await runTextAI(
    env,
    [
      {
        role: "system",
        content: "You are a literary art director. Return ONLY valid JSON with no markdown fences.",
      },
      {
        role: "user",
        content: `Recommend visual styling for this ${language} verse:\n"""\n${content.slice(0, 900)}\n"""\nValid themes: ${themeIds}\nValid fonts: ${fontIds}\nValid presets: ${presetIds}\nValid templates: minimal, editorial, glass, manuscript, polaroid, bilingual, typewriter\nValid particleEffect: none, goldDust, rain, fireflies, petals\n\nReturn JSON:\n{"theme":string,"fontId":string,"textColor":hex,"accentColor":hex,"presetId":string,"template":string,"particleEffect":string,"imagePrompt":string(moody background art prompt without text),"rationale":string(1 sentence)}`,
      },
    ],
    { maxTokens: 320, temperature: 0.5 }
  );

  const parsed = extractJsonObject<Partial<StyleRecommendation>>(raw);
  const validTheme = THEMES.find((t) => t.id === parsed?.theme) ?? THEMES[0];
  const validFont = FONTS.find((f) => f.id === parsed?.fontId) ?? FONTS.find((f) => f.id === validTheme.defaultFontId) ?? FONTS[0];
  const validPreset = BACKDROP_PRESETS.find((p) => p.id === parsed?.presetId) ?? BACKDROP_PRESETS.find((p) => p.id === validTheme.defaultPresetId) ?? BACKDROP_PRESETS[0];

  return {
    theme: validTheme.id,
    fontId: validFont.id,
    textColor: /^#[0-9a-fA-F]{6}$/.test(parsed?.textColor || "") ? parsed!.textColor! : (validPreset.isLight ? "#261E17" : "#F5EEE0"),
    accentColor: /^#[0-9a-fA-F]{6}$/.test(parsed?.accentColor || "") ? parsed!.accentColor! : validTheme.accent,
    presetId: validPreset.id,
    template: (["minimal", "editorial", "glass", "manuscript", "polaroid", "bilingual", "typewriter"].includes(parsed?.template || "")
      ? parsed!.template
      : "manuscript") as StyleRecommendation["template"],
    particleEffect: (["none", "goldDust", "rain", "fireflies", "petals"].includes(parsed?.particleEffect || "")
      ? parsed!.particleEffect
      : validTheme.defaultParticle) as StyleRecommendation["particleEffect"],
    imagePrompt: parsed?.imagePrompt || "Moody candlelit atmospheric night scene with calm negative space and subtle gold reflections, fine art photography, no text",
    rationale: parsed?.rationale || `Paired with ${validTheme.label} tones and ${validFont.name} to match the verse's emotional atmosphere.`,
  };
}
