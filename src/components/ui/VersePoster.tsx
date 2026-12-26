import { useEffect, useRef } from "react";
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
}

/** Crisp lightweight HTML5 Canvas poster preview used in Discover, Library, Daily & Modals */
export function VersePoster({
  title,
  authorName,
  content,
  translation = "",
  design,
  dateLabel,
  className = "",
  scale = 0.5,
}: VersePosterProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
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
  }, [title, authorName, content, translation, design, dateLabel, scale]);

  return (
    <canvas
      ref={ref}
      className={`block w-full h-auto ${className}`}
      aria-label={title || content.slice(0, 40)}
    />
  );
}
