# VerseCraft — Literary Atelier for Shayari & Poetry

A museum-grade creative studio, community anthology, and live poetry room built entirely on the **Cloudflare Free Tier**.

- **Live App:** [versecraft.mrshirsath1802.workers.dev](https://versecraft.mrshirsath1802.workers.dev)
- **Legacy Redirect:** [versecraft.pages.dev](https://versecraft.pages.dev)
- **Repository:** [Masterpiece-1802/VerseCraft](https://github.com/Masterpiece-1802/VerseCraft)

---

## Highlights

- **Studio Atelier (3-Pane Canvas Workspace)**
  - Pure HTML5 **Canvas 2D** rendering & export engine (zero `html2canvas` artifacts) with crisp native shaping for **English, Hinglish, Devanagari (Hindi/Marathi), and RTL Urdu Nastaliq**
  - Direct-manipulation draggable text with magnetic center snap guides, Undo/Redo (`⌘Z` / `⌘⇧Z`), and Instagram Reel safe-zone overlay
  - **19 handpicked fonts** grouped across Editorial, Calligraphy, Hindi/Marathi, Urdu Nastaliq, and Typewriter Mono — with automatic script detection
  - **18 handcrafted procedural fine-art backdrops**, custom photo upload, atmospheric grading sliders (overlay, blur, brightness, vignette, grain), and live ambient particles (gold dust, rain, fireflies, petals)
  - **7 templates** (Minimal, Editorial, Frosted Letter, Illuminated Manuscript, Museum Gallery Polaroid, Bilingual, Typewriter Folio) & **5 aspect ratios** (`9:16`, `4:5`, `1:1`, `3:4`, `16:9`)
  - Export **PNG / JPG / WebP** (1080p & 2160p 2×), **Clipboard Copy Image**, **Multi-Slide Carousel Splitter**, and **3s Animated WebM Loops**

- **Cloudflare Workers AI Suite (Free Daily Allocation)**
  - **Muse AI Composer & Refiner** (`@cf/google/gemma-4-26b-a4b-it`, thinking disabled for ultra-low neuron cost): compose shayari, ghazals, nazms, haikus, refine imagery, weave next couplets, and auto-tag
  - **Bilingual Poetic Transcreation**: preserve *bhaav* & imagery across English, Hinglish, Hindi, Urdu, Marathi, Punjabi, French, and Spanish
  - **Craft & Kaafiya Coach**: emotional resonance, imagery score, syllable cadence chart, rhyme scheme notes, and clickable rhyming suggestions
  - **AI Art Studio** (`@cf/black-forest-labs/flux-1-schnell`): bespoke poetry backdrops cached in **Workers KV** for instant reuse with zero extra neurons and zero CORS issues
  - **Neural Poetry Recitation** (`@cf/deepgram/aura-1`): expressive voiceover cached in KV, plus Web Speech API fallback (Hindi `hi-IN`, Urdu `ur-PK`) and a **procedural Web Audio ambient soundscape mixer** (Midnight Rain, Tanpura Drone, Fireside, Distant Wind)

- **Discover Anthology & Semantic Mood Search**
  - Multilingual **Vectorize + `@cf/baai/bge-m3`** (1024-dim) mood search across English, Hinglish, Hindi, Urdu, and Marathi
  - Curated launch anthology, mood/language filters, applause likes, bookmarks, and 1-click **Remix in Studio**
  - Permanent share links `/v/:slug` with **dynamic Open Graph meta injection** & KV-hosted preview cards (`/api/og/:slug`)

- **Live Mehfil (Real-Time Mushaira Rooms)**
  - WebSocket-powered rooms backed by **SQLite Durable Objects** with WebSocket Hibernation
  - Live poet presence, styled verse stage, persistent room history, and animated **Wah Wah! / Irshad! / Kya Baat!** applause bursts

- **Library, Diwans & Daily Ritual**
  - Guest-first local drafts + optional handle/passcode **cloud accounts** (PBKDF2 + SHA-256 HttpOnly sessions in **D1**)
  - Custom **Diwans** (collections), bulk copy, and **Markdown Book export**
  - **Daily Verse & Prompt** auto-composed via **Cron Triggers** + 28-day writing streak heatmap

---

## Architecture (100% Cloudflare Free Tier)

| Layer | Cloudflare Service | Purpose |
| --- | --- | --- |
| Hosting & API | Workers + Workers Static Assets + Hono | Single-edge SPA + `/api/*` + `/v/:slug` OG SSR |
| Database | D1 (`versecraft-db`) | Users, sessions, verses, likes, bookmarks, Diwans, daily editions |
| Edge Cache & Media | Workers KV (`VERSECRAFT_KV`) | Cached Flux AI backdrops, TTS audio, OG card thumbnails, daily verse cache |
| Semantic Search | Vectorize (`versecraft-verses`, 1024-dim) | Multilingual meaning-based verse discovery |
| Inference | Workers AI | Gemma 4 26B, Flux 1 Schnell, BGE-M3, Deepgram Aura-1 |
| Real-Time & Guards | SQLite Durable Objects | `MehfilRoom` (WebSockets) & `RateLimiter` (atomic AI quota guard) |
| Scheduling | Cron Trigger (`0 0 * * *`) | Automated daily Verse of the Day & prompt |
| Observability | Workers Logs & Traces | Structured JSON logging & trace sampling |

---

## Local Development

```bash
npm install
npm run db:migrate:local
npm run dev
```

Apply the launch anthology seed locally if desired:

```bash
npx wrangler d1 execute versecraft-db --local --file=migrations/0002_seed.sql
```

Build, typecheck, and deploy:

```bash
npm run types
npm run typecheck
npm run build
npm run deploy
```

---

Crafted with care for poetry lovers.
