import type {
  AspectRatioId,
  LanguageId,
  ScriptId,
  ThemeId,
  VerseDesign,
  OrnamentId,
  TemplateId,
  FormId,
  ParticleEffectId,
  PlanDefinition,
} from "./types";

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  subtitle: string;
  swatch: string;
  accent: string;
  overlayTint: string;
  defaultPresetId: string;
  defaultFontId: string;
  defaultParticle: ParticleEffectId;
}

export const THEMES: ThemeMeta[] = [
  {
    id: "nocturne",
    label: "Nocturne",
    subtitle: "Midnight & Gold",
    swatch: "#131620",
    accent: "#D4A853",
    overlayTint: "#090B12",
    defaultPresetId: "obsidian-gold",
    defaultFontId: "CormorantGaramond",
    defaultParticle: "goldDust",
  },
  {
    id: "ishq",
    label: "Ishq",
    subtitle: "Velvet & Rose",
    swatch: "#261216",
    accent: "#E39B9B",
    overlayTint: "#1C0B0E",
    defaultPresetId: "crimson-velvet",
    defaultFontId: "GreatVibes",
    defaultParticle: "petals",
  },
  {
    id: "dard",
    label: "Dard",
    subtitle: "Storm & Slate",
    swatch: "#121A22",
    accent: "#9AB4C8",
    overlayTint: "#090F16",
    defaultPresetId: "monsoon-glass",
    defaultFontId: "InstrumentSerif",
    defaultParticle: "rain",
  },
  {
    id: "sufi",
    label: "Sufi",
    subtitle: "Amber & Glow",
    swatch: "#1F170F",
    accent: "#E6B86A",
    overlayTint: "#140D06",
    defaultPresetId: "mughal-dusk",
    defaultFontId: "Cinzel",
    defaultParticle: "fireflies",
  },
  {
    id: "rise",
    label: "Rise",
    subtitle: "Dawn & Clay",
    swatch: "#261914",
    accent: "#F2B680",
    overlayTint: "#160D09",
    defaultPresetId: "desert-dawn",
    defaultFontId: "PlayfairDisplay",
    defaultParticle: "goldDust",
  },
  {
    id: "baarish",
    label: "Baarish",
    subtitle: "Moss & Mist",
    swatch: "#111B18",
    accent: "#A4C7B5",
    overlayTint: "#08100E",
    defaultPresetId: "jade-monsoon",
    defaultFontId: "Lora",
    defaultParticle: "rain",
  },
];

export interface FontMeta {
  id: string;
  name: string;
  family: string;
  group: "editorial" | "calligraphy" | "devanagari" | "urdu" | "modern";
  sample: string;
  script: ScriptId;
  weight?: number;
}

