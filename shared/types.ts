// Shared types between React frontend and Cloudflare Worker backend

export type ThemeId =
  | "nocturne"
  | "ishq"
  | "dard"
  | "sufi"
  | "rise"
  | "baarish";

export type LanguageId =
  | "english"
  | "hinglish"
  | "hindi"
  | "urdu"
  | "marathi"
  | "punjabi"
  | "french"
  | "spanish";

export type ScriptId = "latin" | "devanagari" | "arabic";

export type FormId =
  | "shayari"
  | "ghazal"
  | "nazm"
  | "haiku"
  | "tanka"
  | "quote"
  | "sonnet";

export type AspectRatioId = "9:16" | "4:5" | "1:1" | "3:4" | "16:9";

export type TemplateId =
  | "minimal"
  | "editorial"
  | "glass"
  | "manuscript"
  | "polaroid"
  | "bilingual"
  | "typewriter";

export type BorderStyleId = "none" | "hairline" | "double" | "ornate" | "matte";

export type ParticleEffectId =
  | "none"
  | "goldDust"
  | "rain"
  | "fireflies"
  | "petals";

export type OrnamentId = "none" | "star" | "floral" | "diamond" | "crescent" | "rule";

export type TextAlignId = "left" | "center" | "right";

export type BackdropSource =
  | { type: "preset"; presetId: string }
  | { type: "media"; key: string; url: string; prompt?: string }
  | { type: "upload"; dataUrl: string };

export interface VerseDesign {
  theme: ThemeId;
  aspectRatio: AspectRatioId;
  template: TemplateId;
  borderStyle: BorderStyleId;
  fontId: string;
  translationFontId: string;
  fontSize: number; // relative base px on 1080 width
  lineHeight: number;
  letterSpacing: number;
  maxWidth: number; // percentage 45-92
  textAlign: TextAlignId;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  uppercase: boolean;
  textColor: string;
  accentColor: string;
  textGradient: string | null; // optional CSS/canvas gradient key
  shadowStrength: number; // 0-100
  overlayOpacity: number; // 0-85
  overlayTint: string;
  blur: number; // 0-16
  brightness: number; // 60-130
  vignette: number; // 0-100
  grain: number; // 0-60
  posX: number; // percentage 12-88
  posY: number; // percentage 12-88
  ornament: OrnamentId;
  particleEffect: ParticleEffectId;
  showWatermark: boolean;
  customSignature?: string; // Creator pass custom @handle / brand signature
  showDate: boolean;
  showAuthor: boolean;
  showTitle: boolean;
  backdrop: BackdropSource;
}

export type PlanTier = "free" | "starter" | "pro";

export type PlanId = "starter" | "pro" | "credits_49";

export interface BrandKit {
  id: string;
  name: string;
  authorName: string;
  customSignature: string;
  fontId: string;
  textColor: string;
  accentColor: string;
  template: TemplateId;
  backdrop: BackdropSource;
}

export interface EntitlementSummary {
  tier: PlanTier;
  expiresAt: number | null;
  aiCredits: number;
  customSignature: string;
  brandKits: BrandKit[];
  referralCode: string;
  hasWatermarkUnlock: boolean;
  hasProBadge: boolean;
  isActivePro: boolean;
}

export interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  priceInr: number;
  amountPaise: number;
  billingLabel: string;
  badge?: string;
  features: string[];
}

export interface VerseRecord {
  id: string;
  slug: string;
  authorId: string | null;
  authorName: string;
  authorHandle: string | null;
  title: string;
  content: string;
  translation: string;
  language: LanguageId;
  script: ScriptId;
  theme: ThemeId;
  form: FormId;
  tags: string[];
  design: VerseDesign;
  hasThumbnail: boolean;
  visibility: "public" | "unlisted" | "private";
  likesCount: number;
  bookmarksCount: number;
  viewsCount: number;
  remixesCount: number;
  isFeatured: boolean;
  createdAt: number;
  updatedAt: number;
  authorTier?: PlanTier;
  liked?: boolean;
  bookmarked?: boolean;
  similarityScore?: number;
}

export interface UserProfile {
  id: string;
  handle: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  createdAt: number;
  entitlement?: EntitlementSummary;
}

export interface DiwanRecord {
  id: string;
  userId: string;
  title: string;
  description: string;
  coverTheme: ThemeId;
  isPublic: boolean;
  verseCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface DailyVerseRecord {
  dateKey: string;
  title: string;
  content: string;
  translation: string;
  language: LanguageId;
  theme: ThemeId;
  authorNote: string;
  promptTitle: string;
  promptBody: string;
  design: VerseDesign;
  createdAt: number;
}

export interface DraftVerse {
  id: string;
  title: string;
  authorName: string;
  content: string;
  translation: string;
  language: LanguageId;
  theme: ThemeId;
  form: FormId;
  tags: string[];
  design: VerseDesign;
  updatedAt: number;
  cloudId?: string;
  cloudSlug?: string;
}

export interface MehfilMessage {
  id: string;
  room: string;
  authorName: string;
  authorHandle: string | null;
  authorTier?: PlanTier;
  avatarColor: string;
  title: string;
  content: string;
  theme: ThemeId;
  fontId: string;
  accentColor: string;
  backdropPresetId: string;
  reactions: Record<string, number>;
  createdAt: number;
}

export interface MehfilServerEvent {
  type: "init" | "verse" | "reaction" | "presence" | "error";
  room?: string;
  messages?: MehfilMessage[];
  message?: MehfilMessage;
  messageId?: string;
  reaction?: string;
  count?: number;
  online?: number;
  error?: string;
}

export interface CraftAnalysis {
  mood: string;
  emotionalResonance: number; // 1-100
  imageryScore: number; // 1-100
  rhythmNotes: string;
  rhymeScheme: string;
  kaafiyaSuggestions: string[];
  strongestLine: string;
  elevationTip: string;
  syllablesPerLine: number[];
  poeticDevices: string[];
}

export interface StyleRecommendation {
  theme: ThemeId;
  fontId: string;
  textColor: string;
  accentColor: string;
  presetId: string;
  template: TemplateId;
  particleEffect: ParticleEffectId;
  imagePrompt: string;
  rationale: string;
}
