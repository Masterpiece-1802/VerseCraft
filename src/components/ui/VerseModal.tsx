import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Download,
  Heart,
  Repeat2,
  Share2,
  Volume2,
  X,
} from "lucide-react";
import type { DiwanRecord, VerseRecord } from "@shared/types";
import { api } from "@/lib/api";
import { exportVerseBlob } from "@/lib/canvasRenderer";
import { VersePoster } from "@/components/ui/VersePoster";

interface VerseModalProps {
  verse: VerseRecord | null;
  onClose: () => void;
  onRemix: (verse: VerseRecord) => void;
  onOpenPoet?: (handle: string) => void;
  onUpdated: (verse: VerseRecord) => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
  signedIn: boolean;
}

export function VerseModal({
  verse,
  onClose,
  onRemix,
  onOpenPoet,
  onUpdated,
  toast,
  signedIn,
}: VerseModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [diwans, setDiwans] = useState<DiwanRecord[]>([]);
  const [selectedDiwanId, setSelectedDiwanId] = useState("");
  const [addingDiwan, setAddingDiwan] = useState(false);

  useEffect(() => {
    if (!verse || !signedIn) {
      setDiwans([]);
      setSelectedDiwanId("");
      return;
    }
    api
      .listDiwans()
      .then((r) => setDiwans(r.diwans))
      .catch(() => {});
  }, [verse?.id, signedIn]);

  const handleAddToDiwan = async (diwanId: string) => {
    if (!verse || !diwanId) return;
    setAddingDiwan(true);
    try {
      await api.addToDiwan(diwanId, verse.id);
      const target = diwans.find((d) => d.id === diwanId);
      toast(`Added to "${target?.title || "Diwan"}"!`, "success");
      setSelectedDiwanId("");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not add to Diwan.", "error");
    } finally {
      setAddingDiwan(false);
    }
  };

  const shareUrl = verse ? `${window.location.origin}/v/${verse.slug}` : "";

  const handleLike = async () => {
    if (!verse) return;
    try {
      const res = await api.toggleLike(verse.id);
      onUpdated({ ...verse, liked: res.liked, likesCount: res.likesCount });
    } catch {
      toast("Could not send applause", "error");
    }
  };

  const handleBookmark = async () => {
    if (!verse) return;
    if (!signedIn) return toast("Sign in to bookmark verses.", "info");
    try {
      const res = await api.toggleBookmark(verse.id);
      onUpdated({ ...verse, bookmarked: res.bookmarked, bookmarksCount: res.bookmarksCount });
    } catch {
      toast("Bookmark failed", "error");
    }
  };

  const handleDownload = async () => {
    if (!verse) return;
    const blob = await exportVerseBlob(
      {
        title: verse.title,
        authorName: verse.authorName,
        content: verse.content,
        translation: verse.translation,
        design: verse.design,
      },
      "image/png",
      1
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `versecraft-${verse.slug}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast("Downloaded full-resolution card", "success");
  };

  const handleSpeak = async () => {
    if (!verse) return;
    try {
      if (verse.script === "latin") {
        const blob = await api.aiTtsBlob(verse.content, "asteria");
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
        return;
      }
    } catch {
      // Fallback
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(verse.content);
      u.rate = 0.88;
      if (verse.script === "devanagari") u.lang = "hi-IN";
      else if (verse.script === "arabic") u.lang = "ur-PK";
      window.speechSynthesis.speak(u);
    }
  };

  return (
    <AnimatePresence>
      {verse && (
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
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto atelier-card grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_340px] shadow-[var(--shadow-lg)]"
          >
            <div className="bg-black/40 flex items-center justify-center p-4">
              <div className="w-full max-w-[380px] rounded-xl overflow-hidden shadow-[var(--shadow-lg)]">
                <VersePoster
                  title={verse.title}
                  authorName={verse.authorName}
                  content={verse.content}
                  translation={verse.translation}
                  design={verse.design}
                  scale={0.62}
                  eager
                />
              </div>
            </div>

            <div className="p-6 flex flex-col gap-4 border-t md:border-t-0 md:border-l" style={{ borderColor: "var(--line)" }}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em]" style={{ color: "var(--accent)" }}>
                    {verse.theme} · {verse.language} · {verse.form}
                  </p>
                  <h2 className="atelier-serif text-2xl mt-0.5">{verse.title || "Untitled Verse"}</h2>
                  <p className="text-xs flex flex-wrap items-center gap-1.5" style={{ color: "var(--text-subtle)" }}>
                    <span>by</span>
                    {verse.authorHandle && onOpenPoet ? (
                      <button
                        type="button"
                        onClick={() => {
                          const h = verse.authorHandle!;
                          onClose();
                          onOpenPoet(h);
                        }}
                        className="hover:text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {verse.authorName} (@{verse.authorHandle})
                      </button>
                    ) : (
                      <span>
                        {verse.authorName} {verse.authorHandle ? `(@${verse.authorHandle})` : ""}
                      </span>
                    )}
                    {verse.authorTier === "pro" && (
                      <span
                        className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full"
                        style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                      >
                        ✦ Pro
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 flex-1">
                <p
                  className="whitespace-pre-line text-base leading-relaxed atelier-editorial italic"
                  dir={verse.script === "arabic" ? "rtl" : "ltr"}
                >
                  {verse.content}
                </p>
                {verse.translation && (
                  <p className="text-xs pt-3 border-t italic leading-relaxed" style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}>
                    {verse.translation}
                  </p>
                )}
                {verse.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {verse.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-full text-[10px]"
                        style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => void handleLike()}
                  className="atelier-btn-ghost py-2 text-xs flex items-center justify-center gap-1 cursor-pointer"
                  style={{ color: verse.liked ? "var(--rose)" : undefined }}
                >
                  <Heart className={`w-3.5 h-3.5 ${verse.liked ? "fill-current" : ""}`} />
                  {verse.likesCount}
                </button>
                <button
                  type="button"
                  onClick={() => void handleBookmark()}
                  className="atelier-btn-ghost py-2 text-xs flex items-center justify-center gap-1 cursor-pointer"
                  style={{ color: verse.bookmarked ? "var(--accent)" : undefined }}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${verse.bookmarked ? "fill-current" : ""}`} />
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => void handleSpeak()}
                  className="atelier-btn-ghost py-2 text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Listen
                </button>
              </div>

              {signedIn && diwans.length > 0 && (
                <div className="flex items-center gap-2">
                  <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                  <select
                    value={selectedDiwanId}
                    disabled={addingDiwan}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedDiwanId(val);
                      if (val) void handleAddToDiwan(val);
                    }}
                    className="atelier-input flex-1 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Add to Diwan…</option>
                    {diwans.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title} ({d.verseCount})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => onRemix(verse)}
                className="atelier-btn-gold w-full py-2.5 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Repeat2 className="w-3.5 h-3.5" />
                Remix This Verse in Studio
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="atelier-btn-ghost py-2 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> PNG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareUrl);
                    setCopiedLink(true);
                    toast("Share link copied!", "success");
                    window.setTimeout(() => setCopiedLink(false), 1800);
                  }}
                  className="atelier-btn-ghost py-2 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  Share Link
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`${verse.content}\n\n— ${verse.authorName}\n${shareUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="atelier-btn-ghost py-2 text-xs flex items-center justify-center gap-1.5"
                >
                  WhatsApp ↗
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(`"${verse.content.slice(0, 180)}" — ${verse.authorName}`)}&url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="atelier-btn-ghost py-2 text-xs flex items-center justify-center gap-1.5"
                >
                  Post on X ↗
                </a>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(verse.content);
                  toast("Text copied!", "success");
                }}
                className="text-[11px] flex items-center justify-center gap-1 cursor-pointer hover:underline"
                style={{ color: "var(--text-subtle)" }}
              >
                <Copy className="w-3 h-3" /> Copy verse text
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