export const FONTS: FontMeta[] = [
  {
    id: "CormorantGaramond",
    name: "Cormorant Garamond",
    family: "'Cormorant Garamond', Georgia, serif",
    group: "editorial",
    sample: "Silence holds the sweetest verse",
    script: "latin",
    weight: 500,
  },
  {
    id: "InstrumentSerif",
    name: "Instrument Serif",
    family: "'Instrument Serif', Georgia, serif",
    group: "editorial",
    sample: "Letters drift like lantern ash",
    script: "latin",
  },
  {
    id: "PlayfairDisplay",
    name: "Playfair Display",
    family: "'Playfair Display', Georgia, serif",
    group: "editorial",
    sample: "Gold upon the midnight page",
    script: "latin",
  },
  {
    id: "Lora",
    name: "Lora",
    family: "'Lora', Georgia, serif",
    group: "editorial",
    sample: "Rain remembers every name",
    script: "latin",
  },
  {
    id: "Cinzel",
    name: "Cinzel",
    family: "'Cinzel', Georgia, serif",
    group: "editorial",
    sample: "ECHOES OF ETERNITY",
    script: "latin",
  },
  {
    id: "GreatVibes",
    name: "Great Vibes",
    family: "'Great Vibes', cursive",
    group: "calligraphy",
    sample: "Mohabbat in every breath",
    script: "latin",
  },
  {
    id: "DancingScript",
    name: "Dancing Script",
    family: "'Dancing Script', cursive",
    group: "calligraphy",
    sample: "Stars confess their quiet ache",
    script: "latin",
  },
  {
    id: "Parisienne",
    name: "Parisienne",
    family: "'Parisienne', cursive",
    group: "calligraphy",
    sample: "Softly, the dusk arrives",
    script: "latin",
  },
  {
    id: "Sacramento",
    name: "Sacramento",
    family: "'Sacramento', cursive",
    group: "calligraphy",
    sample: "Write me back into the light",
    script: "latin",
  },
  {
    id: "Caveat",
    name: "Caveat",
    family: "'Caveat', cursive",
    group: "calligraphy",
    sample: "Notes scribbled past midnight",
    script: "latin",
  },
  {
    id: "NotoSerifDevanagari",
    name: "Noto Serif Hindi",
    family: "'Noto Serif Devanagari', serif",
    group: "devanagari",
    sample: "ख़ामोशी भी इक ज़ुबान है",
    script: "devanagari",
  },
  {
    id: "TiroDevanagari",
    name: "Tiro Devanagari",
    family: "'Tiro Devanagari Hindi', serif",
    group: "devanagari",
    sample: "चाँदनी रात में यादें",
    script: "devanagari",
  },
  {
    id: "Kalam",
    name: "Kalam",
    family: "'Kalam', cursive",
    group: "devanagari",
    sample: "दिल की बात कागज़ पर",
    script: "devanagari",
  },
  {
    id: "RozhaOne",
    name: "Rozha One",
    family: "'Rozha One', serif",
    group: "devanagari",
    sample: "इश्क़ का इज़हार",
    script: "devanagari",
  },
  {
    id: "YatraOne",
    name: "Yatra One",
    family: "'Yatra One', serif",
    group: "devanagari",
    sample: "सफ़र अभी बाक़ी है",
    script: "devanagari",
  },
  {
    id: "NotoNastaliqUrdu",
    name: "Noto Nastaliq",
    family: "'Noto Nastaliq Urdu', serif",
    group: "urdu",
    sample: "خاموشی کی بھی اک زبان ہے",
    script: "arabic",
  },
  {
    id: "Gulzar",
    name: "Gulzar",
    family: "'Gulzar', serif",
    group: "urdu",
    sample: "چاند راتوں میں تمہاری یاد",
    script: "arabic",
  },
  {
    id: "Amiri",
    name: "Amiri",
    family: "'Amiri', serif",
    group: "urdu",
    sample: "محبت ایک نور ہے",
    script: "arabic",
  },
  {
    id: "JetBrainsMono",
    name: "Typewriter Mono",
    family: "'JetBrains Mono', monospace",
    group: "modern",
    sample: "// poem.draft_04.txt",
    script: "latin",
  },
];

export function getFontMeta(fontId: string): FontMeta {
  return FONTS.find((f) => f.id === fontId) ?? FONTS[0];
}

export interface BackdropPreset {
  id: string;
  name: string;
  theme: ThemeId;
  /** Layered radial + linear gradient stops rendered identically on CSS & Canvas 2D */
  base: [string, string, string]; // top, mid, bottom linear gradient
  angle: number;
  glows: Array<{ x: number; y: number; r: number; color: string; alpha: number }>;
  motif: "none" | "arch" | "moon" | "waves" | "mountains" | "rings" | "petals" | "stars" | "paper";
  motifColor: string;
  isLight?: boolean;
  proOnly?: boolean;
  collection?: "festival" | "wedding";
}

