<div align="center">

# TAeOH テオ — VTuber Music & Merch Platform

**Editorial VTuber portfolio, searchable discography, Google Form merch storefront, and JWT-protected Admin Studio with inline photo crop & rotate.**

[![React 19](https://img.shields.io/badge/React-19-1d1d1f?style=for-the-badge&logo=react&logoColor=bf5af2)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-1d1d1f?style=for-the-badge&logo=typescript&logoColor=bf5af2)](https://www.typescriptlang.org/)
[![Spring Boot 3.3](https://img.shields.io/badge/Spring_Boot-3.3-1d1d1f?style=for-the-badge&logo=springboot&logoColor=bf5af2)](https://spring.io/projects/spring-boot)
[![Java 21](https://img.shields.io/badge/Java-21-1d1d1f?style=for-the-badge&logo=openjdk&logoColor=bf5af2)](https://openjdk.org/)
[![Neon PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-1d1d1f?style=for-the-badge&logo=postgresql&logoColor=bf5af2)](https://neon.tech/)
[![Vercel](https://img.shields.io/badge/Frontend-Vercel-1d1d1f?style=for-the-badge&logo=vercel&logoColor=ffffff)](https://vercel.com/)
[![Render](https://img.shields.io/badge/API-Render-1d1d1f?style=for-the-badge&logo=render&logoColor=ffffff)](https://render.com/)

</div>

---

## Overview

Built for **TAeOH テオ**, this full-stack web application pairs an **Apple-Purple editorial design system** (`#AF52DE`, `#BF5AF2`, `#1D1D1F`, `#F5F5F7`) with expressive display typography, crisp hard-offset accents, and a production-ready **Spring Boot + PostgreSQL** backend.

### Key Features

- **Editorial Hero Canvas (`/`)** — Opening ink splash, custom purple ink cursor, pointer parallax, SVG duotone spotlight over TAeOH's cut-out portrait, interactive **Polaroid instant-photo deck**, and a self-writing fan letter.
- **Dedicated Multi-Page SPA (`/`, `/songs`, `/merch`)** — Symmetrical `1fr auto 1fr` desktop header (with frosted-glass mobile slide-down sheet), unified navigation, crash recovery `<ErrorBoundary>`, and 404/WIP fallback views.
- **Searchable Discography (`/songs`)** — Real-time keyword search across titles, artists, and tags with high-contrast category filters (`All`, `TAeOH`, `Covers`, `Collaborations`), live track counter pill, lazy-loaded `16:10` covers, and direct YouTube playback.
- **Merchandise Storefront (`/merch`)** — Editorial drop cards with one-click **Google Form** checkout URLs editable per item from the Admin Studio, plus a Drop Alerts sign-up card.
- **TAeOH Studio (JWT Admin)** — Stateless HS256 JWT authentication (`POST /api/auth/login`) backed by BCrypt password hashing for adding, editing, deleting, and toggling `On Home` visibility for songs and merch without redeploying — complete with an inline **`16:10` Photo Crop (drag-to-pan + zoom) & 90° Rotate** editor.

---

## System Architecture

```mermaid
flowchart LR
    User["Visitor / Admin Browser"] -->|"HTTPS"| Vercel["Vercel Static Site\nReact 19 + Vite + Tailwind v4"]
    Vercel -->|"REST JSON + Bearer JWT"| Render["Render Docker Web Service\nJava 21 + Spring Boot 3.3"]
    Render -->|"JDBC SSL"| Neon[("Neon PostgreSQL\nsongs · merch_items · admin_users")]
    User -->|"Play Track"| YouTube["YouTube"]
    User -->|"Buy Merch"| GForm["Google Forms"]
```

---

## Repository Structure

```text
.
├── frontend/                           # React 19 + TypeScript + Vite + Tailwind CSS v4
│   ├── public/
│   │   ├── favicon.svg                 # Polaroid camera brand mark
│   │   └── images/                     # VTuber portrait, cover art, and merch assets
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   │   └── starlight-button.tsx # Prism-glow CTA button
│   │   │   ├── TaeohHero.tsx           # Interactive Apple-Purple editorial hero & Polaroid deck
│   │   │   ├── PageNavbar.tsx          # Symmetrical desktop header & mobile slide-down sheet
│   │   │   ├── TaeohLogo.tsx           # Minimalist Polaroid camera logo mark
│   │   │   ├── SongsSection.tsx        # Editorial discography grid + search/filter
│   │   │   ├── MerchSection.tsx        # Merch drops with Google Form checkout & Drop Alerts
│   │   │   ├── AdminModal.tsx          # JWT Admin Studio (Add / Edit / Delete / On Home)
│   │   │   ├── PhotoUploader.tsx       # Drag/drop upload + 16:10 Crop, Zoom & 90° Rotate
│   │   │   ├── BrandStrip.tsx          # Symmetrical 5-column social footer with prism glow edge
│   │   │   ├── BackToTop.tsx           # Minimal frosted-glass scroll-to-top button
│   │   │   └── ErrorBoundary.tsx       # Crash recovery boundary & 404/WIP status screen
│   │   ├── data/seed.ts                # Graceful offline fallback catalog
│   │   └── lib/api.ts                  # Typed REST & JWT API client
│   ├── vercel.json                     # Vercel SPA rewrite configuration
│   └── .env.example                    # Frontend environment template
├── backend/                            # Java 21 + Spring Boot 3.3 REST API
│   ├── src/main/java/com/taeoh/api/
│   │   ├── config/
│   │   │   ├── DataSeeder.java         # Startup admin seeder (BCrypt) & schema safeguard
│   │   │   └── GlobalExceptionHandler.java # Clean JSON 400/4xx/5xx error responses
│   │   ├── controller/                 # Auth, Song, Merch, Health endpoints
│   │   ├── dto/                        # Bean-validated request/response records
│   │   ├── entity/                     # JPA entities (Song, MerchItem, AdminUser)
│   │   ├── repository/                 # Spring Data JPA repositories (ordered ascending)
│   │   └── security/                   # JwtService, JwtAuthFilter, SecurityConfig
│   ├── Dockerfile                      # Multi-stage Maven + Temurin 21 image
│   └── .env.example                    # Backend environment template
├── database/
│   └── neon-schema.sql                 # Neon PostgreSQL DDL, trigram indexes & seed data
└── render.yaml                         # Render Infrastructure-as-Code Blueprint
```

---

## REST API Reference

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check for Render |
| `POST` | `/api/auth/login` | Public | Authenticates admin credentials and returns a signed JWT |
| `GET` | `/api/songs?q=&category=` | Public | Lists songs (ordered by ID) with optional keyword search & category filter |
| `POST` | `/api/admin/songs` | `Bearer <JWT>` | Creates a new song record |
| `PUT` | `/api/admin/songs/{id}` | `Bearer <JWT>` | Updates an existing song record |
| `PATCH` | `/api/admin/songs/{id}/featured` | `Bearer <JWT>` | Toggles whether a song appears on the Home page |
| `PATCH` | `/api/admin/songs/{id}/order` | `Bearer <JWT>` | Updates a song's numeric display order (`1` = first) |
| `DELETE` | `/api/admin/songs/{id}` | `Bearer <JWT>` | Deletes a song record |
| `GET` | `/api/merch` | Public | Lists merchandise items (ordered by display order) with Google Form URLs |
| `POST` | `/api/admin/merch` | `Bearer <JWT>` | Creates a new merchandise item |
| `PUT` | `/api/admin/merch/{id}` | `Bearer <JWT>` | Updates an existing merchandise item |
| `PATCH` | `/api/admin/merch/{id}/featured` | `Bearer <JWT>` | Toggles whether a merch item appears on the Home page |
| `PATCH` | `/api/admin/merch/{id}/order` | `Bearer <JWT>` | Updates a merch item's numeric display order (`1` = first) |
| `DELETE` | `/api/admin/merch/{id}` | `Bearer <JWT>` | Deletes a merchandise item |

---

## Security & Validation Practices

- **Zero Secrets in Git**: `.env`, `.env.local`, `frontend/.env`, and `backend/.env` are strictly ignored in `.gitignore`. Only sanitized `.env.example` templates are committed.
- **Stateless JWT Auth**: Admin mutations under `/api/admin/**` require a valid `Authorization: Bearer <token>` signed with an environment-injected `JWT_SECRET`.
- **Password Hashing**: Admin passwords are stored exclusively as **BCrypt** hashes in PostgreSQL (`admin_users.password_hash`).
- **Strict Input Validation**: DTO records enforce `@NotBlank`, `@Size`, and `@Pattern` constraints on `youtubeId`, merch `status`, and `https://` `googleFormUrl` to prevent malformed payloads and unsafe URL injection, with structured JSON error responses via `GlobalExceptionHandler`.
- **Transport & CORS**: Neon PostgreSQL enforces `sslmode=require`, and Spring Security restricts cross-origin requests to configured origins (`CORS_ALLOWED_ORIGINS` + Vercel preview patterns).

---

## Environment Variables

### Backend (`Render` / `backend/.env`)

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DB_URL` | Yes | PostgreSQL JDBC URL (`jdbc:postgresql://<host>/<db>?sslmode=require`) |
| `DB_USERNAME` | Yes | Database role username |
| `DB_PASSWORD` | Yes | Database role password *(Secret)* |
| `JWT_SECRET` | Yes | 256-bit+ signing key *(auto-generated on Render)* |
| `ADMIN_USERNAME` | Yes | Initial admin username (default: `admin`) |
| `ADMIN_PASSWORD` | Yes | Initial admin password *(Secret)* |
| `CORS_ALLOWED_ORIGINS` | Yes | Comma-separated allowed frontend origins |

### Frontend (`Vercel` / `frontend/.env`)

| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_API_BASE_URL` | Yes | Live Spring Boot API base URL (no trailing slash) |
| `VITE_MERCH_GOOGLE_FORM_URL` | Optional | Default Google Form pre-order URL |

---

## Local Development

### 1. Database
Run [`database/neon-schema.sql`](./database/neon-schema.sql) in your Neon SQL Editor (or local PostgreSQL).

### 2. Backend (Java 21 + Maven)
```bash
cd backend
cp .env.example .env   # Fill in your database & admin credentials
mvn spring-boot:run
```

### 3. Frontend (Node 20+)
```bash
cd frontend
cp .env.example .env   # Set VITE_API_BASE_URL=http://localhost:8080
npm install
npm run dev
```

---

## Deployment

1. **Database (Neon)**: Create a project on [Neon](https://console.neon.tech) and execute `database/neon-schema.sql`.
2. **Backend API (Render)**: Create a **Blueprint** pointing to this repository (`render.yaml`) and enter `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, and `ADMIN_PASSWORD`.
3. **Frontend (Vercel)**: Import this repository with **Root Directory** set to `frontend`, add `VITE_API_BASE_URL` pointing to your Render service URL, and deploy.
