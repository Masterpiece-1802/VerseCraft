import { useEffect, useState } from "react";
import { ArrowLeft, Check, Copy, Heart, Loader2 } from "lucide-react";
import type { VerseRecord } from "@shared/types";
import { api } from "@/lib/api";
import { VersePoster } from "@/components/ui/VersePoster";

interface ProfilePageProps {
  handle: string;
  onBack: () => void;
  onOpenVerse: (verse: VerseRecord) => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
}

export function ProfilePage({ handle, onBack, onOpenVerse, toast }: ProfilePageProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [poet, setPoet] = useState<{
    handle: string;
    displayName: string;
    bio: string;
    avatarColor: string;
    createdAt: number;
    tier: "free" | "starter" | "pro";
    versesCount: number;
    totalApplause: number;
  } | null>(null);
  const [verses, setVerses] = useState<VerseRecord[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .getPoet(handle)
      .then((res) => {
        setPoet(res.poet);
        setVerses(res.verses);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Poet not found."))
      .finally(() => setLoading(false));
  }, [handle]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: "var(--accent)" }} />
      </div>
    );
  }

  if (error || !poet) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="atelier-serif text-3xl">Poet not found</h1>
        <p className="text-sm" style={{ color: "var(--text-muted)" }}>
          No VerseCraft anthology exists at @{handle}.
        </p>
        <button type="button" onClick={onBack} className="atelier-btn-gold px-5 py-2 text-xs cursor-pointer">
          Back to Discover
        </button>
      </div>
    );
  }

  const profileUrl = `${window.location.origin}/u/${poet.handle}`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs cursor-pointer hover:text-[var(--accent)]"
        style={{ color: "var(--text-muted)" }}
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Discover
      </button>

      <div className="atelier-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center atelier-serif text-3xl font-bold shrink-0 shadow-md"
            style={{ background: poet.avatarColor, color: "#120F0B" }}
          >
            {poet.displayName.slice(0, 1).toUpperCase()}
          </div>
          <div className="space-y-1">
            <h1 className="atelier-serif text-3xl sm:text-4xl flex flex-wrap items-center gap-2">
              <span>{poet.displayName}</span>
              {poet.tier === "pro" && (
                <span
                  className="text-[10px] font-sans font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                  style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                >
                  ✦ Pro Poet
                </span>
              )}
            </h1>
            <p className="text-xs" style={{ color: "var(--text-subtle)" }}>
              @{poet.handle} · Joined {new Date(poet.createdAt).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
            </p>
            {poet.bio && (
              <p className="text-sm max-w-xl pt-1" style={{ color: "var(--text-muted)" }}>
                {poet.bio}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-5 px-4 py-2.5 rounded-2xl atelier-surface text-xs">
            <div>
              <p className="atelier-serif text-xl leading-none">{poet.versesCount}</p>
              <p style={{ color: "var(--text-subtle)" }}>Verses</p>
            </div>
            <div className="w-px h-7" style={{ background: "var(--line)" }} />
            <div>
              <p className="atelier-serif text-xl leading-none" style={{ color: "var(--accent)" }}>{poet.totalApplause}</p>
              <p style={{ color: "var(--text-subtle)" }}>Applause</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(profileUrl);
              setCopied(true);
              toast("Profile link copied for your bio!", "success");
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="atelier-btn-ghost px-3.5 py-2.5 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Share Bio Link"}
          </button>
        </div>
      </div>

      {verses.length === 0 ? (
        <div className="atelier-card p-12 text-center space-y-2">
          <p className="atelier-serif text-2xl">No public verses yet</p>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            This poet&apos;s anthology is just beginning.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 items-start">
          {verses.map((v) => (
            <article
              key={v.id}
              onClick={() => onOpenVerse(v)}
              className="atelier-card overflow-hidden cursor-pointer hover:border-[var(--line-strong)] transition-all hover:-translate-y-1"
            >
              <VersePoster
                title={v.title}
                authorName={v.authorName}
                content={v.content}
                translation={v.translation}
                design={v.design}
                scale={0.38}
              />
              <div className="p-3 flex items-center justify-between border-t text-xs" style={{ borderColor: "var(--line)" }}>
                <span className="truncate font-medium">{v.title || v.content.split("\n")[0]}</span>
                <span className="flex items-center gap-1 shrink-0" style={{ color: "var(--text-muted)" }}>
                  <Heart className="w-3 h-3" /> {v.likesCount}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
