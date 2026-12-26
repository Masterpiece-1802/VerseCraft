import {
  ASPECT_RATIOS,
  detectScript,
  getBackdropPreset,
  getFontMeta,
  ORNAMENTS,
  type BackdropPreset,
} from "@shared/catalog";
import type { AspectRatioId, ParticleEffectId, VerseDesign } from "@shared/types";

export interface RenderInput {
  title: string;
  authorName: string;
  content: string;
  translation: string;
  design: VerseDesign;
  dateLabel?: string;
  showSafeZone?: boolean;
  /** Animation clock in seconds (used for live preview particles & WebM video loop) */
  time?: number;
  /** Slide indicator e.g. "1 / 3" for multi-slide carousels */
  slideBadge?: string;
  /** True only when user owns Signature or Atelier Pro pass */
  canCustomizeWatermark?: boolean;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadImageCached(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  const existing = imageCache.get(url);
  if (existing) return existing;

  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    if (!url.startsWith("data:") && !url.startsWith("/")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageCache.delete(url);
      resolve(null);
    };
    img.src = url;
  });
  imageCache.set(url, p);
  return p;
}

export function getAspectDimensions(ratio: AspectRatioId): { width: number; height: number } {
  const meta = ASPECT_RATIOS.find((a) => a.id === ratio) ?? ASPECT_RATIOS[1];
  return { width: meta.width, height: meta.height };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0");
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

/** Deterministic pseudo-random helper so motifs/grain stay crisp & stable */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawPresetBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: BackdropPreset
): void {
  const rad = ((preset.angle - 90) * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const len = Math.max(w, h) * 0.72;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * len,
    cy - Math.sin(rad) * len,
    cx + Math.cos(rad) * len,
    cy + Math.sin(rad) * len
  );
  grad.addColorStop(0, preset.base[0]);
  grad.addColorStop(0.52, preset.base[1]);
  grad.addColorStop(1, preset.base[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft luminous radial blooms
  for (const g of preset.glows) {
    const gx = g.x * w;
    const gy = g.y * h;
    const gr = g.r * Math.max(w, h);
    const rg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
    rg.addColorStop(0, hexToRgba(g.color, g.alpha));
    rg.addColorStop(0.55, hexToRgba(g.color, g.alpha * 0.25));
    rg.addColorStop(1, hexToRgba(g.color, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }

  // Bespoke delicate artistic motif
  ctx.save();
  const c = preset.motifColor;
  if (preset.motif === "stars") {
    const rnd = mulberry32(4219);
    for (let i = 0; i < 95; i++) {
      const sx = rnd() * w;
      const sy = rnd() * h * 0.85;
      const sr = (0.7 + rnd() * 2.1) * (w / 1080);
      ctx.fillStyle = hexToRgba(c, 0.14 + rnd() * 0.5);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Thin constellation thread
    ctx.strokeStyle = hexToRgba(c, 0.09);
    ctx.lineWidth = Math.max(1, w * 0.0012);
    ctx.beginPath();
    ctx.moveTo(w * 0.16, h * 0.19);
    ctx.lineTo(w * 0.24, h * 0.14);
    ctx.lineTo(w * 0.31, h * 0.21);
    ctx.stroke();
  } else if (preset.motif === "moon") {
    const mx = w * 0.5;
    const my = h * 0.21;
    const mr = w * 0.085;
    // Soft moon halo
    const halo = ctx.createRadialGradient(mx, my, mr * 0.3, mx, my, mr * 3.1);
    halo.addColorStop(0, hexToRgba(c, 0.28));
    halo.addColorStop(1, hexToRgba(c, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 3.1, 0, Math.PI * 2);
    ctx.fill();
    // Crescent carved cleanly
    ctx.fillStyle = hexToRgba(c, 0.72);
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = preset.base[0];
    ctx.beginPath();
    ctx.arc(mx + mr * 0.34, my - mr * 0.12, mr * 0.88, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset.motif === "arch") {
    // Graceful pointed Mughal arch silhouette
    ctx.strokeStyle = hexToRgba(c, 0.22);
    ctx.lineWidth = Math.max(1.5, w * 0.0022);
    const aw = w * 0.74;
    const left = (w - aw) / 2;
    const right = left + aw;
    const base = h * 0.9;
    const shoulder = h * 0.34;
    const apex = h * 0.1;
    ctx.beginPath();
    ctx.moveTo(left, base);
    ctx.lineTo(left, shoulder);
    ctx.quadraticCurveTo(left, apex + h * 0.08, w / 2, apex);
    ctx.quadraticCurveTo(right, apex + h * 0.08, right, shoulder);
    ctx.lineTo(right, base);
    ctx.stroke();

    // Inner echo arch
    ctx.strokeStyle = hexToRgba(c, 0.1);
    ctx.lineWidth = Math.max(1, w * 0.0014);
    const pad = w * 0.028;
    ctx.beginPath();
    ctx.moveTo(left + pad, base);
    ctx.lineTo(left + pad, shoulder + pad * 0.3);
    ctx.quadraticCurveTo(left + pad, apex + h * 0.095, w / 2, apex + pad * 1.1);
    ctx.quadraticCurveTo(right - pad, apex + h * 0.095, right - pad, shoulder + pad * 0.3);
    ctx.lineTo(right - pad, base);
    ctx.stroke();
  } else if (preset.motif === "mountains") {
    const layers = [
      { y: 0.74, amp: 0.08, alpha: 0.1, freq: 1.5, shift: 0.3 },
      { y: 0.81, amp: 0.06, alpha: 0.16, freq: 2.1, shift: 1.4 },
      { y: 0.88, amp: 0.05, alpha: 0.24, freq: 2.8, shift: 2.2 },
    ];
    layers.forEach((l) => {
      ctx.fillStyle = hexToRgba("#050608", 0.35 + l.alpha);
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += w / 28) {
        const nx = x / w;
        const ridge =
          Math.sin(nx * Math.PI * l.freq + l.shift) * l.amp * 0.65 +
          Math.cos(nx * Math.PI * (l.freq * 2.1) + l.shift * 2) * l.amp * 0.35;
        ctx.lineTo(x, (l.y - Math.abs(ridge)) * h);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hexToRgba(c, l.alpha * 0.75);
      ctx.lineWidth = Math.max(1, w * 0.0012);
      ctx.stroke();
    });
  } else if (preset.motif === "waves") {
    ctx.strokeStyle = hexToRgba(c, 0.12);
    ctx.lineWidth = Math.max(1.2, w * 0.0015);
    for (let i = 0; i < 6; i++) {
      const y0 = h * (0.72 + i * 0.042);
      ctx.beginPath();
      for (let x = 0; x <= w; x += w / 24) {
        const y = y0 + Math.sin((x / w) * Math.PI * 2.4 + i * 0.85) * (h * 0.015);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (preset.motif === "rings") {
    ctx.strokeStyle = hexToRgba(c, 0.11);
    ctx.lineWidth = Math.max(1, w * 0.0015);
    for (let i = 1; i <= 4; i++) {
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, w * (0.18 + i * 0.11), 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (preset.motif === "petals") {
    const rnd = mulberry32(9912);
    for (let i = 0; i < 14; i++) {
      const px = rnd() * w;
      const py = rnd() * h;
      const pr = (12 + rnd() * 26) * (w / 1080);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rnd() * Math.PI * 2);
      ctx.fillStyle = hexToRgba(c, 0.06 + rnd() * 0.1);
      ctx.beginPath();
      ctx.ellipse(0, 0, pr, pr * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (preset.motif === "paper") {
    const rnd = mulberry32(7331);
    ctx.strokeStyle = hexToRgba(c, 0.06);
    ctx.lineWidth = 1;
    for (let i = 0; i < 140; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const lenF = (10 + rnd() * 34) * (w / 1080);
      const ang = rnd() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * lenF, y + Math.sin(ang) * lenF);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBorder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  design: VerseDesign,
  isPolaroid: boolean
): void {
  if (design.borderStyle === "none" || isPolaroid) return;
  const pad = w * 0.055;
  const accent = design.accentColor;

  ctx.save();
  if (design.borderStyle === "matte") {
    ctx.strokeStyle = hexToRgba(design.textColor, 0.09);
    ctx.lineWidth = w * 0.045;
    ctx.strokeRect(w * 0.0225, w * 0.0225, w - w * 0.045, h - w * 0.045);
    ctx.strokeStyle = hexToRgba(accent, 0.35);
    ctx.lineWidth = Math.max(1.2, w * 0.0016);
    ctx.strokeRect(w * 0.055, w * 0.055, w - w * 0.11, h - w * 0.11);
  } else if (design.borderStyle === "hairline") {
    ctx.strokeStyle = hexToRgba(accent, 0.42);
    ctx.lineWidth = Math.max(1.5, w * 0.0018);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
  } else if (design.borderStyle === "double") {
    ctx.strokeStyle = hexToRgba(accent, 0.46);
    ctx.lineWidth = Math.max(1.8, w * 0.0022);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);
    const pad2 = pad + w * 0.014;
    ctx.strokeStyle = hexToRgba(accent, 0.24);
    ctx.lineWidth = Math.max(1, w * 0.0012);
    ctx.strokeRect(pad2, pad2, w - pad2 * 2, h - pad2 * 2);
  } else if (design.borderStyle === "ornate") {
    ctx.strokeStyle = hexToRgba(accent, 0.38);
    ctx.lineWidth = Math.max(1.4, w * 0.0018);
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    const inner = pad + w * 0.012;
    ctx.strokeStyle = hexToRgba(accent, 0.18);
    ctx.lineWidth = Math.max(1, w * 0.0011);
    ctx.strokeRect(inner, inner, w - inner * 2, h - inner * 2);

    // Ornate geometric corner flourishes
    const arm = w * 0.068;
    const corners: Array<[number, number, number, number]> = [
      [pad, pad, 1, 1],
      [w - pad, pad, -1, 1],
      [pad, h - pad, 1, -1],
      [w - pad, h - pad, -1, -1],
    ];
    ctx.strokeStyle = hexToRgba(accent, 0.85);
    ctx.lineWidth = Math.max(2, w * 0.0026);
    for (const [cx, cy, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * arm);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * arm, cy);
      ctx.stroke();

      // Tiny corner diamond jewel
      const jx = cx + dx * w * 0.024;
      const jy = cy + dy * w * 0.024;
      const jr = w * 0.0075;
      ctx.fillStyle = hexToRgba(accent, 0.78);
      ctx.beginPath();
      ctx.moveTo(jx, jy - jr);
      ctx.lineTo(jx + jr, jy);
      ctx.lineTo(jx, jy + jr);
      ctx.lineTo(jx - jr, jy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  effect: ParticleEffectId,
  accent: string,
  time: number
): void {
  if (effect === "none") return;
  const rnd = mulberry32(2026);
  ctx.save();
  if (effect === "goldDust" || effect === "fireflies") {
    const count = effect === "goldDust" ? 42 : 20;
    for (let i = 0; i < count; i++) {
      const bx = rnd() * w;
      const by = rnd() * h;
      const speed = 0.06 + rnd() * 0.14;
      const px = (bx + Math.sin(time * 0.7 + i * 1.3) * 28 * (w / 1080) + w) % w;
      const py = (by - time * speed * 140 + h * 10) % h;
      const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * (1.2 + rnd() * 1.4) + i));
      const r = (effect === "fireflies" ? 4.5 + rnd() * 5 : 1.4 + rnd() * 3.1) * (w / 1080);

      if (effect === "fireflies") {
        const g = ctx.createRadialGradient(px, py, 0, px, py, r * 3.2);
        g.addColorStop(0, hexToRgba(accent, 0.55 * pulse));
        g.addColorStop(1, hexToRgba(accent, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r * 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = hexToRgba(accent, 0.36 * pulse);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (effect === "rain") {
    ctx.strokeStyle = hexToRgba("#DCE8F4", 0.22);
    ctx.lineWidth = Math.max(1, w * 0.0014);
    for (let i = 0; i < 65; i++) {
      const bx = rnd() * w;
      const by = rnd() * h;
      const len = (24 + rnd() * 44) * (w / 1080);
      const speed = 380 + rnd() * 260;
      const px = (bx - time * speed * 0.14 + w * 20) % w;
      const py = (by + time * speed) % h;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - len * 0.14, py + len);
      ctx.stroke();
    }
  } else if (effect === "petals") {
    for (let i = 0; i < 18; i++) {
      const bx = rnd() * w;
      const by = rnd() * h;
      const speed = 42 + rnd() * 46;
      const px = (bx + Math.sin(time * 0.9 + i * 1.7) * 65 * (w / 1080) + w) % w;
      const py = (by + time * speed) % h;
      const pr = (7 + rnd() * 11) * (w / 1080);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(time * (0.4 + rnd() * 0.6) + i);
      ctx.fillStyle = hexToRgba("#F0B2B0", 0.3 + rnd() * 0.28);
      ctx.beginPath();
      ctx.ellipse(0, 0, pr, pr * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  for (const raw of paragraphs) {
    const p = raw.trimEnd();
    if (!p.trim()) {
      lines.push("");
      continue;
    }
    const words = p.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function buildTextFill(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  design: VerseDesign
): string | CanvasGradient {
  if (!design.textGradient) return design.textColor;
  const g = ctx.createLinearGradient(w * 0.2, h * 0.28, w * 0.8, h * 0.72);
  if (design.textGradient === "gold") {
    g.addColorStop(0, "#FFF2CE");
    g.addColorStop(0.45, "#E2B55A");
    g.addColorStop(1, "#B88128");
    return g;
  }
  if (design.textGradient === "silver") {
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.5, "#C8D6E6");
    g.addColorStop(1, "#89A0BA");
    return g;
  }
  if (design.textGradient === "ember") {
    g.addColorStop(0, "#FFE9C8");
    g.addColorStop(0.5, "#F29D5A");
    g.addColorStop(1, "#CF5E42");
    return g;
  }
  return design.textColor;
}

function drawSafeZoneOverlay(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.save();
  ctx.strokeStyle = "rgba(212, 168, 83, 0.55)";
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 2;
  // Instagram Reels top & bottom & right action icon safe guides
  const top = h * 0.14;
  const bottom = h * 0.78;
  const right = w * 0.84;
  ctx.strokeRect(w * 0.06, top, right - w * 0.06, bottom - top);
  ctx.fillStyle = "rgba(212, 168, 83, 0.75)";
  ctx.font = `500 ${Math.round(w * 0.022)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText("REEL SAFE ZONE", w * 0.075, top + w * 0.035);
  ctx.restore();
}

export async function renderVerseCanvas(
  canvas: HTMLCanvasElement,
  input: RenderInput,
  scale = 1
): Promise<void> {
  const { width: baseW, height: baseH } = getAspectDimensions(input.design.aspectRatio);
  const w = Math.round(baseW * scale);
  const h = Math.round(baseH * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const d = input.design;
  const isPolaroid = d.template === "polaroid";
  const isLightPreset = d.backdrop.type === "preset" && getBackdropPreset(d.backdrop.presetId).isLight;

  ctx.clearRect(0, 0, w, h);

  // Polaroid outer gallery matte
  if (isPolaroid) {
    ctx.fillStyle = "#F7F3EA";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    const padX = w * 0.07;
    const padTop = w * 0.07;
    const artW = w - padX * 2;
    const artH = h - padTop - h * 0.18;
    ctx.beginPath();
    ctx.rect(padX, padTop, artW, artH);
    ctx.clip();
    await drawBackdropLayer(ctx, w, h, d);
    ctx.restore();
    // Subtle hairline around inner photograph
    ctx.strokeStyle = "rgba(31, 27, 22, 0.12)";
    ctx.lineWidth = Math.max(1.5, w * 0.002);
    ctx.strokeRect(padX, padTop, artW, artH);
  } else {
    await drawBackdropLayer(ctx, w, h, d);
  }

  // Animated particles layer
  drawParticles(ctx, w, h, d.particleEffect, d.accentColor, input.time ?? 0);

  // Subtle film grain texture
  if (d.grain > 0) {
    ctx.save();
    const rnd = mulberry32(8801);
    const specks = Math.round(2800 * (d.grain / 30));
    const grainAlpha = (d.grain / 100) * 0.14;
    for (let i = 0; i < specks; i++) {
      const gx = rnd() * w;
      const gy = rnd() * h;
      ctx.fillStyle = rnd() > 0.5 ? `rgba(255,248,236,${grainAlpha})` : `rgba(0,0,0,${grainAlpha * 1.1})`;
      ctx.fillRect(gx, gy, Math.max(1, w * 0.0018), Math.max(1, w * 0.0018));
    }
    ctx.restore();
  }

  // Border / Manuscript Frame
  drawBorder(ctx, w, h, d, isPolaroid);

  // Editorial masthead
  const fontScale = w / 1080;
  const contentText = (input.content.trim() || "Write something worth keeping beneath the quiet sky.")
    .replace(/\r/g, "");
  const displayVerse = d.uppercase ? contentText.toUpperCase() : contentText;
  const script = detectScript(displayVerse);
  const isRtl = script === "arabic";
  const fontMeta = d.fontId.startsWith("custom:")
    ? { id: d.fontId, name: "Custom Font", family: `'${d.fontId.slice(7)}', Georgia, serif`, group: "editorial" as const, sample: "", script: "latin" as const }
    : getFontMeta(d.fontId);
  const transFontMeta = getFontMeta(d.translationFontId || "Lora");

  if (d.template === "editorial" || d.template === "typewriter") {
    ctx.save();
    ctx.fillStyle = hexToRgba(d.accentColor, 0.85);
    ctx.font = `600 ${Math.round(21 * fontScale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const label = d.template === "typewriter" ? `FOLIO // ${(input.dateLabel || "DRAFT").toUpperCase()}` : "VERSECRAFT ANTHOLOGY";
    ctx.fillText(label, w * 0.11, h * 0.11);
    ctx.textAlign = "right";
    ctx.fillText(input.slideBadge || `NO. ${String(new Date().getDate()).padStart(2, "0")}`, w * 0.89, h * 0.11);
    ctx.strokeStyle = hexToRgba(d.accentColor, 0.28);
    ctx.lineWidth = Math.max(1, 1.5 * fontScale);
    ctx.beginPath();
    ctx.moveTo(w * 0.11, h * 0.135);
    ctx.lineTo(w * 0.89, h * 0.135);
    ctx.stroke();
    ctx.restore();
  } else if (input.slideBadge) {
    ctx.save();
    ctx.fillStyle = hexToRgba(d.accentColor, 0.85);
    ctx.font = `600 ${Math.round(22 * fontScale)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "right";
    ctx.fillText(input.slideBadge, w * 0.89, h * 0.095);
    ctx.restore();
  }

  // Layout coordinates centered around user's drag anchor
  const anchorX = (d.posX / 100) * w;
  const anchorY = isPolaroid ? Math.min(h * 0.72, (d.posY / 100) * h * 0.85) : (d.posY / 100) * h;
  const boxMaxW = (d.maxWidth / 100) * w;

  // Measure verse text
  const baseFontPx = Math.round(d.fontSize * fontScale * (isRtl ? 1.05 : 1));
  const weight = d.bold ? "700" : String(fontMeta.weight ?? 400);
  const styleStr = d.italic && !isRtl ? "italic" : "normal";

  ctx.save();
  ctx.direction = isRtl ? "rtl" : "ltr";
  ctx.font = `${styleStr} ${weight} ${baseFontPx}px ${fontMeta.family}`;
  // letterSpacing supported on modern Chromium/Safari/Firefox canvas
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
      isRtl ? "0px" : `${d.letterSpacing * fontScale}px`;
  } catch {
    // Ignore unsupported browsers
  }

  const lines = wrapLines(ctx, displayVerse, boxMaxW);
  const linePx = baseFontPx * d.lineHeight;
  const verseBlockH = lines.length * linePx;

  const hasTitle = d.showTitle && !!input.title.trim();
  const titleH = hasTitle ? 54 * fontScale : 0;

  const ornamentMeta = ORNAMENTS.find((o) => o.id === d.ornament);
  const hasOrnament = ornamentMeta && ornamentMeta.id !== "none";
  const ornamentH = hasOrnament ? 52 * fontScale : 0;

  const showTrans = !!input.translation.trim() && (d.template === "bilingual" || input.translation.trim().length > 0);
  let transLines: string[] = [];
  const transFontPx = Math.round(Math.max(22, d.fontSize * 0.5) * fontScale);
  const transLinePx = transFontPx * 1.55;
  if (showTrans) {
    ctx.direction = detectScript(input.translation) === "arabic" ? "rtl" : "ltr";
    ctx.font = `italic 400 ${transFontPx}px ${transFontMeta.family}`;
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0.2px";
    } catch {
      // Ignore
    }
    transLines = wrapLines(ctx, input.translation.trim(), boxMaxW * 0.96).slice(0, 6);
  }
  const transBlockH = transLines.length > 0 ? transLines.length * transLinePx + 42 * fontScale : 0;

  const hasAuthor = d.showAuthor && !!input.authorName.trim() && !isPolaroid;
  const authorH = hasAuthor ? 56 * fontScale : 0;

  const totalH = titleH + ornamentH + verseBlockH + transBlockH + authorH;
  const topY = anchorY - totalH / 2;

  // Glassmorphic floating card surface for 'glass' template
  if (d.template === "glass") {
    const padX = 56 * fontScale;
    const padY = 58 * fontScale;
    const cardW = Math.min(w * 0.88, boxMaxW + padX * 2);
    const cardH = Math.min(h * 0.84, totalH + padY * 2);
    const cardX = anchorX - cardW / 2;
    const cardY = anchorY - cardH / 2;
    ctx.save();
    const r = 28 * fontScale;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, r);
    ctx.fillStyle = isLightPreset ? "rgba(255, 252, 246, 0.72)" : "rgba(14, 12, 11, 0.56)";
    ctx.fill();
    ctx.strokeStyle = hexToRgba(d.accentColor, 0.35);
    ctx.lineWidth = Math.max(1.5, 1.8 * fontScale);
    ctx.stroke();
    ctx.restore();
  }

  let cursorY = topY;
  const alignX =
    d.textAlign === "left"
      ? anchorX - boxMaxW / 2
      : d.textAlign === "right"
      ? anchorX + boxMaxW / 2
      : anchorX;

  // Draw optional Title
  if (hasTitle) {
    ctx.save();
    ctx.direction = detectScript(input.title) === "arabic" ? "rtl" : "ltr";
    ctx.font = `600 ${Math.round(24 * fontScale)}px "Cinzel", "Cormorant Garamond", serif`;
    ctx.fillStyle = hexToRgba(d.accentColor, 0.9);
    ctx.textAlign = d.textAlign;
    ctx.textBaseline = "top";
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${3.5 * fontScale}px`;
    } catch {
      // Ignore
    }
    ctx.fillText(input.title.trim().toUpperCase(), alignX, cursorY);
    ctx.restore();
    cursorY += titleH;
  }

  // Draw optional Ornament above verse
  if (hasOrnament && ornamentMeta) {
    ctx.save();
    ctx.fillStyle = hexToRgba(d.accentColor, 0.85);
    ctx.textAlign = d.textAlign;
    ctx.textBaseline = "middle";
    if (ornamentMeta.id === "rule") {
      const rw = 120 * fontScale;
      const rx = d.textAlign === "left" ? alignX : d.textAlign === "right" ? alignX - rw : alignX - rw / 2;
      ctx.strokeStyle = hexToRgba(d.accentColor, 0.72);
      ctx.lineWidth = Math.max(1.5, 2 * fontScale);
      ctx.beginPath();
      ctx.moveTo(rx, cursorY + ornamentH * 0.4);
      ctx.lineTo(rx + rw, cursorY + ornamentH * 0.4);
      ctx.stroke();
    } else {
      ctx.font = `400 ${Math.round(28 * fontScale)}px Georgia, serif`;
      ctx.fillText(ornamentMeta.glyph, alignX, cursorY + ornamentH * 0.4);
    }
    ctx.restore();
    cursorY += ornamentH;
  }

  // Draw main poetry lines
  ctx.save();
  ctx.direction = isRtl ? "rtl" : "ltr";
  ctx.font = `${styleStr} ${weight} ${baseFontPx}px ${fontMeta.family}`;
  try {
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing =
      isRtl ? "0px" : `${d.letterSpacing * fontScale}px`;
  } catch {
    // Ignore
  }
  ctx.textAlign = d.textAlign;
  ctx.textBaseline = "top";
  if (d.shadowStrength > 0) {
    ctx.shadowColor = isLightPreset
      ? `rgba(255,255,255,${(d.shadowStrength / 100) * 0.5})`
      : `rgba(0,0,0,${(d.shadowStrength / 100) * 0.82})`;
    ctx.shadowBlur = 22 * fontScale * (d.shadowStrength / 60);
    ctx.shadowOffsetY = 3 * fontScale;
  }
  ctx.fillStyle = buildTextFill(ctx, w, h, d);

  lines.forEach((line, idx) => {
    const ly = cursorY + idx * linePx;
    if (line) {
      ctx.fillText(line, alignX, ly);
      if (d.underline) {
        const mw = ctx.measureText(line).width;
        const ux = d.textAlign === "left" ? alignX : d.textAlign === "right" ? alignX - mw : alignX - mw / 2;
        ctx.fillRect(ux, ly + baseFontPx * 1.06, mw, Math.max(1.5, 2.5 * fontScale));
      }
    }
  });
  ctx.restore();
  cursorY += verseBlockH;

  // Draw bilingual translation below delicate divider
  if (transLines.length > 0) {
    ctx.save();
    const divW = 72 * fontScale;
    const divX = d.textAlign === "left" ? alignX : d.textAlign === "right" ? alignX - divW : alignX - divW / 2;
    ctx.strokeStyle = hexToRgba(d.accentColor, 0.55);
    ctx.lineWidth = Math.max(1, 1.5 * fontScale);
    ctx.beginPath();
    ctx.moveTo(divX, cursorY + 14 * fontScale);
    ctx.lineTo(divX + divW, cursorY + 14 * fontScale);
    ctx.stroke();

    ctx.direction = detectScript(input.translation) === "arabic" ? "rtl" : "ltr";
    ctx.font = `italic 400 ${transFontPx}px ${transFontMeta.family}`;
    ctx.fillStyle = hexToRgba(d.textColor, 0.88);
    ctx.textAlign = d.textAlign;
    ctx.textBaseline = "top";
    transLines.forEach((line, idx) => {
      ctx.fillText(line, alignX, cursorY + 34 * fontScale + idx * transLinePx);
    });
    ctx.restore();
    cursorY += transBlockH;
  }

  // Author attribution
  if (hasAuthor) {
    ctx.save();
    ctx.fillStyle = hexToRgba(d.accentColor, 0.88);
    ctx.font = `500 ${Math.round(23 * fontScale)}px "Cormorant Garamond", Georgia, serif`;
    ctx.textAlign = d.textAlign;
    ctx.textBaseline = "top";
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${2.2 * fontScale}px`;
    } catch {
      // Ignore
    }
    ctx.fillText(`— ${input.authorName.trim()}`, alignX, cursorY + 22 * fontScale);
    ctx.restore();
  }

  // Polaroid bottom caption band
  if (isPolaroid) {
    ctx.save();
    ctx.fillStyle = "#241E18";
    ctx.font = `italic 600 ${Math.round(32 * fontScale)}px "Cormorant Garamond", serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(input.title.trim() || "Untitled Verse", w * 0.075, h - h * 0.095);
    ctx.fillStyle = "#7D6F5E";
    ctx.font = `400 ${Math.round(22 * fontScale)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "right";
    ctx.fillText(input.authorName.trim() || "VerseCraft", w * 0.925, h - h * 0.095);
    ctx.restore();
  } else {
    const showDefaultWm = !input.canCustomizeWatermark || d.showWatermark;
    const wmText =
      input.canCustomizeWatermark && d.customSignature?.trim()
        ? d.customSignature.trim().slice(0, 36)
        : "✦ verseCraft";
    if (showDefaultWm || d.showDate) {
      ctx.save();
      ctx.fillStyle = hexToRgba(d.textColor, input.canCustomizeWatermark && d.customSignature?.trim() ? 0.68 : 0.45);
      ctx.font = `500 ${Math.round(19 * fontScale)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textBaseline = "bottom";
      const footY = h - h * 0.075;
      if (d.showDate && input.dateLabel) {
        ctx.textAlign = "left";
        ctx.fillText(input.dateLabel, w * 0.095, footY);
      }
      if (showDefaultWm) {
        ctx.textAlign = d.showDate ? "right" : "center";
        const wx = d.showDate ? w * 0.905 : w / 2;
        ctx.fillText(wmText, wx, footY);
      }
      ctx.restore();
    }
  }

  if (input.showSafeZone) {
    drawSafeZoneOverlay(ctx, w, h);
  }
}

async function drawBackdropLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  d: VerseDesign
): Promise<void> {
  if (d.backdrop.type === "preset") {
    drawPresetBackdrop(ctx, w, h, getBackdropPreset(d.backdrop.presetId));
  } else {
    const src = d.backdrop.type === "media" ? d.backdrop.url : d.backdrop.dataUrl;
    const img = await loadImageCached(src);
    if (img) {
      ctx.save();
      const filters: string[] = [];
      if (d.blur > 0) filters.push(`blur(${d.blur * (w / 1080) * 1.4}px)`);
      if (d.brightness !== 100) filters.push(`brightness(${d.brightness}%)`);
      if (filters.length > 0) ctx.filter = filters.join(" ");

      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const bleed = d.blur > 0 ? 1.08 : 1;
      const drawW = img.naturalWidth * scale * bleed;
      const drawH = img.naturalHeight * scale * bleed;
      ctx.drawImage(img, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
      ctx.restore();
    } else {
      drawPresetBackdrop(ctx, w, h, getBackdropPreset("obsidian-gold"));
    }
  }

  // Tint / dim overlay
  if (d.overlayOpacity > 0) {
    ctx.fillStyle = hexToRgba(d.overlayTint || "#0A0908", d.overlayOpacity / 100);
    ctx.fillRect(0, 0, w, h);
  }

  // Atmospheric vignette
  if (d.vignette > 0) {
    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.78);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, `rgba(0,0,0,${(d.vignette / 100) * 0.76})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}

export async function ensureFontsLoaded(): Promise<void> {
  if ("fonts" in document) {
    await document.fonts.ready;
  }
}

export async function exportVerseBlob(
  input: RenderInput,
  format: "image/png" | "image/jpeg" | "image/webp" = "image/png",
  scale = 1,
  quality = 0.94
): Promise<Blob> {
  await ensureFontsLoaded();
  const canvas = document.createElement("canvas");
  await renderVerseCanvas(canvas, { ...input, showSafeZone: false }, scale);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Canvas export failed"))),
      format,
      quality
    );
  });
}

/** Generate a compact WebP/JPEG thumbnail data URL to store in Cloudflare KV for crisp OG share cards */
export async function exportOgThumbnailDataUrl(input: RenderInput): Promise<string> {
  await ensureFontsLoaded();
  const canvas = document.createElement("canvas");
  await renderVerseCanvas(canvas, { ...input, showSafeZone: false }, 0.5);
  return canvas.toDataURL("image/webp", 0.78);
}

/** Split multi-stanza poems/ghazals on blank lines into matched carousel slide texts */
export function splitIntoSlides(content: string): string[] {
  const blocks = content
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length > 1) return blocks;
  const lines = content.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length <= 4) return [content.trim()];
  const slides: string[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    slides.push(lines.slice(i, i + 2).join("\n"));
  }
  return slides;
}

/** Animated WebM Reel export using native MediaRecorder (optionally bakes in an audio narration track) */
export async function exportAnimatedWebm(
  input: RenderInput,
  durationMs = 3600,
  audioBlob?: Blob
): Promise<Blob> {
  await ensureFontsLoaded();
  const canvas = document.createElement("canvas");
  await renderVerseCanvas(canvas, { ...input, showSafeZone: false, time: 0 }, 0.65);

  const canvasStream = canvas.captureStream(30);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let effectiveDuration = durationMs;

  if (audioBlob && audioBlob.size > 200) {
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        audioCtx = new AC();
        const decoded = await audioCtx.decodeAudioData(await audioBlob.arrayBuffer());
        const dest = audioCtx.createMediaStreamDestination();
        audioSource = audioCtx.createBufferSource();
        audioSource.buffer = decoded;
        audioSource.connect(dest);
        combinedTracks.push(...dest.stream.getAudioTracks());
        effectiveDuration = Math.min(15_000, Math.max(durationMs, Math.ceil(decoded.duration * 1000) + 450));
      }
    } catch {
      // Gracefully fall back to silent animated WebM loop
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      audioSource = null;
    }
  }

  const stream = new MediaStream(combinedTracks);
  const mimeCandidates = audioSource
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
    : ["video/webm;codecs=vp9", "video/webm"];
  const mime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";

  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 3_500_000,
    ...(audioSource ? { audioBitsPerSecond: 128_000 } : {}),
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<Blob>((resolve, reject) => {
    let stopped = false;
    const cleanup = () => {
      try {
        audioSource?.stop();
      } catch {
        // Ignore if already ended
      }
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    };

    recorder.onerror = () => {
      stopped = true;
      cleanup();
      reject(new Error("Recording failed in this browser."));
    };
    recorder.onstop = () => {
      stopped = true;
      cleanup();
      resolve(new Blob(chunks, { type: "video/webm" }));
    };

    recorder.start();
    if (audioSource && audioCtx) {
      void audioCtx.resume().catch(() => {});
      audioSource.start(0);
    }

    const start = performance.now();
    const tick = () => {
      if (stopped) return;
      const elapsed = performance.now() - start;
      if (elapsed >= effectiveDuration) {
        if (recorder.state !== "inactive") recorder.stop();
        return;
      }
      renderVerseCanvas(canvas, { ...input, showSafeZone: false, time: elapsed / 1000 }, 0.65).finally(() => {
        if (!stopped) requestAnimationFrame(tick);
      });
    };
    requestAnimationFrame(tick);
  });
}