/** 18+ handcrafted museum-grade procedural backdrops — zero external CORS, instant load */
export const BACKDROP_PRESETS: BackdropPreset[] = [
  {
    id: "obsidian-gold",
    name: "Obsidian Gold",
    theme: "nocturne",
    base: ["#0A0A0F", "#15131B", "#08080A"],
    angle: 155,
    glows: [
      { x: 0.72, y: 0.24, r: 0.55, color: "#D4A853", alpha: 0.24 },
      { x: 0.22, y: 0.78, r: 0.5, color: "#5E4378", alpha: 0.2 },
    ],
    motif: "stars",
    motifColor: "#E8C97E",
  },
  {
    id: "silver-crescent",
    name: "Silver Crescent",
    theme: "nocturne",
    base: ["#0B101D", "#161E31", "#070A12"],
    angle: 170,
    glows: [
      { x: 0.5, y: 0.22, r: 0.45, color: "#B8CEE8", alpha: 0.22 },
      { x: 0.8, y: 0.85, r: 0.5, color: "#2D4263", alpha: 0.3 },
    ],
    motif: "moon",
    motifColor: "#E4EDF8",
  },
  {
    id: "ink-horizon",
    name: "Ink Horizon",
    theme: "nocturne",
    base: ["#090D12", "#16202B", "#0B0E11"],
    angle: 180,
    glows: [
      { x: 0.5, y: 0.65, r: 0.55, color: "#68829E", alpha: 0.22 },
      { x: 0.15, y: 0.2, r: 0.4, color: "#C5A164", alpha: 0.12 },
    ],
    motif: "mountains",
    motifColor: "#B7C5D3",
  },
  {
    id: "crimson-velvet",
    name: "Crimson Velvet",
    theme: "ishq",
    base: ["#1D0A0E", "#3B151D", "#120609"],
    angle: 145,
    glows: [
      { x: 0.32, y: 0.3, r: 0.52, color: "#C95D63", alpha: 0.3 },
      { x: 0.78, y: 0.75, r: 0.48, color: "#E2A679", alpha: 0.16 },
    ],
    motif: "petals",
    motifColor: "#F2B8B5",
  },
  {
    id: "rose-dusk",
    name: "Rose Dusk",
    theme: "ishq",
    base: ["#2A1924", "#542E3E", "#190E16"],
    angle: 160,
    glows: [
      { x: 0.55, y: 0.42, r: 0.56, color: "#EFA0A8", alpha: 0.28 },
      { x: 0.2, y: 0.8, r: 0.45, color: "#9C4A63", alpha: 0.25 },
    ],
    motif: "rings",
    motifColor: "#F5C9CE",
  },
  {
    id: "candlelit-silk",
    name: "Candlelit Silk",
    theme: "ishq",
    base: ["#1C1110", "#42211C", "#120908"],
    angle: 130,
    glows: [
      { x: 0.5, y: 0.62, r: 0.48, color: "#F2A154", alpha: 0.28 },
      { x: 0.25, y: 0.22, r: 0.45, color: "#A93F55", alpha: 0.22 },
    ],
    motif: "arch",
    motifColor: "#F0C38E",
  },
  {
    id: "monsoon-glass",
    name: "Monsoon Glass",
    theme: "dard",
    base: ["#0B1218", "#1C2A36", "#070B0F"],
    angle: 175,
    glows: [
      { x: 0.65, y: 0.3, r: 0.5, color: "#7B9DB5", alpha: 0.24 },
      { x: 0.22, y: 0.72, r: 0.45, color: "#334C61", alpha: 0.3 },
    ],
    motif: "waves",
    motifColor: "#A9C4D6",
  },
  {
    id: "midnight-blue",
    name: "Indigo Solitude",
    theme: "dard",
    base: ["#090D1A", "#19223B", "#060811"],
    angle: 150,
    glows: [
      { x: 0.3, y: 0.25, r: 0.48, color: "#526DA1", alpha: 0.28 },
      { x: 0.75, y: 0.8, r: 0.5, color: "#8CA6C9", alpha: 0.14 },
    ],
    motif: "moon",
    motifColor: "#C5D5EA",
  },
  {
    id: "ash-letter",
    name: "Ash & Slate",
    theme: "dard",
    base: ["#141517", "#2A2D32", "#0E0F11"],
    angle: 165,
    glows: [
      { x: 0.5, y: 0.5, r: 0.55, color: "#8F949C", alpha: 0.18 },
      { x: 0.8, y: 0.2, r: 0.4, color: "#C8C1B6", alpha: 0.1 },
    ],
    motif: "none",
    motifColor: "#BDBDBD",
  },
  {
    id: "mughal-dusk",
    name: "Mughal Dusk",
    theme: "sufi",
    base: ["#17100A", "#362212", "#0E0905"],
    angle: 155,
    glows: [
      { x: 0.5, y: 0.38, r: 0.5, color: "#E2A64F", alpha: 0.28 },
      { x: 0.8, y: 0.82, r: 0.42, color: "#8C5220", alpha: 0.24 },
    ],
    motif: "arch",
    motifColor: "#E8C07A",
  },
  {
    id: "saffron-mystic",
    name: "Saffron Mystic",
    theme: "sufi",
    base: ["#1E120A", "#4A2A15", "#130B06"],
    angle: 140,
    glows: [
      { x: 0.28, y: 0.28, r: 0.52, color: "#E59A46", alpha: 0.32 },
      { x: 0.72, y: 0.72, r: 0.5, color: "#8A3B28", alpha: 0.24 },
    ],
    motif: "rings",
    motifColor: "#F2C686",
  },
  {
    id: "emerald-dargah",
    name: "Emerald Lantern",
    theme: "sufi",
    base: ["#071612", "#113329", "#050E0B"],
    angle: 170,
    glows: [
      { x: 0.5, y: 0.25, r: 0.48, color: "#D4A853", alpha: 0.22 },
      { x: 0.3, y: 0.75, r: 0.5, color: "#2F856B", alpha: 0.26 },
    ],
    motif: "arch",
    motifColor: "#D9B978",
  },
  {
    id: "desert-dawn",
    name: "Desert Dawn",
    theme: "rise",
    base: ["#241410", "#5C2F1E", "#190E0B"],
    angle: 165,
    glows: [
      { x: 0.5, y: 0.68, r: 0.58, color: "#F2A56B", alpha: 0.35 },
      { x: 0.25, y: 0.2, r: 0.45, color: "#7D4454", alpha: 0.22 },
    ],
    motif: "mountains",
    motifColor: "#F2C39A",
  },
  {
    id: "amber-horizon",
    name: "Amber Horizon",
    theme: "rise",
    base: ["#1D1510", "#4A3118", "#120D0A"],
    angle: 180,
    glows: [
      { x: 0.5, y: 0.55, r: 0.52, color: "#EBB85E", alpha: 0.3 },
      { x: 0.75, y: 0.2, r: 0.4, color: "#C46D46", alpha: 0.2 },
    ],
    motif: "rings",
    motifColor: "#F4D196",
  },
  {
    id: "washi-cream",
    name: "Washi Parchment",
    theme: "rise",
    base: ["#F7F1E4", "#EDE2CC", "#E6D8BE"],
    angle: 160,
    glows: [
      { x: 0.25, y: 0.2, r: 0.55, color: "#FFFFFF", alpha: 0.45 },
      { x: 0.8, y: 0.82, r: 0.5, color: "#C9A56B", alpha: 0.16 },
    ],
    motif: "paper",
    motifColor: "#9E7840",
    isLight: true,
  },
  {
    id: "jade-monsoon",
    name: "Jade Monsoon",
    theme: "baarish",
    base: ["#0A1512", "#1A332C", "#060D0B"],
    angle: 155,
    glows: [
      { x: 0.6, y: 0.3, r: 0.5, color: "#68A38F", alpha: 0.25 },
      { x: 0.25, y: 0.78, r: 0.46, color: "#D4B678", alpha: 0.12 },
    ],
    motif: "waves",
    motifColor: "#9CC4B5",
  },
  {
    id: "chai-mist",
    name: "Chai & Cedar",
    theme: "baarish",
    base: ["#1A1713", "#362E23", "#110F0C"],
    angle: 170,
    glows: [
      { x: 0.42, y: 0.35, r: 0.52, color: "#B89A72", alpha: 0.24 },
      { x: 0.75, y: 0.75, r: 0.45, color: "#526356", alpha: 0.2 },
    ],
    motif: "none",
    motifColor: "#D1BE9D",
  },
  {
    id: "lotus-paper",
    name: "Lotus Ivory",
    theme: "ishq",
    base: ["#FBF4F0", "#F2E4DF", "#EAD6D2"],
    angle: 150,
    glows: [
      { x: 0.3, y: 0.25, r: 0.55, color: "#FFFFFF", alpha: 0.5 },
      { x: 0.78, y: 0.75, r: 0.52, color: "#D99297", alpha: 0.22 },
    ],
    motif: "petals",
    motifColor: "#A65B63",
    isLight: true,
  },
  // Exclusive Creator Pass: Indian Festival & Wedding Gold-Foil Collection
  {
    id: "diwali-diya",
    name: "Diwali Diya",
    theme: "sufi",
    base: ["#190B07", "#3B190B", "#120704"],
    angle: 155,
    glows: [
      { x: 0.5, y: 0.78, r: 0.58, color: "#FFA940", alpha: 0.38 },
      { x: 0.22, y: 0.22, r: 0.42, color: "#FFD66B", alpha: 0.22 },
    ],
    motif: "stars",
    motifColor: "#FFD77A",
    proOnly: true,
    collection: "festival",
  },
  {
    id: "eid-crescent",
    name: "Eid Crescent",
    theme: "nocturne",
    base: ["#041311", "#0B2C26", "#030D0B"],
    angle: 165,
    glows: [
      { x: 0.5, y: 0.2, r: 0.5, color: "#E8C66D", alpha: 0.3 },
      { x: 0.8, y: 0.8, r: 0.48, color: "#1F6E5D", alpha: 0.32 },
    ],
    motif: "moon",
    motifColor: "#F2D58A",
    proOnly: true,
    collection: "festival",
  },
  {
    id: "nikah-gold",
    name: "Nikah Gold",
    theme: "sufi",
    base: ["#0B100E", "#1A2622", "#070A09"],
    angle: 150,
    glows: [
      { x: 0.5, y: 0.35, r: 0.54, color: "#DFB864", alpha: 0.3 },
      { x: 0.18, y: 0.82, r: 0.45, color: "#8C6626", alpha: 0.2 },
    ],
    motif: "arch",
    motifColor: "#E8C87A",
    proOnly: true,
    collection: "wedding",
  },
  {
    id: "shaadi-rose",
    name: "Shaadi Sindoor",
    theme: "ishq",
    base: ["#2A080C", "#59131B", "#1A0508"],
    angle: 145,
    glows: [
      { x: 0.5, y: 0.42, r: 0.55, color: "#E8B058", alpha: 0.26 },
      { x: 0.25, y: 0.78, r: 0.48, color: "#C93B4B", alpha: 0.3 },
    ],
    motif: "petals",
    motifColor: "#F2CA7A",
    proOnly: true,
    collection: "wedding",
  },
  {
    id: "royal-jaipur",
    name: "Jaipur Palace",
    theme: "rise",
    base: ["#2B1316", "#5E2A2F", "#1D0C0E"],
    angle: 160,
    glows: [
      { x: 0.5, y: 0.25, r: 0.5, color: "#F2B680", alpha: 0.3 },
      { x: 0.78, y: 0.75, r: 0.48, color: "#D4A853", alpha: 0.2 },
    ],
    motif: "arch",
    motifColor: "#F2CB8D",
    proOnly: true,
    collection: "wedding",
  },
  {
    id: "navratri-indigo",
    name: "Navratri Night",
    theme: "dard",
    base: ["#0E0B26", "#251A52", "#090719"],
    angle: 155,
    glows: [
      { x: 0.72, y: 0.28, r: 0.52, color: "#E882B2", alpha: 0.26 },
      { x: 0.24, y: 0.72, r: 0.5, color: "#F2B857", alpha: 0.24 },
    ],
    motif: "rings",
    motifColor: "#F5CE82",
    proOnly: true,
    collection: "festival",
  },
  {
    id: "holi-gulal",
    name: "Holi Gulal",
    theme: "ishq",
    base: ["#241024", "#451F3A", "#151226"],
    angle: 140,
    glows: [
      { x: 0.24, y: 0.28, r: 0.48, color: "#F26FA0", alpha: 0.34 },
      { x: 0.78, y: 0.68, r: 0.48, color: "#F5B84B", alpha: 0.28 },
      { x: 0.5, y: 0.5, r: 0.4, color: "#5EC2B7", alpha: 0.16 },
    ],
    motif: "petals",
    motifColor: "#FFE2A8",
    proOnly: true,
    collection: "festival",
  },
  {
    id: "valentine-velvet",
    name: "Satin Rose",
    theme: "ishq",
    base: ["#1A060B", "#47111F", "#120408"],
    angle: 150,
    glows: [
      { x: 0.5, y: 0.48, r: 0.56, color: "#D94D6A", alpha: 0.32 },
      { x: 0.8, y: 0.2, r: 0.42, color: "#F2C4C4", alpha: 0.18 },
    ],
    motif: "rings",
    motifColor: "#F2B8C2",
    proOnly: true,
    collection: "festival",
  },
];

