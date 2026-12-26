import { useRef, useState } from "react";
import {
  AudioWaveform,
  Copy,
  Feather,
  Globe2,
  Loader2,
  Palette,
  Play,
  Plus,
  Sparkles,
  Square,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  detectScript,
  FORMS,
  FONTS,
  LANGUAGES,
  QUICK_EMOJIS_AND_ORNAMENTS,
  STARTER_PROMPTS,
  THEMES,
} from "@shared/catalog";
import type {
  CraftAnalysis,
  DraftVerse,
  FormId,
  LanguageId,
  ThemeId,
} from "@shared/types";
import { api, ApiError, type AiQuotaMeta } from "@/lib/api";
import { ambientAudio, type SoundscapeId } from "@/lib/ambientAudio";

interface LeftPanelProps {
  draft: DraftVerse;
  onUpdate: (patch: Partial<DraftVerse>) => void;
  onUpdateDesign: (patch: Partial<DraftVerse["design"]>) => void;
  onApplyTheme: (theme: ThemeId) => void;
  onSaveLocal: () => void;
  onCreditsUpdated?: (creditsLeft: number) => void;
  onRequestUpgrade?: (reason: string) => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
  autoSaveLabel: string;
}

const AI_SPEAKERS = [
  { id: "asteria", label: "Asteria (Warm)" },
  { id: "luna", label: "Luna (Soft)" },
  { id: "orion", label: "Orion (Deep)" },
  { id: "arcas", label: "Arcas (Poetic)" },
];

const SOUNDSCAPES: Array<{ id: SoundscapeId; label: string }> = [
  { id: "rain", label: "Midnight Rain" },
  { id: "tanpura", label: "Tanpura Drone" },
  { id: "hearth", label: "Fireside" },
  { id: "wind", label: "Distant Wind" },
];

