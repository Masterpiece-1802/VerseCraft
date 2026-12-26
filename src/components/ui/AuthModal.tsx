import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Loader2, LogOut, ShieldAlert, X } from "lucide-react";
import type { UserProfile } from "@shared/types";
import { api } from "@/lib/api";

interface AuthModalProps {
  open: boolean;
  user: UserProfile | null;
  onClose: () => void;
  onAuthenticated: (user: UserProfile | null) => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
}

export function AuthModal({ open, user, onClose, onAuthenticated, toast }: AuthModalProps) {
  const [mode, setMode] = useState<"register" | "login" | "recover">("register");
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "register") {
        const refCode = localStorage.getItem("vc_ref_code") || undefined;
        const res = await api.register({ handle, displayName: displayName || handle, password, bio, referralCode: refCode });
        onAuthenticated(res.user);
        setPassword("");
        if (res.recoveryCode) {
          setNewRecoveryCode(res.recoveryCode);
          toast(`Welcome, ${res.user.displayName}! Save your recovery code.`, "success");
          return;
        }
        toast(`Welcome to the atelier, ${res.user.displayName}!`, "success");
      } else if (mode === "recover") {
        const res = await api.recover({ handle, recoveryCode: recoveryInput, newPassword: password });
        onAuthenticated(res.user);
        setPassword("");
        setRecoveryInput("");
        setNewRecoveryCode(res.recoveryCode);
        toast("Passcode reset! Save your new recovery code.", "success");
        return;
      } else {
        const res = await api.login({ handle, password });
        onAuthenticated(res.user);
        toast(`Welcome back, ${res.user.displayName}!`, "success");
      }
      setPassword("");
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Authentication failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    try {
      await api.logout();
      onAuthenticated(null);
      toast("Signed out", "info");
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            if (!newRecoveryCode) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md atelier-card p-6 space-y-5 shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em]" style={{ color: "var(--accent)" }}>
                  VerseCraft Identity
                </p>
                <h2 className="atelier-serif text-3xl mt-0.5">
                  {newRecoveryCode
                    ? "Save Your Recovery Key"
                    : user
                    ? user.displayName
                    : mode === "register"
                    ? "Claim Your Pen Name"
                    : mode === "recover"
                    ? "Reset Passcode"
                    : "Sign In"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewRecoveryCode(null);
                  onClose();
                }}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {newRecoveryCode ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl border flex items-start gap-2.5 text-xs" style={{ borderColor: "var(--accent)", background: "var(--accent-soft)" }}>
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--accent)" }} />
                  <p style={{ color: "var(--text)" }}>
                    Because VerseCraft uses zero-email accounts, this key is the <strong>only way</strong> to recover your account and paid passes if you forget your passcode.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl border font-mono text-sm tracking-widest" style={{ borderColor: "var(--line-strong)", background: "var(--bg-input)" }}>
                  <span>{newRecoveryCode}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(newRecoveryCode);
                      setCopiedCode(true);
                      toast("Recovery key copied!", "success");
                      window.setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-4 h-4" style={{ color: "var(--sage)" }} /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNewRecoveryCode(null);
                    onClose();
                  }}
                  className="atelier-btn-gold w-full py-2.5 text-xs cursor-pointer"
                >
                  I Saved It — Continue
                </button>
              </div>
            ) : user ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 p-3.5 rounded-xl atelier-surface">
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center font-serif text-xl font-bold"
                    style={{ background: user.avatarColor, color: "#120F0B" }}
                  >
                    {user.displayName.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold flex items-center gap-1.5">
                      <span>{user.displayName}</span>
                      {user.entitlement?.isActivePro && (
                        <span
                          className="text-[9px] px-1.5 py-0.5 rounded-full uppercase tracking-wider font-bold"
                          style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                        >
                          ✦ Pro
                        </span>
                      )}
                      {user.entitlement?.tier === "starter" && (
                        <span
                          className="text-[9px] px-1.5 py-0.5 rounded-full uppercase tracking-wider font-semibold"
                          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                        >
                          Signature
                        </span>
                      )}
                    </p>
                    <p className="text-xs" style={{ color: "var(--text-subtle)" }}>
                      @{user.handle} · {user.entitlement?.aiCredits ?? 0} bonus AI credits
                    </p>
                  </div>
                </div>
                {user.bio && <p className="text-xs" style={{ color: "var(--text-muted)" }}>{user.bio}</p>}
                <p className="text-[11px]" style={{ color: "var(--text-subtle)" }}>
                  Your published verses, bookmarks, and Diwans are synced securely to Cloudflare D1.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={logout}
                  className="atelier-btn-ghost w-full py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-3">
                <div className="flex gap-1 p-1 rounded-xl atelier-surface">
                  {(["register", "login", "recover"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className="flex-1 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer"
                      style={{
                        background: mode === m ? "var(--accent-soft)" : "transparent",
                        color: mode === m ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {m === "register" ? "New Poet" : m === "login" ? "Sign In" : "Recover"}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  required
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="Handle (letters, numbers, _)"
                  className="atelier-input w-full px-3.5 py-2.5 text-xs"
                />
                {mode === "recover" && (
                  <input
                    type="text"
                    required
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value)}
                    placeholder="Recovery key (VC-XXXX-XXXX-XXXX)"
                    className="atelier-input w-full px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider"
                  />
                )}
                {mode === "register" && (
                  <>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Display pen name / Takhallus"
                      className="atelier-input w-full px-3.5 py-2.5 text-xs"
                    />
                    <input
                      type="text"
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Short bio (optional)"
                      className="atelier-input w-full px-3.5 py-2.5 text-xs"
                    />
                  </>
                )}
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "recover" ? "New passcode (min 6 characters)" : "Passcode (min 6 characters)"}
                  className="atelier-input w-full px-3.5 py-2.5 text-xs"
                />
                <p className="text-[11px]" style={{ color: "var(--text-subtle)" }}>
                  {mode === "recover"
                    ? "Resets your passcode and issues a fresh recovery key."
                    : "No email needed. Passcodes are salted & PBKDF2-hashed at the edge with HttpOnly sessions."}
                </p>
                <button
                  type="submit"
                  disabled={busy}
                  className="atelier-btn-gold w-full py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {mode === "register" ? "Create Free Account" : mode === "recover" ? "Reset Passcode" : "Sign In"}
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