export const PLANS: PlanDefinition[] = [
  {
    id: "starter",
    name: "Signature Pass",
    tagline: "Own your poetry brand — pay once, keep forever.",
    priceInr: 149,
    amountPaise: 14900,
    billingLabel: "one-time",
    features: [
      "Remove ✦ verseCraft watermark permanently",
      "Custom @instagram / brand signature watermark",
      "2160p Ultra-HD (2×) PNG, JPG & WebP exports",
      "1-click Carousel .ZIP bundle downloads",
      "8 Exclusive Festival & Shaadi Gold-Foil backdrops",
      "Save up to 3 custom Brand Kits",
    ],
  },
  {
    id: "pro",
    name: "Atelier Pro",
    tagline: "Built for daily poets & Instagram Reel creators.",
    priceInr: 299,
    amountPaise: 29900,
    billingLabel: "per year",
    badge: "Best Value · ₹25/mo",
    features: [
      "Everything in Signature Pass",
      "3× AI Muse writes & Craft Coach quota",
      "2× Flux AI bespoke art & Neural voiceover quota",
      "Watermark-free animated Motion Loop (.webm)",
      "Unlimited saved Brand Kits",
      "Verified Gold ✦ Poet Badge on Discover & Mehfil",
    ],
  },
  {
    id: "credits_49",
    name: "AI Spark Pack",
    tagline: "Never-expiring top-up for heavy creative nights.",
    priceInr: 49,
    amountPaise: 4900,
    billingLabel: "one-time",
    features: [
      "+40 bonus AI credits (Muse, Flux art & Aura voice)",
      "Credits never expire — used only after free limits",
      "Works on Free, Signature, or Atelier Pro accounts",
      "Instant automatic activation via UPI",
    ],
  },
];

