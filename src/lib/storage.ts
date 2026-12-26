import type { DraftVerse } from "@shared/types";
import { defaultDesign } from "@shared/catalog";

const DRAFTS_KEY = "vc_drafts_v2";
const ACTIVE_DRAFT_KEY = "vc_active_draft_v2";
const STREAK_KEY = "vc_writing_dates_v2";
const THEME_KEY = "vc_ui_theme_v2";

export function loadUiTheme(): "dark" | "light" {
  const v = localStorage.getItem(THEME_KEY);
  return v === "light" ? "light" : "dark";
}

export function saveUiTheme(theme: "dark" | "light"): void {
  localStorage.setItem(THEME_KEY, theme);
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0E0D0C" : "#FAF7F2");
}

export function createBlankDraft(): DraftVerse {
  return {
    id: crypto.randomUUID(),
    title: "",
    authorName: "",
    content: "",
    translation: "",
    language: "hinglish",
    theme: "nocturne",
    form: "shayari",
    tags: [],
    design: defaultDesign("nocturne"),
    updatedAt: Date.now(),
  };
}

export function loadDrafts(): DraftVerse[] {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DraftVerse[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDraftToList(draft: DraftVerse): DraftVerse[] {
  const list = loadDrafts();
  const idx = list.findIndex((d) => d.id === draft.id);
  const updated = { ...draft, updatedAt: Date.now() };
  if (idx >= 0) list[idx] = updated;
  else list.unshift(updated);
  const trimmed = list.slice(0, 60);
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(trimmed));
  } catch {
    // Strip large uploaded dataUrl if storage quota is tight
    const safe = trimmed.map((d) =>
      d.design.backdrop.type === "upload"
        ? { ...d, design: { ...d.design, backdrop: { type: "preset" as const, presetId: "obsidian-gold" } } }
        : d
    );
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(safe));
  }
  return trimmed;
}

export function deleteDraftFromList(id: string): DraftVerse[] {
  const next = loadDrafts().filter((d) => d.id !== id);
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
  return next;
}

export function loadActiveDraft(): DraftVerse {
  try {
    const raw = localStorage.getItem(ACTIVE_DRAFT_KEY);
    if (!raw) return createBlankDraft();
    return { ...createBlankDraft(), ...(JSON.parse(raw) as Partial<DraftVerse>) };
  } catch {
    return createBlankDraft();
  }
}

export function saveActiveDraft(draft: DraftVerse): void {
  try {
    const safe =
      draft.design.backdrop.type === "upload" && draft.design.backdrop.dataUrl.length > 900_000
        ? { ...draft, design: { ...draft.design, backdrop: { type: "preset" as const, presetId: "obsidian-gold" } } }
        : draft;
    localStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(safe));
  } catch {
    // Ignore quota overflow silently
  }
}

export function recordWritingDay(dateKey = new Date().toISOString().slice(0, 10)): string[] {
  const dates = loadWritingDays();
  if (!dates.includes(dateKey)) {
    dates.push(dateKey);
    dates.sort();
    localStorage.setItem(STREAK_KEY, JSON.stringify(dates.slice(-120)));
  }
  return dates;
}

export function loadWritingDays(): string[] {
  try {
    const raw = localStorage.getItem(STREAK_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function computeStreak(dates: string[]): number {
  if (dates.length === 0) return 0;
  const set = new Set(dates);
  let streak = 0;
  const d = new Date();
  while (true) {
    const key = d.toISOString().slice(0, 10);
    if (set.has(key)) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else if (streak === 0) {
      d.setDate(d.getDate() - 1);
      if (!set.has(d.toISOString().slice(0, 10))) break;
    } else {
      break;
    }
  }
  return streak;
}
