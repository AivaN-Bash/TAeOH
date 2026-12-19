# TAeOH テオ

Official web platform for VTuber **TAeOH テオ** — covering music releases, upcoming events, live stream schedule, and merchandise.

Live site: https://frontend-cdov.vercel.app

## Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS
- **API:** Vercel Serverless Functions (`sin1`)
- **Database:** Neon PostgreSQL (`ap-southeast-1`)
- **Integrations:** YouTube Data API v3, Google Forms (merch checkout)

## How It Works

### 1. Public Read Flow

```mermaid
flowchart LR
    Client["Browser (SPA)"] -->|HTTPS| CDN["Vercel Edge"]
    CDN -->|Bootstrap Request| API["Serverless API (sin1)"]
    API -->|SQL over HTTPS| DB[("Neon Postgres")]
    CDN -->|HTML + Versioned Assets| Client
```

1. The browser loads the SPA shell from Vercel Edge. HTML routes are served with `no-cache, no-store` so visitors always pick up the latest asset manifest after a deploy, while versioned JS and CSS bundles are cached long-term.
2. On startup, the client renders immediately from its last saved local snapshot (or bundled defaults on a first visit) and fetches a single consolidated bootstrap payload in the background.
3. The serverless layer reads catalog records, schedule entries, countdown events, and editable site copy from Neon in one round trip and caches the response at the edge with stale-while-revalidate so repeat visits stay fast even when the database scales to zero.
4. Once fresh data arrives, the client reconciles state in place and refreshes the local snapshot.

### 2. Admin Write Flow

1. Day-to-day updates happen directly in a gated admin workspace on the live site instead of editing code or triggering a redeploy.
2. Signing in verifies credentials and issues a short-lived signed bearer token; write endpoints enforce token validation, input sanitization, and basic rate limiting.
3. Changes to tracks, merch items, schedule dates, events, stage layout, and copy write directly to Neon. Adding a song via a YouTube link pulls track metadata from YouTube automatically.
4. Updates apply optimistically in the UI and roll back if a request fails. A client-side write timestamp prevents slightly older edge-cached reads from overwriting fresh edits immediately after saving.

### 3. Maintenance & Deploy Resilience

- Expired countdown events stop rendering at zero and are cleaned up on the server side once past due.
- Removing a custom merch category automatically reassigns affected items so nothing becomes orphaned.
- If a visitor leaves a tab open across a new deploy, a lightweight boot and chunk watchdog catches missing hashed assets and performs a single guarded reload into the new build.

## Repository Layout

- `frontend/` — Main production codebase (React SPA, Vercel serverless handlers, and deployment config). Deployed with this folder as the Vercel root directory.
- `database/` — Reference PostgreSQL schema.
- `backend/` — Legacy Spring Boot backend retained as a reference; production traffic runs on the serverless layer inside `frontend/`.

## Local Development

```bash
cd frontend
npm install
npm run dev
```

Type-check and build for production:

```bash
cd frontend
npm run build
```

Database credentials, API keys, and auth secrets are managed through Vercel environment variables and are never committed to the repository.
