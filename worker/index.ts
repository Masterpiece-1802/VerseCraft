import { Hono } from "hono";
import { defaultDesign, getBackdropPreset } from "@shared/catalog";
import type { DailyVerseRecord, ThemeId, VerseDesign } from "@shared/types";
import { authRoutes } from "./routes/auth";
import { verseRoutes } from "./routes/verses";
import { aiRoutes } from "./routes/ai";
import { diwanRoutes } from "./routes/diwans";
import { extractJsonObject, runTextAI } from "./ai";
import {
  escapeHtml,
  getTodayKey,
  logError,
  logInfo,
  safeJsonParse,
  type VerseDbRow,
} from "./utils";

export { MehfilRoom, RateLimiter } from "./durable-objects";

const app = new Hono<{ Bindings: Env }>();

// Structured observability logging & safe global error boundary
app.use("/api/*", async (c, next) => {
  const start = Date.now();
  await next();
  logInfo("api_request", {
    method: c.req.method,
    path: new URL(c.req.url).pathname,
    status: c.res.status,
    ms: Date.now() - start,
  });
});

app.onError((err, c) => {
  logError("unhandled_worker_error", err, { path: new URL(c.req.url).pathname });
  return c.json({ error: "Something went wrong in the atelier. Please try again." }, 500);
});

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    app: "VerseCraft",
    version: "2.0.0",
    edge: (c.req.raw as Request & { cf?: { colo?: string } }).cf?.colo || "edge",
  })
);

app.route("/api/auth", authRoutes);
app.route("/api/verses", verseRoutes);
app.route("/api/ai", aiRoutes);
app.route("/api/diwans", diwanRoutes);

/** Serve KV-cached AI backdrops & uploaded OG thumbnails with long immutable edge caching */
app.get("/api/media/:key", async (c) => {
  const rawKey = decodeURIComponent(c.req.param("key"));
  if (!/^(bg|og):[a-zA-Z0-9_-]+$/.test(rawKey)) {
    return c.json({ error: "Invalid media key" }, 400);
  }
  const { value, metadata } = await c.env.KV.getWithMetadata<{ contentType?: string }>(rawKey, {
    type: "arrayBuffer",
  });
  if (!value) {
    return c.json({ error: "Media not found" }, 404);
  }
  return new Response(value, {
    headers: {
      "Content-Type": metadata?.contentType || "image/jpeg",
      "Cache-Control": "public, max-age=2592000, immutable",
      "Access-Control-Allow-Origin": "*",
    },
  });
});

/** Dynamic SVG Open Graph card fallback when a published verse has no uploaded raster thumbnail */
app.get("/api/og/:slug", async (c) => {
  const slug = c.req.param("slug");
  const row = await c.env.DB.prepare(
    "SELECT title, content, author_name, theme, design_json, has_thumbnail FROM verses WHERE slug = ? AND visibility != 'private'"
  )
    .bind(slug)
    .first<Pick<VerseDbRow, "title" | "content" | "author_name" | "theme" | "design_json" | "has_thumbnail">>();

  if (!row) return c.text("Not found", 404);

  if (row.has_thumbnail === 1) {
    const { value, metadata } = await c.env.KV.getWithMetadata<{ contentType?: string }>(`og:${slug}`, {
      type: "arrayBuffer",
    });
    if (value) {
      return new Response(value, {
        headers: {
          "Content-Type": metadata?.contentType || "image/webp",
          "Cache-Control": "public, max-age=604800",
        },
      });
    }
  }

  const design = safeJsonParse<Partial<VerseDesign>>(row.design_json, {});
  const preset = getBackdropPreset(
    design.backdrop?.type === "preset" ? design.backdrop.presetId : "obsidian-gold"
  );
  const accent = design.accentColor || "#D4A853";
  const textColor = design.textColor || (preset.isLight ? "#261E17" : "#F5EEE0");
  const lines = row.content.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 5);
  const startY = 315 - ((lines.length - 1) * 58) / 2;

  const tspans = lines
    .map(
      (line, idx) =>
        `<text x="600" y="${Math.round(startY + idx * 58)}" text-anchor="middle" font-family="Georgia, serif" font-size="38" font-style="italic" fill="${escapeHtml(textColor)}">${escapeHtml(line.slice(0, 62))}</text>`
    )
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${preset.base[0]}"/>
        <stop offset="50%" stop-color="${preset.base[1]}"/>
        <stop offset="100%" stop-color="${preset.base[2]}"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="url(#bg)"/>
    <rect x="44" y="44" width="1112" height="542" rx="16" fill="none" stroke="${escapeHtml(accent)}" stroke-opacity="0.45" stroke-width="2"/>
    <rect x="56" y="56" width="1088" height="518" rx="12" fill="none" stroke="${escapeHtml(accent)}" stroke-opacity="0.2" stroke-width="1"/>
    <text x="600" y="130" text-anchor="middle" font-family="Georgia, serif" font-size="22" letter-spacing="6" fill="${escapeHtml(accent)}">✦ VERSECRAFT ✦</text>
    ${row.title ? `<text x="600" y="185" text-anchor="middle" font-family="Georgia, serif" font-size="24" fill="${escapeHtml(textColor)}" fill-opacity="0.72">${escapeHtml(row.title.slice(0, 50))}</text>` : ""}
    ${tspans}
    <text x="600" y="520" text-anchor="middle" font-family="Georgia, serif" font-size="20" letter-spacing="3" fill="${escapeHtml(accent)}">— ${escapeHtml(row.author_name.slice(0, 40))} —</text>
  </svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
});

