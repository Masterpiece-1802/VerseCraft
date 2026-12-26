import { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Copy,
  Crown,
  Download,
  Frame,
  Image as ImageIcon,
  Italic,
  Layers,
  Loader2,
  Lock,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  Type,
  Underline,
  Upload,
  Video,
} from "lucide-react";
import {
  AI_BACKDROP_STYLES,
  BACKDROP_PRESETS,
  COLOR_PALETTES,
  detectScript,
  FONTS,
  ORNAMENTS,
  TEMPLATES,
} from "@shared/catalog";
import type {
  BorderStyleId,
  BrandKit,
  DraftVerse,
  EntitlementSummary,
  ParticleEffectId,
  VerseRecord,
} from "@shared/types";
import { api, ApiError } from "@/lib/api";
import {
  exportAnimatedWebm,
  exportOgThumbnailDataUrl,
  exportVerseBlob,
  splitIntoSlides,
} from "@/lib/canvasRenderer";
import { buildZipBlob } from "@/lib/zipBuilder";

interface RightPanelProps {
  draft: DraftVerse;
  entitlement?: EntitlementSummary | null;
  onUpdate: (patch: Partial<DraftVerse>) => void;
  onUpdateDesign: (patch: Partial<DraftVerse["design"]>) => void;
  onPublished: (verse: VerseRecord) => void;
  onEntitled: (ent: EntitlementSummary) => void;
  onCreditsUpdated?: (creditsLeft: number) => void;
  onRequestUpgrade: (reason: string) => void;
  toast: (msg: string, tone?: "success" | "info" | "error") => void;
}

const BORDERS: Array<{ id: BorderStyleId; label: string }> = [
  { id: "none", label: "None" },
  { id: "hairline", label: "Hairline" },
  { id: "double", label: "Double" },
  { id: "ornate", label: "Ornate" },
  { id: "matte", label: "Matte" },
];

const PARTICLES: Array<{ id: ParticleEffectId; label: string }> = [
  { id: "none", label: "Still" },
  { id: "goldDust", label: "Gold Dust" },
  { id: "rain", label: "Rain" },
  { id: "fireflies", label: "Fireflies" },
  { id: "petals", label: "Petals" },
];

const FONT_GROUPS = [
  { id: "editorial", label: "Editorial" },
  { id: "calligraphy", label: "Calligraphy" },
  { id: "devanagari", label: "Hindi / Marathi" },
  { id: "urdu", label: "Urdu" },
  { id: "modern", label: "Mono" },
] as const;

