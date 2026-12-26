import { useEffect, useRef, useState } from "react";
import {
  Crosshair,
  Eye,
  EyeOff,
  Pause,
  Play,
  Redo2,
  Undo2,
} from "lucide-react";
import { ASPECT_RATIOS } from "@shared/catalog";
import type { DraftVerse } from "@shared/types";
import { getAspectDimensions, renderVerseCanvas } from "@/lib/canvasRenderer";

interface LiveCanvasStageProps {
  draft: DraftVerse;
  onChangeDesign: (patch: Partial<DraftVerse["design"]>) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  canCustomizeWatermark: boolean;
}

export function LiveCanvasStage({
  draft,
  onChangeDesign,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  canCustomizeWatermark,
}: LiveCanvasStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [motionOn, setMotionOn] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [snapGuide, setSnapGuide] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });
  const dragStartRef = useRef<{ px: number; py: number; origX: number; origY: number } | null>(null);

  const dims = getAspectDimensions(draft.design.aspectRatio);

  // Measure available stage space so the canvas frame hugs the exact aspect ratio with zero letterboxing
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setStageSize({ w: r.width, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const targetRatio = dims.width / dims.height;
  let frameStyle: React.CSSProperties;
  if (stageSize.w > 20 && stageSize.h > 20) {
    const padH = Math.max(40, stageSize.h - 8);
    const padW = Math.max(40, stageSize.w);
    const fitW = padW / padH > targetRatio ? padH * targetRatio : padW;
    const fitH = fitW / targetRatio;
    frameStyle = {
      width: `${Math.floor(fitW)}px`,
      height: `${Math.floor(fitH)}px`,
      cursor: dragging ? "grabbing" : "grab",
      border: "1px solid var(--line-strong)",
    };
  } else {
    frameStyle = {
      aspectRatio: `${dims.width} / ${dims.height}`,
      maxHeight: "100%",
      maxWidth: "100%",
      width: dims.width > dims.height ? "min(100%, 660px)" : "auto",
      cursor: dragging ? "grabbing" : "grab",
      border: "1px solid var(--line-strong)",
    };
  }
  const dateLabel = new Date(draft.updatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  // Live animated render loop when particles are enabled; single crisp render when static
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let cancelled = false;
    const hasMotion = motionOn && draft.design.particleEffect !== "none";
    const start = performance.now();

    const drawFrame = (t: number) => {
      if (cancelled) return;
      void renderVerseCanvas(
        canvas,
        {
          title: draft.title,
          authorName: draft.authorName || "Anonymous",
          content: draft.content,
          translation: draft.translation,
          design: draft.design,
          dateLabel,
          showSafeZone,
          time: t,
          canCustomizeWatermark,
        },
        0.72
      );
    };

    if (hasMotion) {
      const loop = (now: number) => {
        if (cancelled) return;
        drawFrame((now - start) / 1000);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    } else {
      drawFrame(0);
      if ("fonts" in document) {
        document.fonts.ready.then(() => drawFrame(0)).catch(() => {});
      }
    }

    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
    };
  }, [draft, dateLabel, showSafeZone, motionOn, canCustomizeWatermark]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!frameRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      px: e.clientX,
      py: e.clientY,
      origX: draft.design.posX,
      origY: draft.design.posY,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragStartRef.current.px) / rect.width) * 100;
    const dyPct = ((e.clientY - dragStartRef.current.py) / rect.height) * 100;
    let nextX = Math.max(15, Math.min(85, dragStartRef.current.origX + dxPct));
    let nextY = Math.max(15, Math.min(85, dragStartRef.current.origY + dyPct));

    // Gentle magnetic snap to center axis
    const snapX = Math.abs(nextX - 50) < 2.8;
    const snapY = Math.abs(nextY - 50) < 2.8;
    if (snapX) nextX = 50;
    if (snapY) nextY = 50;
    setSnapGuide({ x: snapX, y: snapY });
    onChangeDesign({ posX: Math.round(nextX * 10) / 10, posY: Math.round(nextY * 10) / 10 });
  };

  const onPointerUp = () => {
    setDragging(false);
    setSnapGuide({ x: false, y: false });
    dragStartRef.current = null;
  };

  return (
    <div className="flex flex-col items-center justify-between h-full w-full px-4 py-3 gap-2.5 min-h-0 overflow-hidden">
      {/* Compact top aspect bar */}
      <div className="flex flex-wrap items-center justify-center gap-1 px-2 py-1 rounded-full atelier-surface shrink-0">
        {ASPECT_RATIOS.map((ar) => {
          const active = draft.design.aspectRatio === ar.id;
          return (
            <button
              key={ar.id}
              type="button"
              onClick={() => onChangeDesign({ aspectRatio: ar.id })}
              title={ar.hint}
              className="px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer"
              style={{
                background: active ? "var(--accent)" : "transparent",
                color: active ? "var(--accent-ink)" : "var(--text-muted)",
              }}
            >
              {ar.label}
            </button>
          );
        })}
      </div>

      {/* Hero framed canvas with direct-manipulation drag */}
      <div ref={stageRef} className="flex-1 w-full flex items-center justify-center min-h-0 overflow-hidden py-1">
        <div
          ref={frameRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          className="relative rounded-2xl overflow-hidden select-none touch-none shadow-[var(--shadow-lg)] transition-[width,height] duration-200"
          style={frameStyle}
        >
          <canvas ref={canvasRef} className="block w-full h-full" />

          {/* Magnetic center guide lines during drag */}
          {snapGuide.x && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-px w-[1.5px]"
              style={{ background: "rgba(212, 168, 83, 0.78)" }}
            />
          )}
          {snapGuide.y && (
            <div
              className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-px h-[1.5px]"
              style={{ background: "rgba(212, 168, 83, 0.78)" }}
            />
          )}

          {/* Subtle drag hint */}
          <div
            className="pointer-events-none absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full text-[10px] tracking-wide backdrop-blur-md transition-opacity"
            style={{
              background: "rgba(10,9,8,0.55)",
              color: "rgba(244,237,224,0.82)",
              opacity: dragging ? 0.95 : 0.6,
            }}
          >
            {dragging ? `${Math.round(draft.design.posX)}%, ${Math.round(draft.design.posY)}%` : "Drag text to position"}
          </div>
        </div>
      </div>

      {/* Bottom sleek canvas controls */}
      <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-full atelier-surface shrink-0">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (⌘Z)"
          className="p-2 rounded-full transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-default hover:bg-[var(--bg-hover)]"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (⌘⇧Z)"
          className="p-2 rounded-full transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-default hover:bg-[var(--bg-hover)]"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 mx-0.5" style={{ background: "var(--line-strong)" }} />
        <button
          type="button"
          onClick={() => onChangeDesign({ posX: 50, posY: 50 })}
          title="Recenter text"
          className="p-2 rounded-full transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
        >
          <Crosshair className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setShowSafeZone((s) => !s)}
          title="Toggle Instagram Reel safe zone"
          className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer"
          style={{
            background: showSafeZone ? "var(--accent-soft)" : "transparent",
            color: showSafeZone ? "var(--accent)" : "var(--text-muted)",
          }}
        >
          {showSafeZone ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>Safe Zone</span>
        </button>
        {draft.design.particleEffect !== "none" && (
          <button
            type="button"
            onClick={() => setMotionOn((m) => !m)}
            title="Toggle ambient particles"
            className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-hover)]"
            style={{ color: "var(--text-muted)" }}
          >
            {motionOn ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{motionOn ? "Live" : "Still"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
