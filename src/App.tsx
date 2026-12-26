import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  BookOpen,
  CalendarDays,
  Command,
  Compass,
  Crown,
  Feather,
  Loader2,
  Moon,
  Radio,
  Sun,
  User,
} from "lucide-react";
import { defaultDesign } from "@shared/catalog";
import type {
  DailyVerseRecord,
  DraftVerse,
  EntitlementSummary,
  ThemeId,
  UserProfile,
  VerseRecord,
} from "@shared/types";
import { api } from "@/lib/api";
import {
  createBlankDraft,
  deleteDraftFromList,
  loadActiveDraft,
  loadDrafts,
  loadUiTheme,
  recordWritingDay,
  saveActiveDraft,
  saveDraftToList,
  saveUiTheme,
} from "@/lib/storage";
import { BrandMark } from "@/components/ui/BrandMark";
import { ToastStack, type ToastItem } from "@/components/ui/Toast";
import { VerseModal } from "@/components/ui/VerseModal";
import { AuthModal } from "@/components/ui/AuthModal";
import { PolicyModal, type PolicySlug } from "@/components/ui/PolicyModal";
import { CommandPalette, type NavTab } from "@/components/ui/CommandPalette";
import { StudioPage } from "@/pages/StudioPage";

// Code-split secondary views & Upgrade modal so initial Studio loads ultra-fast on 4G mobile
const DiscoverPage = lazy(() => import("@/pages/DiscoverPage").then((m) => ({ default: m.DiscoverPage })));
const LibraryPage = lazy(() => import("@/pages/LibraryPage").then((m) => ({ default: m.LibraryPage })));
const MehfilPage = lazy(() => import("@/pages/MehfilPage").then((m) => ({ default: m.MehfilPage })));
const DailyPage = lazy(() => import("@/pages/DailyPage").then((m) => ({ default: m.DailyPage })));
const ProfilePage = lazy(() => import("@/pages/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const UpgradeModal = lazy(() => import("@/components/ui/UpgradeModal").then((m) => ({ default: m.UpgradeModal })));

function PageLoader() {
  return (
    <div className="flex-1 flex items-center justify-center py-28">
      <Loader2 className="w-6 h-6 animate-spin" style={{ color: "var(--accent)" }} />
    </div>
  );
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Feather }> = [
  { id: "studio", label: "Studio", icon: Feather },
  { id: "discover", label: "Discover", icon: Compass },
  { id: "library", label: "Library", icon: BookOpen },
  { id: "mehfil", label: "Mehfil", icon: Radio },
  { id: "daily", label: "Daily", icon: CalendarDays },
];

export function App() {
  const [nav, setNav] = useState<NavTab>(() => {
    const p = window.location.pathname;
    const sp = new URLSearchParams(window.location.search);
    if (p.startsWith("/v/") || p.startsWith("/u/") || sp.has("q")) return "discover";
    return "studio";
  });
  const [uiTheme, setUiTheme] = useState<"dark" | "light">(() => {
    const t = loadUiTheme();
    document.documentElement.setAttribute("data-theme", t);
    return t;
  });
  const [user, setUser] = useState<UserProfile | null>(null);
  const [draft, setDraft] = useState<DraftVerse>(() => loadActiveDraft());
  const [drafts, setDrafts] = useState<DraftVerse[]>(() => loadDrafts());
  const [autoSaveLabel, setAutoSaveLabel] = useState("Auto-saved");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [modalVerse, setModalVerse] = useState<VerseRecord | null>(null);
  const [versesPatch, setVersesPatch] = useState<VerseRecord | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<string | undefined>(undefined);
  const [policySlug, setPolicySlug] = useState<PolicySlug | null>(() => {
    const p = window.location.pathname.replace(/^\//, "");
    return ["terms", "privacy", "refunds", "contact"].includes(p) ? (p as PolicySlug) : null;
  });
  const [poetHandle, setPoetHandle] = useState<string | null>(() => {
    const p = window.location.pathname;
    return p.startsWith("/u/") ? p.slice(3).split("/")[0] || null : null;
  });
  const [cmdOpen, setCmdOpen] = useState(false);
  const [recoveryBanner, setRecoveryBanner] = useState<string | null>(null);

  // Undo / Redo history for Studio edits
  const historyRef = useRef<DraftVerse[]>([]);
  const futureRef = useRef<DraftVerse[]>([]);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });
  const pushUndoTimer = useRef<number | null>(null);
  const lastSnapshotRef = useRef<DraftVerse>(draft);

  const toast = useCallback((message: string, tone: "success" | "info" | "error" = "info") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3200);
  }, []);

  // Load session + capture optional referral code + deep-link verse (/v/:slug) on initial boot
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const refCode = sp.get("ref");
    if (refCode && /^[a-zA-Z0-9-]{3,32}$/.test(refCode)) {
      localStorage.setItem("vc_ref_code", refCode.toLowerCase());
    }

    api
      .me()
      .then((res) => {
        setUser(res.user);
        const savedSig = res.user?.entitlement?.customSignature;
        if (res.user?.entitlement?.hasWatermarkUnlock && savedSig) {
          setDraft((prev) =>
            prev.design.customSignature
              ? prev
              : { ...prev, design: { ...prev.design, customSignature: savedSig } }
          );
        }
      })
      .catch(() => {});

    const path = window.location.pathname;
    if (path === "/pricing") {
      setUpgradeOpen(true);
    }
    if (path.startsWith("/v/")) {
      const slug = path.slice(3).split("/")[0];
      if (slug) {
        api
          .getVerse(slug)
          .then((res) => {
            setNav("discover");
            setModalVerse(res.verse);
          })
          .catch(() => {
            toast("Shared verse not found.", "error");
          });
      }
    }
  }, [toast]);

  // Global keyboard shortcuts (⌘K, ⌘Z, ⌘⇧Z)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((o) => !o);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setAuthOpen(false);
        setUpgradeOpen(false);
        setPolicySlug(null);
        setModalVerse(null);
      } else if (nav === "studio" && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        const target = e.target as HTMLElement | null;
        const isTyping = target?.tagName === "TEXTAREA" || target?.tagName === "INPUT";
        if (isTyping) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Debounced auto-save active draft + writing streak tracker
  useEffect(() => {
    setAutoSaveLabel("Saving...");
    const timer = window.setTimeout(() => {
      saveActiveDraft(draft);
      if (draft.content.trim().length > 10) recordWritingDay();
      setAutoSaveLabel("Auto-saved");
    }, 650);
    return () => window.clearTimeout(timer);
  }, [draft]);

  const commitWithHistory = useCallback((updater: (prev: DraftVerse) => DraftVerse) => {
    setDraft((prev) => {
      const next = updater(prev);
      if (pushUndoTimer.current) window.clearTimeout(pushUndoTimer.current);
      const snapshot = lastSnapshotRef.current;
      pushUndoTimer.current = window.setTimeout(() => {
        if (snapshot !== next) {
          historyRef.current = [...historyRef.current.slice(-39), snapshot];
          futureRef.current = [];
          setHistoryMeta({ canUndo: historyRef.current.length > 0, canRedo: false });
          lastSnapshotRef.current = next;
        }
      }, 280);
      return next;
    });
  }, []);

  const handleUpdate = useCallback(
    (patch: Partial<DraftVerse>) => {
      commitWithHistory((prev) => ({ ...prev, ...patch, updatedAt: Date.now() }));
    },
    [commitWithHistory]
  );

  const handleUpdateDesign = useCallback(
    (patch: Partial<DraftVerse["design"]>) => {
      commitWithHistory((prev) => ({
        ...prev,
        design: { ...prev.design, ...patch },
        updatedAt: Date.now(),
      }));
    },
    [commitWithHistory]
  );

  const handleApplyTheme = useCallback(
    (theme: ThemeId) => {
      commitWithHistory((prev) => {
        const nextDesign = defaultDesign(theme);
        return {
          ...prev,
          theme,
          design: {
            ...nextDesign,
            aspectRatio: prev.design.aspectRatio,
            template: prev.design.template,
            fontId: prev.design.fontId === defaultDesign(prev.theme).fontId ? nextDesign.fontId : prev.design.fontId,
          },
          updatedAt: Date.now(),
        };
      });
    },
    [commitWithHistory]
  );

  const handleUndo = () => {
    const prev = historyRef.current.pop();
    if (!prev) return;
    futureRef.current.push(draft);
    setDraft(prev);
    lastSnapshotRef.current = prev;
    setHistoryMeta({ canUndo: historyRef.current.length > 0, canRedo: futureRef.current.length > 0 });
  };

  const handleRedo = () => {
    const next = futureRef.current.pop();
    if (!next) return;
    historyRef.current.push(draft);
    setDraft(next);
    lastSnapshotRef.current = next;
    setHistoryMeta({ canUndo: historyRef.current.length > 0, canRedo: futureRef.current.length > 0 });
  };

  const handleSaveLocal = () => {
    if (!draft.content.trim()) {
      toast("Write a verse before saving a draft.", "error");
      return;
    }
    const updated = saveDraftToList(draft);
    setDrafts(updated);
    recordWritingDay();
    toast("Saved to your Library drafts!", "success");
  };

  const handleEntitled = useCallback((ent: EntitlementSummary) => {
    setUser((prev) => (prev ? { ...prev, entitlement: ent } : prev));
  }, []);

  const handleCreditsUpdated = useCallback((creditsLeft: number) => {
    setUser((prev) =>
      prev && prev.entitlement
        ? { ...prev, entitlement: { ...prev.entitlement, aiCredits: creditsLeft } }
        : prev
    );
  }, []);

  const handleAuthenticated = useCallback((nextUser: UserProfile | null) => {
    setUser(nextUser);
    const savedSig = nextUser?.entitlement?.customSignature;
    if (nextUser?.entitlement?.hasWatermarkUnlock && savedSig) {
      setDraft((prev) =>
        prev.design.customSignature
          ? prev
          : { ...prev, design: { ...prev.design, customSignature: savedSig } }
      );
    }
  }, []);

  const openUpgrade = useCallback((reason?: string) => {
    setUpgradeReason(reason);
    setUpgradeOpen(true);
  }, []);

  const openPoet = useCallback((handle: string) => {
    setPoetHandle(handle.toLowerCase());
    setNav("discover");
    window.history.replaceState({}, "", `/u/${encodeURIComponent(handle.toLowerCase())}`);
  }, []);

  const handleToggleTheme = () => {
    const next = uiTheme === "dark" ? "light" : "dark";
    setUiTheme(next);
    saveUiTheme(next);
  };

  const handleRemixVerse = (v: VerseRecord) => {
    void api.recordRemix(v.id).catch(() => {});
    const savedSig = user?.entitlement?.hasWatermarkUnlock ? user.entitlement.customSignature : "";
    setDraft({
      id: crypto.randomUUID(),
      title: v.title,
      authorName: user?.displayName || "",
      content: v.content,
      translation: v.translation,
      language: v.language,
      theme: v.theme,
      form: v.form,
      tags: [...v.tags],
      design: {
        ...v.design,
        customSignature: savedSig || v.design.customSignature,
      },
      updatedAt: Date.now(),
    });
    setModalVerse(null);
    setPoetHandle(null);
    setNav("studio");
    if (window.location.pathname !== "/") window.history.replaceState({}, "", "/");
    toast("Loaded into Studio — make it yours!", "success");
  };

  const handleRemixDaily = (daily: DailyVerseRecord) => {
    setDraft({
      id: crypto.randomUUID(),
      title: daily.title,
      authorName: user?.displayName || "VerseCraft Reader",
      content: daily.content,
      translation: daily.translation,
      language: daily.language,
      theme: daily.theme,
      form: "shayari",
      tags: [daily.theme, "daily"],
      design: { ...daily.design },
      updatedAt: Date.now(),
    });
    setNav("studio");
    toast("Daily verse loaded in Studio", "success");
  };

  return (
    <div className={`min-h-screen flex flex-col ${nav === "studio" ? "lg:h-screen lg:overflow-hidden" : ""}`}>
      {/* Slim Frosted Studio Navigation */}
      <header
        className="sticky top-0 z-40 h-14 px-3 sm:px-5 flex items-center justify-between border-b backdrop-blur-xl"
        style={{ background: "var(--glass-bg)", borderColor: "var(--line)" }}
      >
        {/* Brand */}
        <button
          type="button"
          onClick={() => setNav("studio")}
          className="flex items-center gap-2.5 cursor-pointer shrink-0"
        >
          <BrandMark className="w-7 h-7" />
          <span className="atelier-serif text-xl tracking-tight hidden sm:inline">VerseCraft</span>
        </button>

        {/* Segmented Center Destinations */}
        <nav className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar mx-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = nav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPoetHandle(null);
                  setNav(item.id);
                  if (window.location.pathname !== "/") {
                    window.history.replaceState({}, "", "/");
                  }
                }}
                title={item.label}
                aria-label={item.label}
                className="relative px-2.5 sm:px-3 lg:px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                style={{ color: active ? "var(--text)" : "var(--text-muted)" }}
              >
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full -z-10"
                    style={{ background: "var(--accent-soft)", border: "1px solid var(--line-strong)" }}
                  />
                )}
                <Icon className="w-3.5 h-3.5" style={{ color: active ? "var(--accent)" : undefined }} />
                <span className="hidden lg:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right utility bar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            title="Command Palette (⌘K)"
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ borderColor: "var(--line)", color: "var(--text-subtle)" }}
          >
            <Command className="w-3 h-3" />
            <span>K</span>
          </button>
          <button
            type="button"
            onClick={handleToggleTheme}
            title="Toggle Midnight Ink / Washi Parchment"
            className="p-2 rounded-lg border cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
            style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}
          >
            {uiTheme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => openUpgrade()}
            title="VerseCraft Creator Pass & AI Credits"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-all hover:opacity-90"
            style={{
              background: user?.entitlement?.isActivePro ? "var(--accent-soft)" : "var(--accent)",
              color: user?.entitlement?.isActivePro ? "var(--accent)" : "var(--accent-ink)",
              border: user?.entitlement?.isActivePro ? "1px solid var(--accent)" : "none",
            }}
          >
            <Crown className="w-3 h-3" />
            <span className="hidden sm:inline">
              {user?.entitlement?.isActivePro
                ? "Pro"
                : user?.entitlement?.tier === "starter"
                ? "Signature"
                : "Pass ₹149"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
            style={{ borderColor: user ? "var(--accent)" : "var(--line)", color: "var(--text)" }}
          >
            {user ? (
              <>
                <span
                  className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold"
                  style={{ background: user.avatarColor, color: "#120F0B" }}
                >
                  {user.displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden sm:inline max-w-[90px] truncate">{user.displayName}</span>
              </>
            ) : (
              <>
                <User className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                <span className="hidden sm:inline">Sign in</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Dismissible Recovery Key Banner (persists across Razorpay Checkout open/close) */}
      {recoveryBanner && (
        <div
          className="px-4 py-2 border-b flex flex-wrap items-center justify-center gap-3 text-xs"
          style={{ background: "var(--accent-soft)", borderColor: "var(--accent)" }}
        >
          <span>
            Save your one-time account recovery key:{" "}
            <strong className="font-mono tracking-wider" style={{ color: "var(--accent)" }}>
              {recoveryBanner}
            </strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(recoveryBanner);
                toast("Recovery key copied!", "success");
              }}
              className="px-2.5 py-1 rounded-md font-semibold cursor-pointer"
              style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
            >
              Copy Key
            </button>
            <button
              type="button"
              onClick={() => setRecoveryBanner(null)}
              className="underline text-[11px] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              I saved it
            </button>
          </div>
        </div>
      )}

      {/* Active view */}
      <main className="flex-1 flex flex-col min-h-0">
        {nav === "studio" && (
          <StudioPage
            draft={draft}
            entitlement={user?.entitlement ?? null}
            onUpdate={handleUpdate}
            onUpdateDesign={handleUpdateDesign}
            onApplyTheme={handleApplyTheme}
            onSaveLocal={handleSaveLocal}
            onPublished={(verse) => {
              setModalVerse(verse);
              setDrafts(saveDraftToList({ ...draft, cloudId: verse.id, cloudSlug: verse.slug }));
            }}
            onEntitled={handleEntitled}
            onCreditsUpdated={handleCreditsUpdated}
            onRequestUpgrade={openUpgrade}
            canUndo={historyMeta.canUndo}
            canRedo={historyMeta.canRedo}
            onUndo={handleUndo}
            onRedo={handleRedo}
            toast={toast}
            autoSaveLabel={autoSaveLabel}
          />
        )}
        <Suspense fallback={<PageLoader />}>
          {nav === "discover" && poetHandle ? (
            <ProfilePage
              handle={poetHandle}
              onBack={() => {
                setPoetHandle(null);
                window.history.replaceState({}, "", "/");
              }}
              onOpenVerse={(v) => {
                setModalVerse(v);
                window.history.replaceState({}, "", `/v/${v.slug}`);
              }}
              toast={toast}
            />
          ) : nav === "discover" ? (
            <DiscoverPage
              onOpenVerse={(v) => {
                setModalVerse(v);
                window.history.replaceState({}, "", `/v/${v.slug}`);
              }}
              onRemix={handleRemixVerse}
              onOpenPoet={openPoet}
              onNavigateStudio={() => setNav("studio")}
              toast={toast}
              signedIn={!!user}
              updatedVerse={versesPatch}
            />
          ) : null}
          {nav === "library" && (
            <LibraryPage
              user={user}
              drafts={drafts}
              onOpenDraft={(d) => {
                setDraft(d);
                setNav("studio");
                toast("Draft reopened in Studio", "info");
              }}
              onDeleteDraft={(id) => {
                setDrafts(deleteDraftFromList(id));
                toast("Draft deleted", "info");
              }}
              onOpenVerse={(v) => setModalVerse(v)}
              onRequestAuth={() => setAuthOpen(true)}
              toast={toast}
            />
          )}
          {nav === "mehfil" && (
            <MehfilPage user={user} activeDraft={draft} toast={toast} />
          )}
          {nav === "daily" && (
            <DailyPage
              onUsePrompt={(theme, promptTitle) => {
                setDraft({
                  ...createBlankDraft(),
                  title: promptTitle,
                  authorName: user?.displayName || "",
                  theme,
                  design: {
                    ...defaultDesign(theme),
                    customSignature: user?.entitlement?.customSignature || undefined,
                  },
                });
                setNav("studio");
                toast(`Prompt ready: "${promptTitle}"`, "info");
              }}
              onRemixDaily={handleRemixDaily}
            />
          )}
        </Suspense>
      </main>

      {/* Editorial Colophon Footer on non-Studio views */}
      {nav !== "studio" && (
        <footer
          className="mt-10 border-t px-4 py-10 text-center"
          style={{ borderColor: "var(--line)" }}
        >
          <div className="max-w-xl mx-auto space-y-2">
            <div className="flex items-center justify-center gap-3" style={{ color: "var(--accent)" }}>
              <span className="h-px w-12" style={{ background: "var(--line-strong)" }} />
              <span className="text-xs">✦</span>
              <span className="h-px w-12" style={{ background: "var(--line-strong)" }} />
            </div>
            <p className="text-[10px] uppercase tracking-[0.28em]" style={{ color: "var(--text-subtle)" }}>
              Colophon
            </p>
            <p className="atelier-editorial italic text-sm" style={{ color: "var(--text-muted)" }}>
              Typeset in Instrument Serif, Cormorant Garamond &amp; Nastaliq —
              quietly bound for writers everywhere.
            </p>
            <p className="text-xs pt-1" style={{ color: "var(--text-subtle)" }}>
              Engineered &amp; crafted by{" "}
              <a
                href="https://rupraj.co.in"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium transition-opacity hover:opacity-80 underline decoration-[var(--accent)] underline-offset-4"
                style={{ color: "var(--accent)" }}
              >
                Rupraj ↗
              </a>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-3 text-[11px]" style={{ color: "var(--text-subtle)" }}>
              <button
                type="button"
                onClick={() => openUpgrade()}
                className="hover:text-[var(--accent)] cursor-pointer transition-colors"
              >
                Pricing
              </button>
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  setPolicySlug("terms");
                }}
                className="hover:text-[var(--accent)] transition-colors"
              >
                Terms
              </a>
              <a
                href="/privacy"
                onClick={(e) => {
                  e.preventDefault();
                  setPolicySlug("privacy");
                }}
                className="hover:text-[var(--accent)] transition-colors"
              >
                Privacy
              </a>
              <a
                href="/refunds"
                onClick={(e) => {
                  e.preventDefault();
                  setPolicySlug("refunds");
                }}
                className="hover:text-[var(--accent)] transition-colors"
              >
                Refunds
              </a>
              <a
                href="/contact"
                onClick={(e) => {
                  e.preventDefault();
                  setPolicySlug("contact");
                }}
                className="hover:text-[var(--accent)] transition-colors"
              >
                Contact
              </a>
            </div>
          </div>
        </footer>
      )}

      <VerseModal
        verse={modalVerse}
        onClose={() => {
          setModalVerse(null);
          if (window.location.pathname.startsWith("/v/")) {
            window.history.replaceState({}, "", "/");
          }
        }}
        onRemix={handleRemixVerse}
        onOpenPoet={openPoet}
        onUpdated={(v) => {
          setModalVerse(v);
          setVersesPatch(v);
        }}
        toast={toast}
        signedIn={!!user}
      />

      <AuthModal
        open={authOpen}
        user={user}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={handleAuthenticated}
        toast={toast}
      />

      <Suspense fallback={null}>
        {upgradeOpen && (
          <UpgradeModal
            open={upgradeOpen}
            user={user}
            reason={upgradeReason}
            onClose={() => {
              setUpgradeOpen(false);
              if (window.location.pathname === "/pricing") {
                window.history.replaceState({}, "", "/");
              }
            }}
            onRequestAuth={() => setAuthOpen(true)}
            onAuthenticated={handleAuthenticated}
            onRecoveryKey={(code) => setRecoveryBanner(code)}
            onEntitled={handleEntitled}
            toast={toast}
          />
        )}
      </Suspense>

      <PolicyModal
        slug={policySlug}
        onClose={() => {
          setPolicySlug(null);
          if (["/terms", "/privacy", "/refunds", "/contact"].includes(window.location.pathname)) {
            window.history.replaceState({}, "", "/");
          }
        }}
        onSwitch={(s) => {
          setPolicySlug(s);
          window.history.replaceState({}, "", `/${s}`);
        }}
      />

      <CommandPalette
        open={cmdOpen}
        uiTheme={uiTheme}
        onClose={() => setCmdOpen(false)}
        onNavigate={(nextNav) => {
          setPoetHandle(null);
          setNav(nextNav);
          if (window.location.pathname !== "/") window.history.replaceState({}, "", "/");
        }}
        onToggleTheme={handleToggleTheme}
        onNewDraft={() => {
          const savedSig = user?.entitlement?.hasWatermarkUnlock ? user.entitlement.customSignature : undefined;
          const blank = createBlankDraft();
          setDraft({
            ...blank,
            authorName: user?.displayName || "",
            design: { ...blank.design, customSignature: savedSig || undefined },
          });
          setPoetHandle(null);
          setNav("studio");
          if (window.location.pathname !== "/") window.history.replaceState({}, "", "/");
          toast("Fresh page opened", "info");
        }}
      />

      <ToastStack items={toasts} />
    </div>
  );
}
export default App;