/** Daily Verse & Prompt (cached in KV + D1, auto-composed daily via Cron Trigger) */
async function generateOrGetDailyVerse(env: Env, dateKey = getTodayKey()): Promise<DailyVerseRecord> {
  const kvKey = `daily:${dateKey}`;
  const cached = await env.KV.get<DailyVerseRecord>(kvKey, "json");
  if (cached) return cached;

  const existing = await env.DB.prepare("SELECT * FROM daily_verses WHERE date_key = ?")
    .bind(dateKey)
    .first<{
      date_key: string;
      title: string;
      content: string;
      translation: string;
      language: string;
      theme: string;
      author_note: string;
      prompt_title: string;
      prompt_body: string;
      design_json: string;
      created_at: number;
    }>();

  if (existing) {
    const rec: DailyVerseRecord = {
      dateKey: existing.date_key,
      title: existing.title,
      content: existing.content,
      translation: existing.translation,
      language: existing.language as DailyVerseRecord["language"],
      theme: existing.theme as ThemeId,
      authorNote: existing.author_note,
      promptTitle: existing.prompt_title,
      promptBody: existing.prompt_body,
      design: { ...defaultDesign(existing.theme as ThemeId), ...safeJsonParse<Partial<VerseDesign>>(existing.design_json, {}) },
      createdAt: existing.created_at,
    };
    await env.KV.put(kvKey, JSON.stringify(rec), { expirationTtl: 86400 * 2 });
    return rec;
  }

  // Auto-generate a fresh original verse using Workers AI Gemma 4!
  const themes: ThemeId[] = ["nocturne", "ishq", "dard", "sufi", "rise", "baarish"];
  const pickedTheme = themes[dateKey.split("").reduce((s, ch) => s + ch.charCodeAt(0), 0) % themes.length];
  const langs = ["english", "hinglish"] as const;
  const pickedLang = langs[dateKey.charCodeAt(dateKey.length - 1) % langs.length];

  try {
    const raw = await runTextAI(
      env,
      [
        {
          role: "system",
          content:
            "You are the curator of VerseCraft Literary Atelier. Output ONLY valid JSON with keys: title, content (2-4 evocative original lines separated by \\n), translation (English poetic translation if hinglish, else empty), authorNote (short 1-line reflection), promptTitle (max 6 words), promptBody (2 concise encouraging sentences inviting readers to write today).",
        },
        {
          role: "user",
          content: `Create the Daily Featured Verse and Daily Writing Prompt for ${dateKey}. Language: ${pickedLang}. Mood theme: ${pickedTheme}.`,
        },
      ],
      { maxTokens: 380, temperature: 0.9 }
    );
    const obj = extractJsonObject<Partial<DailyVerseRecord>>(raw);
    const design = defaultDesign(pickedTheme);
    design.showDate = true;
    const rec: DailyVerseRecord = {
      dateKey,
      title: obj?.title || "Quiet Hours",
      content: obj?.content || "Even the silent lamp remembers every evening we chose to stay.\nWrite softly tonight — the page is listening.",
      translation: obj?.translation || "",
      language: pickedLang,
      theme: pickedTheme,
      authorNote: obj?.authorNote || "Composed daily by the VerseCraft Atelier.",
      promptTitle: obj?.promptTitle || "Write what stayed unspoken",
      promptBody: obj?.promptBody || "Write a couplet about a sound, scent, or light that brings back a single quiet memory.",
      design,
      createdAt: Date.now(),
    };
    await env.DB.prepare(
      `INSERT OR IGNORE INTO daily_verses (date_key, title, content, translation, language, theme, author_note, prompt_title, prompt_body, design_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        rec.dateKey, rec.title, rec.content, rec.translation, rec.language,
        rec.theme, rec.authorNote, rec.promptTitle, rec.promptBody, JSON.stringify(rec.design), rec.createdAt
      )
      .run();
    await env.KV.put(kvKey, JSON.stringify(rec), { expirationTtl: 86400 * 2 });
    return rec;
  } catch (err) {
    logError("daily verse generation failed", err);
    // Fallback to latest stored daily verse
    const latest = await env.DB.prepare("SELECT * FROM daily_verses ORDER BY date_key DESC LIMIT 1").first<{
      date_key: string; title: string; content: string; translation: string; language: string;
      theme: string; author_note: string; prompt_title: string; prompt_body: string; design_json: string; created_at: number;
    }>();
    if (latest) {
      return {
        dateKey: latest.date_key,
        title: latest.title,
        content: latest.content,
        translation: latest.translation,
        language: latest.language as DailyVerseRecord["language"],
        theme: latest.theme as ThemeId,
        authorNote: latest.author_note,
        promptTitle: latest.prompt_title,
        promptBody: latest.prompt_body,
        design: { ...defaultDesign(latest.theme as ThemeId), ...safeJsonParse<Partial<VerseDesign>>(latest.design_json, {}) },
        createdAt: latest.created_at,
      };
    }
    throw err;
  }
}

app.get("/api/daily", async (c) => {
  const today = await generateOrGetDailyVerse(c.env);
  const archiveRows = await c.env.DB.prepare(
    "SELECT date_key, title, content, theme, language, prompt_title FROM daily_verses ORDER BY date_key DESC LIMIT 10"
  ).all();
  return c.json({ today, archive: archiveRows.results || [] });
});

app.get("/api/stats", async (c) => {
  const [verses, likes, daily] = await c.env.DB.batch([
    c.env.DB.prepare("SELECT COUNT(*) as c FROM verses WHERE visibility = 'public'"),
    c.env.DB.prepare("SELECT COALESCE(SUM(likes_count), 0) as c FROM verses WHERE visibility = 'public'"),
    c.env.DB.prepare("SELECT COUNT(*) as c FROM daily_verses"),
  ]);
  return c.json({
    publicVerses: (verses.results?.[0] as { c?: number } | undefined)?.c ?? 0,
    totalApplause: (likes.results?.[0] as { c?: number } | undefined)?.c ?? 0,
    dailyIssues: (daily.results?.[0] as { c?: number } | undefined)?.c ?? 0,
  });
});

/** Live Mehfil WebSocket endpoint backed by SQLite Durable Objects */
app.get("/api/mehfil/:room/ws", async (c) => {
  const room = c.req.param("room").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) || "grand-mehfil";
  const id = c.env.MEHFIL_ROOM.idFromName(room);
  const stub = c.env.MEHFIL_ROOM.get(id);
  const url = new URL(c.req.url);
  url.searchParams.set("room", room);
  return stub.fetch(new Request(url.toString(), c.req.raw));
});

app.get("/api/mehfil/:room/messages", async (c) => {
  const room = c.req.param("room").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) || "grand-mehfil";
  const id = c.env.MEHFIL_ROOM.idFromName(room);
  const stub = c.env.MEHFIL_ROOM.get(id);
  return stub.fetch(new Request(`https://mehfil/messages?room=${encodeURIComponent(room)}`));
});

/**
 * Dynamic Open Graph HTML injector for shared verse links (/v/:slug).
 * WhatsApp, Twitter/X, LinkedIn, and Discord receive rich verse previews while users
 * seamlessly boot straight into the interactive VerseCraft SPA.
 */
app.get("/v/:slug", async (c) => {
  const slug = c.req.param("slug");
  const indexRes = await c.env.ASSETS.fetch(new Request(new URL("/", c.req.url)));
  let html = await indexRes.text();

  const row = await c.env.DB.prepare(
    "SELECT title, content, author_name FROM verses WHERE slug = ? AND visibility != 'private'"
  )
    .bind(slug)
    .first<{ title: string; content: string; author_name: string }>();

  if (row) {
    const origin = c.env.APP_URL || new URL(c.req.url).origin;
    const ogTitle = escapeHtml(`${row.title || "A Verse"} — ${row.author_name} | VerseCraft`);
    const ogDesc = escapeHtml(row.content.replace(/\s+/g, " ").slice(0, 180));
    const ogImage = `${origin}/api/og/${encodeURIComponent(slug)}`;

    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${ogTitle}</title>`)
      .replace(/<meta\s+property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${ogTitle}" />`)
      .replace(/<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${ogDesc}" />`)
      .replace(
        "</head>",
        `<meta property="og:image" content="${escapeHtml(ogImage)}" />
    <meta property="og:url" content="${escapeHtml(`${origin}/v/${slug}`)}" />
    <meta name="twitter:title" content="${ogTitle}" />
    <meta name="twitter:description" content="${ogDesc}" />
    <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  </head>`
      );
  }

  return c.html(html);
});

// Fallback all remaining routes to Static Assets SPA
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      generateOrGetDailyVerse(env, getTodayKey())
        .then((rec) => logInfo("daily_verse_cron_ok", { dateKey: rec.dateKey }))
        .catch((err) => logError("daily_verse_cron_failed", err))
    );
  },
} satisfies ExportedHandler<Env>;
