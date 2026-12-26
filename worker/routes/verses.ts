import { Hono } from "hono";
import { z } from "zod";
import { detectScript } from "@shared/catalog";
import type { VerseDesign } from "@shared/types";
import {
  checkRateLimit,
  getClientIp,
  getSessionUser,
  logError,
  mapVerseRow,
  safeJsonParse,
  slugify,
  type VerseDbRow,
} from "../utils";
import { embedText, upsertVerseVector } from "../ai";
import { resolveEffectiveTier, safeEqualHex } from "../entitlements";
import { getOrCreateAnonId } from "./auth";

interface VerseJoinedRow extends VerseDbRow {
  ent_tier?: string | null;
  ent_expires_at?: number | null;
}

function mapJoinedVerse(
  r: VerseJoinedRow,
  extras: { liked?: boolean; bookmarked?: boolean; similarityScore?: number } = {}
) {
  const mapped = mapVerseRow(r, extras);
  mapped.authorTier = r.ent_tier ? resolveEffectiveTier(r.ent_tier, r.ent_expires_at ?? null) : "free";
  return mapped;
}

const createVerseSchema = z.object({
  title: z.string().trim().max(100).optional().default(""),
  authorName: z.string().trim().max(60).optional().default("Anonymous"),
  content: z.string().trim().min(1).max(3000),
  translation: z.string().trim().max(2000).optional().default(""),
  language: z.enum(["english", "hinglish", "hindi", "urdu", "marathi", "punjabi", "french", "spanish"]).default("english"),
  theme: z.enum(["nocturne", "ishq", "dard", "sufi", "rise", "baarish"]).default("nocturne"),
  form: z.enum(["shayari", "ghazal", "nazm", "haiku", "tanka", "quote", "sonnet"]).default("shayari"),
  tags: z.array(z.string().trim().min(1).max(28)).max(8).optional().default([]),
  design: z.record(z.unknown()),
  visibility: z.enum(["public", "unlisted", "private"]).default("public"),
  thumbnailDataUrl: z.string().max(1_400_000).optional(),
});

function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; contentType: string } | null {
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (bytes.byteLength > 950_000) return null;
  return { bytes, contentType: m[1] };
}

export const verseRoutes = new Hono<{ Bindings: Env }>();

