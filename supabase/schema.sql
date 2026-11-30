-- TAeOH VTuber Music & Merch Database Schema for Supabase (PostgreSQL)
-- Follows Supabase Postgres Best Practices:
--   - bigint generated always as identity primary keys
--   - text & timestamptz column types
--   - GIN & B-Tree indexes for fast search & category filtering
--   - Row Level Security (RLS) enabled with explicit public read policies

create extension if not exists pg_trgm;

-- 1. Songs table
create table if not exists public.songs (
  id bigint generated always as identity primary key,
  title text not null,
  artist text not null,
  duration text not null,
  youtube_id text not null,
  cover_url text not null,
  categories text[] not null default array['cover'],
  release_year integer default 2024,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_songs_title_trgm on public.songs using gin (title gin_trgm_ops);
create index if not exists idx_songs_artist_trgm on public.songs using gin (artist gin_trgm_ops);
create index if not exists idx_songs_categories_gin on public.songs using gin (categories);
create index if not exists idx_songs_created_at_desc on public.songs (created_at desc);

-- 2. Merchandise table (with Google Form order URL per item)
create table if not exists public.merch_items (
  id bigint generated always as identity primary key,
  name text not null,
  edition_label text not null,
  description text not null,
  price text not null,
  status text not null default 'PRE_ORDER'
    check (status in ('AVAILABLE', 'PRE_ORDER', 'LIMITED', 'COMING_SOON')),
  image_url text not null,
  google_form_url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_merch_created_at_desc on public.merch_items (created_at desc);

-- 3. Admin Users table (used by Spring Boot JWT Auth)
create table if not exists public.admin_users (
  id bigint generated always as identity primary key,
  username text not null unique,
  password_hash text not null,
  role text not null default 'ROLE_ADMIN',
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.songs enable row level security;
alter table public.merch_items enable row level security;
alter table public.admin_users enable row level security;

-- Public read-only access for songs and merch (writes go through Spring Boot JWT API using service/db connection)
drop policy if exists "Public can read songs" on public.songs;
create policy "Public can read songs"
  on public.songs for select
  to anon, authenticated
  using (true);

drop policy if exists "Public can read merch" on public.merch_items;
create policy "Public can read merch"
  on public.merch_items for select
  to anon, authenticated
  using (true);

-- Seed Initial TAeOH Songs
insert into public.songs (title, artist, duration, youtube_id, cover_url, categories, release_year, featured)
values
  ('〖歌ってみた〗千本桜 (Senbonzakura)', 'Hermes', '4:02', 'A85lgJWrrs0', '/images/Song_1.jpg', array['cover'], 2024, true),
  ('〖歌ってみた〗Ruby Love', 'Marsces', '3:08', 'LPuv0kuqunQ', '/images/Song_2.jpg', array['cover'], 2024, true),
  ('〖歌ってみた〗Apple (Thai Ver.)', 'TAeOH', '3:31', 'UqPC4L_EG2M', '/images/Song_3.jpg', array['cover', 'taeoh'], 2024, true),
  ('〖歌ってみた〗会いたくて会いたくて', 'TAeOH', '4:42', 'nQz0jPPVwTU', '/images/Song_4.jpg', array['cover', 'taeoh'], 2023, false),
  ('〖歌ってみた〗Love Forever', 'TAeOH ft. Ushivaca', '5:51', 'YGCjMSt872w', '/images/Song_5.jpg', array['cover', 'collab', 'taeoh'], 2023, true),
  ('〖歌ってみた〗夜に溺れる (Yoru ni Oboreru)', 'TAeOH', '3:52', '1AtgpVk6YV4', '/images/Song_6.jpg', array['cover', 'taeoh'], 2024, false)
on conflict do nothing;

-- Seed Initial TAeOH Merchandise
insert into public.merch_items (name, edition_label, description, price, status, image_url, google_form_url)
values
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
on conflict do nothing;
