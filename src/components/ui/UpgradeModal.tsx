import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Copy,
  Crown,
  Gift,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { PLANS } from "@shared/catalog";
import type { EntitlementSummary, PlanId, UserProfile } from "@shared/types";
import { api } from "@/lib/api";

interface RazorpayCheckoutResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string };
  theme?: { color?: string };
  handler: (resp: RazorpayCheckoutResponse) => void;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (opts: RazorpayOptions) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface UpgradeModalProps {
  open: boolean;
  user: UserProfile | null;
  reason?: string;
  onClose: () => void;
  onRequestAuth: () => void;
  onAuthenticated: (user: UserProfile) => void;
  onRecoveryKey?: (code: string) => void;
  onEntitled: (ent: EntitlementSummary) => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
}

export function UpgradeModal({
  open,
  user,
  reason,
  onClose,
  onRequestAuth,
  onAuthenticated,
  onRecoveryKey,
  onEntitled,
  toast,
}: UpgradeModalProps) {
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const [isTestMode, setIsTestMode] = useState(true);
  const [copiedRef, setCopiedRef] = useState(false);
  // Seamless 1-step inline signup when a guest clicks Upgrade
  const [pendingPlan, setPendingPlan] = useState<PlanId | null>(null);
  const [quickHandle, setQuickHandle] = useState("");
  const [quickName, setQuickName] = useState("");
  const [quickPass, setQuickPass] = useState("");
  const [savedKeyHint, setSavedKeyHint] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    api
      .billingPlans()
      .then((res) => {
        setIsTestMode(res.isTestMode);
        if (res.entitlement) onEntitled(res.entitlement);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const ent = user?.entitlement;
  const referralLink = ent?.referralCode
    ? `${window.location.origin}/?ref=${encodeURIComponent(ent.referralCode)}`
    : "";

  const launchCheckoutForUser = async (planId: PlanId, activeUser: UserProfile) => {
    setBusyPlan(planId);
    try {
      const savedRef = localStorage.getItem("vc_ref_code") || undefined;
      const order = await api.createOrder(planId, savedRef);
      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        toast("Could not load Razorpay Checkout. Check your internet connection.", "error");
        setBusyPlan(null);
        return;
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "VerseCraft Atelier",
        description: `${order.plan.name} (${order.plan.billingLabel})`,
        order_id: order.orderId,
        prefill: { name: activeUser.displayName },
        theme: { color: "#D4A853" },
        handler: async (resp) => {
          try {
            const verified = await api.verifyPayment(resp);
            onEntitled(verified.entitlement);
            toast(`Welcome to ${order.plan.name}! Everything is unlocked.`, "success");
            onClose();
          } catch (err) {
            toast(err instanceof Error ? err.message : "Payment verification failed.", "error");
          } finally {
            setBusyPlan(null);
          }
        },
        modal: {
          ondismiss: () => setBusyPlan(null),
        },
      });
      rzp.open();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Checkout failed to start.", "error");
      setBusyPlan(null);
    }
  };

  const startCheckout = async (planId: PlanId) => {
    if (!user) {
      setPendingPlan(planId);
      return;
    }
    await launchCheckoutForUser(planId, user);
  };

  const submitQuickSignupAndPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPlan) return;
    setBusyPlan(pendingPlan);
    try {
      const refCode = localStorage.getItem("vc_ref_code") || undefined;
      const res = await api.register({
        handle: quickHandle,
        displayName: quickName || quickHandle,
        password: quickPass,
        referralCode: refCode,
      });
      onAuthenticated(res.user);
      if (res.recoveryCode) {
        setSavedKeyHint(res.recoveryCode);
        onRecoveryKey?.(res.recoveryCode);
      }
      const planToBuy = pendingPlan;
      setPendingPlan(null);
      setQuickPass("");
      await launchCheckoutForUser(planToBuy, res.user);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not create pen name.", "error");
      setBusyPlan(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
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
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto atelier-card p-6 sm:p-8 space-y-6 shadow-[var(--shadow-lg)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-[0.18em]"
                    style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    <Crown className="w-3 h-3" /> Creator Pass
                  </span>
                  {isTestMode && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-medium border"
                      style={{ borderColor: "var(--line-strong)", color: "var(--text-subtle)" }}
                    >
                      Razorpay Test Mode
                    </span>
                  )}
                </div>
                <h2 className="atelier-serif text-3xl sm:text-4xl">
                  Own your poetry brand — for less than a cup of chai.
                </h2>
                <p className="text-xs sm:text-sm max-w-xl" style={{ color: "var(--text-muted)" }}>
                  {reason ||
                    "Canva Pro costs ₹4,000/yr. YourQuote costs ₹499/yr. VerseCraft unlocks custom @handle branding, 2160p exports, festival gold-foil packs & boosted AI from just ₹149."}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Active status bar if signed in */}
            {ent && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs"
                style={{ borderColor: "var(--line-strong)", background: "var(--bg-panel)" }}
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                  Current tier:{" "}
                  <strong className="uppercase" style={{ color: "var(--accent)" }}>
                    {ent.tier}
                  </strong>
                  {ent.expiresAt && ent.isActivePro && (
                    <span style={{ color: "var(--text-subtle)" }}>
                      · renews/ends {new Date(ent.expiresAt).toLocaleDateString()}
                    </span>
                  )}
                </span>
                <span style={{ color: "var(--text-muted)" }}>
                  Bonus AI Credits: <strong style={{ color: "var(--text)" }}>{ent.aiCredits}</strong>
                </span>
              </div>
            )}

            {/* Seamless inline 1-step guest signup right before Razorpay UPI */}
            {pendingPlan && !user && (
              <form
                onSubmit={submitQuickSignupAndPay}
                className="p-4 rounded-2xl border space-y-3"
                style={{ borderColor: "var(--accent)", background: "var(--accent-soft)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold">
                    Quick step: claim a pen name to attach your{" "}
                    <span style={{ color: "var(--accent)" }}>
                      {PLANS.find((p) => p.id === pendingPlan)?.name}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingPlan(null);
                      onClose();
                      onRequestAuth();
                    }}
                    className="text-[11px] underline cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Already have one? Sign in
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    required
                    value={quickHandle}
                    onChange={(e) => setQuickHandle(e.target.value)}
                    placeholder="Handle (e.g. aarav_writes)"
                    className="atelier-input px-3 py-2 text-xs"
                  />
                  <input
                    required
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Pen name / Takhallus"
                    className="atelier-input px-3 py-2 text-xs"
                  />
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={quickPass}
                    onChange={(e) => setQuickPass(e.target.value)}
                    placeholder="Passcode (min 6 chars)"
                    className="atelier-input px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingPlan(null)}
                    className="atelier-btn-ghost px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busyPlan !== null}
                    className="atelier-btn-gold px-4 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    {busyPlan !== null && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Create &amp; Pay with UPI →
                  </button>
                </div>
              </form>
            )}

            {savedKeyHint && (
              <div className="p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2" style={{ borderColor: "var(--accent)", background: "var(--bg-input)" }}>
                <span>
                  Save your recovery key: <strong className="font-mono">{savedKeyHint}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(savedKeyHint);
                    toast("Recovery key copied!", "success");
                  }}
                  className="text-[11px] underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  Copy Key
                </button>
              </div>
            )}

            {/* Pricing Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PLANS.map((plan) => {
                const isBest = plan.id === "pro";
                const isOwned =
                  (plan.id === "starter" && (ent?.tier === "starter" || ent?.isActivePro)) ||
                  (plan.id === "pro" && ent?.isActivePro);
                return (
                  <div
                    key={plan.id}
                    className="relative flex flex-col justify-between rounded-2xl border p-5 space-y-4 transition-all"
                    style={{
                      borderColor: isBest ? "var(--accent)" : "var(--line)",
                      background: isBest ? "var(--accent-soft)" : "var(--bg-panel)",
                      boxShadow: isBest ? "0 12px 34px rgba(212,168,83,0.12)" : "none",
                    }}
                  >
                    {plan.badge && (
                      <span
                        className="absolute -top-2.5 left-5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide"
                        style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                      >
                        {plan.badge}
                      </span>
                    )}
                    <div className="space-y-3">
                      <div>
                        <h3 className="atelier-serif text-2xl">{plan.name}</h3>
                        <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {plan.tagline}
                        </p>
                      </div>

                      <div className="flex items-baseline gap-1.5">
                        <span className="atelier-serif text-4xl" style={{ color: "var(--text)" }}>
                          ₹{plan.priceInr}
                        </span>
                        <span className="text-xs" style={{ color: "var(--text-subtle)" }}>
                          {plan.billingLabel}
                        </span>
                      </div>

                      <ul className="space-y-2 pt-2 border-t text-xs" style={{ borderColor: "var(--line)" }}>
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
                            <span style={{ color: "var(--text-muted)" }}>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={busyPlan !== null || isOwned}
                      onClick={() => void startCheckout(plan.id)}
                      className={`w-full py-2.5 text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                        isBest ? "atelier-btn-gold" : "atelier-btn-ghost"
                      }`}
                    >
                      {busyPlan === plan.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {isOwned
                        ? "Active on Account"
                        : plan.id === "credits_49"
                        ? "Add +40 Credits · ₹49"
                        : `Unlock with UPI · ₹${plan.priceInr}`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Viral Referral Program */}
            {referralLink && (
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border"
                style={{ borderColor: "var(--line)", background: "var(--bg-input)" }}
              >
                <div className="flex items-start gap-2.5">
                  <Gift className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
                  <div className="text-xs">
                    <p className="font-semibold">Invite a fellow poet · Earn +30 AI credits each</p>
                    <p className="text-[11px]" style={{ color: "var(--text-subtle)" }}>
                      Share your link — when they grab any pass, both accounts automatically receive 30 free bonus credits.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(referralLink);
                    setCopiedRef(true);
                    toast("Referral link copied!", "success");
                    window.setTimeout(() => setCopiedRef(false), 1800);
                  }}
                  className="atelier-btn-ghost px-3 py-1.5 text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedRef ? "Copied" : "Copy Link"}
                </button>
              </div>
            )}

            {/* Trust & Legal footer (required for Razorpay Live Mode) */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: "var(--text-subtle)" }}>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" style={{ color: "var(--sage)" }} />
                Secured by Razorpay · UPI, GPay, PhonePe, Cards &amp; Netbanking
              </span>
              <span className="flex flex-wrap items-center gap-3">
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)]">Terms</a>
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)]">Privacy</a>
                <a href="/refunds" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)]">Refunds</a>
                <a href="/contact" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)]">Contact</a>
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
