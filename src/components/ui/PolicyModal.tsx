import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, ShieldCheck, X } from "lucide-react";

export type PolicySlug = "terms" | "privacy" | "refunds" | "contact";

interface PolicyContent {
  slug: PolicySlug;
  title: string;
  updated: string;
  sections: Array<{ heading: string; body: string }>;
}

export const POLICIES: Record<PolicySlug, PolicyContent> = {
  terms: {
    slug: "terms",
    title: "Terms & Conditions",
    updated: "December 26, 2026",
    sections: [
      {
        heading: "1. Acceptance of Terms",
        body: "By accessing or using VerseCraft (https://versecraft.pages.dev), operated by Rupraj (https://rupraj.co.in), you agree to these Terms & Conditions. VerseCraft is provided for creating, illustrating, reciting, and sharing original shayari, poetry, and creative writing.",
      },
      {
        heading: "2. Ownership of Your Poetry",
        body: "You retain 100% copyright and ownership of all original poems, shayari, drafts, and artwork you create or upload. By choosing Public visibility on Discover or posting in a Live Mehfil room, you grant VerseCraft a non-exclusive license to display and semantically index your work within the platform.",
      },
      {
        heading: "3. Creator Passes & Digital Goods",
        body: "Paid passes (Signature Pass ₹149 one-time, Atelier Pro ₹299/year, AI Spark Pack ₹49 one-time) are digital software entitlements delivered instantaneously upon verified Razorpay payment. Prices are shown in INR and do not create hidden auto-debits.",
      },
      {
        heading: "4. Acceptable Use",
        body: "Do not publish hateful, abusive, infringing, or illegal content, attempt to bypass AI rate limits, or disrupt Live Mehfil rooms. VerseCraft may remove violating public verses and suspend abusive accounts.",
      },
      {
        heading: "5. AI Features & Availability",
        body: "AI Muse, Flux backdrops, and neural voice recitations run on Cloudflare Workers AI free/daily allocations. Generated text and imagery are provided as creative aids; please review outputs before publishing.",
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "Privacy Policy",
    updated: "December 26, 2026",
    sections: [
      {
        heading: "1. Data We Collect",
        body: "Guest usage stores drafts locally in your browser (localStorage). If you create an optional account, we store only your handle, display pen name, optional bio, and a salted PBKDF2 passcode hash in Cloudflare D1 — no email address or phone number is required.",
      },
      {
        heading: "2. Payments & Financial Data",
        body: "All payments are processed securely by Razorpay. VerseCraft never sees or stores your card numbers, UPI PINs, or bank credentials. We retain only your Razorpay Order ID, Payment ID, purchased plan, and timestamp for fulfillment and support.",
      },
      {
        heading: "3. Cookies & Sessions",
        body: "We use a single essential HttpOnly session cookie (vc_session) for authentication and an anonymous cookie (vc_anon) for applause likes. We do not sell personal data or run invasive third-party advertising trackers.",
      },
      {
        heading: "4. Edge Storage & Deletion",
        body: "Published verses, Diwans, and entitlements live in Cloudflare D1/KV. You may delete any of your published verses, Diwans, or local drafts at any time directly inside the Library view.",
      },
      {
        heading: "5. Updates & Contact",
        body: "Material updates to this policy will appear on this page with an updated effective date. For privacy requests, email ruprajtech@gmail.com or visit https://rupraj.co.in.",
      },
    ],
  },
  refunds: {
    slug: "refunds",
    title: "Cancellation & Refund Policy",
    updated: "December 26, 2026",
    sections: [
      {
        heading: "1. Instant Digital Delivery",
        body: "VerseCraft Signature Pass (₹149), Atelier Pro (₹299/year), and AI Spark Pack (₹49) unlock immediately upon successful Razorpay payment verification. There is no physical shipping involved.",
      },
      {
        heading: "2. Refund Eligibility (7-Day Guarantee)",
        body: "If you were charged for a duplicate transaction, your pass did not unlock due to a technical issue, or you are genuinely unsatisfied within 7 days of purchase, we will issue a full refund to your original payment method.",
      },
      {
        heading: "3. Processing Timeline",
        body: "Approved refunds are initiated within 2 business days via Razorpay and typically reflect in your UPI / bank / card statement within 5–7 business days depending on your bank.",
      },
      {
        heading: "4. Subscriptions & Auto-Debit",
        body: "VerseCraft does not enable silent recurring auto-debit mandates. Atelier Pro runs for 365 days from purchase and reverts cleanly to the Free tier unless you manually renew.",
      },
      {
        heading: "5. How to Request a Refund",
        body: "Email ruprajtech@gmail.com (or visit https://rupraj.co.in) with your VerseCraft @handle and Razorpay Payment ID (pay_xxx).",
      },
    ],
  },
  contact: {
    slug: "contact",
    title: "Contact & Support",
    updated: "December 26, 2026",
    sections: [
      {
        heading: "Studio & Operator",
        body: "VerseCraft is designed, engineered, and maintained by Rupraj (https://rupraj.co.in), an independent software studio based in India.",
      },
      {
        heading: "Payment, Refund & Account Support",
        body: "For any Razorpay payment, pass activation, refund request, or takedown notice, email ruprajtech@gmail.com (or visit https://rupraj.co.in) and include your @handle and Payment ID (if applicable). We respond within 24–48 business hours.",
      },
      {
        heading: "Bug Reports & Feature Requests",
        body: "Public bug reports and feature ideas are warmly welcomed at https://github.com/Masterpiece-1802/VerseCraft/issues.",
      },
      {
        heading: "Shipping Policy",
        body: "VerseCraft sells strictly digital creator tools and instant software entitlements. No physical goods are shipped (shipping timeline: N/A / instant digital activation).",
      },
    ],
  },
};

interface PolicyModalProps {
  slug: PolicySlug | null;
  onClose: () => void;
  onSwitch: (slug: PolicySlug) => void;
}

export function PolicyModal({ slug, onClose, onSwitch }: PolicyModalProps) {
  const policy = slug ? POLICIES[slug] : null;
  return (
    <AnimatePresence>
      {policy && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto atelier-card p-6 sm:p-8 space-y-5 shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] flex items-center gap-1.5" style={{ color: "var(--accent)" }}>
                  <ShieldCheck className="w-3.5 h-3.5" /> VerseCraft Legal · Updated {policy.updated}
                </p>
                <h2 className="atelier-serif text-3xl mt-1">{policy.title}</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 border-b pb-3" style={{ borderColor: "var(--line)" }}>
              {(Object.keys(POLICIES) as PolicySlug[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onSwitch(k)}
                  className="px-3 py-1 rounded-full text-xs cursor-pointer transition-colors"
                  style={{
                    background: k === policy.slug ? "var(--accent-soft)" : "transparent",
                    color: k === policy.slug ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {POLICIES[k].title.split(" ")[0]}
                </button>
              ))}
            </div>

            <div className="space-y-4">
              {policy.sections.map((s) => (
                <section key={s.heading} className="space-y-1">
                  <h3 className="text-xs font-semibold tracking-wide" style={{ color: "var(--text)" }}>
                    {s.heading}
                  </h3>
                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                    {s.body}
                  </p>
                </section>
              ))}
            </div>

            <div className="pt-4 border-t flex flex-wrap items-center justify-between gap-2 text-xs" style={{ borderColor: "var(--line)" }}>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="mailto:ruprajtech@gmail.com"
                  className="hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  ruprajtech@gmail.com
                </a>
                <a
                  href="https://rupraj.co.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                  style={{ color: "var(--text-muted)" }}
                >
                  rupraj.co.in <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <span style={{ color: "var(--text-subtle)" }}>
                versecraft.pages.dev/{policy.slug}
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
