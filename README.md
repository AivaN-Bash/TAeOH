# TAeOH テオ — VTuber Music, Schedule & Merch Platform

Full-stack web application for **TAeOH テオ**: editorial portfolio with interactive 3-box stage gizmo, hanging lanyard event countdowns, searchable discography with YouTube Data API v3 auto-fill, multi-status & multi-type merch storefront with Google Form checkout, interactive stream calendar, and a JWT-protected Admin Studio.

- **Live Website:** https://frontend-cdov.vercel.app
- **Live API Health (`sin1` Singapore + Neon):** https://frontend-cdov.vercel.app/api/health

---

## Architecture & Why

The platform runs end-to-end in **Singapore (`sin1` / `ap-southeast-1`)** using **Vercel Serverless Functions** talking directly to **Neon PostgreSQL** over HTTPS (`@neondatabase/serverless`), eliminating cross-region cold-start waits.

```mermaid
flowchart LR
    Browser["Visitor / Admin"] -->|HTTPS| Edge["Vercel Edge CDN + React 19 SPA"]
    Edge -->|Same-Origin /api/*| API["Vercel Serverless API (sin1 Singapore)"]
    API -->|HTTPS SQL · @neondatabase/serverless| Neon[("Neon PostgreSQL (ap-southeast-1)")]
    API -.->|YouTube Data API v3| YT["YouTube Metadata (Length & Publish Date)"]
```

| Decision | Why |
| :--- | :--- |
| **Vercel (`sin1`) + Neon (`ap-southeast-1`)** | Co-locates compute and PostgreSQL in Singapore. Cold Neon wake completes in **`~0.8–2.5s`** (down from 35–60s on free container hosts), warm calls in **`~50–120ms`**, and public loads via Vercel Edge SWR (`s-maxage=1, stale-while-revalidate=604800`) in **`~20ms`**. |
| **2-Function Serverless Topology** | Consolidates all routes into `api/bootstrap.js` + `api/router.js` (shared helpers in `api/_lib/`), keeping a single warm container for instant admin writes and staying well under Vercel Hobby's 12-function limit. |
| **Zero-Hibernation Snapshot Resilience** | Combines Vercel Edge SWR, `localStorage` catalog snapshots (`0ms` first paint), and an admin write-timestamp guard so updates stay visible even when Neon scales to zero. |
| **React 19 + Vite + Code Splitting** | Lazy-loads `AdminModal`, `PhotoUploader`, and `LiveScheduleSection` via `React.lazy`, keeping visitor bundles fast and lightweight. |
| **Stateless HS256 JWT + BCrypt Auth** | `/api/admin/**` enforces HS256 Bearer tokens, `$2a$` BCrypt hashes (`bcryptjs`), per-IP login rate limiting (`429`), and `O(1)` safe image URI validation against XSS. |
| **Automated Maintenance** | Expired `upcoming_events` are automatically hidden at `00:00:00:00` and purged from PostgreSQL; missing song `release_date`s auto-backfill from YouTube Data API v3. |

---

## Key Features

- **Interactive Hero Stage**: Retina-HD transparent PNG model + on-stage **Move Stage / Boxes** gizmo to independently position and zoom the Model, `TAeOH`, and `VTUBER` wordmark layers, paired with Polaroid release cards and a self-writing note.
- **Upcoming Events Hanging Rail**: Dedicated `public.upcoming_events` table (up to 30 active events), 4-per-row smooth slide carousel on desktop & touch-friendly mobile swipe, vivid dual-wave prism aura on the nearest **`UP NEXT`** pass, and automatic takedown when countdowns end.
- **Songs & Covers Archive**: Instant search, category filters, publish-date sorting (`Newest` / `Oldest`), 1-click card `Edit`, `DD / MM / YYYY` typed publish-date picker, and YouTube URL/ID auto-fill (title, cover, duration, and publish date).
- **Merchandise Storefront**: Segmented availability bar, editable custom **Merch Types** (deleting a type automatically moves its items to **`Out of Date`**), **1–3 multi-select Statuses & Merch Types** per item (so `Limited Edition` can freely pair with `In Stock`, `Pre-Order`, `Sold Out`, etc.), large price tags, and an animated **`NOT INCL. SHIPPING`** post-box info pill beside `Buy · Google Form`.
- **Admin Studio & Photo Cropper**: JWT-protected modal with 1-click inline edits across every card, `#` display-order swapping, auto-syncing drag/zoom/rotate cropper (with alpha-preserving PNG support), and solid red Delete buttons with confirmation.

---

## Project Structure