export function RightPanel({
  draft,
  entitlement,
  onUpdate,
  onUpdateDesign,
  onPublished,
  onEntitled,
  onCreditsUpdated,
  onRequestUpgrade,
  toast,
}: RightPanelProps) {
  const [tab, setTab] = useState<"backdrop" | "type" | "frame" | "export">("backdrop");
  const [fontGroup, setFontGroup] = useState<string>("editorial");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [recentBackdrops, setRecentBackdrops] = useState<Array<{ key: string; prompt: string; url: string }>>([]);
  const [exportFormat, setExportFormat] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const [exportScale, setExportScale] = useState<1 | 2>(1);
  const [reelWithVoice, setReelWithVoice] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<"public" | "unlisted" | "private">("public");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [kitName, setKitName] = useState("");
  const [customFonts, setCustomFonts] = useState<Array<{ id: string; name: string; family: string }>>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const fontFileRef = useRef<HTMLInputElement | null>(null);

  const hasUnlock = Boolean(entitlement?.hasWatermarkUnlock);
  const isPro = Boolean(entitlement?.isActivePro);
  const b = draft.design.backdrop;
  const selectedPreset =
    b.type === "preset" ? BACKDROP_PRESETS.find((p) => p.id === b.presetId) : undefined;
  const usingProPreset = Boolean(selectedPreset?.proOnly);

  useEffect(() => {
    if (tab === "backdrop") {
      api.recentAiBackdrops().then((r) => setRecentBackdrops(r.backdrops)).catch(() => {});
    }
  }, [tab]);

  const d = draft.design;
  const dateLabel = new Date(draft.updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const renderInput = {
    title: draft.title,
    authorName: draft.authorName || "Anonymous",
    content: draft.content,
    translation: draft.translation,
    design: d,
    dateLabel,
    canCustomizeWatermark: hasUnlock,
  };

  const handleAiBackdrop = async (promptOverride?: string) => {
    const prompt = (promptOverride || aiPrompt || (draft.content ? `Moody poetic artwork inspired by: ${draft.content.slice(0, 180)}` : "")).trim();
    if (!prompt) {
      toast("Describe the mood or scene you want painted.", "error");
      return;
    }
    setAiGenerating(true);
    try {
      const res = await api.aiBackdrop({ prompt, theme: draft.theme });
      if (typeof res.creditsLeft === "number") onCreditsUpdated?.(res.creditsLeft);
      onUpdateDesign({
        backdrop: { type: "media", key: res.key, url: res.url, prompt },
        overlayOpacity: Math.max(d.overlayOpacity, 36),
      });
      setRecentBackdrops((prev) => [{ key: res.key, prompt, url: res.url }, ...prev.filter((b) => b.key !== res.key)].slice(0, 12));
      if (res.usedCredit) {
        toast(`Bespoke art painted! Used 1 AI Spark credit (${res.creditsLeft ?? 0} left)`, "success");
      } else {
        toast(res.cached ? "Loaded cached AI artwork (0 neurons used!)" : "Bespoke Flux artwork painted!", "success");
      }
    } catch (e) {
      if (e instanceof ApiError && e.needsUpgrade) {
        onRequestUpgrade(e.message);
      } else {
        toast(e instanceof Error ? e.message : "Could not generate backdrop.", "error");
      }
    } finally {
      setAiGenerating(false);
    }
  };

  const handleFontUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!hasUnlock) {
      onRequestUpgrade("Upload custom .ttf / .otf / .woff2 calligraphy fonts with Signature Pass (₹149 once)!");
      return;
    }
    try {
      const cleanName = file.name.replace(/\.(ttf|otf|woff2?)$/i, "").replace(/[^a-zA-Z0-9 ]/g, " ").trim().slice(0, 28) || "Custom Font";
      const family = `VC_${Date.now().toString(36)}`;
      const buf = await file.arrayBuffer();
      const face = new FontFace(family, buf);
      await face.load();
      document.fonts.add(face);
      const id = `custom:${family}`;
      setCustomFonts((prev) => [{ id, name: cleanName, family: `'${family}', Georgia, serif` }, ...prev].slice(0, 6));
      onUpdateDesign({ fontId: id });
      toast(`Loaded custom font "${cleanName}" locally (instant · ₹0 server cost)`, "success");
    } catch {
      toast("Could not load font file. Try a valid .ttf, .otf, or .woff2.", "error");
    }
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Please choose an image file.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onUpdateDesign({
          backdrop: { type: "upload", dataUrl: reader.result },
          overlayOpacity: Math.max(d.overlayOpacity, 32),
        });
        toast("Custom backdrop loaded", "success");
      }
    };
    reader.readAsDataURL(file);
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleDownload = async () => {
    if (!draft.content.trim()) return toast("Write your verse before exporting.", "error");
    if (exportScale === 2 && !hasUnlock) {
      onRequestUpgrade("Upgrade to Signature Pass (₹149 once) to export crisp 2160p Ultra-HD artwork.");
      return;
    }
    if (usingProPreset && !hasUnlock) {
      onRequestUpgrade(`"${selectedPreset?.name}" is part of the exclusive Festival & Shaadi Gold-Foil Pack — unlock all 8 with Signature Pass (₹149 once)!`);
      return;
    }
    setExporting("download");
    try {
      const blob = await exportVerseBlob(renderInput, exportFormat, exportScale);
      const ext = exportFormat.split("/")[1];
      downloadBlob(blob, `versecraft-${(draft.title || "poem").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}.${ext}`);
      toast("High-resolution card downloaded!", "success");
    } catch {
      toast("Export failed. Try PNG format.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleCopyImage = async () => {
    if (!draft.content.trim()) return toast("Write your verse first.", "error");
    if (usingProPreset && !hasUnlock) {
      onRequestUpgrade(`"${selectedPreset?.name}" is part of the Festival & Shaadi Gold-Foil Pack — unlock all 8 with Signature Pass (₹149 once)!`);
      return;
    }
    setExporting("copyImg");
    try {
      const blob = await exportVerseBlob(renderInput, "image/png", 1);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast("Card image copied to clipboard!", "success");
    } catch {
      toast("Image copy unsupported in this browser — use Download.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleCarousel = async () => {
    const slides = splitIntoSlides(draft.content);
    if (slides.length <= 1) {
      toast("Separate stanzas with a blank line to export a carousel.", "info");
      return;
    }
    if (usingProPreset && !hasUnlock) {
      onRequestUpgrade(`"${selectedPreset?.name}" is part of the Festival & Shaadi Gold-Foil Pack — unlock all 8 with Signature Pass (₹149 once)!`);
      return;
    }
    setExporting("carousel");
    try {
      if (hasUnlock) {
        // Signature / Pro: single clean .ZIP carousel bundle!
        const entries: Array<{ name: string; data: Uint8Array }> = [];
        for (let i = 0; i < slides.length; i++) {
          const blob = await exportVerseBlob(
            {
              ...renderInput,
              content: slides[i],
              translation: i === slides.length - 1 ? renderInput.translation : "",
              slideBadge: `${i + 1} / ${slides.length}`,
            },
            "image/png",
            exportScale
          );
          entries.push({
            name: `slide-${String(i + 1).padStart(2, "0")}.png`,
            data: new Uint8Array(await blob.arrayBuffer()),
          });
        }
        downloadBlob(buildZipBlob(entries), `versecraft-carousel-${slides.length}-slides.zip`);
        toast(`Downloaded ${slides.length}-slide carousel bundle (.ZIP)!`, "success");
      } else {
        for (let i = 0; i < slides.length; i++) {
          const blob = await exportVerseBlob(
            {
              ...renderInput,
              content: slides[i],
              translation: i === slides.length - 1 ? renderInput.translation : "",
              slideBadge: `${i + 1} / ${slides.length}`,
            },
            "image/png",
            1
          );
          downloadBlob(blob, `versecraft-slide-${i + 1}-of-${slides.length}.png`);
        }
        toast(`Downloaded ${slides.length} carousel slides!`, "success");
      }
    } catch {
      toast("Carousel export failed.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleVideo = async () => {
    if (!draft.content.trim()) return toast("Write your verse first.", "error");
    if (!isPro) {
      onRequestUpgrade("Watermark-free animated Reel loops (.webm) are included in Atelier Pro (₹299/yr — just ₹25/mo)!");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      toast("Animated export not supported in this browser.", "error");
      return;
    }
    setExporting("video");
    try {
      let voiceBlob: Blob | undefined;
      let bakedVoice = false;
      if (reelWithVoice && detectScript(draft.content) === "latin") {
        try {
          voiceBlob = await api.aiTtsBlob(draft.content.slice(0, 420), "asteria");
          bakedVoice = true;
        } catch {
          // Proceed silently with visual motion loop
        }
      }
      const blob = await exportAnimatedWebm(renderInput, 3600, voiceBlob);
      downloadBlob(blob, `versecraft-reel-${Date.now()}.webm`);
      toast(bakedVoice ? "Animated WebM Reel with voice narration saved!" : "Animated WebM Reel loop saved!", "success");
    } catch {
      toast("Video export unavailable in this browser.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleSaveBrandKit = async () => {
    if (!hasUnlock) {
      onRequestUpgrade("Save reusable Brand Kits with your custom @handle, font & palette via Signature Pass (₹149 once)!");
      return;
    }
    if (!kitName.trim()) {
      toast("Give your Brand Kit a short name.", "error");
      return;
    }
    const existing = entitlement?.brandKits ?? [];
    const newKit: BrandKit = {
      id: crypto.randomUUID(),
      name: kitName.trim().slice(0, 40),
      authorName: draft.authorName,
      customSignature: d.customSignature || "",
      fontId: d.fontId,
      textColor: d.textColor,
      accentColor: d.accentColor,
      template: d.template,
      backdrop: d.backdrop.type === "upload" ? { type: "preset", presetId: "obsidian-gold" } : d.backdrop,
    };
    try {
      const res = await api.saveBrandKits({
        customSignature: d.customSignature || "",
        brandKits: [newKit, ...existing].slice(0, isPro ? 20 : 3),
      });
      onEntitled(res.entitlement);
      setKitName("");
      toast(`Saved Brand Kit "${newKit.name}"`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save Brand Kit.", "error");
    }
  };

  const handleDeleteBrandKit = async (id: string) => {
    const next = (entitlement?.brandKits ?? []).filter((k) => k.id !== id);
    try {
      const res = await api.saveBrandKits({
        customSignature: d.customSignature || "",
        brandKits: next,
      });
      onEntitled(res.entitlement);
      toast("Brand Kit removed", "info");
    } catch {
      toast("Could not delete Brand Kit", "error");
    }
  };

  const handlePublish = async () => {
    if (!draft.content.trim()) return toast("Write a verse before publishing.", "error");
    setExporting("publish");
    try {
      const thumbnailDataUrl = await exportOgThumbnailDataUrl(renderInput).catch(() => undefined);
      const res = await api.publishVerse({
        title: draft.title,
        authorName: draft.authorName || "Anonymous",
        content: draft.content,
        translation: draft.translation,
        language: draft.language,
        theme: draft.theme,
        form: draft.form,
        tags: draft.tags,
        design: d,
        visibility,
        thumbnailDataUrl,
      });
      const fullUrl = `${window.location.origin}${res.shareUrl}`;
      setShareUrl(fullUrl);
      onUpdate({ cloudId: res.verse.id, cloudSlug: res.slug });
      onPublished(res.verse);
      toast("Published to VerseCraft with live OG share link!", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Publish failed.", "error");
    } finally {
      setExporting(null);
    }
  };

  const handleNativeShare = async () => {
    if (!draft.content.trim()) return toast("Write a verse first.", "error");
    if (usingProPreset && !hasUnlock) {
      onRequestUpgrade(`"${selectedPreset?.name}" is part of the Festival & Shaadi Gold-Foil Pack — unlock all 8 with Signature Pass (₹149 once)!`);
      return;
    }
    try {
      const blob = await exportVerseBlob(renderInput, "image/png", 1);
      const file = new File([blob], "versecraft.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: draft.title || "VerseCraft",
          text: draft.content,
        });
        return;
      }
    } catch {
      // Fallback to WhatsApp link
    }
    const text = encodeURIComponent(`${draft.content}\n\n${shareUrl || window.location.origin}`);
    window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
  };

  const slidesCount = splitIntoSlides(draft.content).length;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Right panel tabs */}
      <div className="flex items-center gap-1 p-2 border-b" style={{ borderColor: "var(--line)" }}>
        {(
          [
            { id: "backdrop", label: "Art", icon: ImageIcon },
            { id: "type", label: "Type", icon: Type },
            { id: "frame", label: "Frame", icon: Frame },
            { id: "export", label: "Export", icon: Share2 },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="flex-1 flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer"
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

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === "backdrop" && (
          <>
            {/* Workers AI Flux Art Generator */}
            <div className="p-3 rounded-xl atelier-surface space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                  AI Art Studio
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                  Flux Schnell
                </span>
              </div>
              <textarea
                rows={2}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Describe a moody scene — or leave blank to imagine from your poem..."
                className="atelier-input w-full px-2.5 py-2 text-xs resize-none"
              />
              <div className="flex flex-wrap gap-1">
                {AI_BACKDROP_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setAiPrompt(st.prompt);
                      void handleAiBackdrop(st.prompt);
                    }}
                    disabled={aiGenerating}
                    className="px-2 py-1 rounded-full text-[10px] border cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors disabled:opacity-50"
                    style={{ borderColor: "var(--line)", color: "var(--text-muted)" }}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={aiGenerating}
                onClick={() => void handleAiBackdrop()}
                className="atelier-btn-gold w-full py-2 text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                {aiGenerating ? "Painting artwork..." : "Generate Bespoke Backdrop"}
              </button>
            </div>

            {recentBackdrops.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                  Recent AI Art (instant · 0 cost)
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {recentBackdrops.slice(0, 8).map((bg) => (
                    <button
                      key={bg.key}
                      type="button"
                      onClick={() =>
                        onUpdateDesign({
                          backdrop: { type: "media", key: bg.key, url: bg.url, prompt: bg.prompt },
                          overlayOpacity: Math.max(d.overlayOpacity, 32),
                        })
                      }
                      className="aspect-square rounded-lg overflow-hidden border cursor-pointer hover:scale-105 transition-transform"
                      style={{
                        borderColor: d.backdrop.type === "media" && d.backdrop.key === bg.key ? "var(--accent)" : "var(--line)",
                      }}
                    >
                      <img src={bg.url} alt={bg.prompt} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Upload custom image */}
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="atelier-btn-ghost w-full py-2 text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Your Own Photo
              </button>
            </div>

            {/* Curated procedural fine-art presets */}
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                Fine-Art Presets (18 Free)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {BACKDROP_PRESETS.filter((p) => !p.proOnly).map((p) => {
                  const selected = d.backdrop.type === "preset" && d.backdrop.presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onUpdateDesign({
                          backdrop: { type: "preset", presetId: p.id },
                          textColor: p.isLight ? "#261E17" : "#F5EEE0",
                          overlayOpacity: p.isLight ? 4 : 20,
                          shadowStrength: p.isLight ? 0 : 42,
                        })
                      }
                      className="group relative h-16 rounded-xl overflow-hidden border transition-all cursor-pointer"
                      style={{
                        background: `linear-gradient(${p.angle}deg, ${p.base[0]}, ${p.base[1]}, ${p.base[2]})`,
                        borderColor: selected ? "var(--accent)" : "var(--line)",
                        boxShadow: selected ? "0 0 0 2px var(--accent-soft)" : "none",
                      }}
                    >
                      <span
                        className="absolute inset-x-1 bottom-1 text-[9px] font-medium truncate text-center px-1 py-0.5 rounded"
                        style={{
                          background: p.isLight ? "rgba(255,255,255,0.65)" : "rgba(0,0,0,0.45)",
                          color: p.isLight ? "#241E18" : "#F4EDE0",
                        }}
                      >
                        {p.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Exclusive Festival & Wedding Gold-Foil Collection */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <p className="text-[11px] uppercase tracking-wider flex items-center gap-1" style={{ color: "var(--accent)" }}>
                  <Crown className="w-3 h-3" /> Festival &amp; Shaadi (8)
                </p>
                {!hasUnlock && (
                  <button
                    type="button"
                    onClick={() => onRequestUpgrade("Unlock all 8 Diwali, Eid, Nikah, Shaadi & Holi gold-foil backdrops with Signature Pass (₹149 once).")}
                    className="text-[10px] underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    Unlock
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {BACKDROP_PRESETS.filter((p) => p.proOnly).map((p) => {
                  const selected = d.backdrop.type === "preset" && d.backdrop.presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onUpdateDesign({
                          backdrop: { type: "preset", presetId: p.id },
                          textColor: "#F7E5B7",
                          accentColor: p.motifColor,
                          overlayOpacity: 16,
                          shadowStrength: 42,
                        });
                        if (!hasUnlock) {
                          toast(`Previewing "${p.name}" — Signature Pass unlocks export`, "info");
                        }
                      }}
                      className="relative h-14 rounded-xl overflow-hidden border transition-all cursor-pointer"
                      style={{
                        background: `linear-gradient(${p.angle}deg, ${p.base[0]}, ${p.base[1]}, ${p.base[2]})`,
                        borderColor: selected ? "var(--accent)" : "var(--line)",
                        boxShadow: selected ? "0 0 0 2px var(--accent-soft)" : "none",
                      }}
                    >
                      {!hasUnlock && (
                        <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/60 flex items-center justify-center">
                          <Lock className="w-2.5 h-2.5" style={{ color: "var(--accent)" }} />
                        </span>
                      )}
                      <span
                        className="absolute inset-x-1 bottom-1 text-[9px] font-medium truncate text-center px-1 py-0.5 rounded"
                        style={{ background: "rgba(0,0,0,0.48)", color: "#F7E5B7" }}
                      >
                        {p.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Atmosphere controls */}
            <div className="space-y-3 pt-1">
              <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                Atmosphere & Grading
              </p>
              {[
                { label: "Overlay Darkness", key: "overlayOpacity" as const, min: 0, max: 80, val: d.overlayOpacity, unit: "%" },
                { label: "Blur", key: "blur" as const, min: 0, max: 14, val: d.blur, unit: "px" },
                { label: "Brightness", key: "brightness" as const, min: 65, max: 130, val: d.brightness, unit: "%" },
                { label: "Vignette", key: "vignette" as const, min: 0, max: 100, val: d.vignette, unit: "%" },
                { label: "Film Grain", key: "grain" as const, min: 0, max: 50, val: d.grain, unit: "" },
              ].map((s) => (
                <div key={s.key} className="space-y-1">
                  <div className="flex justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
                    <span>{s.label}</span>
                    <span>
                      {s.val}
                      {s.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={s.val}
                    onChange={(e) => onUpdateDesign({ [s.key]: Number(e.target.value) })}
                    className="atelier-range"
                  />
                </div>
              ))}
            </div>

            {/* Ambient particles */}
            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                Living Atmosphere Particles
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PARTICLES.map((pt) => {
                  const active = d.particleEffect === pt.id;
                  return (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => onUpdateDesign({ particleEffect: pt.id })}
                      className="px-2.5 py-1 rounded-full text-[11px] border cursor-pointer"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--line)",
                        background: active ? "var(--accent-soft)" : "transparent",
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      {pt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {tab === "type" && (
          <>
            {/* Font group tabs */}
            <div className="flex flex-wrap gap-1">
              {FONT_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setFontGroup(g.id)}
                  className="px-2 py-1 rounded-full text-[10px] font-medium cursor-pointer border"
                  style={{
                    borderColor: fontGroup === g.id ? "var(--accent)" : "var(--line)",
                    background: fontGroup === g.id ? "var(--accent-soft)" : "transparent",
                    color: fontGroup === g.id ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
              {FONTS.filter((f) => f.group === fontGroup).map((f) => {
                const active = d.fontId === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      onUpdateDesign({
                        fontId: f.id,
                        lineHeight: f.script === "arabic" ? 2.0 : f.script === "devanagari" ? 1.68 : 1.55,
                      })
                    }
                    className="w-full p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer"
                    style={{
                      borderColor: active ? "var(--accent)" : "var(--line)",
                      background: active ? "var(--accent-soft)" : "var(--bg-input)",
                    }}
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider mb-0.5" style={{ color: "var(--text-subtle)" }}>
                        {f.name}
                      </p>
                      <p className="text-base truncate" style={{ fontFamily: f.family }} dir={f.script === "arabic" ? "rtl" : "ltr"}>
                        {f.sample}
                      </p>
                    </div>
                    {active && <Check className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />}
                  </button>
                );
              })}
              {customFonts.map((cf) => (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => onUpdateDesign({ fontId: cf.id })}
                  className="w-full p-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer"
                  style={{
                    borderColor: d.fontId === cf.id ? "var(--accent)" : "var(--line)",
                    background: d.fontId === cf.id ? "var(--accent-soft)" : "var(--bg-input)",
                  }}
                >
                  <p className="text-sm truncate" style={{ fontFamily: cf.family }}>{cf.name} (Custom)</p>
                  {d.fontId === cf.id && <Check className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />}
                </button>
              ))}
            </div>

            <div>
              <input
                ref={fontFileRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                className="hidden"
                onChange={(e) => void handleFontUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => {
                  if (!hasUnlock) {
                    onRequestUpgrade("Upload your own .ttf / .otf / .woff2 calligraphy fonts with Signature Pass (₹149 once)!");
                    return;
                  }
                  fontFileRef.current?.click();
                }}
                className="atelier-btn-ghost w-full py-1.5 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {hasUnlock ? <Upload className="w-3 h-3" /> : <Lock className="w-3 h-3" style={{ color: "var(--accent)" }} />}
                Upload Custom Font (.ttf / .otf)
              </button>
            </div>

            {/* Alignment & Formatting */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1">
                {(
                  [
                    { id: "left", icon: AlignLeft },
                    { id: "center", icon: AlignCenter },
                    { id: "right", icon: AlignRight },
                  ] as const
                ).map((a) => {
                  const Icon = a.icon;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onUpdateDesign({ textAlign: a.id })}
                      className="p-2 rounded-lg border cursor-pointer"
                      style={{
                        borderColor: d.textAlign === a.id ? "var(--accent)" : "var(--line)",
                        background: d.textAlign === a.id ? "var(--accent-soft)" : "transparent",
                        color: d.textAlign === a.id ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-1">
                {[
                  { key: "bold" as const, icon: Bold },
                  { key: "italic" as const, icon: Italic },
                  { key: "underline" as const, icon: Underline },
                ].map((fmt) => {
                  const Icon = fmt.icon;
                  const active = d[fmt.key];
                  return (
                    <button
                      key={fmt.key}
                      type="button"
                      onClick={() => onUpdateDesign({ [fmt.key]: !active })}
                      className="p-2 rounded-lg border cursor-pointer"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--line)",
                        background: active ? "var(--accent-soft)" : "transparent",
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => onUpdateDesign({ uppercase: !d.uppercase })}
                  className="px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                  style={{
                    borderColor: d.uppercase ? "var(--accent)" : "var(--line)",
                    background: d.uppercase ? "var(--accent-soft)" : "transparent",
                    color: d.uppercase ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  AA
                </button>
              </div>
            </div>

            {/* Typography sliders */}
            <div className="space-y-3">
              {[
                { label: "Font Size", key: "fontSize" as const, min: 24, max: 82, step: 1, val: d.fontSize, unit: "px" },
                { label: "Line Height", key: "lineHeight" as const, min: 1.15, max: 2.5, step: 0.05, val: d.lineHeight, unit: "" },
                { label: "Letter Spacing", key: "letterSpacing" as const, min: -1, max: 6, step: 0.1, val: d.letterSpacing, unit: "px" },
                { label: "Column Width", key: "maxWidth" as const, min: 48, max: 90, step: 1, val: d.maxWidth, unit: "%" },
                { label: "Drop Shadow", key: "shadowStrength" as const, min: 0, max: 100, step: 1, val: d.shadowStrength, unit: "%" },
              ].map((s) => (
                <div key={s.key} className="space-y-1">
                  <div className="flex justify-between text-[11px]" style={{ color: "var(--text-muted)" }}>
                    <span>{s.label}</span>
                    <span>
                      {Number(s.val).toFixed(s.step < 1 ? 2 : 0)}
                      {s.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={s.val}
                    onChange={(e) => onUpdateDesign({ [s.key]: Number(e.target.value) })}
                    className="atelier-range"
                  />
                </div>
              ))}
            </div>

            {/* Curated literary color palettes */}
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                Ink & Foil Palettes
              </p>
              <div className="grid grid-cols-4 gap-2">
                {COLOR_PALETTES.map((pal) => {
                  const active = d.textColor === pal.textColor && d.textGradient === (pal.textGradient ?? null);
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      title={pal.name}
                      onClick={() =>
                        onUpdateDesign({
                          textColor: pal.textColor,
                          accentColor: pal.accentColor,
                          textGradient: pal.textGradient ?? null,
                        })
                      }
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span
                        className="w-full h-7 rounded-lg border transition-transform group-hover:scale-105"
                        style={{
                          background: pal.preview,
                          borderColor: active ? "var(--accent)" : "var(--line)",
                          boxShadow: active ? "0 0 0 2px var(--accent-soft)" : "none",
                        }}
                      />
                      <span className="text-[9px] truncate max-w-full" style={{ color: "var(--text-subtle)" }}>
                        {pal.name.split(" ")[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px]" style={{ borderColor: "var(--line)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Ink</span>
                  <input
                    type="color"
                    value={d.textColor}
                    onChange={(e) => onUpdateDesign({ textColor: e.target.value, textGradient: null })}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
                <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px]" style={{ borderColor: "var(--line)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Accent</span>
                  <input
                    type="color"
                    value={d.accentColor}
                    onChange={(e) => onUpdateDesign({ accentColor: e.target.value })}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
              </div>
            </div>
          </>
        )}

        {tab === "frame" && (
          <>
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                Card Template
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {TEMPLATES.map((tpl) => {
                  const active = d.template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => onUpdateDesign({ template: tpl.id })}
                      className="p-2.5 rounded-xl border text-left transition-all cursor-pointer"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--line)",
                        background: active ? "var(--accent-soft)" : "var(--bg-input)",
                      }}
                    >
                      <p className="text-xs font-medium">{tpl.label}</p>
                      <p className="text-[10px]" style={{ color: "var(--text-subtle)" }}>{tpl.hint}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                Border Style
              </p>
              <div className="flex flex-wrap gap-1.5">
                {BORDERS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onUpdateDesign({ borderStyle: b.id })}
                    className="px-3 py-1.5 rounded-full text-xs border cursor-pointer"
                    style={{
                      borderColor: d.borderStyle === b.id ? "var(--accent)" : "var(--line)",
                      background: d.borderStyle === b.id ? "var(--accent-soft)" : "transparent",
                      color: d.borderStyle === b.id ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                Ornament Divider
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {ORNAMENTS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onUpdateDesign({ ornament: o.id })}
                    className="py-2 rounded-xl border text-xs cursor-pointer"
                    style={{
                      borderColor: d.ornament === o.id ? "var(--accent)" : "var(--line)",
                      background: d.ornament === o.id ? "var(--accent-soft)" : "var(--bg-input)",
                      color: d.ornament === o.id ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {o.glyph}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                Metadata Toggles
              </p>
              {[
                { key: "showTitle" as const, label: "Show Poem Title" },
                { key: "showAuthor" as const, label: "Show Pen Name Attribution" },
                { key: "showDate" as const, label: "Stamp Folio Date" },
              ].map((t) => (
                <label key={t.key} className="flex items-center justify-between py-1.5 text-xs cursor-pointer">
                  <span style={{ color: "var(--text-muted)" }}>{t.label}</span>
                  <input
                    type="checkbox"
                    checked={d[t.key]}
                    onChange={(e) => onUpdateDesign({ [t.key]: e.target.checked })}
                    className="accent-[var(--accent)] w-4 h-4 rounded cursor-pointer"
                  />
                </label>
              ))}

              {/* Custom @handle Signature / Watermark Removal */}
              <div className="mt-2 p-3 rounded-xl atelier-surface space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    {hasUnlock ? (
                      <Crown className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                    ) : (
                      <Lock className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                    )}
                    Signature / Watermark
                  </span>
                  {!hasUnlock && (
                    <button
                      type="button"
                      onClick={() => onRequestUpgrade("Remove the ✦ verseCraft watermark and stamp your own @instagram handle with Signature Pass (₹149 once).")}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full cursor-pointer"
                      style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                    >
                      Unlock ₹149
                    </button>
                  )}
                </div>

                {hasUnlock ? (
                  <>
                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span style={{ color: "var(--text-muted)" }}>Show bottom signature</span>
                      <input
                        type="checkbox"
                        checked={d.showWatermark}
                        onChange={(e) => onUpdateDesign({ showWatermark: e.target.checked })}
                        className="accent-[var(--accent)] w-4 h-4 rounded cursor-pointer"
                      />
                    </label>
                    <input
                      type="text"
                      value={d.customSignature || ""}
                      onChange={(e) => onUpdateDesign({ customSignature: e.target.value })}
                      placeholder="@your_poetry_page (replaces verseCraft)"
                      maxLength={36}
                      className="atelier-input w-full px-2.5 py-1.5 text-xs"
                    />
                  </>
                ) : (
                  <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-subtle)" }}>
                    Stamp your own <strong style={{ color: "var(--text)" }}>@handle</strong> or export 100% watermark-free — pay ₹149 once, keep forever.
                  </p>
                )}
              </div>

              {/* Saved Brand Kits */}
              <div className="p-3 rounded-xl atelier-surface space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Brand Kits</span>
                  <span className="text-[10px]" style={{ color: "var(--text-subtle)" }}>
                    {isPro ? "Unlimited" : hasUnlock ? `${entitlement?.brandKits.length ?? 0}/3` : "Signature+"}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={kitName}
                    onChange={(e) => setKitName(e.target.value)}
                    placeholder="Kit name (e.g. IG Gold)"
                    className="atelier-input flex-1 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveBrandKit()}
                    className="atelier-btn-gold px-2.5 py-1.5 text-xs cursor-pointer"
                    title="Save current style as Brand Kit"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                {(entitlement?.brandKits ?? []).length > 0 && (
                  <div className="space-y-1">
                    {(entitlement?.brandKits ?? []).map((kit) => (
                      <div
                        key={kit.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                        style={{ borderColor: "var(--line)", background: "var(--bg-input)" }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onUpdate({ authorName: kit.authorName });
                            onUpdateDesign({
                              customSignature: kit.customSignature,
                              fontId: kit.fontId,
                              textColor: kit.textColor,
                              accentColor: kit.accentColor,
                              template: kit.template,
                              backdrop: kit.backdrop,
                            });
                            toast(`Applied Brand Kit "${kit.name}"`, "success");
                          }}
                          className="flex-1 text-left truncate cursor-pointer flex items-center gap-2"
                        >
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: kit.accentColor }} />
                          <span className="truncate">{kit.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBrandKit(kit.id)}
                          className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {tab === "export" && (
          <>
            <div className="p-3.5 rounded-xl atelier-surface space-y-3">
              <p className="text-xs font-semibold">High-Resolution Download</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: "image/png", label: "PNG" },
                    { id: "image/jpeg", label: "JPG" },
                    { id: "image/webp", label: "WebP" },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setExportFormat(fmt.id)}
                    className="py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: exportFormat === fmt.id ? "var(--accent)" : "var(--line)",
                      background: exportFormat === fmt.id ? "var(--accent-soft)" : "transparent",
                      color: exportFormat === fmt.id ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                {([1, 2] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setExportScale(sc)}
                    className="flex-1 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer"
                    style={{
                      borderColor: exportScale === sc ? "var(--accent)" : "var(--line)",
                      background: exportScale === sc ? "var(--accent-soft)" : "transparent",
                      color: exportScale === sc ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {sc === 1 ? "Standard (1080p)" : hasUnlock ? "Ultra 2x (2160p)" : "🔒 2160p (Pass)"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={handleDownload}
                className="atelier-btn-gold w-full py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {exporting === "download" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                Download Artwork
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={handleCopyImage}
                  className="atelier-btn-ghost py-2 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy Image
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={handleNativeShare}
                  className="atelier-btn-ghost py-2 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3 h-3" />
                  Share
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={handleCarousel}
                  className="atelier-btn-ghost py-2 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Layers className="w-3 h-3" />
                  {hasUnlock ? `ZIP (${slidesCount})` : `Carousel (${slidesCount})`}
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={handleVideo}
                  className="atelier-btn-ghost py-2 text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {exporting === "video" ? <Loader2 className="w-3 h-3 animate-spin" /> : isPro ? <Video className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  {isPro ? "Motion Reel" : "Reel (Pro)"}
                </button>
              </div>
              {isPro && (
                <label className="flex items-center justify-between text-[11px] pt-0.5 cursor-pointer" style={{ color: "var(--text-muted)" }}>
                  <span>Include Aura-1 voice on Reel (English / Hinglish)</span>
                  <input
                    type="checkbox"
                    checked={reelWithVoice}
                    onChange={(e) => setReelWithVoice(e.target.checked)}
                    className="accent-[var(--accent)] w-3.5 h-3.5 rounded cursor-pointer"
                  />
                </label>
              )}
            </div>

            {/* Live monetization & setup */}
            <div className="p-3 rounded-xl border text-[11px] leading-relaxed" style={{ borderColor: "var(--line)", color: "var(--text-subtle)" }}>
              Tip: Need custom branding? Tap <strong style={{ color: "var(--accent)" }}>Pass ₹149</strong> in the top bar for watermark removal, custom <strong>@handle</strong> stamps &amp; Festival Gold-Foil packs.
            </div>

            {/* Publish to Cloudflare D1 + Vectorize + KV OG Share Card */}
            <div className="p-3.5 rounded-xl atelier-surface space-y-2.5">
              <p className="text-xs font-semibold">Publish & Share Link</p>
              <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-subtle)" }}>
                Generates a permanent VerseCraft link with rich WhatsApp / X / Discord previews and indexes it for AI Mood Search.
              </p>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as "public" | "unlisted" | "private")}
                className="atelier-input w-full px-2.5 py-2 text-xs"
              >
                <option value="public">Public (Featured in Discover)</option>
                <option value="unlisted">Unlisted (Share link only)</option>
                <option value="private">Private (Account only)</option>
              </select>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={handlePublish}
                className="atelier-btn-gold w-full py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {exporting === "publish" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Publish to Anthology
              </button>

              {shareUrl && (
                <div className="p-2 rounded-lg border flex items-center gap-2 text-[11px]" style={{ borderColor: "var(--sage)", background: "var(--bg-input)" }}>
                  <span className="truncate flex-1" style={{ color: "var(--text)" }}>{shareUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(shareUrl);
                      toast("Share URL copied!", "success");
                    }}
                    className="px-2 py-1 rounded font-medium cursor-pointer shrink-0"
                    style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    Copy
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
