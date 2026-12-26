import { Hono } from "hono";
import { z } from "zod";
import { PLANS } from "@shared/catalog";
import type { BrandKit, PlanId } from "@shared/types";
import { getSessionUser, logError, logInfo } from "../utils";
import {
  fulfillOrder,
  getEntitlement,
  hmacSha256Hex,
  safeEqualHex,
} from "../entitlements";

const orderSchema = z.object({
  planId: z.enum(["starter", "pro", "credits_49"]),
  referralCode: z.string().trim().max(32).optional(),
});

const verifySchema = z.object({
  razorpay_order_id: z.string().min(4).max(80),
  razorpay_payment_id: z.string().min(4).max(80),
  razorpay_signature: z.string().min(16).max(200),
});

const brandKitSchema = z.object({
  customSignature: z.string().trim().max(36).optional().default(""),
  brandKits: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        name: z.string().trim().min(1).max(40),
        authorName: z.string().trim().max(50),
        customSignature: z.string().trim().max(36),
        fontId: z.string().min(1).max(40),
        textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        template: z.enum(["minimal", "editorial", "glass", "manuscript", "polaroid", "bilingual", "typewriter"]),
        backdrop: z.union([
          z.object({ type: z.literal("preset"), presetId: z.string().max(40) }),
          z.object({ type: z.literal("media"), key: z.string().max(60), url: z.string().max(200), prompt: z.string().max(300).optional() }),
        ]),
      })
    )
    .max(20),
});

function basicAuthHeader(keyId: string, keySecret: string): string {
  return `Basic ${btoa(`${keyId}:${keySecret}`)}`;
}

export const billingRoutes = new Hono<{ Bindings: Env }>();

/** Public plans catalog + current user's live entitlement */
billingRoutes.get("/plans", async (c) => {
  const keyId = c.env.RAZORPAY_KEY_ID || "";
  const user = await getSessionUser(c.req.raw, c.env.DB);
  const entitlement = user ? await getEntitlement(c.env.DB, user.id, user.handle) : null;

  return c.json({
    plans: PLANS,
    keyConfigured: Boolean(keyId && c.env.RAZORPAY_KEY_SECRET),
    isTestMode: keyId.startsWith("rzp_test_"),
    entitlement,
  });
});

/** Create a server-signed Razorpay Order (INR, paise) */
billingRoutes.post("/order", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) {
    return c.json({ error: "Please claim or sign in to your pen name first so we can link your purchase." }, 401);
  }

  const keyId = c.env.RAZORPAY_KEY_ID;
  const keySecret = c.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return c.json({ error: "Razorpay keys are not configured yet on the Worker." }, 503);
  }

  const parsed = orderSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid plan selected." }, 400);

  const plan = PLANS.find((p) => p.id === (parsed.data.planId as PlanId));
  if (!plan) return c.json({ error: "Unknown plan." }, 400);

  // Ensure user entitlement row exists & bind optional referral code
  await getEntitlement(c.env.DB, user.id, user.handle, parsed.data.referralCode);

  const receipt = `vc_${user.id.slice(0, 8)}_${Date.now().toString(36)}`;
  const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(keyId, keySecret),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: plan.amountPaise,
      currency: "INR",
      receipt,
      notes: {
        userId: user.id,
        handle: user.handle,
        planId: plan.id,
      },
    }),
  });

  if (!rzpRes.ok) {
    const errBody = await rzpRes.text().catch(() => "");
    logError("razorpay_order_failed", errBody, { status: rzpRes.status, planId: plan.id });
    if (rzpRes.status === 401) {
      return c.json(
        {
          error:
            "Razorpay authentication failed (HTTP 401). Please verify your RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in Cloudflare Worker Secrets.",
        },
        502
      );
    }
    return c.json({ error: "Could not start Razorpay checkout. Please retry." }, 502);
  }

  const order = (await rzpRes.json()) as { id: string; amount: number; currency: string };

  await c.env.DB.prepare(
    `INSERT INTO orders (id, user_id, plan_id, amount_paise, currency, status, referral_code, created_at)
     VALUES (?, ?, ?, ?, ?, 'created', ?, ?)`
  )
    .bind(order.id, user.id, plan.id, order.amount, order.currency, parsed.data.referralCode || null, Date.now())
    .run();

  logInfo("razorpay_order_created", { orderId: order.id, planId: plan.id, userId: user.id });

  return c.json({
    orderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    keyId,
    isTestMode: keyId.startsWith("rzp_test_"),
    plan,
  });
});

