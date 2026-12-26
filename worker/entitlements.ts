import type { BrandKit, EntitlementSummary, PlanId, PlanTier } from "@shared/types";
import { logError, safeJsonParse } from "./utils";

const YEAR_MS = 1000 * 60 * 60 * 24 * 365;

export function emptyEntitlement(referralCode = ""): EntitlementSummary {
  return {
    tier: "free",
    expiresAt: null,
    aiCredits: 0,
    customSignature: "",
    brandKits: [],
    referralCode,
    hasWatermarkUnlock: false,
    hasProBadge: false,
    isActivePro: false,
  };
}

interface EntRow {
  user_id: string;
  tier: string;
  expires_at: number | null;
  ai_credits: number;
  custom_signature: string;
  brand_kits_json: string;
  referral_code: string | null;
  referred_by: string | null;
  referral_rewarded: number;
}

export function resolveEffectiveTier(tier: string, expiresAt: number | null): PlanTier {
  if (tier === "pro") {
    if (!expiresAt || expiresAt > Date.now()) return "pro";
    return "free";
  }
  if (tier === "starter") return "starter";
  return "free";
}

function rowToSummary(row: EntRow): EntitlementSummary {
  const effective = resolveEffectiveTier(row.tier, row.expires_at);
  const isActivePro = effective === "pro";
  const hasWatermarkUnlock = effective === "starter" || effective === "pro";
  return {
    tier: effective,
    expiresAt: row.expires_at,
    aiCredits: Math.max(0, row.ai_credits || 0),
    customSignature: row.custom_signature || "",
    brandKits: safeJsonParse<BrandKit[]>(row.brand_kits_json, []),
    referralCode: row.referral_code || "",
    hasWatermarkUnlock,
    hasProBadge: isActivePro,
    isActivePro,
  };
}

