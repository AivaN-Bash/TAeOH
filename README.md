# TAeOH テオ — VTuber Music, Schedule & Merch Platform

Full-stack web application for **TAeOH テオ**: editorial portfolio, hanging lanyard event countdowns, searchable discography, interactive stream calendar, Google Form merch storefront, and a JWT-protected Admin Studio.

- **Live Website:** https://frontend-cdov.vercel.app
- **Live API Health:** https://taeoh-spring-api.onrender.com/api/health

---

## Architecture & Why

```mermaid
flowchart LR
    Browser["Visitor / Admin"] -->|HTTPS| Vercel["Vercel · React 19 + Vite"]
    Vercel -->|REST JSON + Bearer JWT| Render["Render Docker · Spring Boot 3.3 (Java 21)"]
    Render -->|JDBC SSL + HikariCP| Neon[("Neon PostgreSQL")]
```

| Decision | Why |
| :--- | :--- |
| **React 19 + Vite + Code Splitting** | Keeps initial payload small (`~110 kB` gzip). `AdminModal`, `PhotoUploader`, and `LiveScheduleSection` are lazy-loaded via `React.lazy`, so visitors pay **0 bytes** for admin or cropper code. |
| **Isolated Countdown Ticks** | `EventCountdown` owns its own 1s timer inside `React.memo`, preventing full-section re-renders and auto-pruning expired events cleanly. |
| **Spring Boot 3.3 + Stateless JWT** | Zero server-side session state; `/api/admin/**` enforces HS256 Bearer tokens, BCrypt password hashing, Bean Validation (`@Pattern`/`@Min`), and structured JSON errors via `GlobalExceptionHandler`. |
| **Neon PostgreSQL + `site_settings` KV** | Structured tables for `songs`, `merch_items`, and `admin_users` (indexed on `(display_order, id)`), plus a flexible `site_settings` key-value store for live hero text, calendar streams, and upcoming events without schema churn. |
| **Client-Side Crop/Rotate + Gzip** | `PhotoUploader` normalizes uploads to crisp `16:10` / `16:9` JPEGs in-browser before saving; Spring HTTP gzip compression shrinks JSON payloads over the wire. |
| **Google Forms Checkout** | Zero PCI/payment-handling surface while letting admins swap order links per item in real time. |

---

## Project Structure

```text
.
├── frontend/                           # React 19 + TypeScript + Tailwind CSS v4
│   ├── public/                         # Favicon & static artwork
│   ├── src/
│   │   ├── components/
│   │   │   ├── TaeohHero.tsx           # Editorial hero, Polaroid deck & self-writing letter
│   │   │   ├── UpcomingEventsSection.tsx # Hanging lanyard rail, live countdowns & inline editor
│   │   │   ├── SongsSection.tsx        # Searchable discography + Apple-spring filter chips
│   │   │   ├── MerchSection.tsx        # Merch cards + Google Form checkout
│   │   │   ├── LiveScheduleSection.tsx # Interactive DayPicker calendar + inline admin editor
│   │   │   ├── AdminModal.tsx          # JWT Studio (Add/Edit/Delete, # swap order, Site Text CMS)
│   │   │   ├── PhotoUploader.tsx       # Drag/drop + Crop, Zoom & 90° Rotate canvas exporter
│   │   │   ├── PageNavbar.tsx          # Symmetrical desktop header & mobile slide-down sheet
│   │   │   ├── BrandStrip.tsx          # 5-column social footer with flowing prism glow
│   │   │   └── ui/                     # Calendar & StarlightButton primitives
│   │   ├── data/                       # Offline seed fallback & SiteCopy defaults
│   │   └── lib/api.ts                  # Typed REST + JWT client
│   └── vite.config.ts                  # Manual vendor chunks (react, motion, calendar)
├── backend/                            # Java 21 + Spring Boot 3.3 REST API
│   ├── src/main/java/com/taeoh/api/
│   │   ├── config/                     # DataSeeder (idempotent schema/indexes) & GlobalExceptionHandler
│   │   ├── controller/                 # Auth, Song, Merch, SiteCopy, Health endpoints
│   │   ├── dto/                        # Bean-validated request/response records
│   │   ├── entity/                     # JPA entities (Song, MerchItem, SiteSetting, AdminUser)
│   │   ├── repository/                 # Spring Data JPA repositories
│   │   └── security/                   # JwtService, JwtAuthFilter, SecurityConfig
│   └── Dockerfile                      # Multi-stage Maven + Temurin 21 build
├── database/neon-schema.sql            # PostgreSQL DDL & initial seed
└── render.yaml                         # Render Blueprint IaC
```

---

## API Overview

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/health` | Public | Service health check |
| `POST` | `/api/auth/login` | Public | Returns signed HS256 JWT |
| `GET` | `/api/songs`, `/api/merch`, `/api/site-copy` | Public | Catalog (ordered by `display_order`) & live site copy |
| `POST / PUT / DELETE` | `/api/admin/songs`, `/api/admin/merch` | JWT | Full CRUD for songs & merch |
| `PATCH` | `/api/admin/{songs\|merch}/{id}/featured` | JWT | Toggle Home visibility & auto-pack order |
| `PATCH` | `/api/admin/{songs\|merch}/{id}/order` | JWT | Atomic position swap (`#2` ↔ `#5`) |
| `PUT` | `/api/admin/site-copy` | JWT | Update hero text, schedule events, or upcoming events |

---

## Local Development

```bash
# 1. Database — run database/neon-schema.sql on Neon or local PostgreSQL

# 2. Backend (Java 21 + Maven)
cd backend && cp .env.example .env && mvn spring-boot:run

# 3. Frontend (Node 20+)
cd frontend && cp .env.example .env && npm install && npm run dev
```

> **Security:** `.env` files are git-ignored; never commit database credentials, `JWT_SECRET`, or `ADMIN_PASSWORD`. Set them in Render and Vercel environment variables.
