import { Hono } from "hono";
import { z } from "zod";
import {
  ANON_COOKIE,
  SESSION_COOKIE,
  buildCookie,
  checkRateLimit,
  createSession,
  getClientIp,
  getSessionUser,
  hashPassword,
  parseCookies,
  sha256Hex,
  verifyPassword,
} from "../utils";
import { getEntitlement } from "../entitlements";

const AVATAR_COLORS = ["#D4A853", "#C86D6D", "#7FA8B8", "#8AB89F", "#C598D6", "#E09A6A"];

const registerSchema = z.object({
  handle: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .regex(/^[a-zA-Z0-9_]+$/, "Handle may only use letters, numbers, and underscores."),
  displayName: z.string().trim().min(1).max(40),
  password: z.string().min(6).max(100),
  bio: z.string().trim().max(160).optional().default(""),
  referralCode: z.string().trim().max(32).optional(),
});

const recoverSchema = z.object({
  handle: z.string().trim().min(2).max(24),
  recoveryCode: z.string().trim().min(8).max(40),
  newPassword: z.string().min(6).max(100),
});

function generateRecoveryCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous 0/O/1/I
  const buf = new Uint8Array(12);
  crypto.getRandomValues(buf);
  const chars = Array.from(buf).map((b) => alphabet[b % alphabet.length]);
  return `VC-${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
}

function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const loginSchema = z.object({
  handle: z.string().trim().min(2).max(24),
  password: z.string().min(1).max(100),
});

const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(40),
  bio: z.string().trim().max(160).default(""),
});

export const authRoutes = new Hono<{ Bindings: Env }>();

authRoutes.get("/me", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ user: null });
  const entitlement = await getEntitlement(c.env.DB, user.id, user.handle);
  return c.json({ user: { ...user, entitlement } });
});

authRoutes.post("/register", async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env, `auth-reg:${ip}`, 12, 3_600_000);
  if (!rl.allowed) {
    return c.json({ error: "Too many sign-up attempts. Please try again later." }, 429);
  }

  const parsed = registerSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, 400);
  }

  const { handle, displayName, password, bio } = parsed.data;
  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE handle = ?")
    .bind(handle.toLowerCase())
    .first();
  if (existing) {
    return c.json({ error: "That pen name handle is already taken." }, 409);
  }

  const { hash, salt } = await hashPassword(password);
  const recoveryCode = generateRecoveryCode();
  const recoveryHash = await sha256Hex(normalizeRecoveryCode(recoveryCode));
  const id = crypto.randomUUID();
  const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  const now = Date.now();

  try {
    await c.env.DB.prepare(
      `INSERT INTO users (id, handle, display_name, password_hash, password_salt, bio, avatar_color, recovery_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, handle.toLowerCase(), displayName, hash, salt, bio, avatarColor, recoveryHash, now)
      .run();
  } catch {
    await c.env.DB.prepare(
      `INSERT INTO users (id, handle, display_name, password_hash, password_salt, bio, avatar_color, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(id, handle.toLowerCase(), displayName, hash, salt, bio, avatarColor, now)
      .run();
  }

  const session = await createSession(c.env.DB, id);
  c.header("Set-Cookie", buildCookie(SESSION_COOKIE, session.rawToken, 60 * 60 * 24 * 30, true));
  const entitlement = await getEntitlement(c.env.DB, id, handle.toLowerCase(), parsed.data.referralCode);

  return c.json(
    {
      user: { id, handle: handle.toLowerCase(), displayName, bio, avatarColor, createdAt: now, entitlement },
      recoveryCode,
    },
    201
  );
});

authRoutes.post("/login", async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env, `auth-login:${ip}`, 20, 900_000);
  if (!rl.allowed) {
    return c.json({ error: "Too many login attempts. Please wait a few minutes." }, 429);
  }

  const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "Handle and password are required." }, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT id, handle, display_name, password_hash, password_salt, bio, avatar_color, created_at
     FROM users WHERE handle = ?`
  )
    .bind(parsed.data.handle.toLowerCase())
    .first<{
      id: string;
      handle: string;
      display_name: string;
      password_hash: string;
      password_salt: string;
      bio: string;
      avatar_color: string;
      created_at: number;
    }>();

  if (!row || !(await verifyPassword(parsed.data.password, row.password_hash, row.password_salt))) {
    return c.json({ error: "Incorrect handle or passcode." }, 401);
  }

  const session = await createSession(c.env.DB, row.id);
  c.header("Set-Cookie", buildCookie(SESSION_COOKIE, session.rawToken, 60 * 60 * 24 * 30, true));
  const entitlement = await getEntitlement(c.env.DB, row.id, row.handle);

  return c.json({
    user: {
      id: row.id,
      handle: row.handle,
      displayName: row.display_name,
      bio: row.bio,
      avatarColor: row.avatar_color,
      createdAt: row.created_at,
      entitlement,
    },
  });
});

