import { useEffect, useRef, useState } from "react";
import { getBackdropPreset } from "@shared/catalog";
import type { VerseDesign } from "@shared/types";
import { renderVerseCanvas } from "@/lib/canvasRenderer";

interface VersePosterProps {
  title: string;
  authorName: string;
  content: string;
  translation?: string;
  design: VerseDesign;
  dateLabel?: string;
  className?: string;
  scale?: number;
  /** Set true on modal/hero posters to render immediately without waiting for intersection */
  eager?: boolean;
}

/** Lazy IntersectionObserver-gated HTML5 Canvas poster for silky 60fps Discover scrolling */
export function VersePoster({
  title,
  authorName,
  content,
  translation = "",
  design,
  dateLabel,
  className = "",
  scale = 0.5,
  eager = false,
}: VersePosterProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const ref = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(eager);

  useEffect(() => {
    if (eager || visible) return;
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: "220px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [eager, visible]);

  useEffect(() => {
    if (!visible) return;
    const canvas = ref.current;
    if (!canvas) return;
    let cancelled = false;

    const draw = () => {
      if (cancelled) return;
      void renderVerseCanvas(
        canvas,
        { title, authorName, content, translation, design, dateLabel },
        scale
      );
    };
    draw();
    if ("fonts" in document) {
      document.fonts.ready.then(draw).catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [visible, title, authorName, content, translation, design, dateLabel, scale]);

  const preset =
    design.backdrop.type === "preset" ? getBackdropPreset(design.backdrop.presetId) : null;
  const aspect =
    design.aspectRatio === "1:1"
      ? "1 / 1"
      : design.aspectRatio === "9:16"
      ? "9 / 16"
      : design.aspectRatio === "3:4"
      ? "3 / 4"
      : design.aspectRatio === "16:9"
      ? "16 / 9"
      : "4 / 5";

  return (
    <div
      ref={wrapRef}
      className="w-full overflow-hidden"
      style={{
        aspectRatio: aspect,
        background: preset
          ? `linear-gradient(${preset.angle}deg, ${preset.base[0]}, ${preset.base[1]})`
          : "#141210",
      }}
    >
      {visible && (
        <canvas
          ref={ref}
          className={`block w-full h-full object-cover ${className}`}
          aria-label={title || content.slice(0, 40)}
        />
      )}
    </div>
  );
}
