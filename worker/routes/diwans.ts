import { Hono } from "hono";
import { z } from "zod";
import { getSessionUser, mapVerseRow, type VerseDbRow } from "../utils";

const createDiwanSchema = z.object({
  title: z.string().trim().min(1).max(60),
  description: z.string().trim().max(240).optional().default(""),
  coverTheme: z.enum(["nocturne", "ishq", "dard", "sufi", "rise", "baarish"]).default("nocturne"),
  isPublic: z.boolean().optional().default(false),
});

export const diwanRoutes = new Hono<{ Bindings: Env }>();

diwanRoutes.get("/", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ diwans: [] });

  const rows = await c.env.DB.prepare(
    `SELECT d.*, COUNT(di.verse_id) AS verse_count
     FROM diwans d
     LEFT JOIN diwan_items di ON di.diwan_id = d.id
     WHERE d.user_id = ?
     GROUP BY d.id
     ORDER BY d.updated_at DESC`
  )
    .bind(user.id)
    .all<{
      id: string;
      user_id: string;
      title: string;
      description: string;
      cover_theme: string;
      is_public: number;
      verse_count: number;
      created_at: number;
      updated_at: number;
    }>();

  return c.json({
    diwans: (rows.results || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      title: r.title,
      description: r.description,
      coverTheme: r.cover_theme,
      isPublic: r.is_public === 1,
      verseCount: r.verse_count || 0,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
});

diwanRoutes.post("/", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ error: "Sign in to create cloud Diwans." }, 401);

  const parsed = createDiwanSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || "Invalid Diwan." }, 400);

  const id = crypto.randomUUID();
  const now = Date.now();
  await c.env.DB.prepare(
    `INSERT INTO diwans (id, user_id, title, description, cover_theme, is_public, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, user.id, parsed.data.title, parsed.data.description, parsed.data.coverTheme, parsed.data.isPublic ? 1 : 0, now, now)
    .run();

  return c.json(
    {
      diwan: {
        id,
        userId: user.id,
        title: parsed.data.title,
        description: parsed.data.description,
        coverTheme: parsed.data.coverTheme,
        isPublic: parsed.data.isPublic,
        verseCount: 0,
        createdAt: now,
        updatedAt: now,
      },
    },
    201
  );
});

diwanRoutes.get("/:id/verses", async (c) => {
  const id = c.req.param("id");
  const user = await getSessionUser(c.req.raw, c.env.DB);
  const diwan = await c.env.DB.prepare("SELECT * FROM diwans WHERE id = ?")
    .bind(id)
    .first<{ id: string; user_id: string; is_public: number }>();
  if (!diwan) return c.json({ error: "Diwan not found." }, 404);
  if (diwan.is_public === 0 && diwan.user_id !== user?.id) {
    return c.json({ error: "Forbidden." }, 403);
  }

  const rows = await c.env.DB.prepare(
    `SELECT v.* FROM diwan_items di
     JOIN verses v ON v.id = di.verse_id
     WHERE di.diwan_id = ?
     ORDER BY di.added_at DESC`
  )
    .bind(id)
    .all<VerseDbRow>();

  return c.json({ verses: (rows.results || []).map((r) => mapVerseRow(r)) });
});

diwanRoutes.post("/:id/items", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ error: "Sign in required." }, 401);
  const id = c.req.param("id");
  const body = await c.req.json<{ verseId?: string }>().catch(() => ({ verseId: undefined }));
  if (!body.verseId) return c.json({ error: "verseId required." }, 400);

  const diwan = await c.env.DB.prepare("SELECT id, user_id FROM diwans WHERE id = ?").bind(id).first<{ id: string; user_id: string }>();
  if (!diwan || diwan.user_id !== user.id) return c.json({ error: "Not found." }, 404);

  const verse = await c.env.DB.prepare(
    "SELECT id FROM verses WHERE id = ? AND (visibility != 'private' OR author_id = ?)"
  )
    .bind(body.verseId, user.id)
    .first<{ id: string }>();
  if (!verse) return c.json({ error: "Verse not found." }, 404);

  await c.env.DB.batch([
    c.env.DB.prepare("INSERT OR IGNORE INTO diwan_items (diwan_id, verse_id, sort_order, added_at) VALUES (?, ?, 0, ?)").bind(id, body.verseId, Date.now()),
    c.env.DB.prepare("UPDATE diwans SET updated_at = ? WHERE id = ?").bind(Date.now(), id),
  ]);
  return c.json({ ok: true });
});

diwanRoutes.delete("/:id", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ error: "Sign in required." }, 401);
  const id = c.req.param("id");
  const res = await c.env.DB.prepare("DELETE FROM diwans WHERE id = ? AND user_id = ?").bind(id, user.id).run();
  if (!res.meta.changes) return c.json({ error: "Not found." }, 404);
  return c.json({ ok: true });
});
