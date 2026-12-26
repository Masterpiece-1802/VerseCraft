// Type declarations for encrypted Cloudflare Worker secrets (values stored in Cloudflare Secrets, never committed).
declare global {
  interface Env {
    RAZORPAY_KEY_ID?: string;
    RAZORPAY_KEY_SECRET?: string;
    RAZORPAY_WEBHOOK_SECRET?: string;
    ADMIN_TOKEN?: string;
  }
}

export {};