/** Verify Razorpay checkout HMAC-SHA256 signature + double-check payment state via Razorpay API */
billingRoutes.post("/verify", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ error: "Sign in required." }, 401);

  const keyId = c.env.RAZORPAY_KEY_ID;
  const keySecret = c.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return c.json({ error: "Razorpay keys not configured." }, 503);

  const parsed = verifySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Incomplete payment proof." }, 400);

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;

  // Step 1: Constant-time HMAC-SHA256 verification of order_id|payment_id
  const expected = await hmacSha256Hex(keySecret, `${razorpay_order_id}|${razorpay_payment_id}`);
  if (!safeEqualHex(expected, razorpay_signature)) {
    logError("razorpay_signature_mismatch", "invalid signature", { orderId: razorpay_order_id });
    return c.json({ error: "Payment signature verification failed." }, 400);
  }

  // Step 2: Confirm order belongs to current user
  const orderRow = await c.env.DB.prepare("SELECT user_id, amount_paise FROM orders WHERE id = ?")
    .bind(razorpay_order_id)
    .first<{ user_id: string; amount_paise: number }>();
  if (!orderRow || orderRow.user_id !== user.id) {
    return c.json({ error: "Order not found for this account." }, 404);
  }

  // Step 3: Double-check payment directly with Razorpay server-to-server
  const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpay_payment_id)}`, {
    headers: { Authorization: basicAuthHeader(keyId, keySecret) },
  });
  if (!payRes.ok) {
    return c.json({ error: "Could not confirm payment with Razorpay." }, 502);
  }
  const payment = (await payRes.json()) as { status: string; amount: number; order_id: string };
  if (
    payment.order_id !== razorpay_order_id ||
    payment.amount !== orderRow.amount_paise ||
    !["captured", "authorized"].includes(payment.status)
  ) {
    return c.json({ error: `Payment status invalid (${payment.status}).` }, 400);
  }

  // Step 4: Idempotently grant entitlement in D1
  const res = await fulfillOrder(c.env.DB, razorpay_order_id, razorpay_payment_id, "checkout.verify");
  const entitlement = await getEntitlement(c.env.DB, user.id, user.handle);

  logInfo("razorpay_payment_verified", {
    orderId: razorpay_order_id,
    planId: res.planId,
    alreadyProcessed: res.alreadyProcessed,
  });

  return c.json({ ok: true, planId: res.planId, entitlement });
});

/**
 * Backup Razorpay Webhook endpoint (payment.captured / order.paid).
 * Guarantees buyers always unlock automatically even if they close the browser tab mid-payment.
 */
billingRoutes.post("/webhook", async (c) => {
  const whSecret = c.env.RAZORPAY_WEBHOOK_SECRET;
  if (!whSecret) return c.json({ error: "Webhook secret not configured." }, 503);

  const signature = c.req.header("x-razorpay-signature") || "";
  const rawBody = await c.req.text();
  const expected = await hmacSha256Hex(whSecret, rawBody);
  if (!signature || !safeEqualHex(expected, signature)) {
    return c.json({ error: "Invalid webhook signature." }, 401);
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string; status?: string } };
      order?: { entity?: { id?: string } };
    };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return c.json({ error: "Invalid JSON payload." }, 400);
  }

  if (payload.event === "payment.captured" || payload.event === "order.paid") {
    const paymentId = payload.payload?.payment?.entity?.id || "wh_payment";
    const orderId = payload.payload?.payment?.entity?.order_id || payload.payload?.order?.entity?.id;
    if (orderId) {
      await fulfillOrder(c.env.DB, orderId, paymentId, payload.event);
      logInfo("razorpay_webhook_processed", { event: payload.event, orderId });
    }
  }

  return c.json({ ok: true });
});

/** Save creator's custom @handle signature and Brand Kits in D1 */
billingRoutes.put("/brand-kits", async (c) => {
  const user = await getSessionUser(c.req.raw, c.env.DB);
  if (!user) return c.json({ error: "Sign in required." }, 401);

  const ent = await getEntitlement(c.env.DB, user.id, user.handle);
  if (!ent.hasWatermarkUnlock) {
    return c.json({ error: "Upgrade to Signature Pass or Atelier Pro to save Brand Kits." }, 403);
  }

  const parsed = brandKitSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid Brand Kit data." }, 400);

  const limit = ent.isActivePro ? 20 : 3;
  const trimmedKits: BrandKit[] = parsed.data.brandKits.slice(0, limit);

  await c.env.DB.prepare(
    "UPDATE entitlements SET custom_signature = ?, brand_kits_json = ?, updated_at = ? WHERE user_id = ?"
  )
    .bind(parsed.data.customSignature, JSON.stringify(trimmedKits), Date.now(), user.id)
    .run();

  const updated = await getEntitlement(c.env.DB, user.id, user.handle);
  return c.json({ entitlement: updated });
});