export function LeftPanel({
  draft,
  onUpdate,
  onUpdateDesign,
  onApplyTheme,
  onSaveLocal,
  onCreditsUpdated,
  onRequestUpgrade,
  toast,
  autoSaveLabel,
}: LeftPanelProps) {
  const [tab, setTab] = useState<"write" | "muse" | "craft">("write");
  const [showSymbols, setShowSymbols] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Muse AI state
  const [musePrompt, setMusePrompt] = useState("");
  const [museForm, setMuseForm] = useState<FormId>(draft.form);
  const [museLang, setMuseLang] = useState<LanguageId>(draft.language);
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{ title: string; verse: string; translation: string; tags: string[] } | null>(null);
  const [transTarget, setTransTarget] = useState<LanguageId>("english");

  // Craft & Audio state
  const [craft, setCraft] = useState<CraftAnalysis | null>(null);
  const [speaker, setSpeaker] = useState("asteria");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [volumes, setVolumes] = useState<Record<SoundscapeId, number>>({
    rain: 0,
    tanpura: 0,
    hearth: 0,
    wind: 0,
  });
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const script = detectScript(draft.content);
  const charCount = draft.content.length;
  const lineCount = draft.content ? draft.content.split("\n").length : 0;
  const wordCount = draft.content.trim() ? draft.content.trim().split(/\s+/).length : 0;

  const insertSymbol = (sym: string) => {
    const ta = textareaRef.current;
    if (!ta) {
      onUpdate({ content: draft.content + sym });
      return;
    }
    const start = ta.selectionStart ?? draft.content.length;
    const end = ta.selectionEnd ?? start;
    const next = draft.content.slice(0, start) + sym + draft.content.slice(end);
    onUpdate({ content: next });
    window.setTimeout(() => {
      ta.focus();
      ta.selectionStart = ta.selectionEnd = start + sym.length;
    }, 0);
  };

  const handleContentChange = (value: string, extraPatch: Partial<DraftVerse> = {}) => {
    const nextScript = detectScript(value);
    const currentFont = FONTS.find((f) => f.id === draft.design.fontId);
    if (nextScript === "arabic" && currentFont?.script !== "arabic") {
      onUpdateDesign({ fontId: "NotoNastaliqUrdu", lineHeight: 2.0 });
      onUpdate({ ...extraPatch, content: value, language: "urdu" });
      toast("Switched to Nastaliq font for Urdu script", "info");
    } else if (nextScript === "devanagari" && currentFont?.script !== "devanagari") {
      onUpdateDesign({ fontId: "NotoSerifDevanagari", lineHeight: 1.7 });
      onUpdate({ ...extraPatch, content: value, language: "hindi" });
      toast("Switched to Devanagari font", "info");
    } else {
      onUpdate({ ...extraPatch, content: value });
    }
  };

  const addTag = () => {
    const clean = tagInput.trim().toLowerCase().replace(/^#/, "").slice(0, 24);
    if (!clean || draft.tags.includes(clean) || draft.tags.length >= 8) {
      setTagInput("");
      return;
    }
    onUpdate({ tags: [...draft.tags, clean] });
    setTagInput("");
  };

  const syncAiQuota = (res: AiQuotaMeta) => {
    if (typeof res.creditsLeft === "number") onCreditsUpdated?.(res.creditsLeft);
    if (res.usedCredit) {
      toast(`Used 1 AI Spark credit (${res.creditsLeft ?? 0} left)`, "info");
    }
  };

  const handleAiErr = (e: unknown, fallback: string) => {
    const msg = e instanceof Error ? e.message : fallback;
    if (e instanceof ApiError && e.needsUpgrade && onRequestUpgrade) {
      onRequestUpgrade(msg);
      return;
    }
    toast(msg, "error");
  };

  const handleTransliterate = async (targetScript: "devanagari" | "urdu" | "latin") => {
    if (!draft.content.trim()) {
      toast("Write a line first to switch scripts.", "error");
      return;
    }
    setAiBusy(`script:${targetScript}`);
    try {
      const res = await api.aiTransliterate({ content: draft.content, targetScript });
      syncAiQuota(res);
      if (targetScript === "urdu") {
        onUpdateDesign({ fontId: "NotoNastaliqUrdu", lineHeight: 2.0 });
        onUpdate({ content: res.result, language: "urdu" });
        toast("Converted to Urdu Nastaliq script!", "success");
      } else if (targetScript === "devanagari") {
        onUpdateDesign({ fontId: "NotoSerifDevanagari", lineHeight: 1.7 });
        onUpdate({ content: res.result, language: "hindi" });
        toast("Converted to Devanagari script!", "success");
      } else {
        onUpdateDesign({ fontId: "CormorantGaramond", lineHeight: 1.55 });
        onUpdate({ content: res.result, language: "hinglish" });
        toast("Converted to Roman Hinglish!", "success");
      }
    } catch (e) {
      handleAiErr(e, "Could not convert script.");
    } finally {
      setAiBusy(null);
    }
  };

  const handleCompose = async () => {
    if (!musePrompt.trim()) {
      toast("Tell the Muse what your poem is about.", "error");
      return;
    }
    setAiBusy("compose");
    try {
      const res = await api.aiCompose({
        prompt: musePrompt,
        form: museForm,
        language: museLang,
        theme: draft.theme,
      });
      syncAiQuota(res);
      setAiResult({
        title: res.title,
        verse: res.verse,
        translation: res.translation,
        tags: res.tags,
      });
      toast("Fresh verse crafted by Workers AI", "success");
    } catch (e) {
      handleAiErr(e, "Muse AI failed");
    } finally {
      setAiBusy(null);
    }
  };

  const handleTransform = async (mode: "elevate" | "rhyme" | "shorten" | "deepen" | "continue" | "tags") => {
    if (!draft.content.trim()) {
      toast("Write a few lines first to refine them.", "error");
      return;
    }
    setAiBusy(mode);
    try {
      const res = await api.aiTransform({
        content: draft.content,
        mode,
        language: draft.language,
      });
      syncAiQuota(res);
      if (mode === "tags" && res.tags) {
        onUpdate({ tags: Array.from(new Set([...draft.tags, ...res.tags])).slice(0, 8) });
        toast("Suggested tags added", "success");
      } else if (mode === "continue" && res.result) {
        onUpdate({ content: `${draft.content.trim()}\n\n${res.result.trim()}` });
        toast("Next couplet woven in", "success");
      } else if (res.result) {
        onUpdate({ content: res.result.trim() });
        toast("Verse elevated", "success");
      }
    } catch (e) {
      handleAiErr(e, "Could not refine text");
    } finally {
      setAiBusy(null);
    }
  };

  const handleTranscreate = async () => {
    if (!draft.content.trim()) {
      toast("Write a verse first to translate.", "error");
      return;
    }
    setAiBusy("transcreate");
    try {
      const res = await api.aiTranscreate({ content: draft.content, targetLanguage: transTarget });
      syncAiQuota(res);
      onUpdate({ translation: res.translation });
      onUpdateDesign({ template: "bilingual" });
      toast("Bilingual poetic translation added!", "success");
    } catch (e) {
      handleAiErr(e, "Translation failed");
    } finally {
      setAiBusy(null);
    }
  };

  const handleStylePair = async () => {
    if (!draft.content.trim()) {
      toast("Write a verse first for style pairing.", "error");
      return;
    }
    setAiBusy("pair");
    try {
      const res = await api.aiStylePair({
        content: draft.content,
        language: draft.language,
      });
      syncAiQuota(res);
      const r = res.recommendation;
      onUpdate({ theme: r.theme });
      onUpdateDesign({
        theme: r.theme,
        fontId: r.fontId,
        textColor: r.textColor,
        accentColor: r.accentColor,
        template: r.template,
        particleEffect: r.particleEffect,
        backdrop: { type: "preset", presetId: r.presetId },
      });
      toast(r.rationale, "success");
    } catch (e) {
      handleAiErr(e, "Style pairing failed");
    } finally {
      setAiBusy(null);
    }
  };

  const handleAnalyzeCraft = async () => {
    if (!draft.content.trim()) {
      toast("Write a verse to analyze its craft.", "error");
      return;
    }
    setAiBusy("craft");
    try {
      const res = await api.aiCraft({ content: draft.content, language: draft.language });
      syncAiQuota(res);
      setCraft(res.analysis);
      toast("Craft analysis ready", "success");
    } catch (e) {
      handleAiErr(e, "Analysis failed");
    } finally {
      setAiBusy(null);
    }
  };

  const stopSpeech = () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const playBrowserSpeech = () => {
    if (!("speechSynthesis" in window)) {
      toast("Browser speech unavailable.", "error");
      return;
    }
    stopSpeech();
    const u = new SpeechSynthesisUtterance(draft.content);
    u.rate = 0.88;
    u.pitch = 0.98;
    if (script === "devanagari") u.lang = "hi-IN";
    else if (script === "arabic") u.lang = "ur-PK";
    else u.lang = "en-US";
    u.onend = () => setIsSpeaking(false);
    u.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(u);
  };

  const playNeuralVoice = async () => {
    if (!draft.content.trim()) {
      toast("Write a verse to recite aloud.", "error");
      return;
    }
    if (script !== "latin") {
      playBrowserSpeech();
      toast("Using regional voice for Devanagari/Urdu script", "info");
      return;
    }
    stopSpeech();
    setAiBusy("tts");
    try {
      const blob = await api.aiTtsBlob(draft.content, speaker);
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioElRef.current = audio;
      setIsSpeaking(true);
      audio.onended = () => {
        setIsSpeaking(false);
        URL.revokeObjectURL(url);
      };
      await audio.play();
      toast("Reciting with Deepgram Aura Neural Voice", "success");
    } catch {
      playBrowserSpeech();
      toast("Switched to browser voice narration", "info");
    } finally {
      setAiBusy(null);
    }
  };

  const setAmbient = (id: SoundscapeId, val: number) => {
    setVolumes((prev) => ({ ...prev, [id]: val }));
    ambientAudio.setVolume(id, val);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Crisp panel tabs */}
      <div className="flex items-center gap-1 p-2 border-b" style={{ borderColor: "var(--line)" }}>
        {(
          [
            { id: "write", label: "Write", icon: Feather },
            { id: "muse", label: "Muse AI", icon: Sparkles },
            { id: "craft", label: "Craft & Audio", icon: AudioWaveform },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-all cursor-pointer"
              style={{
                background: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Panel body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === "write" && (
          <>
            <div className="flex items-center justify-between text-[11px]" style={{ color: "var(--text-subtle)" }}>
              <span className="uppercase tracking-widest">Manuscript</span>
              <span className="flex items-center gap-1.5" style={{ color: "var(--sage)" }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: "var(--sage)" }} />
                {autoSaveLabel}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={draft.title}
                onChange={(e) => onUpdate({ title: e.target.value })}
                placeholder="Poem title (optional)"
                className="atelier-input px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={draft.authorName}
                onChange={(e) => onUpdate({ authorName: e.target.value })}
                placeholder="Pen name / Takhallus"
                className="atelier-input px-3 py-2 text-xs"
              />
            </div>

            <div className="relative">
              <textarea
                ref={textareaRef}
                dir={script === "arabic" ? "rtl" : "ltr"}
                rows={7}
                value={draft.content}
                onChange={(e) => handleContentChange(e.target.value)}
                placeholder={"Write your shayari, ghazal, or poem here...\n(Separate stanzas with a blank line for carousel slides)"}
                className="atelier-input w-full px-3.5 py-3 text-sm leading-relaxed resize-y"
                style={{
                  fontFamily:
                    script === "arabic"
                      ? "'Noto Nastaliq Urdu', serif"
                      : script === "devanagari"
                      ? "'Noto Serif Devanagari', serif"
                      : "inherit",
                  lineHeight: script === "arabic" ? 2.1 : 1.65,
                }}
              />
              <div className="flex flex-wrap items-center justify-between gap-1.5 mt-1.5 text-[11px]" style={{ color: "var(--text-subtle)" }}>
                <span>
                  {charCount} chars · {wordCount}w · {lineCount}l
                </span>
                <div className="flex items-center gap-1">
                  {draft.content.trim().length > 2 &&
                    (
                      [
                        { id: "devanagari" as const, label: "→ हिंदी" },
                        { id: "urdu" as const, label: "→ اردو" },
                        { id: "latin" as const, label: "→ Roman" },
                      ]
                    )
                      .filter((btn) => btn.id !== (script === "arabic" ? "urdu" : script))
                      .map((btn) => (
                        <button
                          key={btn.id}
                          type="button"
                          disabled={aiBusy !== null}
                          onClick={() => void handleTransliterate(btn.id)}
                          title={`Convert script to ${btn.id} (keeps exact words)`}
                          className="px-1.5 py-0.5 rounded-md border text-[10px] cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors disabled:opacity-50"
                          style={{ borderColor: "var(--line)" }}
                        >
                          {aiBusy === `script:${btn.id}` ? "…" : btn.label}
                        </button>
                      ))}
                  <button
                    type="button"
                    onClick={() => setShowSymbols((s) => !s)}
                    className="px-2 py-0.5 rounded-md border text-[11px] cursor-pointer hover:text-[var(--text)] transition-colors"
                    style={{ borderColor: "var(--line)" }}
                  >
                    ✦ Symbols
                  </button>
                </div>
              </div>
              {showSymbols && (
                <div className="mt-2 p-2 rounded-xl atelier-surface flex flex-wrap gap-1">
                  {QUICK_EMOJIS_AND_ORNAMENTS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => insertSymbol(s)}
                      className="w-7 h-7 rounded-lg text-sm flex items-center justify-center hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Starter sparks when empty */}
            {!draft.content.trim() && (
              <div className="space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                  Or begin with a spark
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_PROMPTS.map((sp) => (
                    <button
                      key={sp.label}
                      type="button"
                      onClick={() => {
                        onApplyTheme(sp.theme);
                        handleContentChange(sp.text);
                      }}
                      className="px-2.5 py-1.5 rounded-full text-[11px] border cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                      style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Bilingual translation optional field */}
            <div>
              <label className="block text-[11px] uppercase tracking-wider mb-1.5" style={{ color: "var(--text-subtle)" }}>
                Translation / Sub-line (Optional)
              </label>
              <textarea
                rows={2}
                value={draft.translation}
                onChange={(e) => onUpdate({ translation: e.target.value })}
                placeholder="Add an English or Hindi rendering for bilingual cards..."
                className="atelier-input w-full px-3 py-2 text-xs leading-relaxed resize-none"
              />
            </div>

            {/* Mood theme grid */}
            <div>
              <label className="block text-[11px] uppercase tracking-wider mb-2" style={{ color: "var(--text-subtle)" }}>
                Mood & Atmosphere
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {THEMES.map((t) => {
                  const active = draft.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onApplyTheme(t.id)}
                      className="p-2 rounded-xl border text-left transition-all cursor-pointer"
                      style={{
                        borderColor: active ? t.accent : "var(--line)",
                        background: active ? "var(--accent-soft)" : "var(--bg-input)",
                      }}
                    >
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: t.accent }} />
                        <span className="text-xs font-medium truncate">{t.label}</span>
                      </div>
                      <span className="text-[10px] block truncate" style={{ color: "var(--text-subtle)" }}>
                        {t.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Language & Form */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] uppercase tracking-wider mb-1" style={{ color: "var(--text-subtle)" }}>
                  Language
                </label>
                <select
                  value={draft.language}
                  onChange={(e) => onUpdate({ language: e.target.value as LanguageId })}
                  className="atelier-input w-full px-2.5 py-2 text-xs"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label} ({l.native})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider mb-1" style={{ color: "var(--text-subtle)" }}>
                  Form
                </label>
                <select
                  value={draft.form}
                  onChange={(e) => onUpdate({ form: e.target.value as FormId })}
                  className="atelier-input w-full px-2.5 py-2 text-xs"
                >
                  {FORMS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tags */}
            <div>
              <label className="block text-[11px] uppercase tracking-wider mb-1.5" style={{ color: "var(--text-subtle)" }}>
                Tags
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="monsoon, longing, chai..."
                  className="atelier-input flex-1 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={addTag}
                  className="atelier-btn-ghost px-2.5 py-1.5 text-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {draft.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {draft.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onUpdate({ tags: draft.tags.filter((t) => t !== tag) })}
                      className="px-2 py-0.5 rounded-full text-[11px] cursor-pointer hover:opacity-70"
                      style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                    >
                      #{tag} ×
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Quick action row */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (!draft.content.trim()) return toast("Nothing to copy yet.", "error");
                  void navigator.clipboard.writeText(draft.content);
                  toast("Verse text copied", "success");
                }}
                className="atelier-btn-ghost flex items-center justify-center gap-1.5 py-2 text-xs font-medium cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy Text
              </button>
              <button
                type="button"
                onClick={onSaveLocal}
                className="atelier-btn-gold flex items-center justify-center gap-1.5 py-2 text-xs cursor-pointer"
              >
                <Feather className="w-3.5 h-3.5" />
                Save Draft
              </button>
            </div>
          </>
        )}

        {tab === "muse" && (
          <>
            <div className="p-3 rounded-xl border space-y-2.5" style={{ borderColor: "var(--line)", background: "var(--bg-panel)" }}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                  Compose with Muse AI
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                  Free · Gemma 4
                </span>
              </div>
              <textarea
                rows={3}
                value={musePrompt}
                onChange={(e) => setMusePrompt(e.target.value)}
                placeholder="e.g., waiting at a quiet railway station in the monsoon with unread letters..."
                className="atelier-input w-full px-3 py-2 text-xs resize-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={museForm}
                  onChange={(e) => setMuseForm(e.target.value as FormId)}
                  className="atelier-input px-2 py-1.5 text-xs"
                >
                  {FORMS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <select
                  value={museLang}
                  onChange={(e) => setMuseLang(e.target.value as LanguageId)}
                  className="atelier-input px-2 py-1.5 text-xs"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleCompose}
                disabled={aiBusy !== null}
                className="atelier-btn-gold w-full py-2 text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {aiBusy === "compose" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Conjure Original Verse
              </button>
            </div>

            {aiResult && (
              <div className="p-3.5 rounded-xl border space-y-2.5" style={{ borderColor: "var(--accent)", background: "var(--accent-soft)" }}>
                {aiResult.title && <p className="text-[11px] uppercase tracking-widest" style={{ color: "var(--accent)" }}>{aiResult.title}</p>}
                <p className="text-sm whitespace-pre-line leading-relaxed atelier-editorial italic">{aiResult.verse}</p>
                {aiResult.translation && (
                  <p className="text-xs italic pt-2 border-t" style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}>
                    {aiResult.translation}
                  </p>
                )}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      handleContentChange(aiResult.verse, {
                        title: aiResult.title || draft.title,
                        translation: aiResult.translation,
                        language: museLang,
                        form: museForm,
                        tags: aiResult.tags.length ? aiResult.tags : draft.tags,
                      });
                      toast("Applied to canvas", "success");
                    }}
                    className="atelier-btn-gold flex-1 py-1.5 text-xs cursor-pointer"
                  >
                    Use on Canvas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdate({ content: draft.content ? `${draft.content.trim()}\n\n${aiResult.verse}` : aiResult.verse });
                      toast("Appended to verse", "success");
                    }}
                    className="atelier-btn-ghost px-3 py-1.5 text-xs cursor-pointer"
                  >
                    Append
                  </button>
                </div>
              </div>
            )}

            {/* Refine existing verse pills */}
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-wider flex items-center gap-1.5" style={{ color: "var(--text-subtle)" }}>
                <Wand2 className="w-3 h-3" /> Refine Your Draft
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: "elevate", label: "Elevate Imagery" },
                    { id: "rhyme", label: "Make It Rhyme" },
                    { id: "shorten", label: "Tighten for Reel" },
                    { id: "deepen", label: "Deepen Emotion" },
                    { id: "continue", label: "+ Next Couplet" },
                    { id: "tags", label: "Auto-Tag" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={aiBusy !== null}
                    onClick={() => handleTransform(m.id)}
                    className="atelier-btn-ghost py-2 px-2.5 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {aiBusy === m.id && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Poetic transcreation */}
            <div className="p-3 rounded-xl atelier-surface space-y-2">
              <p className="text-xs font-medium flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                Bilingual Transcreation
              </p>
              <div className="flex gap-2">
                <select
                  value={transTarget}
                  onChange={(e) => setTransTarget(e.target.value as LanguageId)}
                  className="atelier-input flex-1 px-2.5 py-1.5 text-xs"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      → {l.label} ({l.native})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={aiBusy !== null}
                  onClick={handleTranscreate}
                  className="atelier-btn-gold px-3 py-1.5 text-xs cursor-pointer disabled:opacity-50"
                >
                  {aiBusy === "transcreate" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Translate"}
                </button>
              </div>
            </div>

            {/* AI Art Direction Pairing */}
            <button
              type="button"
              disabled={aiBusy !== null}
              onClick={handleStylePair}
              className="w-full py-2.5 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-all cursor-pointer hover:border-[var(--accent)]"
              style={{ borderColor: "var(--line-strong)", color: "var(--text)" }}
            >
              {aiBusy === "pair" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Palette className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />}
              AI Auto-Style to Match My Poem
            </button>
          </>
        )}

        {tab === "craft" && (
          <>
            {/* Neural Voice Recitation */}
            <div className="p-3.5 rounded-xl atelier-surface space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                  Poetry Recitation Studio
                </span>
                <span className="text-[10px]" style={{ color: "var(--text-subtle)" }}>
                  Aura Neural TTS
                </span>
              </div>

              <select
                value={speaker}
                onChange={(e) => setSpeaker(e.target.value)}
                className="atelier-input w-full px-2.5 py-2 text-xs"
              >
                {AI_SPEAKERS.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.label}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                {!isSpeaking ? (
                  <button
                    type="button"
                    disabled={aiBusy === "tts"}
                    onClick={playNeuralVoice}
                    className="atelier-btn-gold flex-1 py-2 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {aiBusy === "tts" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    Recite Aloud
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopSpeech}
                    className="flex-1 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ background: "var(--rose)", color: "#fff" }}
                  >
                    <Square className="w-3 h-3 fill-current" />
                    Stop Recitation
                  </button>
                )}
                <button
                  type="button"
                  onClick={playBrowserSpeech}
                  className="atelier-btn-ghost px-3 py-2 text-xs cursor-pointer"
                  title="Local browser voice (best for Hindi / Urdu)"
                >
                  Local
                </button>
              </div>
            </div>

            {/* Zero-bandwidth Web Audio Ambient Soundscapes */}
            <div className="p-3.5 rounded-xl atelier-surface space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Ambient Mehfil Mixer</span>
                <button
                  type="button"
                  onClick={() => {
                    ambientAudio.stopAll();
                    setVolumes({ rain: 0, tanpura: 0, hearth: 0, wind: 0 });
                  }}
                  className="text-[11px] cursor-pointer hover:underline"
                  style={{ color: "var(--text-subtle)" }}
                >
                  Silence all
                </button>
              </div>
              {SOUNDSCAPES.map((sc) => (
                <div key={sc.id} className="space-y-1">
                  <div className="flex justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
                    <span>{sc.label}</span>
                    <span>{Math.round(volumes[sc.id] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={volumes[sc.id]}
                    onChange={(e) => setAmbient(sc.id, Number(e.target.value))}
                    className="atelier-range"
                  />
                </div>
              ))}
            </div>

            {/* AI Kaafiya & Meter Coach */}
            <div className="p-3.5 rounded-xl atelier-surface space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Craft & Kaafiya Coach</span>
                <button
                  type="button"
                  disabled={aiBusy !== null}
                  onClick={handleAnalyzeCraft}
                  className="atelier-btn-gold px-3 py-1 text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {aiBusy === "craft" && <Loader2 className="w-3 h-3 animate-spin" />}
                  Analyze
                </button>
              </div>

              {!craft ? (
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-subtle)" }}>
                  Inspect your poem&apos;s emotional resonance, imagery score, syllable cadence, rhyme scheme, and get tailored kaafiya suggestions.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-lg" style={{ background: "var(--bg-input)" }}>
                      <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>Resonance</p>
                      <p className="text-lg font-semibold atelier-serif" style={{ color: "var(--accent)" }}>
                        {craft.emotionalResonance}/100
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg" style={{ background: "var(--bg-input)" }}>
                      <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>Imagery</p>
                      <p className="text-lg font-semibold atelier-serif" style={{ color: "var(--sage)" }}>
                        {craft.imageryScore}/100
                      </p>
                    </div>
                  </div>
                  <p style={{ color: "var(--text-muted)" }}>
                    <strong style={{ color: "var(--text)" }}>Mood:</strong> {craft.mood} · <strong style={{ color: "var(--text)" }}>Rhyme:</strong> {craft.rhymeScheme}
                  </p>
                  <p className="leading-relaxed" style={{ color: "var(--text-muted)" }}>
                    {craft.rhythmNotes}
                  </p>
                  {craft.syllablesPerLine.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>Syllable Cadence</p>
                      <div className="flex items-end gap-1.5 h-10">
                        {craft.syllablesPerLine.map((n, i) => (
                          <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
                            <div
                              className="w-full rounded-t"
                              style={{
                                height: `${Math.min(100, Math.max(20, (n / 18) * 100))}%`,
                                background: "var(--accent)",
                                opacity: 0.78,
                              }}
                            />
                            <span className="text-[9px]" style={{ color: "var(--text-subtle)" }}>{n}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="p-2.5 rounded-lg italic" style={{ background: "var(--accent-soft)", color: "var(--text)" }}>
                    “{craft.elevationTip}”
                  </div>
                  {craft.kaafiyaSuggestions.length > 0 && (
                    <div>
                      <p className="text-[10px] uppercase tracking-wider mb-1.5" style={{ color: "var(--text-subtle)" }}>
                        Kaafiya / Rhymes (click to insert)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {craft.kaafiyaSuggestions.map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => onUpdate({ content: `${draft.content}${draft.content.endsWith(" ") ? "" : " "}${w}` })}
                            className="px-2 py-0.5 rounded-full border text-[11px] cursor-pointer hover:border-[var(--accent)]"
                            style={{ borderColor: "var(--line)" }}
                          >
                            {w}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Whisper-quiet atelier colophon imprint */}
      <div
        className="shrink-0 px-4 py-2 border-t flex items-center justify-between text-[10px]"
        style={{ borderColor: "var(--line)", color: "var(--text-subtle)" }}
      >
        <div className="flex items-center gap-2">
          <a href="/terms" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)]">Terms</a>
          <span>·</span>
          <a href="/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)]">Privacy</a>
          <span>·</span>
          <a href="/refunds" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--accent)]">Refunds</a>
        </div>
        <a
          href="https://rupraj.co.in"
          target="_blank"
          rel="noopener noreferrer"
          className="transition-colors hover:text-[var(--accent)]"
        >
          by <span style={{ color: "var(--accent)" }}>Rupraj ↗</span>
        </a>
      </div>
    </div>
  );
}
