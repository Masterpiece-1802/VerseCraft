import { useEffect, useState } from "react";
import {
  BookOpen,
  Copy,
  Download,
  Feather,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { THEMES } from "@shared/catalog";
import type {
  DiwanRecord,
  DraftVerse,
  ThemeId,
  UserProfile,
  VerseRecord,
} from "@shared/types";
import { api } from "@/lib/api";
import { VersePoster } from "@/components/ui/VersePoster";

interface LibraryPageProps {
  user: UserProfile | null;
  drafts: DraftVerse[];
  onOpenDraft: (draft: DraftVerse) => void;
  onDeleteDraft: (id: string) => void;
  onOpenVerse: (verse: VerseRecord) => void;
  onRequestAuth: () => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
}

export function LibraryPage({
  user,
  drafts,
  onOpenDraft,
  onDeleteDraft,
  onOpenVerse,
  onRequestAuth,
  toast,
}: LibraryPageProps) {
  const [tab, setTab] = useState<"drafts" | "mine" | "bookmarks" | "diwans">("drafts");
  const [myVerses, setMyVerses] = useState<VerseRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<VerseRecord[]>([]);
  const [diwans, setDiwans] = useState<DiwanRecord[]>([]);
  const [selectedDiwan, setSelectedDiwan] = useState<DiwanRecord | null>(null);
  const [diwanVerses, setDiwanVerses] = useState<VerseRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Create diwan form
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTheme, setNewTheme] = useState<ThemeId>("nocturne");

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      api.listVerses({ mine: 1, limit: 50 }),
      api.listVerses({ bookmarked: 1, limit: 50 }),
      api.listDiwans(),
    ])
      .then(([m, b, d]) => {
        setMyVerses(m.verses);
        setBookmarks(b.verses);
        setDiwans(d.diwans);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  const activeExportItems = () => {
    if (tab === "drafts") {
      return drafts.map((d) => ({ title: d.title, content: d.content, translation: d.translation, theme: d.theme }));
    }
    const source = tab === "bookmarks" ? bookmarks : tab === "diwans" && selectedDiwan ? diwanVerses : myVerses;
    return source.map((v) => ({
      title: v.title,
      content: v.content,
      translation: v.translation,
      theme: v.theme,
    }));
  };

  const exportMarkdownBook = () => {
    const items = activeExportItems();
    if (items.length === 0) return toast("No verses in this view to export.", "info");
    const bookHeading = tab === "diwans" && selectedDiwan ? selectedDiwan.title : "VerseCraft Anthology";
    const md = [
      `# ${bookHeading}`,
      `Exported ${new Date().toLocaleDateString()}`,
      "",
      ...items.flatMap((it, i) => [
        `## ${i + 1}. ${it.title || "Untitled Verse"} *(${it.theme})*`,
        "",
        it.content.split("\n").map((l) => `> ${l}`).join("\n"),
        "",
        ...(it.translation ? [`*${it.translation}*`, ""] : []),
        "---",
        "",
      ]),
    ].join("\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `versecraft-anthology-${Date.now()}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast("Exported anthology as Markdown book!", "success");
  };

  const copyAll = () => {
    const items = activeExportItems().map((it) => `${it.title ? it.title + "\n" : ""}${it.content}`);
    if (items.length === 0) return toast("Nothing to copy.", "info");
    void navigator.clipboard.writeText(items.join("\n\n— ✦ —\n\n"));
    toast(`Copied ${items.length} verses to clipboard!`, "success");
  };

  const handleCreateDiwan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      const res = await api.createDiwan({
        title: newTitle.trim(),
        description: newDesc.trim(),
        coverTheme: newTheme,
        isPublic: false,
      });
      setDiwans((prev) => [res.diwan, ...prev]);
      setNewTitle("");
      setNewDesc("");
      toast("Created new Diwan anthology", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to create Diwan", "error");
    }
  };

  const openDiwan = async (d: DiwanRecord) => {
    setSelectedDiwan(d);
    setDiwanVerses([]);
    setLoading(true);
    try {
      const res = await api.diwanVerses(d.id);
      setDiwanVerses(res.verses);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not open Diwan.", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.26em] mb-1" style={{ color: "var(--accent)" }}>
            Personal Collection
          </p>
          <h1 className="atelier-serif text-4xl">Library & Diwans</h1>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={copyAll} className="atelier-btn-ghost px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
            <Copy className="w-3.5 h-3.5" /> Copy All
          </button>
          <button type="button" onClick={exportMarkdownBook} className="atelier-btn-gold px-3.5 py-2 text-xs flex items-center gap-1.5 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Export Book (.md)
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b pb-3 overflow-x-auto no-scrollbar" style={{ borderColor: "var(--line)" }}>
        {(
          [
            { id: "drafts", label: `Drafts (${drafts.length})` },
            { id: "mine", label: `Published (${myVerses.length})` },
            { id: "bookmarks", label: `Bookmarks (${bookmarks.length})` },
            { id: "diwans", label: `Diwans (${diwans.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setSelectedDiwan(null);
            }}
            className="px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer shrink-0 transition-colors"
            style={{
              background: tab === t.id ? "var(--accent-soft)" : "transparent",
              color: tab === t.id ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Cloud prompt banner when guest */}
      {!user && tab !== "drafts" && (
        <div className="atelier-card p-8 text-center space-y-3">
          <BookOpen className="w-8 h-8 mx-auto" style={{ color: "var(--accent)" }} />
          <p className="atelier-serif text-2xl">Sync your anthology across every device</p>
          <p className="text-sm max-w-md mx-auto" style={{ color: "var(--text-muted)" }}>
            Claim a free VerseCraft pen name to publish private or public verses, bookmark favorites, and curate custom Diwans in Cloudflare D1.
          </p>
          <button type="button" onClick={onRequestAuth} className="atelier-btn-gold px-5 py-2.5 text-sm cursor-pointer">
            Claim Pen Name
          </button>
        </div>
      )}

      {tab === "drafts" && (
        drafts.length === 0 ? (
          <div className="atelier-card p-12 text-center space-y-2">
            <Feather className="w-7 h-7 mx-auto" style={{ color: "var(--accent)" }} />
            <p className="atelier-serif text-2xl">Your desk is clear</p>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              Click &ldquo;Save Draft&rdquo; in the Studio to keep poems safely here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 items-start">
            {drafts.map((d) => (
              <div
                key={d.id}
                onClick={() => onOpenDraft(d)}
                className="atelier-card overflow-hidden cursor-pointer group hover:border-[var(--line-strong)] transition-all"
              >
                <VersePoster
                  title={d.title}
                  authorName={d.authorName || "Draft"}
                  content={d.content}
                  translation={d.translation}
                  design={d.design}
                  scale={0.34}
                />
                <div className="p-3 flex items-center justify-between border-t" style={{ borderColor: "var(--line)" }}>
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{d.title || "Untitled Draft"}</p>
                    <p className="text-[11px]" style={{ color: "var(--text-subtle)" }}>
                      {new Date(d.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDraft(d.id);
                    }}
                    className="p-1.5 rounded-lg hover:bg-[var(--rose-soft)] hover:text-[var(--rose)] cursor-pointer"
                    style={{ color: "var(--text-subtle)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {user && loading && (
        <div className="flex justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin" style={{ color: "var(--accent)" }} />
        </div>
      )}

      {user && !loading && (tab === "mine" || tab === "bookmarks") && (
        (() => {
          const list = tab === "mine" ? myVerses : bookmarks;
          if (list.length === 0) {
            return (
              <div className="atelier-card p-12 text-center space-y-2">
                <p className="atelier-serif text-2xl">
                  {tab === "mine" ? "No published verses yet" : "No bookmarks yet"}
                </p>
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                  {tab === "mine"
                    ? "Publish from Studio Export tab to receive a live shareable link."
                    : "Tap the bookmark icon on any poem in Discover."}
                </p>
              </div>
            );
          }
          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 items-start">
              {list.map((v) => (
                <div
                  key={v.id}
                  onClick={() => onOpenVerse(v)}
                  className="atelier-card overflow-hidden cursor-pointer hover:border-[var(--line-strong)] transition-all"
                >
                  <VersePoster title={v.title} authorName={v.authorName} content={v.content} translation={v.translation} design={v.design} scale={0.34} />
                  <div className="p-3 flex items-center justify-between border-t" style={{ borderColor: "var(--line)" }}>
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{v.title || v.content.split("\n")[0]}</p>
                      <p className="text-[11px]" style={{ color: "var(--text-subtle)" }}>
                        {v.visibility} · {v.likesCount} applause
                      </p>
                    </div>
                    {tab === "mine" && (
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          try {
                            await api.deleteVerse(v.id);
                            setMyVerses((prev) => prev.filter((x) => x.id !== v.id));
                            setBookmarks((prev) => prev.filter((x) => x.id !== v.id));
                            setDiwanVerses((prev) => prev.filter((x) => x.id !== v.id));
                            toast("Verse deleted", "info");
                          } catch (err) {
                            toast(err instanceof Error ? err.message : "Could not delete verse.", "error");
                          }
                        }}
                        className="p-1.5 rounded-lg hover:bg-[var(--rose-soft)] hover:text-[var(--rose)] cursor-pointer"
                        style={{ color: "var(--text-subtle)" }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })()
      )}

      {user && !loading && tab === "diwans" && (
        selectedDiwan ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSelectedDiwan(null)}
              className="text-xs underline cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              ← Back to all Diwans
            </button>
            <h2 className="atelier-serif text-3xl">{selectedDiwan.title}</h2>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>{selectedDiwan.description}</p>
            {diwanVerses.length === 0 ? (
              <div className="atelier-card p-10 text-center space-y-2">
                <p className="atelier-serif text-xl">This Diwan is waiting for its first verse</p>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                  Open any poem in Discover or your Published tab and pick &ldquo;{selectedDiwan.title}&rdquo; from &ldquo;Add to Diwan…&rdquo;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-start">
                {diwanVerses.map((v) => (
                  <div key={v.id} onClick={() => onOpenVerse(v)} className="atelier-card overflow-hidden cursor-pointer">
                    <VersePoster title={v.title} authorName={v.authorName} content={v.content} translation={v.translation} design={v.design} scale={0.34} />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <form onSubmit={handleCreateDiwan} className="atelier-card p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                + New Diwan (Collection)
              </p>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Monsoon Letters"
                className="atelier-input w-full px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short dedication or note..."
                className="atelier-input w-full px-3 py-2 text-xs resize-none"
              />
              <select
                value={newTheme}
                onChange={(e) => setNewTheme(e.target.value as ThemeId)}
                className="atelier-input w-full px-3 py-2 text-xs"
              >
                {THEMES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label} Cover</option>
                ))}
              </select>
              <button type="submit" className="atelier-btn-gold w-full py-2 text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Create Diwan
              </button>
            </form>

            {diwans.map((d) => {
              const tMeta = THEMES.find((t) => t.id === d.coverTheme) ?? THEMES[0];
              return (
                <div
                  key={d.id}
                  onClick={() => void openDiwan(d)}
                  className="atelier-card p-5 flex flex-col justify-between cursor-pointer hover:border-[var(--accent)] transition-all min-h-[180px]"
                  style={{
                    background: `linear-gradient(155deg, ${tMeta.swatch}, var(--bg-elevated))`,
                  }}
                >
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.2em]" style={{ color: tMeta.accent }}>
                      Diwan · {d.verseCount} {d.verseCount === 1 ? "verse" : "verses"}
                    </p>
                    <h3 className="atelier-serif text-2xl mt-2">{d.title}</h3>
                    {d.description && (
                      <p className="text-xs mt-1.5 line-clamp-2" style={{ color: "var(--text-muted)" }}>
                        {d.description}
                      </p>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        try {
                          await api.deleteDiwan(d.id);
                          setDiwans((prev) => prev.filter((x) => x.id !== d.id));
                          toast("Diwan deleted", "info");
                        } catch (err) {
                          toast(err instanceof Error ? err.message : "Could not delete Diwan.", "error");
                        }
                      }}
                      className="p-1.5 rounded-lg hover:bg-[var(--rose-soft)] hover:text-[var(--rose)] cursor-pointer"
                      style={{ color: "var(--text-subtle)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
