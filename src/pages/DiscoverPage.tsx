import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Bookmark,
  Heart,
  Loader2,
  Repeat2,
  Search,
  Sparkles,
} from "lucide-react";
import { LANGUAGES, THEMES } from "@shared/catalog";
import type { VerseRecord } from "@shared/types";
import { api } from "@/lib/api";
import { VersePoster } from "@/components/ui/VersePoster";

interface DiscoverPageProps {
  onOpenVerse: (verse: VerseRecord) => void;
  onRemix: (verse: VerseRecord) => void;
  onNavigateStudio: () => void;
  onOpenPoet?: (handle: string) => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
  signedIn: boolean;
  updatedVerse?: VerseRecord | null;
}

export function DiscoverPage({
  onOpenVerse,
  onRemix,
  onNavigateStudio,
  onOpenPoet,
  toast,
  signedIn,
  updatedVerse,
}: DiscoverPageProps) {
  const [verses, setVerses] = useState<VerseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get("q") || "");
  const [semanticMode, setSemanticMode] = useState(false);
  const [themeFilter, setThemeFilter] = useState("");
  const [langFilter, setLangFilter] = useState("");
  const [sort, setSort] = useState("trending");
  const [stats, setStats] = useState<{ publicVerses: number; totalApplause: number } | null>(null);

  const load = async (opts?: { q?: string; sem?: boolean; theme?: string; lang?: string; sort?: string }) => {
    const q = opts?.q ?? query;
    const sem = opts?.sem ?? semanticMode;
    const th = opts?.theme ?? themeFilter;
    const lg = opts?.lang ?? langFilter;
    const st = opts?.sort ?? sort;

    setLoading(true);
    try {
      if (sem && q.trim()) {
        const res = await api.semanticSearch(q.trim(), th || undefined, lg || undefined);
        if (res.mode === "vectorize" && res.verses.length > 0) {
          setVerses(res.verses);
        } else {
          // Graceful SQL fallback if index is still warming or no match
          const fb = await api.listVerses({ q: q.trim(), theme: th, language: lg, sort: st });
          setVerses(fb.verses);
          if (res.mode !== "vectorize") {
            toast("Showing keyword matches while semantic index warms up", "info");
          }
        }
      } else {
        const res = await api.listVerses({ q: q.trim(), theme: th, language: lg, sort: st, limit: 24, offset: 0 });
        setVerses(res.verses);
        setHasMore(Boolean(res.hasMore));
        setNextOffset(res.nextOffset ?? null);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to load anthology", "error");
    } finally {
      setLoading(false);
    }
  };

  const loadMore = async () => {
    if (nextOffset === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await api.listVerses({
        q: query.trim(),
        theme: themeFilter,
        language: langFilter,
        sort,
        limit: 24,
        offset: nextOffset,
      });
      setVerses((prev) => [...prev, ...res.verses]);
      setHasMore(Boolean(res.hasMore));
      setNextOffset(res.nextOffset ?? null);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void load();
    api.stats().then((s) => setStats({ publicVerses: s.publicVerses, totalApplause: s.totalApplause })).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [themeFilter, langFilter, sort]);

  // Keep grid cards synchronized when a verse is liked or bookmarked inside VerseModal
  useEffect(() => {
    if (!updatedVerse) return;
    setVerses((prev) =>
      prev.map((item) => (item.id === updatedVerse.id ? updatedVerse : item))
    );
  }, [updatedVerse]);

  const handleLike = async (e: React.MouseEvent, v: VerseRecord) => {
    e.stopPropagation();
    try {
      const res = await api.toggleLike(v.id);
      setVerses((prev) =>
        prev.map((item) => (item.id === v.id ? { ...item, liked: res.liked, likesCount: res.likesCount } : item))
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not applaud", "error");
    }
  };

  const handleBookmark = async (e: React.MouseEvent, v: VerseRecord) => {
    e.stopPropagation();
    if (!signedIn) {
      toast("Sign in to bookmark verses across devices.", "info");
      return;
    }
    try {
      const res = await api.toggleBookmark(v.id);
      setVerses((prev) =>
        prev.map((item) => (item.id === v.id ? { ...item, bookmarked: res.bookmarked, bookmarksCount: res.bookmarksCount } : item))
      );
      toast(res.bookmarked ? "Saved to bookmarks" : "Removed from bookmarks", "info");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Bookmark failed", "error");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Editorial Hero */}
      <div className="relative overflow-hidden rounded-3xl atelier-card px-6 py-10 sm:px-10 sm:py-12">
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl opacity-25"
          style={{ background: "var(--accent)" }}
        />
        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <p className="text-[11px] uppercase tracking-[0.28em]" style={{ color: "var(--accent)" }}>
              ✦ The Living Anthology
            </p>
            <h1 className="atelier-serif text-4xl sm:text-5xl lg:text-[56px] leading-[1.04] tracking-tight">
              Where words linger like <span className="italic" style={{ color: "var(--accent)" }}>candlelight</span>.
            </h1>
            <p className="text-sm sm:text-base max-w-xl leading-relaxed" style={{ color: "var(--text-muted)" }}>
              Explore shayari, ghazals, nazms, and modern verse across English, Hinglish, Hindi, Urdu, and Marathi — searchable by meaning with Cloudflare Vectorize AI.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {stats && (
              <div className="flex items-center gap-5 px-4 py-2.5 rounded-2xl atelier-surface text-xs">
                <div>
                  <p className="atelier-serif text-xl leading-none" style={{ color: "var(--text)" }}>{stats.publicVerses}</p>
                  <p style={{ color: "var(--text-subtle)" }}>Verses</p>
                </div>
                <div className="w-px h-7" style={{ background: "var(--line)" }} />
                <div>
                  <p className="atelier-serif text-xl leading-none" style={{ color: "var(--accent)" }}>{stats.totalApplause}</p>
                  <p style={{ color: "var(--text-subtle)" }}>Applause</p>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={onNavigateStudio}
              className="atelier-btn-gold px-5 py-3 text-sm cursor-pointer"
            >
              Open Studio
            </button>
          </div>
        </div>
      </div>

      {/* Search & AI Mood Discovery bar */}
      <div className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: "var(--text-subtle)" }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                semanticMode
                  ? "Describe a feeling… e.g. 'quiet tea on a rainy evening' or 'chaand aur tanhai'"
                  : "Search verses, titles, authors, or tags..."
              }
              className="atelier-input w-full pl-10 pr-4 py-2.5 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => setSemanticMode((m) => !m)}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-medium cursor-pointer transition-all shrink-0"
            style={{
              borderColor: semanticMode ? "var(--accent)" : "var(--line)",
              background: semanticMode ? "var(--accent-soft)" : "var(--bg-elevated)",
              color: semanticMode ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Mood Search</span>
          </button>
          <button type="submit" className="atelier-btn-gold px-5 py-2.5 text-xs cursor-pointer shrink-0">
            Search
          </button>
        </form>

        {/* Filter rails */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setThemeFilter("")}
              className="px-3.5 py-1.5 rounded-full text-xs font-medium border shrink-0 cursor-pointer"
              style={{
                borderColor: themeFilter === "" ? "var(--accent)" : "var(--line)",
                background: themeFilter === "" ? "var(--accent-soft)" : "transparent",
                color: themeFilter === "" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              All Moods
            </button>
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setThemeFilter(themeFilter === t.id ? "" : t.id)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border shrink-0 cursor-pointer"
                style={{
                  borderColor: themeFilter === t.id ? t.accent : "var(--line)",
                  background: themeFilter === t.id ? "var(--accent-soft)" : "transparent",
                  color: themeFilter === t.id ? t.accent : "var(--text-muted)",
                }}
              >
                <span className="w-2 h-2 rounded-full" style={{ background: t.accent }} />
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={langFilter}
              onChange={(e) => setLangFilter(e.target.value)}
              className="atelier-input px-3 py-1.5 text-xs"
            >
              <option value="">All Languages</option>
              {LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="atelier-input px-3 py-1.5 text-xs"
            >
              <option value="trending">Trending</option>
              <option value="latest">Latest</option>
              <option value="liked">Most Applauded</option>
              <option value="remixed">Most Remixed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Gallery Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 animate-spin" style={{ color: "var(--accent)" }} />
        </div>
      ) : verses.length === 0 ? (
        <div className="text-center py-20 atelier-card space-y-3">
          <p className="atelier-serif text-2xl">No verses matched that silence.</p>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Try another mood filter or compose something original in the Studio.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 items-start">
          {verses.map((v, idx) => (
            <motion.article
              key={v.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: Math.min(idx * 0.03, 0.24) }}
              onClick={() => onOpenVerse(v)}
              className="group atelier-card overflow-hidden cursor-pointer flex flex-col hover:border-[var(--line-strong)] transition-all hover:-translate-y-1 shadow-sm hover:shadow-[var(--shadow-md)]"
            >
              <div className="relative overflow-hidden bg-black/20">
                <VersePoster
                  title={v.title}
                  authorName={v.authorName}
                  content={v.content}
                  translation={v.translation}
                  design={v.design}
                  scale={0.38}
                  className="transition-transform duration-500 group-hover:scale-[1.03]"
                />
                {v.similarityScore !== undefined && (
                  <span
                    className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md"
                    style={{ background: "rgba(14,13,12,0.72)", color: "var(--accent)" }}
                  >
                    {v.similarityScore}% match
                  </span>
                )}
                <span
                  className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[9px] font-medium uppercase tracking-wider backdrop-blur-md opacity-80 group-hover:opacity-100 transition-opacity"
                  style={{ background: "rgba(14,13,12,0.62)", color: "rgba(244,237,224,0.88)" }}
                >
                  {v.language}
                </span>
              </div>

              <div className="p-3.5 flex items-center justify-between gap-2 border-t" style={{ borderColor: "var(--line)" }}>
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{v.title || v.content.split("\n")[0]}</p>
                  <p className="text-[11px] truncate flex items-center gap-1" style={{ color: "var(--text-subtle)" }}>
                    {v.authorHandle && onOpenPoet ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenPoet(v.authorHandle!);
                        }}
                        className="hover:text-[var(--accent)] hover:underline cursor-pointer truncate"
                      >
                        {v.authorName}
                      </button>
                    ) : (
                      <span className="truncate">{v.authorName}</span>
                    )}
                    {v.authorTier === "pro" && (
                      <span
                        title="Verified Atelier Pro Poet"
                        className="shrink-0 text-[9px] font-bold px-1 rounded"
                        style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                      >
                        ✦
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => void handleLike(e, v)}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{ color: v.liked ? "var(--rose)" : "var(--text-muted)" }}
                  >
                    <Heart className={`w-3.5 h-3.5 ${v.liked ? "fill-current" : ""}`} />
                    <span>{v.likesCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => void handleBookmark(e, v)}
                    title="Bookmark"
                    className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{ color: v.bookmarked ? "var(--accent)" : "var(--text-muted)" }}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${v.bookmarked ? "fill-current" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemix(v);
                    }}
                    title="Remix in Studio"
                    className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-hover)]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Repeat2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      {hasMore && !semanticMode && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void loadMore()}
            className="atelier-btn-ghost px-6 py-2.5 text-xs flex items-center gap-2 cursor-pointer"
          >
            {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Load More Verses
          </button>
        </div>
      )}
    </div>
  );
}