```text
.
├── frontend/                           # Vercel Root Directory (React 19 + Vite + Serverless API)
│   ├── api/                            # Vercel Serverless Functions (pinned to region: sin1)
│   │   ├── bootstrap.js                # Single round-trip Edge-cached catalog + site settings
│   │   ├── router.js                   # Unified public & /api/admin/** REST router
│   │   └── _lib/
│   │       ├── db.js                   # Neon HTTP driver, URL normalizer & idempotent schema
│   │       ├── security.js             # HS256 JWT, BCrypt auth, IP rate limit & URI validator
│   │       ├── youtube.js              # YouTube Data API v3 + watch-page stream fallback
│   │       └── upstreamFallback.js     # Zero-downtime legacy upstream proxy if DB env unset
│   ├── scripts/
│   │   └── copy-neon-db.mjs            # Safe read-only Neon region cloner (npm run copy:neon)
│   ├── src/
│   │   ├── components/
│   │   │   ├── TaeohHero.tsx           # Editorial hero, 3-box transform gizmo & letter
│   │   │   ├── UpcomingEventsSection.tsx # Hanging lanyard carousel, countdowns & inline CRUD
│   │   │   ├── SongsSection.tsx        # Searchable discography + publish-date sorting
│   │   │   ├── MerchSection.tsx        # Multi-status/type cards, Edit Types & shipping pill
│   │   │   ├── LiveScheduleSection.tsx # Interactive DayPicker calendar + inline editor
│   │   │   ├── AdminModal.tsx          # JWT Studio (Songs, Merch, Site Text & Schedule CMS)
│   │   │   ├── TypedDateInput.tsx      # Labeled DD / MM / YYYY typed input + calendar popover
│   │   │   ├── PhotoUploader.tsx       # Auto-syncing crop/zoom/rotate & transparent PNG exporter
│   │   │   ├── PageNavbar.tsx          # Header with Donate popover, YouTube prism & Admin lock
│   │   │   └── BrandStrip.tsx          # 6-column symmetrical social & email footer
│   │   ├── data/                       # Seed fallback & SiteCopy defaults
│   │   └── lib/api.ts                  # Same-origin Vercel API client + snapshot cache
│   └── vercel.json                     # Region pin (sin1), function duration & API rewrites
├── database/neon-schema.sql            # Full 5-table Neon PostgreSQL DDL reference
└── backend/                            # Optional legacy Java 21 / Spring Boot 3.3 backup
```

---

## Database Schema (Neon PostgreSQL)

All 5 tables live in `public` (and are auto-verified by `ensureSchema()`):

| Table | Purpose |
| :--- | :--- |
| `public.songs` | Discography tracks (`youtube_id`, `cover_url`, `categories TEXT[]`, `release_date`, `release_year`, `featured`, `display_order`) |
| `public.merch_items` | Merchandise drops (`category`, `categories TEXT[]`, `status`, `statuses TEXT[]`, `price`, `image_url`, `google_form_url`, `featured`, `display_order`) |
| `public.upcoming_events` | Hanging lanyard countdown passes (`title`, `event_date`, `subtitle`, `image_url`, `cta_label`, `cta_url`) — auto-purged when expired |
| `public.site_settings` | Key-value CMS store (Hero model/wordmark layout, letter copy, live schedule JSON, custom merch types JSON) |
| `public.admin_users` | Admin credentials with BCrypt `$2a$` password hashes and `ROLE_ADMIN` |

---

## API Overview

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/health` | Public | Health check & Neon wake (`engine: "vercel-sin1-neon"`, `region: "sin1"`) |
| `GET` | `/api/bootstrap` | Public | Single round-trip songs, merch, upcoming events & site copy (Edge SWR) |
| `POST` | `/api/auth/login` | Public | Verifies BCrypt credentials (rate-limited) and returns HS256 JWT |
| `GET` | `/api/songs`, `/api/merch`, `/api/upcoming-events`, `/api/site-copy` | Public | Individual catalog & settings endpoints |
| `POST / PUT / DELETE` | `/api/admin/songs`, `/api/admin/merch`, `/api/admin/upcoming-events` | JWT | Full CRUD for songs, merch (1–3 statuses/types), and upcoming events |
| `PATCH` | `/api/admin/{songs\|merch}/{id}/{featured\|order}` | JWT | Toggle Home display & atomic `#` position swap |
| `POST` | `/api/admin/merch/reassign-category` | JWT | Moves items from a deleted merch type into `"Out of Date"` |
| `PUT` | `/api/admin/site-copy` | JWT | Upserts Hero layout, copy, schedule events, and custom merch types |
| `GET` | `/api/admin/youtube-meta?id={videoId}` | JWT | Fetches title, duration, thumbnail, and `releaseDate` via YouTube Data API v3 |

---

## Deployment & Environment Variables (Vercel)

Set **Root Directory** to `frontend` in Vercel and add these **Secret** Environment Variables:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | **Yes** | Neon PostgreSQL connection string (`postgresql://...neon.tech/neondb?sslmode=require`) |
| `YOUTUBE_API_KEY` | Recommended | YouTube Data API v3 key for automatic song duration & publish-date auto-fill |
| `JWT_SECRET` | Optional | 32+ char HS256 signing secret (falls back cleanly to a SHA-256 key derived from `DATABASE_URL`) |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | Optional | Only needed to seed or rotate the `admin_users` password from Vercel env vars |

---

## Local Development

```bash
cd frontend
npm install
npm run dev          # Vite frontend dev server (http://localhost:5173)
npm run build        # TypeScript check + production bundle
```

To copy all data between two Neon regions without modifying the source database:

```powershell
cd frontend
$env:SOURCE_DATABASE_URL="postgresql://<old-neon-url>"
$env:TARGET_DATABASE_URL="postgresql://<new-ap-southeast-1-neon-url>"
npm run copy:neon
```

> **Security:** Never commit `.env` files, database passwords, `JWT_SECRET`, or `YOUTUBE_API_KEY` to Git. Store them as **Secret** environment variables in Vercel.
