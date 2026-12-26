import { Hono } from "hono";
import { defaultDesign, getBackdropPreset } from "@shared/catalog";
import type { DailyVerseRecord, ThemeId, VerseDesign } from "@shared/types";
import { authRoutes } from "./routes/auth";
import { verseRoutes } from "./routes/verses";
import { aiRoutes } from "./routes/ai";
import { diwanRoutes } from "./routes/diwans";
import { billingRoutes } from "./routes/billing";
import { extractJsonObject, runTextAI } from "./ai";
import { getEntitlement, resolveEffectiveTier } from "./entitlements";
import {
  escapeHtml,
  getSessionUser,
  getTodayKey,
  logError,
  logInfo,
  mapVerseRow,
  safeJsonParse,
  type VerseDbRow,
} from "./utils";

export { MehfilRoom, RateLimiter } from "./durable-objects";

const app = new Hono<{ Bindings: Env }>();

// Security headers across all Worker-served responses
app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("X-Frame-Options", "SAMEORIGIN");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
});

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
app.route("/api/billing", billingRoutes);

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

  // Check static pre-rendered WebP OG cards (used by curated anthology seeds for WhatsApp/X/LinkedIn)
  if (/^[a-z0-9-]+$/.test(slug)) {
    const staticOg = await c.env.ASSETS.fetch(new Request(new URL(`/og/${slug}.webp`, c.req.url)));
    if (staticOg.ok && (staticOg.headers.get("content-type") || "").startsWith("image/")) {
      return new Response(staticOg.body, {
        headers: {
          "Content-Type": "image/webp",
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

/** Public Poet Profile API (/u/:handle link-in-bio) */
app.get("/api/poets/:handle", async (c) => {
  const handle = c.req.param("handle").toLowerCase().trim();
  const userRow = await c.env.DB.prepare(
    `SELECT u.id, u.handle, u.display_name, u.bio, u.avatar_color, u.created_at,
            e.tier AS ent_tier, e.expires_at AS ent_expires_at
     FROM users u
     LEFT JOIN entitlements e ON e.user_id = u.id
     WHERE u.handle = ?`
  )
    .bind(handle)
    .first<{
      id: string;
      handle: string;
      display_name: string;
      bio: string;
      avatar_color: string;
      created_at: number;
      ent_tier: string | null;
      ent_expires_at: number | null;
    }>();

  if (!userRow) return c.json({ error: "Poet not found." }, 404);

  const tier = userRow.ent_tier ? resolveEffectiveTier(userRow.ent_tier, userRow.ent_expires_at ?? null) : "free";
  const versesRes = await c.env.DB.prepare(
    `SELECT * FROM verses WHERE author_id = ? AND visibility = 'public' ORDER BY created_at DESC LIMIT 48`
  )
    .bind(userRow.id)
    .all<VerseDbRow>();

  const statsRes = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count, COALESCE(SUM(likes_count), 0) AS likes
     FROM verses WHERE author_id = ? AND visibility = 'public'`
  )
    .bind(userRow.id)
    .first<{ count: number; likes: number }>();

  return c.json({
    poet: {
      handle: userRow.handle,
      displayName: userRow.display_name,
      bio: userRow.bio,
      avatarColor: userRow.avatar_color,
      createdAt: userRow.created_at,
      tier,
      versesCount: statsRes?.count ?? 0,
      totalApplause: statsRes?.likes ?? 0,
    },
    verses: (versesRes.results || []).map((r) => ({ ...mapVerseRow(r), authorTier: tier })),
  });
});

/** Live Mehfil WebSocket endpoint backed by SQLite Durable Objects (server-verified identity) */
app.get("/api/mehfil/:room/ws", async (c) => {
  const room = c.req.param("room").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) || "grand-mehfil";
  const id = c.env.MEHFIL_ROOM.idFromName(room);
  const stub = c.env.MEHFIL_ROOM.get(id);
  const url = new URL(c.req.url);
  url.searchParams.set("room", room);

  const headers = new Headers(c.req.raw.headers);
  headers.delete("x-vc-handle");
  headers.delete("x-vc-display");
  headers.delete("x-vc-avatar");
  headers.delete("x-vc-tier");

  const sessionUser = await getSessionUser(c.req.raw, c.env.DB);
  if (sessionUser) {
    const ent = await getEntitlement(c.env.DB, sessionUser.id, sessionUser.handle);
    headers.set("x-vc-handle", sessionUser.handle);
    headers.set("x-vc-display", sessionUser.displayName);
    headers.set("x-vc-avatar", sessionUser.avatarColor);
    headers.set("x-vc-tier", ent.tier);
  }

  return stub.fetch(new Request(url.toString(), { method: c.req.method, headers }));
});

app.get("/api/mehfil/:room/messages", async (c) => {
  const room = c.req.param("room").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40) || "grand-mehfil";
  const id = c.env.MEHFIL_ROOM.idFromName(room);
  const stub = c.env.MEHFIL_ROOM.get(id);
  return stub.fetch(new Request(`https://mehfil/messages?room=${encodeURIComponent(room)}`));
});

/** Robots directive pointing crawlers to the dynamic sitemap */
app.get("/robots.txt", (c) => {
  const origin = c.env.APP_URL || new URL(c.req.url).origin;
  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
});

/** Concise Markdown index for AI discovery & search assistants (/llms.txt) */
app.get("/llms.txt", (c) => {
  const origin = c.env.APP_URL || new URL(c.req.url).origin;
  const body = [
    "# VerseCraft",
    "",
    "> VerseCraft is a multilingual poetry, shayari, and ghazal creative studio, anthology, and live mehfil room built by Rupraj (https://rupraj.co.in) on Cloudflare Workers.",
    "",
    "## Core Features",
    "- Pure HTML5 Canvas 2D typography & poster studio (English, Hinglish, Hindi Devanagari, Marathi, RTL Urdu Nastaliq)",
    "- 19 fonts (+ client-side custom .ttf/.otf/.woff2 uploads), 18 fine-art backdrops, 7 templates, 5 social aspect ratios",
    "- Workers AI Muse composer, poetic transcreation, Roman/Devanagari/Urdu script transliteration, Kaafiya coach, Flux backdrops, and Aura-1 neural voice",
    "- Multilingual Vectorize semantic search, Live Mehfil WebSocket rooms, Daily Verse cron edition, and public Poet Profiles (/u/:handle)",
    "- Export PNG/JPG/WebP (up to 2160p), ZIP multi-slide carousels, and animated WebM Reels (with optional neural voice audio)",
    "",
    "## Pricing (INR, Razorpay UPI — No Auto-Debit)",
    "- Free: ₹0 forever (full studio, AI Muse daily quota, 1080p export, anthology & Live Mehfil)",
    "- Signature Pass: ₹149 one-time (watermark removal, custom @handle, 2160p & ZIP carousels, 8 Festival & Shaadi gold-foil backdrops, 3 Brand Kits, custom fonts)",
    "- Atelier Pro: ₹299/year (everything in Signature + 3× AI text quota, 2× Flux art & voice quota, animated voice Reels, unlimited Brand Kits, verified gold badge)",
    "- AI Spark Pack: ₹49 one-time (+40 never-expiring AI credits)",
    "",
    "## Key Links",
    `- Home & Studio: ${origin}/`,
    `- Pricing: ${origin}/pricing`,
    `- Sitemap: ${origin}/sitemap.xml`,
    `- Terms: ${origin}/terms`,
    `- Privacy: ${origin}/privacy`,
    `- Refunds: ${origin}/refunds`,
    `- Contact: ${origin}/contact (ruprajtech@gmail.com)`,
    "",
  ].join("\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
});

/** Dynamic XML Sitemap listing homepage and all public anthology verses from D1 */
app.get("/sitemap.xml", async (c) => {
  const origin = c.env.APP_URL || new URL(c.req.url).origin;
  const rows = await c.env.DB.prepare(
    "SELECT slug, updated_at FROM verses WHERE visibility = 'public' ORDER BY updated_at DESC LIMIT 1000"
  ).all<{ slug: string; updated_at: number }>();

  const todayIso = new Date().toISOString().slice(0, 10);
  const staticPages = [
    { path: "/", priority: "1.0", freq: "daily" },
    { path: "/pricing", priority: "0.9", freq: "weekly" },
    { path: "/terms", priority: "0.4", freq: "monthly" },
    { path: "/privacy", priority: "0.4", freq: "monthly" },
    { path: "/refunds", priority: "0.4", freq: "monthly" },
    { path: "/contact", priority: "0.5", freq: "monthly" },
  ];
  const poetRows = await c.env.DB.prepare(
    `SELECT DISTINCT u.handle, u.created_at FROM users u
     JOIN verses v ON v.author_id = u.id AND v.visibility = 'public'
     LIMIT 500`
  ).all<{ handle: string; created_at: number }>();

  const urls = [
    ...staticPages.map(
      (p) =>
        `  <url>\n    <loc>${escapeHtml(`${origin}${p.path}`)}</loc>\n    <lastmod>${todayIso}</lastmod>\n    <changefreq>${p.freq}</changefreq>\n    <priority>${p.priority}</priority>\n  </url>`
    ),
    ...(rows.results || []).map((r) => {
      const lastmod = new Date(r.updated_at || Date.now()).toISOString().slice(0, 10);
      return `  <url>\n    <loc>${escapeHtml(`${origin}/v/${r.slug}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
    }),
    ...(poetRows.results || []).map((u) => {
      const lastmod = new Date(u.created_at || Date.now()).toISOString().slice(0, 10);
      return `  <url>\n    <loc>${escapeHtml(`${origin}/u/${u.handle}`)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`;
    }),
  ].join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=1800",
    },
  });
});

/**
 * Dynamic Open Graph, Canonical, JSON-LD Schema, and semantic SSR HTML injector
 * for shared verse links (/v/:slug).
 */
app.get("/v/:slug", async (c) => {
  const slug = c.req.param("slug");
  const indexRes = await c.env.ASSETS.fetch(new Request(new URL("/", c.req.url)));
  let html = await indexRes.text();

  const row = await c.env.DB.prepare(
    "SELECT title, content, translation, author_name, language, theme, tags_json, has_thumbnail, created_at, updated_at FROM verses WHERE slug = ? AND visibility != 'private'"
  )
    .bind(slug)
    .first<{
      title: string;
      content: string;
      translation: string;
      author_name: string;
      language: string;
      theme: string;
      tags_json: string;
      has_thumbnail: number;
      created_at: number;
      updated_at: number;
    }>();

  if (row) {
    const origin = c.env.APP_URL || new URL(c.req.url).origin;
    const verseUrl = `${origin}/v/${encodeURIComponent(slug)}`;
    const rawTitle = `${row.title || "A Verse"} — ${row.author_name} | VerseCraft`;
    const ogTitle = escapeHtml(rawTitle);
    const descText = row.content.replace(/\s+/g, " ").slice(0, 175);
    const ogDesc = escapeHtml(descText);
    const ogImage = `${origin}/api/og/${encodeURIComponent(slug)}`;
    let ogImageType = "image/webp";
    if (row.has_thumbnail !== 1) {
      let hasStaticWebp = false;
      if (/^[a-z0-9-]+$/.test(slug)) {
        const probe = await c.env.ASSETS.fetch(new Request(new URL(`/og/${slug}.webp`, c.req.url), { method: "HEAD" })).catch(() => null);
        hasStaticWebp = Boolean(probe?.ok && (probe.headers.get("content-type") || "").startsWith("image/"));
      }
      if (!hasStaticWebp) ogImageType = "image/svg+xml";
    }
    const tags = safeJsonParse<string[]>(row.tags_json, []);
    const langCode: Record<string, string> = {
      english: "en",
      hinglish: "hi-Latn",
      hindi: "hi",
      urdu: "ur",
      marathi: "mr",
      punjabi: "pa",
      french: "fr",
      spanish: "es",
    };

    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CreativeWork",
          "@id": `${verseUrl}#verse`,
          "name": row.title || "Untitled Verse",
          "headline": row.title || descText.slice(0, 80),
          "text": row.content,
          ...(row.translation ? { "abstract": row.translation } : {}),
          "url": verseUrl,
          "image": ogImage,
          "inLanguage": langCode[row.language] || "en",
          "genre": row.theme,
          "keywords": tags.join(", "),
          "author": { "@type": "Person", "name": row.author_name },
          "datePublished": new Date(row.created_at).toISOString(),
          "dateModified": new Date(row.updated_at).toISOString(),
          "isPartOf": { "@id": `${origin}/#website` },
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "VerseCraft", "item": `${origin}/` },
            { "@type": "ListItem", "position": 2, "name": "Discover", "item": `${origin}/` },
            { "@type": "ListItem", "position": 3, "name": row.title || "Verse", "item": verseUrl },
          ],
        },
      ],
    }).replace(/</g, "\\u003c");

    const noscriptArticle = `<noscript><article style="max-width:720px;margin:48px auto;padding:24px;font-family:Georgia,serif;color:#F4EDE0;background:#0E0D0C;line-height:1.8"><h1>${escapeHtml(row.title || "Untitled Verse")}</h1><p><em>by ${escapeHtml(row.author_name)}</em></p><blockquote style="white-space:pre-line;font-size:1.25rem">${escapeHtml(row.content)}</blockquote>${row.translation ? `<p style="opacity:0.85"><em>${escapeHtml(row.translation)}</em></p>` : ""}<p><a href="${escapeHtml(origin)}" style="color:#D4A853">Open in VerseCraft Studio &rarr;</a></p></article></noscript>`;

    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${ogTitle}</title>`)
      .replace(/<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${ogDesc}" />`)
      .replace(/<link\s+rel="canonical"[\s\S]*?\/>/, `<link rel="canonical" href="${escapeHtml(verseUrl)}" />`)
      .replace(/<meta\s+property="og:url"[\s\S]*?\/>/, `<meta property="og:url" content="${escapeHtml(verseUrl)}" />`)
      .replace(/<meta\s+property="og:type"[\s\S]*?\/>/, `<meta property="og:type" content="article" />`)
      .replace(/<meta\s+property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${ogTitle}" />`)
      .replace(/<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${ogDesc}" />`)
      .replace(/<meta\s+property="og:image"[\s\S]*?\/>/, `<meta property="og:image" content="${escapeHtml(ogImage)}" />`)
      .replace(/<meta\s+property="og:image:type"[\s\S]*?\/>/, `<meta property="og:image:type" content="${ogImageType}" />`)
      .replace(/<meta\s+property="og:image:alt"[\s\S]*?\/>/, `<meta property="og:image:alt" content="${ogTitle}" />`)
      .replace(/<meta\s+name="twitter:title"[\s\S]*?\/>/, `<meta name="twitter:title" content="${ogTitle}" />`)
      .replace(/<meta\s+name="twitter:description"[\s\S]*?\/>/, `<meta name="twitter:description" content="${ogDesc}" />`)
      .replace(/<meta\s+name="twitter:image"[\s\S]*?\/>/, `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`)
      .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${jsonLd}</script>`)
      .replace(/<noscript>[\s\S]*?<\/noscript>/, noscriptArticle);
  } else {
    return c.html(html, 404);
  }

  return c.html(html);
});

// SSR metadata + <noscript> content for Razorpay-required policy & pricing routes
const STATIC_ROUTE_META: Record<string, { title: string; desc: string; heading: string; body: string }> = {
  "/pricing": {
    title: "Pricing — VerseCraft Creator Pass (Free, ₹149, ₹299/yr)",
    desc: "Compare VerseCraft Free, Signature Pass (₹149 one-time), Atelier Pro (₹299/year), and AI Spark Pack (₹49). Instant UPI activation via Razorpay.",
    heading: "VerseCraft Pricing — Free, Signature Pass ₹149, Atelier Pro ₹299/yr",
    body: "Start free forever. Upgrade to Signature Pass (₹149 one-time) to remove the VerseCraft watermark, add your custom @handle signature, export 2160p Ultra-HD & ZIP carousels, unlock 8 Festival & Shaadi gold-foil backdrops, and save 3 Brand Kits. Atelier Pro (₹299/year) adds 3× AI Muse, 2× Flux art & Aura voice quotas, Motion Loops, unlimited Brand Kits, and a verified gold badge. Top up +40 AI credits anytime for ₹49.",
  },
  "/terms": {
    title: "Terms & Conditions — VerseCraft",
    desc: "Terms of service for VerseCraft (versecraft.pages.dev), operated by Rupraj (rupraj.co.in).",
    heading: "Terms & Conditions",
    body: "Users retain 100% copyright to their original poetry and shayari. Digital passes unlock instantly upon verified Razorpay payment. No hidden recurring auto-debits. Operated by Rupraj (https://rupraj.co.in).",
  },
  "/privacy": {
    title: "Privacy Policy — VerseCraft",
    desc: "Privacy policy explaining local-first drafts, minimal account storage in Cloudflare D1, and secure Razorpay payment handling.",
    heading: "Privacy Policy",
    body: "Guest drafts stay in localStorage. Optional accounts store only handle, display pen name, optional bio, and a salted PBKDF2 password hash. Card/UPI details are handled exclusively by Razorpay and never stored by VerseCraft. Privacy contact: ruprajtech@gmail.com.",
  },
  "/refunds": {
    title: "Cancellation & Refund Policy — VerseCraft",
    desc: "7-day refund guarantee on VerseCraft Signature Pass, Atelier Pro, and AI Spark Pack digital purchases via Razorpay.",
    heading: "Cancellation & Refund Policy",
    body: "Digital entitlements unlock immediately upon payment. Duplicate charges, failed activations, or unsatisfied buyers within 7 days are eligible for a full refund initiated within 2 business days via Razorpay. To request a refund, email ruprajtech@gmail.com with your @handle and Payment ID.",
  },
  "/contact": {
    title: "Contact & Support — VerseCraft by Rupraj",
    desc: "Contact Rupraj (ruprajtech@gmail.com / rupraj.co.in) for VerseCraft payment support, refunds, feedback, or bug reports.",
    heading: "Contact & Support",
    body: "VerseCraft is engineered and operated by Rupraj (https://rupraj.co.in). For Razorpay payment support, refunds, or inquiries, email ruprajtech@gmail.com or open an issue at https://github.com/Masterpiece-1802/VerseCraft/issues. Shipping Policy: Strictly digital entitlements (instant delivery, no physical shipping).",
  },
};

for (const [routePath, meta] of Object.entries(STATIC_ROUTE_META)) {
  app.get(routePath, async (c) => {
    const indexRes = await c.env.ASSETS.fetch(new Request(new URL("/", c.req.url)));
    const origin = c.env.APP_URL || new URL(c.req.url).origin;
    const url = `${origin}${routePath}`;
    let html = await indexRes.text();
    html = html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(meta.title)}</title>`)
      .replace(/<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${escapeHtml(meta.desc)}" />`)
      .replace(/<link\s+rel="canonical"[\s\S]*?\/>/, `<link rel="canonical" href="${escapeHtml(url)}" />`)
      .replace(/<meta\s+property="og:url"[\s\S]*?\/>/, `<meta property="og:url" content="${escapeHtml(url)}" />`)
      .replace(/<meta\s+property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${escapeHtml(meta.desc)}" />`)
      .replace(
        /<noscript>[\s\S]*?<\/noscript>/,
        `<noscript><main style="max-width:720px;margin:48px auto;padding:24px;font-family:Georgia,serif;color:#F4EDE0;background:#0E0D0C;line-height:1.8"><h1>${escapeHtml(meta.heading)}</h1><p>${escapeHtml(meta.body)}</p><p><a href="${escapeHtml(origin)}" style="color:#D4A853">&larr; Back to VerseCraft</a></p></main></noscript>`
      );
    return c.html(html);
  });
}