export async function generateReferralCode(handle: string): Promise<string> {
  const clean = handle.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "poet";
  const rand = new Uint8Array(2);
  crypto.getRandomValues(rand);
  const suffix = Array.from(rand).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${clean}-${suffix}`;
}

/**
 * Fetches or initializes a user's entitlement row.
 * Gracefully degrades to free tier if billing tables haven't been migrated yet.
 */
export async function getEntitlement(
  db: D1Database,
  userId: string,
  handle = "poet",
  referredByCode?: string
): Promise<EntitlementSummary> {
  try {
    let row = await db
      .prepare("SELECT * FROM entitlements WHERE user_id = ?")
      .bind(userId)
      .first<EntRow>();

    if (!row) {
      const refCode = await generateReferralCode(handle);
      let referredBy: string | null = null;
      if (referredByCode) {
        const referrer = await db
          .prepare("SELECT user_id FROM entitlements WHERE referral_code = ?")
          .bind(referredByCode.trim().toLowerCase())
          .first<{ user_id: string }>();
        if (referrer && referrer.user_id !== userId) {
          referredBy = referrer.user_id;
        }
      }
      await db
        .prepare(
          `INSERT OR IGNORE INTO entitlements (user_id, tier, expires_at, ai_credits, custom_signature, brand_kits_json, referral_code, referred_by, referral_rewarded, updated_at)
           VALUES (?, 'free', NULL, 0, '', '[]', ?, ?, 0, ?)`
        )
        .bind(userId, refCode, referredBy, Date.now())
        .run();

      row = await db
        .prepare("SELECT * FROM entitlements WHERE user_id = ?")
        .bind(userId)
        .first<EntRow>();
    }

    return row ? rowToSummary(row) : emptyEntitlement();
  } catch (err) {
    logError("entitlement_lookup_fallback", err);
    return emptyEntitlement();
  }
}

/** Atomically deduct 1 AI credit when user exceeds hourly free quota */
export async function consumeAiCredit(db: D1Database, userId: string): Promise<{ ok: boolean; remaining: number }> {
  try {
    const res = await db
      .prepare("UPDATE entitlements SET ai_credits = ai_credits - 1, updated_at = ? WHERE user_id = ? AND ai_credits > 0")
      .bind(Date.now(), userId)
      .run();
    if (!res.meta.changes) return { ok: false, remaining: 0 };
    const row = await db
      .prepare("SELECT ai_credits FROM entitlements WHERE user_id = ?")
      .bind(userId)
      .first<{ ai_credits: number }>();
    return { ok: true, remaining: Math.max(0, row?.ai_credits ?? 0) };
  } catch {
    return { ok: false, remaining: 0 };
  }
}

/**
 * Idempotently fulfills a verified Razorpay order (called from /verify or /webhook).
 * Safe to invoke multiple times for the same order/payment — never double-grants!
 */
export async function fulfillOrder(
  db: D1Database,
  orderId: string,
  paymentId: string,
  eventType: string
): Promise<{ fulfilled: boolean; alreadyProcessed: boolean; userId: string | null; planId: PlanId | null }> {
  const order = await db
    .prepare("SELECT id, user_id, plan_id, amount_paise, status, referral_code FROM orders WHERE id = ?")
    .bind(orderId)
    .first<{
      id: string;
      user_id: string;
      plan_id: PlanId;
      amount_paise: number;
      status: string;
      referral_code: string | null;
    }>();

  if (!order) {
    return { fulfilled: false, alreadyProcessed: false, userId: null, planId: null };
  }

  // Record idempotency event atomically
  const ev = await db
    .prepare("INSERT OR IGNORE INTO billing_events (event_id, order_id, event_type, processed_at) VALUES (?, ?, ?, ?)")
    .bind(`${orderId}:${paymentId}`, orderId, eventType, Date.now())
    .run();

  if (order.status === "paid" || !ev.meta.changes) {
    return { fulfilled: true, alreadyProcessed: true, userId: order.user_id, planId: order.plan_id };
  }

  // Ensure entitlement row exists before updating
  const userRow = await db.prepare("SELECT handle FROM users WHERE id = ?").bind(order.user_id).first<{ handle: string }>();
  await getEntitlement(db, order.user_id, userRow?.handle || "poet", order.referral_code || undefined);

  const ent = await db
    .prepare("SELECT tier, expires_at, referred_by, referral_rewarded FROM entitlements WHERE user_id = ?")
    .bind(order.user_id)
    .first<{ tier: string; expires_at: number | null; referred_by: string | null; referral_rewarded: number }>();

  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    db
      .prepare("UPDATE orders SET status = 'paid', razorpay_payment_id = ?, paid_at = ? WHERE id = ?")
      .bind(paymentId, now, orderId),
  ];

  if (order.plan_id === "starter") {
    const nextTier = resolveEffectiveTier(ent?.tier || "free", ent?.expires_at ?? null) === "pro" ? "pro" : "starter";
    stmts.push(
      db
        .prepare("UPDATE entitlements SET tier = ?, updated_at = ? WHERE user_id = ?")
        .bind(nextTier, now, order.user_id)
    );
  } else if (order.plan_id === "pro") {
    const base = ent?.tier === "pro" && ent.expires_at && ent.expires_at > now ? ent.expires_at : now;
    stmts.push(
      db
        .prepare("UPDATE entitlements SET tier = 'pro', expires_at = ?, updated_at = ? WHERE user_id = ?")
        .bind(base + YEAR_MS, now, order.user_id)
    );
  } else if (order.plan_id === "credits_49") {
    stmts.push(
      db
        .prepare("UPDATE entitlements SET ai_credits = ai_credits + 40, updated_at = ? WHERE user_id = ?")
        .bind(now, order.user_id)
    );
  }

  // First-time referral bonus: +30 AI credits to BOTH buyer and referrer!
  if (ent?.referred_by && ent.referral_rewarded === 0) {
    stmts.push(
      db
        .prepare("UPDATE entitlements SET ai_credits = ai_credits + 30, referral_rewarded = 1, updated_at = ? WHERE user_id = ?")
        .bind(now, order.user_id),
      db
        .prepare("UPDATE entitlements SET ai_credits = ai_credits + 30, updated_at = ? WHERE user_id = ?")
        .bind(now, ent.referred_by)
    );
  }

  await db.batch(stmts);
  return { fulfilled: true, alreadyProcessed: false, userId: order.user_id, planId: order.plan_id };
}

/** HMAC-SHA256 hex digest using Web Crypto API */
export async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Constant-time string comparison for webhook & Razorpay payment signatures */
export function safeEqualHex(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a.toLowerCase());
  const bb = enc.encode(b.toLowerCase());
  if (ba.byteLength !== bb.byteLength) return false;
  return crypto.subtle.timingSafeEqual(ba, bb);
}
