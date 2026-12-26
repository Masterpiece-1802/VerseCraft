import { DurableObject } from "cloudflare:workers";
import type { MehfilMessage, MehfilServerEvent, PlanTier, ThemeId } from "@shared/types";
import { logError } from "./utils";

interface SocketIdentity {
  room: string;
  verifiedHandle: string | null;
  verifiedName: string | null;
  verifiedAvatar: string | null;
  verifiedTier: PlanTier;
  lastPostAt: number;
}

const ALLOWED_REACTIONS = new Set(["wahwah", "irshad", "kyabaat", "heart", "subhan"]);
const MAX_ROOM_MESSAGES = 60;

const SEED_MEHFIL_MESSAGES: Record<string, Array<{ authorName: string; title: string; content: string; theme: ThemeId; fontId: string; accentColor: string; backdropPresetId: string }>> = {
  "grand-mehfil": [
    {
      authorName: "Atelier Host",
      title: "Welcome to the Mehfil",
      content: "Pull up a cushion beneath the lantern.\nDrop a couplet, listen closely, and applaud generously.",
      theme: "nocturne",
      fontId: "CormorantGaramond",
      accentColor: "#D4A853",
      backdropPresetId: "obsidian-gold",
    },
    {
      authorName: "Sana Mirza",
      title: "Chandni",
      content: "Raat ke aanchal mein chhupi har baat keh dena,\nKabhi khamoshiyan bhi shayari ban jaati hain.",
      theme: "sufi",
      fontId: "GreatVibes",
      accentColor: "#E6B86A",
      backdropPresetId: "mughal-dusk",
    },
  ],
  "midnight-ghazal": [
    {
      authorName: "Atelier Host",
      title: "Midnight Ash'ar",
      content: "For the verses written after everyone else has switched off their lamps.",
      theme: "sufi",
      fontId: "Cinzel",
      accentColor: "#E6B86A",
      backdropPresetId: "emerald-dargah",
    },
  ],
  "hindi-urdu": [
    {
      authorName: "Atelier Host",
      title: "अल्फ़ाज़ की महफ़िल",
      content: "ख़ामोशी भी यहाँ गुफ़्तगू करती है,\nदिल से निकला हर शेर क़ुबूल है।",
      theme: "ishq",
      fontId: "NotoSerifDevanagari",
      accentColor: "#E39B9B",
      backdropPresetId: "crimson-velvet",
    },
  ],
  "modern-verse": [
    {
      authorName: "Atelier Host",
      title: "Open Page",
      content: "One quiet image, three honest lines.\nLeave something behind that lingers past midnight.",
      theme: "baarish",
      fontId: "InstrumentSerif",
      accentColor: "#A4C7B5",
      backdropPresetId: "jade-monsoon",
    },
  ],
};

/**
 * SQLite-backed Durable Object powering VerseCraft Live Mehfil poetry rooms.
 * Uses the WebSocket Hibernation API so idle rooms cost zero compute on the free plan.
 */