export function getBackdropPreset(id: string): BackdropPreset {
  return BACKDROP_PRESETS.find((p) => p.id === id) ?? BACKDROP_PRESETS[0];
}

export interface ColorPalette {
  id: string;
  name: string;
  textColor: string;
  accentColor: string;
  overlayTint: string;
  textGradient?: string | null;
  preview: string;
}

export const COLOR_PALETTES: ColorPalette[] = [
  { id: "ivory-gold", name: "Ivory & Gold", textColor: "#F5EEE0", accentColor: "#D4A853", overlayTint: "#0B0A09", preview: "linear-gradient(135deg,#F5EEE0,#D4A853)" },
  { id: "champagne", name: "Champagne Foil", textColor: "#F7DC9F", accentColor: "#E8BA62", overlayTint: "#0D0B07", textGradient: "gold", preview: "linear-gradient(135deg,#FFF1C9,#D4A045,#9B6B1E)" },
  { id: "rose-pearl", name: "Rose Pearl", textColor: "#FCE8E6", accentColor: "#E8999A", overlayTint: "#1A0A0D", preview: "linear-gradient(135deg,#FCE8E6,#E8999A)" },
  { id: "moon-silver", name: "Moon Silver", textColor: "#EBF1F8", accentColor: "#9AB7D4", overlayTint: "#080D14", textGradient: "silver", preview: "linear-gradient(135deg,#FFFFFF,#B8CAE0,#6E86A3)" },
  { id: "saffron-sunset", name: "Sunset Ember", textColor: "#FFE6C7", accentColor: "#F0A259", overlayTint: "#170C07", textGradient: "ember", preview: "linear-gradient(135deg,#FFE0B5,#F09352,#C8553D)" },
  { id: "jade-mist", name: "Jade Mist", textColor: "#E4F2EC", accentColor: "#8DC2AC", overlayTint: "#07110E", preview: "linear-gradient(135deg,#E4F2EC,#8DC2AC)" },
  { id: "espresso-ink", name: "Walnut Ink", textColor: "#261E17", accentColor: "#8F6023", overlayTint: "#F5EFE2", preview: "linear-gradient(135deg,#261E17,#8F6023)" },
  { id: "lacquer-crimson", name: "Seal Crimson", textColor: "#3B1518", accentColor: "#A6373F", overlayTint: "#FAF0ED", preview: "linear-gradient(135deg,#3B1518,#A6373F)" },
];

