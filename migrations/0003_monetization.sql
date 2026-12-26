-- VerseCraft 2.0 Monetization & Entitlements Schema (India-first Razorpay)

CREATE TABLE IF NOT EXISTS entitlements (
  user_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL DEFAULT 'free',          -- 'free' | 'starter' | 'pro'
  expires_at INTEGER,                         -- NULL for lifetime starter/free, epoch ms for annual pro
  ai_credits INTEGER NOT NULL DEFAULT 0,      -- never-expiring bonus credits
  custom_signature TEXT NOT NULL DEFAULT '',  -- creator's custom @handle watermark
  brand_kits_json TEXT NOT NULL DEFAULT '[]', -- saved Brand Kits JSON array
  referral_code TEXT UNIQUE,                  -- short referral code for credit bonuses
  referred_by TEXT,                           -- referring user_id
  referral_rewarded INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_entitlements_tier ON entitlements(tier, expires_at);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,                        -- Razorpay order_id (order_xxx)
  user_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,                      -- 'starter' | 'pro' | 'credits_49'
  amount_paise INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created',     -- 'created' | 'paid' | 'failed'
  razorpay_payment_id TEXT,
  referral_code TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS billing_events (
  event_id TEXT PRIMARY KEY,                  -- idempotency key (payment_id or webhook event id)
  order_id TEXT,
  event_type TEXT NOT NULL,
  processed_at INTEGER NOT NULL
);
