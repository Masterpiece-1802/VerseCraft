import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  CalendarDays,
  Compass,
  ExternalLink,
  Feather,
  Moon,
  Radio,
  Search,
  Sparkles,
  Sun,
} from "lucide-react";

export type NavTab = "studio" | "discover" | "library" | "mehfil" | "daily";

interface CommandPaletteProps {
  open: boolean;
  uiTheme: "dark" | "light";
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
  onToggleTheme: () => void;
  onNewDraft: () => void;
}

export function CommandPalette({
  open,
  uiTheme,
  onClose,
  onNavigate,
  onToggleTheme,
  onNewDraft,
}: CommandPaletteProps) {
  const [q, setQ] = useState("");

  useEffect(() => {
    if (open) setQ("");
  }, [open]);

  const actions = [
    { id: "new", label: "New Blank Verse in Studio", icon: Sparkles, run: onNewDraft },
    { id: "studio", label: "Go to Studio Atelier", icon: Feather, run: () => onNavigate("studio") },
    { id: "discover", label: "Explore Discover Anthology", icon: Compass, run: () => onNavigate("discover") },
    { id: "library", label: "Open Library & Diwans", icon: BookOpen, run: () => onNavigate("library") },
    { id: "mehfil", label: "Enter Live Mehfil Room", icon: Radio, run: () => onNavigate("mehfil") },
    { id: "daily", label: "Read Today's Daily Verse", icon: CalendarDays, run: () => onNavigate("daily") },
    {
      id: "theme",
      label: uiTheme === "dark" ? "Switch to Washi Parchment (Light)" : "Switch to Midnight Ink (Dark)",
      icon: uiTheme === "dark" ? Sun : Moon,
      run: onToggleTheme,
    },
    {
      id: "rupraj",
      label: "Colophon — Crafted by Rupraj (rupraj.co.in)",
      icon: ExternalLink,
      run: () => window.open("https://rupraj.co.in", "_blank", "noopener,noreferrer"),
    },
  ];

  const filtered = actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center pt-24 p-4 bg-black/65 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg atelier-card overflow-hidden shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b" style={{ borderColor: "var(--line)" }}>
              <Search className="w-4 h-4" style={{ color: "var(--text-subtle)" }} />
              <input
                autoFocus
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Type a command or destination..."
                className="flex-1 bg-transparent text-sm outline-none"
                style={{ color: "var(--text)" }}
              />
              <kbd className="text-[10px] px-1.5 py-0.5 rounded border" style={{ borderColor: "var(--line)", color: "var(--text-subtle)" }}>
                ESC
              </kbd>
            </div>
            <div className="p-2 max-h-80 overflow-y-auto">
              {filtered.map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      a.run();
                      onClose();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-xs font-medium cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <Icon className="w-4 h-4" style={{ color: "var(--accent)" }} />
                    <span>{a.label}</span>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <p className="text-xs text-center py-6" style={{ color: "var(--text-subtle)" }}>
                  No matching commands.
                </p>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