verseRoutes.get("/", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  const { actorId } = user ? { actorId: `user:${user.id}` } : getOrCreateAnonId(c.req.raw);

  const theme = c.req.query("theme") || "";
  const language = c.req.query("language") || "";
  const q = (c.req.query("q") || "").trim();
  const sort = c.req.query("sort") || "trending";
  const featured = c.req.query("featured") === "1";
  const mine = c.req.query("mine") === "1";
  const bookmarked = c.req.query("bookmarked") === "1";
  const limit = Math.max(1, Math.min(50, Number(c.req.query("limit") || 24)));
  const offset = Math.max(0, Number(c.req.query("offset") || 0));

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (mine) {
    if (!user) return c.json({ verses: [], total: 0 });
    conditions.push("v.author_id = ?");
    params.push(user.id);
  } else if (bookmarked) {
    if (!user) return c.json({ verses: [], total: 0 });
    conditions.push("EXISTS (SELECT 1 FROM bookmarks b WHERE b.verse_id = v.id AND b.user_id = ?)");
    params.push(user.id);
  } else {
    conditions.push("v.visibility = 'public'");
  }

  if (featured) conditions.push("v.is_featured = 1");
  if (theme) {
    conditions.push("v.theme = ?");
    params.push(theme);
  }
  if (language) {
    conditions.push("v.language = ?");
    params.push(language);
  }
  if (q) {
    conditions.push("(v.content LIKE ? OR v.title LIKE ? OR v.translation LIKE ? OR v.tags_json LIKE ? OR v.author_name LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const orderBy =
    sort === "latest"
      ? "v.created_at DESC"
      : sort === "liked"
      ? "v.likes_count DESC, v.created_at DESC"
      : sort === "remixed"
      ? "v.remixes_count DESC, v.likes_count DESC"
      : "(v.likes_count * 3 + v.bookmarks_count * 4 + v.views_count * 0.1 + v.is_featured * 100) DESC, v.created_at DESC";

  const rows = await c.env.DB.prepare(
    `SELECT v.*, e.tier AS ent_tier, e.expires_at AS ent_expires_at
     FROM verses v
     LEFT JOIN entitlements e ON e.user_id = v.author_id
     ${where}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`
  )
    .bind(...params, limit + 1, offset)
    .all<VerseJoinedRow>();

  const rawList = rows.results || [];
  const hasMore = rawList.length > limit;
  const list = hasMore ? rawList.slice(0, limit) : rawList;
  let likedIds = new Set<string>();
  let bookmarkedIds = new Set<string>();

  if (list.length > 0) {
    const ids = list.map((r) => r.id);
    const placeholders = ids.map(() => "?").join(",");
    const likedRows = await c.env.DB.prepare(
      `SELECT verse_id FROM likes WHERE actor_id = ? AND verse_id IN (${placeholders})`
    )
      .bind(actorId, ...ids)
      .all<{ verse_id: string }>();
    likedIds = new Set((likedRows.results || []).map((r) => r.verse_id));

    if (user) {
      const bmRows = await c.env.DB.prepare(
        `SELECT verse_id FROM bookmarks WHERE user_id = ? AND verse_id IN (${placeholders})`
      )
        .bind(user.id, ...ids)
        .all<{ verse_id: string }>();
      bookmarkedIds = new Set((bmRows.results || []).map((r) => r.verse_id));
    }
  }

  return c.json({
    verses: list.map((r) =>
      mapJoinedVerse(r, {
        liked: likedIds.has(r.id),
        bookmarked: bookmarkedIds.has(r.id),
      })
    ),
    hasMore,
    nextOffset: hasMore ? offset + limit : null,
  });
});

/** Semantic multilingual mood search via Workers AI bge-m3 + Vectorize */
verseRoutes.get("/semantic-search", async (c) => {
  const q = (c.req.query("q") || "").trim();
  const theme = c.req.query("theme") || "";
  const language = c.req.query("language") || "";
  if (!q) return c.json({ verses: [], mode: "empty" });

  const vector = await embedText(c.env, q);
  if (!vector) {
    return c.json({ verses: [], mode: "fallback" });
  }

  try {
    const filter: Record<string, string> = {};
    if (theme) filter.theme = theme;
    if (language) filter.language = language;

    const queryResult = await c.env.VECTORIZE.query(vector, {
      topK: 16,
      returnMetadata: "none",
      filter: Object.keys(filter).length > 0 ? filter : undefined,
    });

    const matches = (queryResult.matches || []).filter((m) => m.score > 0.25);
    if (matches.length === 0) {
      return c.json({ verses: [], mode: "vectorize" });
    }

    const scoreMap = new Map(matches.map((m) => [m.id, m.score]));
    const ids = matches.map((m) => m.id);
    const placeholders = ids.map(() => "?").join(",");

    const rows = await c.env.DB.prepare(
      `SELECT v.*, e.tier AS ent_tier, e.expires_at AS ent_expires_at
       FROM verses v
       LEFT JOIN entitlements e ON e.user_id = v.author_id
       WHERE v.visibility = 'public' AND v.id IN (${placeholders})`
    )
      .bind(...ids)
      .all<VerseJoinedRow>();

    const user = await getSessionUser(c.req.raw, c.env.DB);
    const { actorId } = user ? { actorId: `user:${user.id}` } : getOrCreateAnonId(c.req.raw);
    const likedRows = await c.env.DB.prepare(
      `SELECT verse_id FROM likes WHERE actor_id = ? AND verse_id IN (${placeholders})`
    )
      .bind(actorId, ...ids)
      .all<{ verse_id: string }>();
    const likedIds = new Set((likedRows.results || []).map((r) => r.verse_id));

    const sorted = (rows.results || [])
      .map((r) =>
        mapJoinedVerse(r, {
          liked: likedIds.has(r.id),
          similarityScore: Math.round((scoreMap.get(r.id) || 0) * 100),
        })
      )
      .sort((a, b) => (b.similarityScore || 0) - (a.similarityScore || 0));

    return c.json({ verses: sorted, mode: "vectorize" });
  } catch (err) {
    logError("semantic search failed", err);
    return c.json({ verses: [], mode: "error" });
  }
});

verseRoutes.get("/:slug", async (c) => {
  const slug = c.req.param("slug");
  const row = await c.env.DB.prepare(
    `SELECT v.*, e.tier AS ent_tier, e.expires_at AS ent_expires_at
     FROM verses v
     LEFT JOIN entitlements e ON e.user_id = v.author_id
     WHERE v.slug = ? OR v.id = ?`
  )
    .bind(slug, slug)
    .first<VerseJoinedRow>();

  if (!row) return c.json({ error: "Verse not found." }, 404);

  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (row.visibility === "private" && (!user || row.author_id !== user.id)) {
    return c.json({ error: "This verse is private." }, 403);
  }

  c.executionCtx.waitUntil(
    c.env.DB.prepare("UPDATE verses SET views_count = views_count + 1 WHERE id = ?")
      .bind(row.id)
      .run()
  );

  const { actorId } = user ? { actorId: `user:${user.id}` } : getOrCreateAnonId(c.req.raw);
  const liked = !!(await c.env.DB.prepare("SELECT 1 FROM likes WHERE actor_id = ? AND verse_id = ?")
    .bind(actorId, row.id)
    .first());
  const bookmarked = user
    ? !!(await c.env.DB.prepare("SELECT 1 FROM bookmarks WHERE user_id = ? AND verse_id = ?")
        .bind(user.id, row.id)
        .first())
    : false;

  return c.json({ verse: mapJoinedVerse(row, { liked, bookmarked }) });
});

verseRoutes.post("/", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env, user ? `pub:u:${user.id}` : `pub:ip:${ip}`, 20, 3_600_000);
  if (!rl.allowed) {
    return c.json({ error: "Publishing rate limit reached for this hour (20/hr). Please wait a moment." }, 429);
  }
  const parsed = createVerseSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid verse data." }, 400);
  }

  const data = parsed.data;
  const id = crypto.randomUUID();
  const slug = slugify(data.title || data.content.split("\n")[0] || "verse");
  const script = detectScript(data.content);
  const now = Date.now();
  const authorName = user?.displayName || data.authorName || "Anonymous";
  const authorHandle = user?.handle || null;

  // Strip potentially huge base64 uploads from design_json before storing in D1
  const cleanDesign = { ...(data.design as Record<string, unknown>) } as Partial<VerseDesign>;
  if (cleanDesign.backdrop && typeof cleanDesign.backdrop === "object" && (cleanDesign.backdrop as { type?: string }).type === "upload") {
    cleanDesign.backdrop = { type: "preset", presetId: "obsidian-gold" };
  }

  let hasThumbnail = 0;
  if (data.thumbnailDataUrl) {
    const decoded = decodeDataUrl(data.thumbnailDataUrl);
    if (decoded) {
      await c.env.KV.put(`og:${slug}`, decoded.bytes, {
        metadata: { contentType: decoded.contentType },
      });
      hasThumbnail = 1;
    }
  }

  await c.env.DB.prepare(
    `INSERT INTO verses (
      id, slug, author_id, author_name, author_handle, title, content, translation,
      language, script, theme, form, tags_json, design_json, has_thumbnail,
      visibility, likes_count, bookmarks_count, views_count, remixes_count,
      is_featured, embedding_synced, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, ?, ?)`
  )
    .bind(
      id,
      slug,
      user?.id ?? null,
      authorName,
      authorHandle,
      data.title,
      data.content,
      data.translation,
      data.language,
      script,
      data.theme,
      data.form,
      JSON.stringify(data.tags),
      JSON.stringify(cleanDesign),
      hasThumbnail,
      data.visibility,
      now,
      now
    )
    .run();

  if (data.visibility === "public") {
    c.executionCtx.waitUntil(
      (async () => {
        const synced = await upsertVerseVector(c.env, {
          id,
          title: data.title,
          content: data.content,
          translation: data.translation,
          theme: data.theme,
          language: data.language,
          tags: data.tags,
        });
        if (synced) {
          await c.env.DB.prepare("UPDATE verses SET embedding_synced = 1 WHERE id = ?").bind(id).run();
        }
      })()
    );
  }

  const created = await c.env.DB.prepare("SELECT * FROM verses WHERE id = ?").bind(id).first<VerseDbRow>();
  return c.json({ verse: created ? mapVerseRow(created) : null, slug, shareUrl: `/v/${slug}` }, 201);
});

