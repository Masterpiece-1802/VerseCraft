import { useEffect, useState } from "react";
import { CalendarDays, Feather, Flame, Loader2, Sparkles } from "lucide-react";
import type { DailyVerseRecord, ThemeId } from "@shared/types";
import { api } from "@/lib/api";
import { computeStreak, loadWritingDays } from "@/lib/storage";
import { VersePoster } from "@/components/ui/VersePoster";

interface DailyPageProps {
  onUsePrompt: (theme: ThemeId, promptTitle: string) => void;
  onRemixDaily: (daily: DailyVerseRecord) => void;
}

export function DailyPage({ onUsePrompt, onRemixDaily }: DailyPageProps) {
  const [today, setToday] = useState<DailyVerseRecord | null>(null);
  const [archive, setArchive] = useState<Array<{ date_key: string; title: string; content: string; theme: string; language: string; prompt_title: string }>>([]);
  const [loading, setLoading] = useState(true);

  const writingDays = loadWritingDays();
  const streak = computeStreak(writingDays);
  const daySet = new Set(writingDays);

  useEffect(() => {
    api
      .daily()
      .then((res) => {
        setToday(res.today);
        setArchive(res.archive);
      })
      .finally(() => setLoading(false));
  }, []);

  // Build 28-day writing heatmap grid
  const heatmapDays = Array.from({ length: 28 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (27 - i));
    const key = d.toISOString().slice(0, 10);
    return { key, active: daySet.has(key), label: d.getDate() };
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-6 h-6 animate-spin" style={{ color: "var(--accent)" }} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.26em] flex items-center gap-1.5" style={{ color: "var(--accent)" }}>
            <CalendarDays className="w-3.5 h-3.5" /> Daily Cron Edition · {today?.dateKey}
          </p>
          <h1 className="atelier-serif text-4xl sm:text-5xl mt-1">Verse of the Day</h1>
        </div>
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-2xl atelier-surface">
          <Flame className="w-4 h-4" style={{ color: "var(--accent)" }} />
          <div>
            <p className="text-sm font-semibold leading-none">{streak} day streak</p>
            <p className="text-[10px]" style={{ color: "var(--text-subtle)" }}>
              {writingDays.length} {writingDays.length === 1 ? "day" : "days"} written
            </p>
          </div>
        </div>
      </div>

      {today && (
        <div className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-6 items-start">
          <div className="atelier-card overflow-hidden shadow-[var(--shadow-lg)]">
            <VersePoster
              title={today.title}
              authorName="VerseCraft Daily"
              content={today.content}
              translation={today.translation}
              design={today.design}
              dateLabel={today.dateKey}
              scale={0.62}
            />
          </div>

          <div className="space-y-5">
            <div className="atelier-card p-6 sm:p-8 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-[0.22em]" style={{ color: "var(--accent)" }}>
                  Featured {today.language} · {today.theme}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                  Auto-composed via Cron + AI
                </span>
              </div>
              <h2 className="atelier-serif text-3xl sm:text-4xl">{today.title}</h2>
              <p className="atelier-editorial italic text-xl sm:text-2xl leading-relaxed whitespace-pre-line">
                {today.content}
              </p>
              {today.translation && (
                <p className="text-sm pt-3 border-t italic" style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}>
                  {today.translation}
                </p>
              )}
              <p className="text-xs" style={{ color: "var(--text-subtle)" }}>
                {today.authorNote}
              </p>
              <button
                type="button"
                onClick={() => onRemixDaily(today)}
                className="atelier-btn-gold px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Style &amp; Remix in Studio
              </button>
            </div>

            {/* Daily writing prompt */}
            <div className="atelier-card p-6 space-y-3" style={{ borderColor: "var(--line-strong)" }}>
              <p className="text-[11px] uppercase tracking-[0.22em]" style={{ color: "var(--accent)" }}>
                Today&apos;s Prompt
              </p>
              <h3 className="atelier-serif text-2xl">{today.promptTitle}</h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {today.promptBody}
              </p>
              <button
                type="button"
                onClick={() => onUsePrompt(today.theme, today.promptTitle)}
                className="atelier-btn-ghost px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Feather className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                Write This in Studio
              </button>
            </div>

            {/* 28-day writing ritual heatmap */}
            <div className="atelier-card p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">28-Day Writing Ritual</span>
                <span style={{ color: "var(--text-subtle)" }}>Saved locally on this device</span>
              </div>
              <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
                {heatmapDays.map((day) => (
                  <div
                    key={day.key}
                    title={day.key}
                    className="aspect-square rounded-md flex items-center justify-center text-[9px]"
                    style={{
                      background: day.active ? "var(--accent)" : "var(--bg-panel)",
                      color: day.active ? "var(--accent-ink)" : "var(--text-subtle)",
                      border: "1px solid var(--line)",
                    }}
                  >
                    {day.label}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {archive.length > 1 && (
        <div className="space-y-3">
          <h3 className="atelier-serif text-2xl">Recent Editions</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {archive.slice(1).map((item) => (
              <div key={item.date_key} className="atelier-card p-4 space-y-1.5">
                <p className="text-[10px] uppercase tracking-widest" style={{ color: "var(--accent)" }}>{item.date_key}</p>
                <p className="atelier-serif text-xl">{item.title}</p>
                <p className="text-xs line-clamp-2 whitespace-pre-line" style={{ color: "var(--text-muted)" }}>{item.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