export const ASPECT_RATIOS: Array<{ id: AspectRatioId; label: string; width: number; height: number; hint: string }> = [
  { id: "9:16", label: "9:16", width: 1080, height: 1920, hint: "Reel / Story" },
  { id: "4:5", label: "4:5", width: 1080, height: 1350, hint: "IG Portrait" },
  { id: "1:1", label: "1:1", width: 1080, height: 1080, hint: "Square" },
  { id: "3:4", label: "3:4", width: 1080, height: 1440, hint: "Print Poster" },
  { id: "16:9", label: "16:9", width: 1920, height: 1080, hint: "X / YouTube" },
];

export const TEMPLATES: Array<{ id: TemplateId; label: string; hint: string }> = [
  { id: "minimal", label: "Minimal", hint: "Pure poem & atmosphere" },
  { id: "editorial", label: "Editorial", hint: "Magazine masthead & byline" },
  { id: "glass", label: "Letter", hint: "Frosted translucent card" },
  { id: "manuscript", label: "Manuscript", hint: "Ornate gold corner frame" },
  { id: "polaroid", label: "Gallery", hint: "Museum matte & caption" },
  { id: "bilingual", label: "Bilingual", hint: "Original + translation" },
  { id: "typewriter", label: "Typewriter", hint: "Stamped draft folio" },
];