verseRoutes.delete("/:id", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ error: "Sign in required." }, 401);
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT id, slug, author_id, has_thumbnail FROM verses WHERE id = ?")
    .bind(id)
    .first<{ id: string; slug: string; author_id: string | null; has_thumbnail: number }>();

  if (!row) return c.json({ error: "Verse not found." }, 404);
  if (row.author_id !== user.id) return c.json({ error: "Forbidden." }, 403);

  await c.env.DB.prepare("DELETE FROM verses WHERE id = ?").bind(id).run();
  c.executionCtx.waitUntil(
    Promise.allSettled([
      row.has_thumbnail ? c.env.KV.delete(`og:${row.slug}`) : Promise.resolve(),
      c.env.VECTORIZE.deleteByIds([id]),
    ])
  );
  return c.json({ ok: true });
});

verseRoutes.post("/:id/like", async (c) => {
  const id = c.req.param("id");
  const exists = await c.env.DB.prepare("SELECT id FROM verses WHERE id = ?").bind(id).first();
  if (!exists) return c.json({ error: "Verse not found." }, 404);
  const user = await getSessionUser(c.req.raw, c.env.DB);
  const anon = user ? null : getOrCreateAnonId(c.req.raw);
  const actorId = user ? `user:${user.id}` : anon!.actorId;
  if (anon?.setCookieHeader) c.header("Set-Cookie", anon.setCookieHeader);

  const existing = await c.env.DB.prepare("SELECT 1 FROM likes WHERE actor_id = ? AND verse_id = ?")
    .bind(actorId, id)
    .first();

  if (existing) {
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM likes WHERE actor_id = ? AND verse_id = ?").bind(actorId, id),
      c.env.DB.prepare("UPDATE verses SET likes_count = MAX(0, likes_count - 1) WHERE id = ?").bind(id),
    ]);
  } else {
    await c.env.DB.batch([
      c.env.DB.prepare("INSERT OR IGNORE INTO likes (actor_id, verse_id, created_at) VALUES (?, ?, ?)").bind(actorId, id, Date.now()),
      c.env.DB.prepare("UPDATE verses SET likes_count = likes_count + 1 WHERE id = ?").bind(id),
    ]);
  }

  const updated = await c.env.DB.prepare("SELECT likes_count FROM verses WHERE id = ?")
    .bind(id)
    .first<{ likes_count: number }>();

  return c.json({ liked: !existing, likesCount: updated?.likes_count ?? 0 });
});