export class MehfilRoom extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY,
          room TEXT NOT NULL,
          author_name TEXT NOT NULL,
          author_handle TEXT,
          author_tier TEXT NOT NULL DEFAULT 'free',
          avatar_color TEXT NOT NULL,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          theme TEXT NOT NULL,
          font_id TEXT NOT NULL,
          accent_color TEXT NOT NULL,
          backdrop_preset_id TEXT NOT NULL,
          reactions_json TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
      `);
      try {
        this.sql.exec("ALTER TABLE messages ADD COLUMN author_tier TEXT NOT NULL DEFAULT 'free';");
      } catch {
        // Column already exists on newer room SQLite databases
      }
    });
  }

  private getMessages(room: string): MehfilMessage[] {
    const rows = this.sql
      .exec<{
        id: string;
        room: string;
        author_name: string;
        author_handle: string | null;
        author_tier?: string | null;
        avatar_color: string;
        title: string;
        content: string;
        theme: string;
        font_id: string;
        accent_color: string;
        backdrop_preset_id: string;
        reactions_json: string;
        created_at: number;
      }>(
        `SELECT * FROM messages WHERE room = ? ORDER BY created_at DESC LIMIT ?`,
        room,
        MAX_ROOM_MESSAGES
      )
      .toArray();

    return rows.reverse().map((r) => ({
      id: r.id,
      room: r.room,
      authorName: r.author_name,
      authorHandle: r.author_handle,
      authorTier: (r.author_tier || "free") as PlanTier,
      avatarColor: r.avatar_color,
      title: r.title,
      content: r.content,
      theme: r.theme as ThemeId,
      fontId: r.font_id,
      accentColor: r.accent_color,
      backdropPresetId: r.backdrop_preset_id,
      reactions: JSON.parse(r.reactions_json || "{}") as Record<string, number>,
      createdAt: r.created_at,
    }));
  }

  private ensureSeeded(room: string): void {
    const countRow = this.sql
      .exec<{ c: number }>("SELECT COUNT(*) as c FROM messages WHERE room = ?", room)
      .one();
    if (countRow && countRow.c > 0) return;

    const seeds = SEED_MEHFIL_MESSAGES[room] ?? [];
    const baseTime = Date.now() - seeds.length * 60_000;
    seeds.forEach((s, i) => {
      this.sql.exec(
        `INSERT INTO messages (id, room, author_name, author_handle, avatar_color, title, content, theme, font_id, accent_color, backdrop_preset_id, reactions_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        crypto.randomUUID(),
        room,
        s.authorName,
        null,
        "#D4A853",
        s.title,
        s.content,
        s.theme,
        s.fontId,
        s.accentColor,
        s.backdropPresetId,
        JSON.stringify({ wahwah: i === 0 ? 5 : 8, irshad: 3 }),
        baseTime + i * 60_000
      );
    });
  }

  private broadcast(event: MehfilServerEvent): void {
    const payload = JSON.stringify(event);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(payload);
      } catch {
        // Socket may already be closing
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const room = url.searchParams.get("room") || "grand-mehfil";
    this.ensureSeeded(room);

    if (request.headers.get("upgrade")?.toLowerCase() === "websocket") {
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server, [room]);

      // Store Worker-verified identity in hibernation-safe WebSocket attachment (prevents spoofing!)
      const identity: SocketIdentity = {
        room,
        verifiedHandle: request.headers.get("x-vc-handle") || null,
        verifiedName: request.headers.get("x-vc-display") || null,
        verifiedAvatar: request.headers.get("x-vc-avatar") || null,
        verifiedTier: ((request.headers.get("x-vc-tier") || "free") as PlanTier),
        lastPostAt: 0,
      };
      server.serializeAttachment(identity);

      const initPayload: MehfilServerEvent = {
        type: "init",
        room,
        messages: this.getMessages(room),
        online: this.ctx.getWebSockets().length,
      };
      server.send(JSON.stringify(initPayload));
      this.broadcast({ type: "presence", online: this.ctx.getWebSockets().length });

      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname.endsWith("/messages") && request.method === "GET") {
      return Response.json({
        room,
        messages: this.getMessages(room),
        online: this.ctx.getWebSockets().length,
      });
    }

    return new Response("Not found", { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    try {
      const text = typeof raw === "string" ? raw : new TextDecoder().decode(raw);
      if (text.length > 4000) {
        ws.send(JSON.stringify({ type: "error", error: "Message too large." } satisfies MehfilServerEvent));
        return;
      }
      const data = JSON.parse(text) as Record<string, unknown>;
      const tags = this.ctx.getTags(ws);
      const room = tags[0] || "grand-mehfil";
      const attachment = (ws.deserializeAttachment() as SocketIdentity | null) ?? {
        room,
        verifiedHandle: null,
        verifiedName: null,
        verifiedAvatar: null,
        verifiedTier: "free" as PlanTier,
        lastPostAt: 0,
      };

      if (data.type === "verse") {
        // Anti-spam cooldown: 1 verse per 3 seconds per connection
        const now = Date.now();
        if (now - attachment.lastPostAt < 3000) {
          ws.send(JSON.stringify({ type: "error", error: "Please pause a moment before reciting again." } satisfies MehfilServerEvent));
          return;
        }
        attachment.lastPostAt = now;
        ws.serializeAttachment(attachment);

        const content = String(data.content || "").trim().slice(0, 800);
        if (!content) return;
        // Signed-in users always use verified server identity; guests never get handles or Pro badges!
        const authorName =
          attachment.verifiedName ||
          String(data.authorName || "Guest Poet").trim().slice(0, 40) ||
          "Guest Poet";
        const authorHandle = attachment.verifiedHandle;
        const authorTier: PlanTier = attachment.verifiedTier;
        const avatarColor =
          attachment.verifiedAvatar && /^#[0-9a-fA-F]{6}$/.test(attachment.verifiedAvatar)
            ? attachment.verifiedAvatar
            : /^#[0-9a-fA-F]{6}$/.test(String(data.avatarColor || ""))
            ? String(data.avatarColor)
            : "#D4A853";
        const title = String(data.title || "").trim().slice(0, 80);
        const theme = String(data.theme || "nocturne").slice(0, 20) as ThemeId;
        const fontId = String(data.fontId || "CormorantGaramond").slice(0, 40);
        const accentColor = /^#[0-9a-fA-F]{6}$/.test(String(data.accentColor || "")) ? String(data.accentColor) : "#D4A853";
        const backdropPresetId = String(data.backdropPresetId || "obsidian-gold").slice(0, 40);
        const id = crypto.randomUUID();
        const createdAt = now;
        const reactions: Record<string, number> = {};

        this.sql.exec(
          `INSERT INTO messages (id, room, author_name, author_handle, author_tier, avatar_color, title, content, theme, font_id, accent_color, backdrop_preset_id, reactions_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, room, authorName, authorHandle, authorTier, avatarColor, title, content, theme, fontId, accentColor, backdropPresetId, "{}", createdAt
        );

        // Trim older messages beyond cap
        this.sql.exec(
          `DELETE FROM messages WHERE room = ? AND id NOT IN (
             SELECT id FROM messages WHERE room = ? ORDER BY created_at DESC LIMIT ?
           )`,
          room, room, MAX_ROOM_MESSAGES
        );

        const message: MehfilMessage = {
          id,
          room,
          authorName,
          authorHandle,
          authorTier,
          avatarColor,
          title,
          content,
          theme,
          fontId,
          accentColor,
          backdropPresetId,
          reactions,
          createdAt,
        };
        this.broadcast({ type: "verse", message });
      } else if (data.type === "reaction") {
        const messageId = String(data.messageId || "");
        const reaction = String(data.reaction || "");
        if (!messageId || !ALLOWED_REACTIONS.has(reaction)) return;
        const row = this.sql
          .exec<{ reactions_json: string }>("SELECT reactions_json FROM messages WHERE id = ?", messageId)
          .toArray()[0];
        if (!row) return;
        const reactions = JSON.parse(row.reactions_json || "{}") as Record<string, number>;
        const nextCount = (reactions[reaction] || 0) + 1;
        reactions[reaction] = nextCount;
        this.sql.exec(
          "UPDATE messages SET reactions_json = ? WHERE id = ?",
          JSON.stringify(reactions),
          messageId
        );
        this.broadcast({ type: "reaction", messageId, reaction, count: nextCount });
      }
    } catch (err) {
      logError("mehfil ws message failed", err);
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    try {
      ws.close();
    } catch {
      // Ignore already closed sockets
    }
    this.broadcast({ type: "presence", online: Math.max(0, this.ctx.getWebSockets().length) });
  }

  async webSocketError(ws: WebSocket, error: unknown): Promise<void> {
    logError("mehfil ws error", error);
    try {
      ws.close();
    } catch {
      // Ignore
    }
  }
}

/**
 * SQLite-backed sliding-window RateLimiter Durable Object.
 * Protects free-tier Workers AI neurons from abuse with atomic per-key checks.
 */
export class RateLimiter extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.ctx.blockConcurrencyWhile(async () => {
      this.sql.exec("CREATE TABLE IF NOT EXISTS hits (ts INTEGER NOT NULL);");
    });
  }

  async fetch(request: Request): Promise<Response> {
    const body = await request.json<{ limit?: number; windowMs?: number }>();
    const limit = Math.max(1, Math.min(500, body.limit ?? 30));
    const windowMs = Math.max(10_000, Math.min(86_400_000, body.windowMs ?? 3_600_000));
    const now = Date.now();
    const cutoff = now - windowMs;

    this.sql.exec("DELETE FROM hits WHERE ts < ?", cutoff);
    const countRow = this.sql.exec<{ c: number }>("SELECT COUNT(*) as c FROM hits").one();
    const current = countRow?.c ?? 0;

    if (current >= limit) {
      const oldest = this.sql.exec<{ ts: number }>("SELECT MIN(ts) as ts FROM hits").one();
      const resetAt = (oldest?.ts ?? now) + windowMs;
      return Response.json({ allowed: false, remaining: 0, resetAt });
    }

    this.sql.exec("INSERT INTO hits (ts) VALUES (?)", now);
    return Response.json({
      allowed: true,
      remaining: Math.max(0, limit - current - 1),
      resetAt: now + windowMs,
    });
  }
}