export const ORNAMENTS: Array<{ id: OrnamentId; label: string; glyph: string }> = [
  { id: "star", label: "Star", glyph: "✦" },
  { id: "floral", label: "Fleur", glyph: "❦" },
  { id: "diamond", label: "Diamond", glyph: "— ✧ —" },
  { id: "crescent", label: "Crescent", glyph: "☾" },
  { id: "rule", label: "Rule", glyph: "───" },
  { id: "none", label: "None", glyph: "∅" },
];

export const LANGUAGES: Array<{ id: LanguageId; label: string; native: string; script: ScriptId }> = [
  { id: "english", label: "English", native: "English", script: "latin" },
  { id: "hinglish", label: "Hinglish", native: "Hinglish", script: "latin" },
  { id: "hindi", label: "Hindi", native: "हिन्दी", script: "devanagari" },
  { id: "urdu", label: "Urdu", native: "اردو", script: "arabic" },
  { id: "marathi", label: "Marathi", native: "मराठी", script: "devanagari" },
  { id: "punjabi", label: "Punjabi", native: "ਪੰਜਾਬੀ", script: "latin" },
  { id: "french", label: "French", native: "Français", script: "latin" },
  { id: "spanish", label: "Spanish", native: "Español", script: "latin" },
];

export const FORMS: Array<{ id: FormId; label: string; hint: string }> = [
  { id: "shayari", label: "Shayari", hint: "2–4 evocative lines" },
  { id: "ghazal", label: "Ghazal", hint: "Rhyming couplets (Ash'ar)" },
  { id: "nazm", label: "Nazm", hint: "Free or structured poem" },
  { id: "haiku", label: "Haiku", hint: "5–7–5 syllable image" },
  { id: "tanka", label: "Tanka", hint: "5 lines of feeling" },
  { id: "quote", label: "Quote", hint: "One unforgettable line" },
  { id: "sonnet", label: "Short Verse", hint: "Musical stanza" },
];

export const QUICK_EMOJIS_AND_ORNAMENTS = [
  "✦", "✧", "❦", "☾", "☽", "❖", "❝", "❞", "—", "…",
  "🥀", "🌙", "✨", "🕯️", "🌧️", "🤍", "❤️", "🍂", "📜", "✒️",
  "🌊", "⭐", "🌸", "🔥", "🕊️", "💫", "🌌", "☕",
];