/** Dynamic SSR metadata & ProfilePage Schema for public Poet Profile links (/u/:handle) */
app.get("/u/:handle", async (c) => {
  const handle = c.req.param("handle").toLowerCase().trim();
  const indexRes = await c.env.ASSETS.fetch(new Request(new URL("/", c.req.url)));
  let html = await indexRes.text();

  const poet = await c.env.DB.prepare(
    "SELECT id, handle, display_name, bio FROM users WHERE handle = ?"
  )
    .bind(handle)
    .first<{ id: string; handle: string; display_name: string; bio: string }>();

  if (!poet) return c.html(html, 404);

  const poetVerses = await c.env.DB.prepare(
    "SELECT slug, title, content FROM verses WHERE author_id = ? AND visibility = 'public' ORDER BY created_at DESC LIMIT 20"
  )
    .bind(poet.id)
    .all<{ slug: string; title: string; content: string }>();

  const origin = c.env.APP_URL || new URL(c.req.url).origin;
  const profileUrl = `${origin}/u/${encodeURIComponent(poet.handle)}`;
  const ogTitle = escapeHtml(`${poet.display_name} (@${poet.handle}) — Poetry Anthology | VerseCraft`);
  const ogDesc = escapeHtml(poet.bio || `Read original shayari, ghazals, and poetry by ${poet.display_name} on VerseCraft.`);
  const schema = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "mainEntity": {
      "@type": "Person",
      "name": poet.display_name,
      "alternateName": `@${poet.handle}`,
      "description": poet.bio || undefined,
      "url": profileUrl,
    },
  }).replace(/</g, "\\u003c");

  const verseListHtml = (poetVerses.results || [])
    .map(
      (v) =>
        `<li><a href="${escapeHtml(`${origin}/v/${encodeURIComponent(v.slug)}`)}" style="color:#D4A853">${escapeHtml(v.title || v.content.split("\n")[0].slice(0, 60))}</a></li>`
    )
    .join("");
  const noscriptProfile = `<noscript><main style="max-width:720px;margin:48px auto;padding:24px;font-family:Georgia,serif;color:#F4EDE0;background:#0E0D0C;line-height:1.8"><h1>${escapeHtml(poet.display_name)} (@${escapeHtml(poet.handle)})</h1>${poet.bio ? `<p>${escapeHtml(poet.bio)}</p>` : ""}${verseListHtml ? `<ul>${verseListHtml}</ul>` : `<p>No public verses yet.</p>`}<p><a href="${escapeHtml(origin)}" style="color:#D4A853">&larr; Back to VerseCraft</a></p></main></noscript>`;

  html = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${ogTitle}</title>`)
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${ogDesc}" />`)
    .replace(/<link\s+rel="canonical"[\s\S]*?\/>/, `<link rel="canonical" href="${escapeHtml(profileUrl)}" />`)
    .replace(/<meta\s+property="og:url"[\s\S]*?\/>/, `<meta property="og:url" content="${escapeHtml(profileUrl)}" />`)
    .replace(/<meta\s+property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${ogTitle}" />`)
    .replace(/<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${ogDesc}" />`)
    .replace(/<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${schema}</script>`)
    .replace(/<noscript>[\s\S]*?<\/noscript>/, noscriptProfile);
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