verseRoutes.post("/:id/bookmark", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ error: "Sign in to bookmark verses across devices." }, 401);
  const id = c.req.param("id");
  const exists = await c.env.DB.prepare("SELECT id FROM verses WHERE id = ?").bind(id).first();
  if (!exists) return c.json({ error: "Verse not found." }, 404);

  const existing = await c.env.DB.prepare("SELECT 1 FROM bookmarks WHERE user_id = ? AND verse_id = ?")
    .bind(user.id, id)
    .first();

  if (existing) {
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM bookmarks WHERE user_id = ? AND verse_id = ?").bind(user.id, id),
      c.env.DB.prepare("UPDATE verses SET bookmarks_count = MAX(0, bookmarks_count - 1) WHERE id = ?").bind(id),
    ]);
  } else {
    await c.env.DB.batch([
      c.env.DB.prepare("INSERT OR IGNORE INTO bookmarks (user_id, verse_id, created_at) VALUES (?, ?, ?)").bind(user.id, id, Date.now()),
      c.env.DB.prepare("UPDATE verses SET bookmarks_count = bookmarks_count + 1 WHERE id = ?").bind(id),
    ]);
  }

  const updated = await c.env.DB.prepare("SELECT bookmarks_count FROM verses WHERE id = ?")
    .bind(id)
    .first<{ bookmarks_count: number }>();

  return c.json({ bookmarked: !existing, bookmarksCount: updated?.bookmarks_count ?? 0 });
});

verseRoutes.post("/:id/remix", async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env, `remix:ip:${ip}`, 60, 3_600_000);
  if (!rl.allowed) return c.json({ error: "Too many remix requests." }, 429);
  const id = c.req.param("id");
  await c.env.DB.prepare("UPDATE verses SET remixes_count = remixes_count + 1 WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});

/** Admin-protected embedding sync (requires X-Admin-Token matching Worker secret ADMIN_TOKEN) */
verseRoutes.post("/admin/sync-embeddings", async (c) => {
  const expected = c.env.ADMIN_TOKEN;
  const provided = c.req.header("x-admin-token") || "";
  if (!expected || !provided || !safeEqualHex(provided, expected)) {
    return c.json({ error: "Forbidden." }, 403);
  }
  const unsynced = await c.env.DB.prepare(
    "SELECT id, title, content, translation, theme, language, tags_json FROM verses WHERE visibility = 'public' AND embedding_synced = 0 LIMIT 20"
  ).all<{
    id: string;
    title: string;
    content: string;
    translation: string;
    theme: string;
    language: string;
    tags_json: string;
  }>();

  let syncedCount = 0;
  for (const row of unsynced.results || []) {
    const ok = await upsertVerseVector(c.env, {
      id: row.id,
      title: row.title,
      content: row.content,
      translation: row.translation,
      theme: row.theme,
      language: row.language,
      tags: safeJsonParse<string[]>(row.tags_json, []),
    });
    if (ok) {
      await c.env.DB.prepare("UPDATE verses SET embedding_synced = 1 WHERE id = ?").bind(row.id).run();
      syncedCount++;
    }
  }
  return c.json({ synced: syncedCount, checked: (unsynced.results || []).length });
});