export const AI_BACKDROP_STYLES = [
  { id: "mughal", label: "Mughal Courtyard", prompt: "Candlelit Mughal sandstone archway at twilight, shallow courtyard pool reflecting lantern light and crescent moon, painterly atmospheric fine art, deep shadows for readable white poetry text, no text, no letters, no watermark" },
  { id: "monsoon", label: "Rainy Window", prompt: "Moody monsoon raindrops on antique glass window overlooking blurred warm city bokeh lights at midnight, cinematic quiet solitude, dark atmospheric tones, no text, no people, no watermark" },
  { id: "inkwash", label: "Sumi Ink Mist", prompt: "Minimalist Japanese sumi-e ink wash landscape with misty mountains and lone pine silhouette fading into warm dark charcoal and subtle gold leaf flecks, museum print aesthetic, generous calm negative space, no text" },
  { id: "himalaya", label: "Starlit Peaks", prompt: "Serene starry night sky with faint Milky Way over misty snow-dusted Himalayan peaks, deep indigo obsidian tones, ethereal quiet stillness, fine art landscape photography, negative space in center, no text" },
  { id: "library", label: "Candlelit Desk", prompt: "Quiet vintage wooden writing desk with melting brass candle, dried rose petals, open blank aged parchment edge, soft golden chiaroscuro lighting, deep dark shadows, moody literary still life, no readable text" },
  { id: "dunes", label: "Golden Dunes", prompt: "Sweeping desert sand dunes at blue hour dusk with soft warm amber horizon glow and lone sliver moon, ultra-minimalist poetic stillness, fine art photography, calm negative space, no text" },
];

export const STARTER_PROMPTS = [
  { label: "Rain & memory", theme: "baarish" as ThemeId, text: "Some evenings smell of wet earth and letters we never sent,\nAnd the kettle sings a little softer for the empty chair." },
  { label: "Hinglish couplet", theme: "nocturne" as ThemeId, text: "Khamoshiyon ko bhi sunna kabhi fursat se,\nHar baat lafzon mein bayan ho, yeh zaroori toh nahi." },
  { label: "Hindi sher", theme: "dard" as ThemeId, text: "वक़्त ने कहा था सब ठीक हो जाएगा,\nपर हम आज भी उस शाम की दहलीज़ पर खड़े हैं।" },
  { label: "Urdu couplet", theme: "ishq" as ThemeId, text: "چاند کی روشنی میں تیرا خیال آتا رہا\nرات بھر ہم اپنے آپ سے گفتگو کرتے رہے" },
];

export const MEHFIL_ROOMS = [
  { id: "grand-mehfil", name: "Grand Mehfil", subtitle: "Open mic for every mood & language", theme: "nocturne" as ThemeId },
  { id: "midnight-ghazal", name: "Midnight Ghazal", subtitle: "Classic ash'ar, longing & late-night silence", theme: "sufi" as ThemeId },
  { id: "hindi-urdu", name: "Hindi & Urdu Corner", subtitle: "Devanagari, Nastaliq & Hinglish verses", theme: "ishq" as ThemeId },
  { id: "modern-verse", name: "English Free Verse", subtitle: "Haiku, prose poetry & sharp couplets", theme: "baarish" as ThemeId },
];

export function detectScript(text: string): ScriptId {
  if (/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text)) return "arabic";
  if (/[\u0900-\u097F]/.test(text)) return "devanagari";
  return "latin";
}

export function defaultDesign(theme: ThemeId = "nocturne"): VerseDesign {
  const meta = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  const preset = getBackdropPreset(meta.defaultPresetId);
  return {
    theme,
    aspectRatio: "4:5",
    template: "manuscript",
    borderStyle: "ornate",
    fontId: meta.defaultFontId,
    translationFontId: "Lora",
    fontSize: 48,
    lineHeight: 1.55,
    letterSpacing: 0.4,
    maxWidth: 78,
    textAlign: "center",
    bold: false,
    italic: false,
    underline: false,
    uppercase: false,
    textColor: preset.isLight ? "#261E17" : "#F5EEE0",
    accentColor: meta.accent,
    textGradient: null,
    shadowStrength: preset.isLight ? 0 : 45,
    overlayOpacity: preset.isLight ? 5 : 22,
    overlayTint: meta.overlayTint,
    blur: 0,
    brightness: 100,
    vignette: preset.isLight ? 12 : 42,
    grain: 14,
    posX: 50,
    posY: 50,
    ornament: "star",
    particleEffect: meta.defaultParticle,
    showWatermark: true,
    showDate: false,
    showAuthor: true,
    showTitle: true,
    backdrop: { type: "preset", presetId: meta.defaultPresetId },
  };
}
