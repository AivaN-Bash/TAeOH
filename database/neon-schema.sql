-- TAeOH テオ — Production PostgreSQL Schema for Neon (ap-southeast-1 Singapore)
-- Used by Vercel Serverless API (sin1).
-- Note: The API also runs idempotent ensureSchema() automatically on startup/writes.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Songs table
CREATE TABLE IF NOT EXISTS public.songs (
  id BIGSERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  artist VARCHAR(255) NOT NULL,
  duration VARCHAR(40) NOT NULL,
  youtube_id VARCHAR(64) NOT NULL,
  cover_url TEXT NOT NULL,
  categories TEXT[] NOT NULL DEFAULT ARRAY['cover'],
  release_year INTEGER DEFAULT 2026,
  release_date VARCHAR(20),
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_songs_display_order ON public.songs (display_order, id);
CREATE INDEX IF NOT EXISTS idx_songs_release_date ON public.songs (release_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_songs_categories_gin ON public.songs USING GIN (categories);

-- 2. Merchandise table (1-3 statuses & 1-3 custom merch types + Google Form URL)
CREATE TABLE IF NOT EXISTS public.merch_items (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  edition_label VARCHAR(120) NOT NULL DEFAULT 'LIMITED EDITION',
  category VARCHAR(60) NOT NULL DEFAULT 'Collectibles',
  categories TEXT[],
  description TEXT NOT NULL,
  price VARCHAR(80) NOT NULL,
  status VARCHAR(40) NOT NULL DEFAULT 'PRE_ORDER'
    CHECK (status IN ('AVAILABLE', 'PRE_ORDER', 'LIMITED', 'COMING_SOON', 'SOLD_OUT')),
  statuses TEXT[],
  image_url TEXT NOT NULL,
  google_form_url VARCHAR(1000) NOT NULL,
  featured BOOLEAN NOT NULL DEFAULT TRUE,
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_merch_display_order ON public.merch_items (display_order, id);

-- 3. Upcoming Events table (hanging lanyard passes — auto-purged when expired)
CREATE TABLE IF NOT EXISTS public.upcoming_events (
  id BIGSERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  event_date VARCHAR(40) NOT NULL,
  subtitle VARCHAR(200) NOT NULL DEFAULT 'YouTube Live',
  image_url TEXT NOT NULL,
  cta_label VARCHAR(80) NOT NULL DEFAULT 'Set Reminder',
  cta_url VARCHAR(1000) NOT NULL DEFAULT 'https://www.youtube.com/c/TAeOH',
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_upcoming_events_date ON public.upcoming_events (event_date ASC, id ASC);

-- 4. Site Settings table (Hero gizmo layout, copy, schedule events JSON, custom merch types JSON)
CREATE TABLE IF NOT EXISTS public.site_settings (
  setting_key VARCHAR(120) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Admin Users table (BCrypt $2a$ password hashes, HS256 JWT auth)
CREATE TABLE IF NOT EXISTS public.admin_users (
  id BIGSERIAL PRIMARY KEY,
  username VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(60) NOT NULL DEFAULT 'ROLE_ADMIN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Fan Art Gallery table (Polaroid artworks with artist credit & description)
CREATE TABLE IF NOT EXISTS public.gallery_items (
  id BIGSERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  artist VARCHAR(160) NOT NULL,
  artist_url VARCHAR(1000) NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  image_fit VARCHAR(16) NOT NULL DEFAULT 'cover' CHECK (image_fit IN ('cover', 'contain')),
  focus_x SMALLINT NOT NULL DEFAULT 50 CHECK (focus_x BETWEEN 0 AND 100),
  focus_y SMALLINT NOT NULL DEFAULT 20 CHECK (focus_y BETWEEN 0 AND 100),
  image_scale SMALLINT NOT NULL DEFAULT 100 CHECK (image_scale BETWEEN 100 AND 160),
  card_size VARCHAR(16) NOT NULL DEFAULT 'auto' CHECK (card_size IN ('auto', 'wide', 'compact')),
  frame_tone VARCHAR(16) NOT NULL DEFAULT 'auto' CHECK (frame_tone IN ('auto', 'white', 'black')),
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gallery_items_order ON public.gallery_items (display_order ASC, id ASC);
