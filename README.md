# TAeOH テオ — VTuber Music & Merch Platform

Full-stack recreation of TAeOH's VTuber website with an Apple-Purple editorial aesthetic:

- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite + Tailwind CSS v4 + `motion/react` + Radix UI `NavigationMenu`
- **Backend (`backend/`)**: Java 21 + Spring Boot 3.3 REST API with Spring Security, BCrypt, and **JWT** admin authentication
- **Database (`database/neon-schema.sql`)**: **Neon PostgreSQL** (free tier, up to 10 projects) — Supabase schema also kept in `supabase/schema.sql`
- **Hosting (`render.yaml` & `backend/Dockerfile`)**: 1-click **Render** Blueprint (Spring Boot Web Service + React Static Site)

---

## Step 1: Set Up Neon Database (3 Minutes)

1. Sign up free at [console.neon.tech](https://console.neon.tech) (GitHub login works in 1 click).
2. Click **Create Project** → Name it `taeoh-vtuber` → Region **AWS Asia Pacific (Singapore)** → **Create**.
3. In the left sidebar, open **SQL Editor**, paste the entire contents of `database/neon-schema.sql`, and click **Run**.
4. Click **Connect** (top right of your Neon dashboard) → pick **Java (JDBC)** and copy:
   - **JDBC URL**: `jdbc:postgresql://<your-neon-host>.neon.tech/neondb?sslmode=require`
   - **Username**: `neondb_owner`
   - **Password**: *(shown in the connection string)*

---

## Step 2: Deploy to Render (2 Minutes)

1. Push this repo to GitHub (`git push origin main`).
2. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint**.
3. Connect `AivaN-Bash/TAeOH` — Render automatically reads `render.yaml` and creates:
   - `taeoh-spring-api` (Java Spring Boot Docker Web Service)
   - `taeoh-vtuber-web` (React Static Site)
4. Enter these environment variables when Render prompts you:
   - `DB_URL` → your Neon JDBC URL
   - `DB_USERNAME` → `neondb_owner`
   - `DB_PASSWORD` → your Neon password
   - `ADMIN_PASSWORD` → your chosen password for the JWT Admin Studio
   - `CORS_ALLOWED_ORIGINS` → `https://taeoh-vtuber-web.onrender.com,http://localhost:5173`
   - `VITE_MERCH_GOOGLE_FORM_URL` → your real Google Form link

---

## Step 3: Run Locally

```bash
# Frontend (works immediately with local fallback catalog)
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` (Admin demo login when backend is offline: `admin` / `taeoh2026`).

To run the Java Spring Boot backend locally against Neon, fill in `backend/.env` and run:

```bash
cd backend
mvn spring-boot:run
```
