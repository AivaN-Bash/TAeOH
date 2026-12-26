# TAeOH テオ

Official web platform for VTuber **TAeOH テオ** — music catalog, live stream schedule, upcoming event passes, merchandise drops, and community fan art gallery.

Live: https://frontend-cdov.vercel.app

## Stack

- **Frontend:** React 19, TypeScript, Vite (single atomic bundle), Tailwind CSS v4, Motion
- **API:** Vercel Serverless Functions (`sin1`)
- **Database:** Neon PostgreSQL (`ap-southeast-1`)
- **Integrations:** YouTube metadata sync, X/Twitter artwork link resolver, Google Forms checkout

## Architecture & Request Flow

```mermaid
flowchart LR
    Browser["Client SPA"] -->|HTTPS| Edge["Vercel Edge CDN"]
    Edge -->|Consolidated Read| API["Serverless API (sin1)"]
    API -->|Pooled SQL| DB[("Neon Postgres")]
    Edge -->|HTML + Hashed Assets| Browser
```

### Public Read Path
1. HTML routes are served uncached so deploys take effect immediately, while versioned JS/CSS assets are cached long-term as a single atomic bundle (preventing stale-chunk errors across Chromium, Safari, Firefox, and Vivaldi).
2. On boot, the client paints immediately from its sanitized `localStorage` snapshot (with strict size caps and `data:` URI stripping) or bundled defaults, then hydrates from a single `/api/bootstrap` round trip covering songs, merch, schedule, countdown events, gallery artwork, and editable copy with zero inline base64 blobs.
3. Uploaded artwork and cover images are streamed as raw raster bytes via `/api/media/:kind/:id?v=<hash>` (`image/webp`, `image/png`, `image/jpeg` allowlist only, `X-Content-Type-Options: nosniff`, `ETag`/`304`, and `Cache-Control: public, max-age=31536000, immutable` with content-hash cache busting).
4. Social crawlers (`Twitterbot`, Meta/IG DM, LINE, Discord) hitting `/songs?song=:id`, `/merch?merch=:id`, or `/gallery?art=:id` are rewritten to crawler-only Dynamic OG metadata (`summary_large_image`) with zero latency impact on regular browsers or in-app WebViews.
5. Edge responses use stale-while-revalidate so repeat traffic stays fast even when the database scales to zero.

### Live Admin Workflow & Security
1. Content updates run through an authenticated in-app workspace instead of code edits or manual redeploys.
2. Admin authentication verifies a high-entropy environment secret by comparing SHA-256 digests with `crypto.timingSafeEqual` (no user passwords are stored); sessions use short-lived signed bearer tokens. If multi-user accounts are added in the future, password storage should use a memory-hard KDF (`Argon2id` or `scrypt`).
3. Boundary validation enforces strict URL/media sanitization, distributed database-backed rate limiting, and a `350 KB` WebP (`1600px` max edge) upload ceiling enforced both client-side and server-side before database writes.
4. Mutations apply optimistically with automatic rollback on failure and cache-bust guards so fresh edits are never overwritten by slightly older edge snapshots.

### Reliability & Mobile Guardrails
- **Schedule & Timezone:** Streams and countdowns support viewer-local timezone conversion alongside Bangkok time (`ICT`), with calendar export (`.ics` and Google Calendar).
- **Maintenance:** Expired countdown events stop rendering at zero and prune cleanly; deleted custom merch categories automatically reassign affected items.
- **Responsive Motion:** Native View Transitions with directional fallbacks, bidirectional scroll reveals, and automatic mobile/coarse-pointer GPU throttling.

## Project Structure

```text
frontend/
  api/                # Vercel serverless handlers, /api/media binary delivery, schema bootstrap, and security boundary
  src/
    app/              # Route table, page metadata, and ordering helpers
    features/         # Domain entry contracts: hero, songs, merch, gallery, schedule, admin
    shared/           # Shared UI chrome, motion primitives, and client data helpers
    components/       # Domain views and interactive studios
    data/ & lib/      # Copy defaults, layout engines, and transport utilities
database/             # Reference PostgreSQL schema
```

> The retired Spring Boot fallback previously under `backend/` is archived at git tag `legacy-spring-backend`.

## Local Development

```bash
cd frontend
npm install
npm run dev
```

Production type-check and build:

```bash
cd frontend
npm run build
```

Runtime credentials and third-party tokens are configured exclusively in the deployment platform and are never stored in version control.
