import type {
  BrandKit,
  CraftAnalysis,
  DailyVerseRecord,
  DiwanRecord,
  EntitlementSummary,
  PlanDefinition,
  PlanId,
  StyleRecommendation,
  UserProfile,
  VerseDesign,
  VerseRecord,
} from "@shared/types";

export class ApiError extends Error {
  status: number;
  needsUpgrade?: boolean;
  constructor(message: string, status: number, needsUpgrade?: boolean) {
    super(message);
    this.status = status;
    this.needsUpgrade = needsUpgrade;
  }
}

export interface AiQuotaMeta {
  remaining: number;
  usedCredit?: boolean;
  creditsLeft?: number | null;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `Request failed (${res.status})` })) as { error?: string; needsUpgrade?: boolean };
    throw new ApiError(err.error || `Request failed (${res.status})`, res.status, err.needsUpgrade);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => req<{ ok: boolean; edge: string; version: string }>("/api/health"),
  stats: () => req<{ publicVerses: number; totalApplause: number; dailyIssues: number }>("/api/stats"),

  // Auth
  me: () => req<{ user: UserProfile | null }>("/api/auth/me"),
  register: (body: { handle: string; displayName: string; password: string; bio?: string; referralCode?: string }) =>
    req<{ user: UserProfile; recoveryCode?: string }>("/api/auth/register", { method: "POST", body: JSON.stringify(body) }),
  recover: (body: { handle: string; recoveryCode: string; newPassword: string }) =>
    req<{ user: UserProfile; recoveryCode: string }>("/api/auth/recover", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { handle: string; password: string }) =>
    req<{ user: UserProfile }>("/api/auth/login", { method: "POST", body: JSON.stringify(body) }),
  updateProfile: (body: { displayName: string; bio: string }) =>
    req<{ user: UserProfile }>("/api/auth/me", { method: "PATCH", body: JSON.stringify(body) }),
  logout: () => req<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  // Verses
  listVerses: (params: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    });
    return req<{ verses: VerseRecord[]; hasMore?: boolean; nextOffset?: number | null }>(`/api/verses?${qs.toString()}`);
  },
  getPoet: (handle: string) =>
    req<{
      poet: {
        handle: string;
        displayName: string;
        bio: string;
        avatarColor: string;
        createdAt: number;
        tier: "free" | "starter" | "pro";
        versesCount: number;
        totalApplause: number;
      };
      verses: VerseRecord[];
    }>(`/api/poets/${encodeURIComponent(handle)}`),
  semanticSearch: (q: string, theme?: string, language?: string) => {
    const qs = new URLSearchParams({ q });
    if (theme) qs.set("theme", theme);
    if (language) qs.set("language", language);
    return req<{ verses: VerseRecord[]; mode: string }>(`/api/verses/semantic-search?${qs.toString()}`);
  },
  getVerse: (slug: string) => req<{ verse: VerseRecord }>(`/api/verses/${encodeURIComponent(slug)}`),
  publishVerse: (body: {
    title: string;
    authorName: string;
    content: string;
    translation: string;
    language: string;
    theme: string;
    form: string;
    tags: string[];
    design: VerseDesign;
    visibility: "public" | "unlisted" | "private";
    thumbnailDataUrl?: string;
  }) => req<{ verse: VerseRecord; slug: string; shareUrl: string }>("/api/verses", { method: "POST", body: JSON.stringify(body) }),
  deleteVerse: (id: string) => req<{ ok: boolean }>(`/api/verses/${id}`, { method: "DELETE" }),
  toggleLike: (id: string) => req<{ liked: boolean; likesCount: number }>(`/api/verses/${id}/like`, { method: "POST" }),
  toggleBookmark: (id: string) => req<{ bookmarked: boolean; bookmarksCount: number }>(`/api/verses/${id}/bookmark`, { method: "POST" }),
  recordRemix: (id: string) => req<{ ok: boolean }>(`/api/verses/${id}/remix`, { method: "POST" }),

  // Diwans
  listDiwans: () => req<{ diwans: DiwanRecord[] }>("/api/diwans"),
  createDiwan: (body: { title: string; description: string; coverTheme: string; isPublic?: boolean }) =>
    req<{ diwan: DiwanRecord }>("/api/diwans", { method: "POST", body: JSON.stringify(body) }),
  diwanVerses: (id: string) => req<{ verses: VerseRecord[] }>(`/api/diwans/${id}/verses`),
  addToDiwan: (diwanId: string, verseId: string) =>
    req<{ ok: boolean }>(`/api/diwans/${diwanId}/items`, { method: "POST", body: JSON.stringify({ verseId }) }),
  deleteDiwan: (id: string) => req<{ ok: boolean }>(`/api/diwans/${id}`, { method: "DELETE" }),

  // Daily
  daily: () =>
    req<{
      today: DailyVerseRecord;
      archive: Array<{ date_key: string; title: string; content: string; theme: string; language: string; prompt_title: string }>;
    }>("/api/daily"),

  // Billing & Entitlements (Razorpay INR / UPI)
  billingPlans: () =>
    req<{
      plans: PlanDefinition[];
      keyConfigured: boolean;
      isTestMode: boolean;
      entitlement: EntitlementSummary | null;
    }>("/api/billing/plans"),
  createOrder: (planId: PlanId, referralCode?: string) =>
    req<{
      orderId: string;
      amountPaise: number;
      currency: string;
      keyId: string;
      isTestMode: boolean;
      plan: PlanDefinition;
    }>("/api/billing/order", { method: "POST", body: JSON.stringify({ planId, referralCode }) }),
  verifyPayment: (body: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) =>
    req<{ ok: boolean; planId: PlanId; entitlement: EntitlementSummary }>("/api/billing/verify", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  saveBrandKits: (body: { customSignature: string; brandKits: BrandKit[] }) =>
    req<{ entitlement: EntitlementSummary }>("/api/billing/brand-kits", {
      method: "PUT",
      body: JSON.stringify(body),
    }),

  // Workers AI
  aiCompose: (body: { prompt: string; form: string; language: string; theme: string; tone?: string }) =>
    req<{ title: string; verse: string; translation: string; tags: string[] } & AiQuotaMeta>("/api/ai/compose", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  aiTransform: (body: { content: string; mode: string; language: string }) =>
    req<{ result?: string; tags?: string[] } & AiQuotaMeta>("/api/ai/transform", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  aiTranscreate: (body: { content: string; targetLanguage: string }) =>
    req<{ translation: string } & AiQuotaMeta>("/api/ai/transcreate", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  aiTransliterate: (body: { content: string; targetScript: "devanagari" | "urdu" | "latin" }) =>
    req<{ result: string } & AiQuotaMeta>("/api/ai/transliterate", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  aiCraft: (body: { content: string; language: string }) =>
    req<{ analysis: CraftAnalysis } & AiQuotaMeta>("/api/ai/craft", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  aiStylePair: (body: { content: string; language: string }) =>
    req<{ recommendation: StyleRecommendation } & AiQuotaMeta>("/api/ai/style-pair", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  aiBackdrop: (body: { prompt: string; theme?: string }) =>
    req<{ key: string; url: string; cached: boolean } & AiQuotaMeta>("/api/ai/backdrop", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  recentAiBackdrops: () =>
    req<{ backdrops: Array<{ key: string; prompt: string; url: string; createdAt: number }> }>("/api/ai/backdrops/recent"),

  async aiTtsBlob(text: string, speaker = "asteria"): Promise<Blob> {
    const res = await fetch("/api/ai/tts", {
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      method: "POST",
      body: JSON.stringify({ text, speaker }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "TTS unavailable" })) as { error?: string; needsUpgrade?: boolean };
      throw new ApiError(err.error || "TTS unavailable", res.status, err.needsUpgrade);
    }
    return res.blob();
  },
};
