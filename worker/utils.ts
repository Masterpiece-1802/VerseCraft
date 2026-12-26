import type { VerseDesign, VerseRecord } from "@shared/types";
import { defaultDesign } from "@shared/catalog";

export const SESSION_COOKIE = "vc_session";
export const ANON_COOKIE = "vc_anon";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export function logInfo(message: string, fields: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ level: "info", message, ...fields }));
}

export function logError(message: string, error: unknown, fields: Record<string, unknown> = {}): void {
  console.error(
    JSON.stringify({
      level: "error",
      message,
      error: error instanceof Error ? error.message : String(error),
      ...fields,
    })
  );
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function fromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(digest);
}

export function randomToken(byteLen = 32): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export function slugify(text: string, fallback = "verse"): string {
  const base = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 42);
  const suffix = randomToken(3);
  return `${base || fallback}-${suffix}`;
}

export async function hashPassword(password: string, existingSaltHex?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSaltHex ? fromHex(existingSaltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes,
      iterations: 100_000,
    },
    keyMaterial,
    256
  );
  return { hash: toHex(bits), salt: toHex(saltBytes) };
}

export async function verifyPassword(password: string, expectedHashHex: string, saltHex: string): Promise<boolean> {
  const { hash } = await hashPassword(password, saltHex);
  const a = new TextEncoder().encode(hash);
  const b = new TextEncoder().encode(expectedHashHex);
  if (a.byteLength !== b.byteLength) return false;
  return crypto.subtle.timingSafeEqual(a, b);
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function buildCookie(name: string, value: string, maxAgeSeconds: number, httpOnly = true): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "SameSite=Lax",
    "Secure",
  ];
  if (httpOnly) parts.push("HttpOnly");
  return parts.join("; ");
}

export async function createSession(db: D1Database, userId: string): Promise<{ rawToken: string; expiresAt: number }> {
  const rawToken = randomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, userId, expiresAt, now)
    .run();
  return { rawToken, expiresAt };
}

export interface AuthUser {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  createdAt: number;
}

export async function getSessionUser(request: Request, db: D1Database): Promise<AuthUser | null> {
  const cookies = parseCookies(request.headers.get("cookie"));
  const rawToken = cookies[SESSION_COOKIE];
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = await sha256Hex(rawToken);
  const row = await db
    .prepare(
      `SELECT u.id, u.handle, u.display_name, u.bio, u.avatar_color, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .bind(tokenHash)
    .first<{
      id: string;
      handle: string;
      display_name: string;
      bio: string;
      avatar_color: string;
      created_at: number;
      expires_at: number;
    }>();

  if (!row || row.expires_at < Date.now()) {
    if (row) {
      await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    }
    return null;
  }

  return {
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    bio: row.bio,
    avatarColor: row.avatar_color,
    createdAt: row.created_at,
  };
}

export function getClientIp(request: Request): string {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface VerseDbRow {
  id: string;
  slug: string;
  author_id: string | null;
  author_name: string;
  author_handle: string | null;
  title: string;
  content: string;
  translation: string;
  language: string;
  script: string;
  theme: string;
  form: string;
  tags_json: string;
  design_json: string;
  has_thumbnail: number;
  visibility: string;
  likes_count: number;
  bookmarks_count: number;
  views_count: number;
  remixes_count: number;
  is_featured: number;
  created_at: number;
  updated_at: number;
}

export function mapVerseRow(row: VerseDbRow, extras: { liked?: boolean; bookmarked?: boolean; similarityScore?: number } = {}): VerseRecord {
  const theme = (row.theme || "nocturne") as VerseRecord["theme"];
  const fallbackDesign = defaultDesign(theme);
  const parsedDesign = safeJsonParse<Partial<VerseDesign>>(row.design_json, {});
  return {
    id: row.id,
    slug: row.slug,
    authorId: row.author_id,
    authorName: row.author_name,
    authorHandle: row.author_handle,
    title: row.title,
    content: row.content,
    translation: row.translation,
    language: row.language as VerseRecord["language"],
    script: row.script as VerseRecord["script"],
    theme,
    form: row.form as VerseRecord["form"],
    tags: safeJsonParse<string[]>(row.tags_json, []),
    design: { ...fallbackDesign, ...parsedDesign },
    hasThumbnail: row.has_thumbnail === 1,
    visibility: (row.visibility as VerseRecord["visibility"]) || "public",
    likesCount: row.likes_count,
    bookmarksCount: row.bookmarks_count,
    viewsCount: row.views_count,
    remixesCount: row.remixes_count,
    isFeatured: row.is_featured === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...extras,
  };
}

export async function checkRateLimit(
  env: Env,
  bucketKey: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const id = env.RATE_LIMITER.idFromName(bucketKey);
  const stub = env.RATE_LIMITER.get(id);
  const res = await stub.fetch("https://rate-limiter/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ limit, windowMs }),
  });
  return res.json<{ allowed: boolean; remaining: number; resetAt: number }>();
}