authRoutes.patch("/me", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ error: "Sign in required." }, 401);

  const parsed = profileUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid profile update." }, 400);
  }

  await c.env.DB.prepare("UPDATE users SET display_name = ?, bio = ? WHERE id = ?")
    .bind(parsed.data.displayName, parsed.data.bio, user.id)
    .run();

  return c.json({
    user: { ...user, displayName: parsed.data.displayName, bio: parsed.data.bio },
  });
});

authRoutes.post("/recover", async (c) => {
  const ip = getClientIp(c.req.raw);
  const rl = await checkRateLimit(c.env, `auth-rec:${ip}`, 10, 900_000);
  if (!rl.allowed) {
    return c.json({ error: "Too many recovery attempts. Please wait a few minutes." }, 429);
  }

  const parsed = recoverSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "Invalid recovery input." }, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT id, handle, display_name, bio, avatar_color, recovery_hash, created_at
     FROM users WHERE handle = ?`
  )
    .bind(parsed.data.handle.toLowerCase())
    .first<{
      id: string;
      handle: string;
      display_name: string;
      bio: string;
      avatar_color: string;
      recovery_hash: string | null;
      created_at: number;
    }>();

  if (!row || !row.recovery_hash) {
    return c.json({ error: "Invalid handle or recovery code." }, 401);
  }

  const incomingHash = await sha256Hex(normalizeRecoveryCode(parsed.data.recoveryCode));
  const a = new TextEncoder().encode(incomingHash);
  const b = new TextEncoder().encode(row.recovery_hash);
  if (a.byteLength !== b.byteLength || !crypto.subtle.timingSafeEqual(a, b)) {
    return c.json({ error: "Invalid handle or recovery code." }, 401);
  }

  // Reset passcode + rotate recovery code + invalidate old sessions for safety
  const { hash, salt } = await hashPassword(parsed.data.newPassword);
  const nextRecoveryCode = generateRecoveryCode();
  const nextRecoveryHash = await sha256Hex(normalizeRecoveryCode(nextRecoveryCode));

  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET password_hash = ?, password_salt = ?, recovery_hash = ? WHERE id = ?").bind(
      hash,
      salt,
      nextRecoveryHash,
      row.id
    ),
    c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(row.id),
  ]);

  const session = await createSession(c.env.DB, row.id);
  c.header("Set-Cookie", buildCookie(SESSION_COOKIE, session.rawToken, 60 * 60 * 24 * 30, true));
  const entitlement = await getEntitlement(c.env.DB, row.id, row.handle);

  return c.json({
    user: {
      id: row.id,
      handle: row.handle,
      displayName: row.display_name,
      bio: row.bio,
      avatarColor: row.avatar_color,
      createdAt: row.created_at,
      entitlement,
    },
    recoveryCode: nextRecoveryCode,
  });
});

authRoutes.post("/logout", async (c) => {
  const cookies = parseCookies(c.req.raw.headers.get("cookie"));
  const rawToken = cookies[SESSION_COOKIE];
  if (rawToken) {
    const tokenHash = await sha256Hex(rawToken);
    await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  c.header("Set-Cookie", buildCookie(SESSION_COOKIE, "", 0, true));
  return c.json({ ok: true });
});

export function getOrCreateAnonId(request: Request): { actorId: string; setCookieHeader?: string } {
  const cookies = parseCookies(request.headers.get("cookie"));
  const existing = cookies[ANON_COOKIE];
  if (existing && /^[a-f0-9-]{16,64}$/.test(existing)) {
    return { actorId: `anon:${existing}` };
  }
  const fresh = crypto.randomUUID();
  return {
    actorId: `anon:${fresh}`,
    setCookieHeader: buildCookie(ANON_COOKIE, fresh, 60 * 60 * 24 * 365, true),
  };
}
