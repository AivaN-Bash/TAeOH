-- TAeOH VTuber Music & Merch Database Schema for Neon PostgreSQL
-- How to run:
--   1. Go to https://console.neon.tech -> Create Project ("taeoh-vtuber")
--   2. Open "SQL Editor" in the left sidebar
--   3. Paste this entire file and click "Run"

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Songs table
CREATE TABLE IF NOT EXISTS public.songs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  duration TEXT NOT NULL,
  youtube_id TEXT NOT NULL,
  cover_url TEXT NOT NULL,
  categories TEXT[] NOT NULL DEFAULT ARRAY['cover'],
  release_year INTEGER DEFAULT 2024,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_songs_title_trgm ON public.songs USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_songs_artist_trgm ON public.songs USING GIN (artist gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_songs_categories_gin ON public.songs USING GIN (categories);
CREATE INDEX IF NOT EXISTS idx_songs_created_at_desc ON public.songs (created_at DESC);

-- 2. Merchandise table (with Google Form order URL per item)
CREATE TABLE IF NOT EXISTS public.merch_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  edition_label TEXT NOT NULL,
  description TEXT NOT NULL,
  price TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PRE_ORDER'
    CHECK (status IN ('AVAILABLE', 'PRE_ORDER', 'LIMITED', 'COMING_SOON', 'SOLD_OUT')),
  image_url TEXT NOT NULL,
  google_form_url TEXT NOT NULL,
  featured BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_merch_created_at_desc ON public.merch_items (created_at DESC);

-- 3. Admin Users table (used by Spring Boot JWT Auth)
CREATE TABLE IF NOT EXISTS public.admin_users (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'ROLE_ADMIN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed Initial TAeOH Songs
INSERT INTO public.songs (title, artist, duration, youtube_id, cover_url, categories, release_year, featured)
VALUES
  ('〖歌ってみた〗千本桜 (Senbonzakura)', 'Hermes', '4:02', 'A85lgJWrrs0', '/images/Song_1.jpg', ARRAY['cover'], 2024, TRUE),
  ('〖歌ってみた〗Ruby Love', 'Marsces', '3:08', 'LPuv0kuqunQ', '/images/Song_2.jpg', ARRAY['cover'], 2024, TRUE),
  ('〖歌ってみた〗Apple (Thai Ver.)', 'TAeOH', '3:31', 'UqPC4L_EG2M', '/images/Song_3.jpg', ARRAY['cover', 'taeoh'], 2024, TRUE),
  ('〖歌ってみた〗会いたくて会いたくて', 'TAeOH', '4:42', 'nQz0jPPVwTU', '/images/Song_4.jpg', ARRAY['cover', 'taeoh'], 2023, FALSE),
  ('〖歌ってみた〗Love Forever', 'TAeOH ft. Ushivaca', '5:51', 'YGCjMSt872w', '/images/Song_5.jpg', ARRAY['cover', 'collab', 'taeoh'], 2023, TRUE),
  ('〖歌ってみた〗夜に溺れる (Yoru ni Oboreru)', 'TAeOH', '3:52', '1AtgpVk6YV4', '/images/Song_6.jpg', ARRAY['cover', 'taeoh'], 2024, FALSE)
ON CONFLICT DO NOTHING;

-- Seed Initial TAeOH Merchandise
INSERT INTO public.merch_items (name, edition_label, description, price, status, image_url, google_form_url)
VALUES
  (
    'TAeOH Badge Collection',
    'DROP 01 / ENAMEL SERIES',
    'Limited edition metallic enamel badges featuring exclusive TAeOH starlight portraits and monochrome signature backing cards.',
    '฿290 THB',
    'PRE_ORDER',
    '/images/Merch_1.jpg',
    'https://docs.google.com/forms/d/e/1FAIpQLSeTAeOHMerchOrderFormExample/viewform?usp=pp_url&entry.1000001=TAeOH+Badge+Collection'
  ),
  (
    'TAeOH Collector Card Set',
    'DROP 02 / HOLOGRAPHIC EDITION',
    'Collectible trading cards with lilac foil stamping, custom studio artwork, and numbered rare holographic inserts.',
    '฿350 THB',
    'LIMITED',
    '/images/Merch_2.jpg',
    'https://docs.google.com/forms/d/e/1FAIpQLSeTAeOHMerchOrderFormExample/viewform?usp=pp_url&entry.1000001=TAeOH+Collector+Card+Set'
  )
ON CONFLICT DO NOTHING;
