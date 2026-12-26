# VerseCraft — Literary Atelier for Shayari, Ghazals & Poetry

[![Live Demo](https://img.shields.io/badge/Live-versecraft.pages.dev-D4A853?style=flat-square)](https://versecraft.pages.dev)
[![Platform](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20Pages%20%2B%20AI-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/workers/)
[![Budget](https://img.shields.io/badge/Hosting-100%25%20Free%20Tier-6E9A7E?style=flat-square)](https://versecraft.pages.dev)
[![Crafted by Rupraj](https://img.shields.io/badge/Crafted%20by-Rupraj-D4A853?style=flat-square)](https://rupraj.co.in)
[![License: MIT](https://img.shields.io/badge/License-MIT-A69B8D?style=flat-square)](./LICENSE)

A museum-grade creative studio, multilingual community anthology, and live poetry room built completely on the **Cloudflare Free Tier**.

- **Live App:** [versecraft.pages.dev](https://versecraft.pages.dev)
- **Pricing & Creator Pass:** [versecraft.pages.dev/pricing](https://versecraft.pages.dev/pricing)
- **Repository:** [Masterpiece-1802/VerseCraft](https://github.com/Masterpiece-1802/VerseCraft)
- **Sitemap:** [versecraft.pages.dev/sitemap.xml](https://versecraft.pages.dev/sitemap.xml)
- **Policies (Razorpay-Ready):** [Terms](https://versecraft.pages.dev/terms) · [Privacy](https://versecraft.pages.dev/privacy) · [Refunds](https://versecraft.pages.dev/refunds) · [Contact](https://versecraft.pages.dev/contact) (`ruprajtech@gmail.com`)
- **AI Discovery Index:** [versecraft.pages.dev/llms.txt](https://versecraft.pages.dev/llms.txt)

---

## Highlights

### Studio Atelier (3-Pane Canvas Workspace)
- Pure HTML5 **Canvas 2D** rendering & export engine (zero `html2canvas` artifacts) with crisp native shaping for **English, Hinglish, Devanagari (Hindi / Marathi), and RTL Urdu Nastaliq**
- Direct-manipulation draggable text with magnetic center snap guides, Undo/Redo (`⌘Z` / `⌘⇧Z`), and an Instagram Reel safe-zone overlay
- **19 handpicked fonts** grouped across Editorial, Calligraphy, Hindi/Marathi, Urdu Nastaliq, and Typewriter Mono — with automatic script detection
- **18 handcrafted procedural fine-art backdrops**, custom photo upload, atmospheric grading sliders (overlay, blur, brightness, vignette, grain), and live ambient particles (gold dust, rain, fireflies, petals)
- **7 templates** (Minimal, Editorial, Frosted Letter, Illuminated Manuscript, Museum Gallery Polaroid, Bilingual, Typewriter Folio) & **5 aspect ratios** (`9:16`, `4:5`, `1:1`, `3:4`, `16:9`)
- Export **PNG / JPG / WebP** (1080p & 2160p 2×), **Clipboard Copy Image**, **Multi-Slide Carousel Splitter / `.ZIP`**, and **Animated WebM Reels** (with optional baked-in **Aura-1 neural voice narration**)

### Cloudflare Workers AI Suite (Free Daily Allocation)
- **Muse AI Composer & Refiner** (`@cf/google/gemma-4-26b-a4b-it`, thinking disabled for ultra-low neuron cost): compose shayari, ghazals, nazms, haikus, refine imagery, weave next couplets, and auto-tag
- **Bilingual Poetic Transcreation & Script Transliteration**: preserve *bhaav* & imagery across 8 languages, plus one-tap **Roman ↔ Devanagari (Hindi) ↔ Urdu Nastaliq** script conversion without translating your exact words
- **Craft & Kaafiya Coach**: emotional resonance, imagery score, syllable cadence chart, rhyme scheme notes, and clickable rhyming suggestions
- **AI Art Studio** (`@cf/black-forest-labs/flux-1-schnell`): bespoke poetry backdrops cached in **Workers KV** for instant reuse with zero extra neurons and zero CORS issues
- **Neural Poetry Recitation** (`@cf/deepgram/aura-1`): expressive voiceover cached in KV, plus Web Speech API fallback (Hindi `hi-IN`, Urdu `ur-PK`) and a **procedural Web Audio ambient soundscape mixer** (Midnight Rain, Tanpura Drone, Fireside, Distant Wind)

### Discover Anthology, Live Mehfil & Daily Ritual
- Multilingual **Vectorize + `@cf/baai/bge-m3`** (1024-dim) semantic mood search across English, Hinglish, Hindi, Urdu, and Marathi (also supports `/?q=` deep-link queries)
- Curated launch anthology, mood/language filters, applause likes, bookmarks, and 1-click **Remix in Studio**
- **Live Mehfil** WebSocket rooms backed by **SQLite Durable Objects** (WebSocket Hibernation API) with persistent history, live presence, and floating *Wah Wah! / Irshad! / Kya Baat!* applause bursts
- Guest-first local drafts + optional handle/passcode **cloud accounts** (PBKDF2 + SHA-256 HttpOnly sessions in **D1**), custom **Diwans**, bulk copy, and **Markdown Book export**
- **Daily Verse & Prompt** auto-composed via **Cron Triggers** + 28-day writing streak heatmap

### Monetization & Creator Pass (India-First, Razorpay UPI)
- **Zero subscription trap:** ₹149 one-time **Signature Pass** (remove `✦ verseCraft` watermark, custom `@handle` stamp, 2160p Ultra-HD exports, Carousel `.ZIP` bundle, 8 exclusive Festival & Shaadi Gold-Foil backdrops, up to 3 Brand Kits)
- **Atelier Pro (₹299/yr — ₹25/mo):** Everything in Signature + 3× AI Muse / Craft Coach quota, 2× Flux art & Aura-1 TTS quota, watermark-free `.webm` Motion Loops, unlimited Brand Kits, and Verified Gold `✦` Poet Badge
- **AI Spark Pack (₹49 one-time):** +40 never-expiring AI credits + **Refer-a-Friend bonus** (+30 credits to both poets)
- **Security:** Server-side Razorpay Order creation, constant-time HMAC-SHA256 signature verification, server-to-server payment status double-check, idempotent `billing_events` webhook reconciliation (`/api/billing/webhook`)

### SEO, Rich Results & PWA
- Google Search Console verified (`google-site-verification`)
- Dynamic **`/sitemap.xml`** (lists homepage + all public D1 verses) and **`/robots.txt`**
- **Public Poet Profiles (`/u/:handle`):** Shareable link-in-bio page with bio, Verified Gold `✦ Pro` badge, verse count, total applause, and `ProfilePage` JSON-LD schema
- **Passcode Recovery & Hardening:** One-time `VC-XXXX-XXXX-XXXX` recovery codes (SHA-256 hashed in D1), hibernation-safe verified WebSocket identities & cooldowns in Live Mehfil, rate-limited publishing/remixes, admin-token-protected embedding sync, and offline-capable PWA Service Worker (`public/sw.js`)
- **Custom Fonts (`.ttf`/`.otf`/`.woff2`):** Client-side `FontFace` loader inside the Studio (`₹0` server cost) for Signature/Pro creators
- **WhatsApp-ready WebP OG cards:** Pre-rendered `1200×630` WebP social previews for all 18 curated verses (`public/og/`) plus dynamic KV thumbnails on newly published verses
- **JSON-LD Schema.org** structured data (`WebSite` with `SearchAction` + `WebApplication` with INR `Offer` catalog on `/`, `CreativeWork` + `BreadcrumbList` on `/v/:slug`, `ProfilePage` on `/u/:handle`)
- **Razorpay Live-Mode compliance routes** with SSR metadata & `<noscript>` content: `/pricing`, `/terms`, `/privacy`, `/refunds`, `/contact`
- Security headers via `public/_headers` + Worker middleware (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`)
- Server-side Open Graph, Twitter Card, canonical URL, and semantic `<noscript><article>` injection on every `/v/:slug` share link
- Raster `1200×630` social card (`/og-default.png`), Apple touch icon, maskable PWA icons (`192`/`512`), security headers, and dual themes (**Midnight Ink** / **Washi Parchment**)

---

## Architecture (100% Cloudflare Free Tier)

| Layer | Cloudflare Service | Purpose |
| --- | --- | --- |
| Public Domain | Pages (`versecraft.pages.dev`) + Service Binding | Zero-hop bridge to the Worker with full WebSocket support |
| Compute & API | Workers + Workers Static Assets + Hono | Single-edge SPA + `/api/*` + `/v/:slug` SSR + SEO endpoints |
| Database | D1 (`versecraft-db`) | Users, sessions, verses, likes, bookmarks, Diwans, daily editions |
| Edge Cache & Media | Workers KV (`VERSECRAFT_KV`) | Cached Flux AI backdrops, TTS audio, OG card thumbnails, daily cache |
| Semantic Search | Vectorize (`versecraft-verses`, 1024-dim) | Multilingual meaning-based verse discovery |
| Inference | Workers AI | Gemma 4 26B, Flux 1 Schnell, BGE-M3, Deepgram Aura-1 |
| Real-Time & Guards | SQLite Durable Objects | `MehfilRoom` (WebSockets) & `RateLimiter` (atomic AI quota guard) |
| Scheduling | Cron Trigger (`0 0 * * *`) | Automated daily Verse of the Day & prompt |
| CI/CD | Workers Builds | Automatic build & deploy on pushes to `main` |
| Observability | Workers Logs & Traces | Structured JSON logging & trace sampling |

---

## Project Structure

```text
VerseCraft/
├── index.html              # SEO meta tags, GSC verification, JSON-LD, Google Fonts
├── public/                 # og-default.png, favicon.svg, PWA icons, manifest.webmanifest
├── shared/                 # Shared TypeScript types, themes, fonts & backdrop presets
├── src/
│   ├── components/studio/  # LeftPanel (Write/Muse/Craft), LiveCanvasStage, RightPanel
│   ├── components/ui/      # BrandMark, VersePoster, VerseModal, AuthModal, CommandPalette
│   ├── lib/                # Canvas 2D renderer, Web Audio mixer, API client, storage
│   └── pages/              # Studio, Discover, Library, Mehfil, Daily
├── worker/                 # Hono API, Durable Objects, Workers AI, SSR OG, Cron, SEO
├── migrations/             # D1 SQLite schema & curated multilingual launch anthology
├── wrangler.jsonc          # Worker bindings, observability & cron configuration
└── LICENSE                 # MIT License
```

---

## Local Development

```bash
npm install
npm run db:migrate:local
npx wrangler d1 execute versecraft-db --local --file=migrations/0002_seed.sql
npm run dev
```

Build, typecheck, and deploy:

```bash
npm run types
npm run typecheck
npm run build
npm run deploy
```

Configure Razorpay secrets on the Worker (never commit secrets to git):

```bash
npx wrangler d1 migrations apply versecraft-db --remote
npx wrangler secret put RAZORPAY_KEY_ID --name versecraft
npx wrangler secret put RAZORPAY_KEY_SECRET --name versecraft
npx wrangler secret put RAZORPAY_WEBHOOK_SECRET --name versecraft
```

---

## License

Licensed under the [MIT License](./LICENSE) © 2026 Mohit Shirsath / Rupraj ([rupraj.co.in](https://rupraj.co.in)).

---

*Colophon — Engineered & crafted by [Rupraj](https://rupraj.co.in) · Support: [ruprajtech@gmail.com](mailto:ruprajtech@gmail.com).*
