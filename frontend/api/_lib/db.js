import { neon } from '@neondatabase/serverless'
import { toMediaUrl } from './media.js'

let cachedSql = null
let cachedUrl = null
let schemaReadyPromise = null

/**
 * Resolves a standard postgres:// connection string from:
 * - DATABASE_URL / POSTGRES_URL / NEON_DATABASE_URL (Vercel + Neon standard)
 * - DB_URL + DB_USERNAME + DB_PASSWORD (Render JDBC format: jdbc:postgresql://host/db?sslmode=require)
 */
export function resolveDatabaseUrl() {
  const direct =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.NEON_DATABASE_URL ||
    ''

  if (direct.trim()) {
    return normalizePostgresUrl(direct.trim())
  }

  const rawJdbc = (process.env.DB_URL || '').trim()
  if (!rawJdbc) return ''

  const stripped = rawJdbc.replace(/^jdbc:/i, '')
  try {
    const parsed = new URL(stripped)
    if (!parsed.username && process.env.DB_USERNAME) {
      parsed.username = process.env.DB_USERNAME.trim()
    }
    if (!parsed.password && process.env.DB_PASSWORD) {
      parsed.password = process.env.DB_PASSWORD.trim()
    }
    if (!parsed.searchParams.has('sslmode') && !parsed.hostname.includes('localhost')) {
      parsed.searchParams.set('sslmode', 'require')
    }
    return parsed.toString()
  } catch {
    return normalizePostgresUrl(stripped)
  }
}

function normalizePostgresUrl(raw) {
  const clean = raw.trim().replace(/^jdbc:/i, '')
  try {
    const protoMatch = /^(postgres(?:ql)?):\/\//i.exec(clean)
    if (!protoMatch) return clean
    const httpEquivalent = 'http://' + clean.slice(protoMatch[0].length)
    const u = new URL(httpEquivalent)

    // Support JDBC-style query credentials (?user=...&password=...&channelBinding=require)
    const qUser = u.searchParams.get('user') || u.searchParams.get('username')
    const qPass = u.searchParams.get('password')
    if (!u.username && qUser) u.username = qUser
    if (!u.password && qPass) u.password = qPass
    if (!u.username && process.env.DB_USERNAME) u.username = process.env.DB_USERNAME.trim()
    if (!u.password && process.env.DB_PASSWORD) u.password = process.env.DB_PASSWORD.trim()

    u.searchParams.delete('user')
    u.searchParams.delete('username')
    u.searchParams.delete('password')
    u.searchParams.delete('channelBinding')
    u.searchParams.delete('channel_binding')

    if (!u.searchParams.has('sslmode') && !u.hostname.includes('localhost')) {
      u.searchParams.set('sslmode', 'require')
    }
    return 'postgresql://' + u.href.slice('http://'.length)
  } catch {
    return clean
  }
}

export function hasDatabaseConfig() {
  return Boolean(resolveDatabaseUrl())
}

export function getSql() {
  const url = resolveDatabaseUrl()
  if (!url) return null
  if (cachedSql && cachedUrl === url) return cachedSql
  cachedUrl = url
  cachedSql = neon(url)
  return cachedSql
}

/**
 * Retries a read/idempotent Neon query once on transient cold-wake or network blips.
 * Never retries schema/constraint SQL errors (42xxx, 23xxx, 22xxx).
 */
export async function withDbRetry(fn, retries = 1) {
  let lastErr
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      const code = String(err?.code || '')
      if (/^(?:42|23|22)/.test(code) || attempt >= retries) {
        throw err
      }
      await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)))
    }
  }
  throw lastErr
}

/**
 * Runs a DB query with transient retry and automatic one-time schema migration if a table/column
 * is missing on a freshly provisioned database (42P01 / 42703).
 */
export async function withSchemaRecovery(sql, fn) {
  try {
    return await withDbRetry(fn)
  } catch (err) {
    const code = String(err?.code || '')
    if (code === '42P01' || code === '42703') {
      await ensureSchema(sql)
      return await fn()
    }
    throw err
  }
}

/**
 * Idempotent one-time schema check per warm serverless container.
 * Fast-paths in 1 lightweight query (~30ms) when schema is already migrated,
 * and never drops or overwrites existing rows.
 */
export async function ensureSchema(sql) {
  if (!sql) return
  if (schemaReadyPromise) return schemaReadyPromise

  schemaReadyPromise = (async () => {
    try {
      const check = await sql`
        SELECT
          to_regclass('public.upcoming_events') IS NOT NULL AS has_upcoming,
          to_regclass('public.gallery_items') IS NOT NULL AS has_gallery,
          to_regclass('public.site_settings') IS NOT NULL AS has_settings,
          to_regclass('public.auth_rate_limits') IS NOT NULL AS has_rate_limits,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'merch_items' AND column_name = 'statuses'
          ) AS has_merch_statuses,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'merch_items' AND column_name = 'categories'
          ) AS has_merch_categories,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'merch_items' AND column_name = 'is_draft'
          ) AS has_merch_is_draft,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'songs' AND column_name = 'release_date'
          ) AS has_song_release_date,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'gallery_items' AND column_name = 'image_fit'
          ) AS has_gallery_framing,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'gallery_items' AND column_name = 'card_size'
          ) AS has_gallery_card_size,
          EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'gallery_items' AND column_name = 'frame_tone'
          ) AS has_gallery_frame_tone,
          EXISTS (
            SELECT 1 FROM pg_indexes
            WHERE schemaname = 'public' AND indexname = 'idx_songs_featured_order'
          ) AS has_featured_indexes,
          NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conname = 'merch_items_status_check'
              AND conrelid = to_regclass('public.merch_items')
              AND pg_get_constraintdef(oid) NOT LIKE '%SOLD_OUT%'
          ) AS has_sold_out_check
      `
      const row = check[0]
      if (
        row?.has_upcoming &&
        row?.has_gallery &&
        row?.has_settings &&
        row?.has_rate_limits &&
        row?.has_merch_statuses &&
        row?.has_merch_categories &&
        row?.has_merch_is_draft &&
        row?.has_song_release_date &&
        row?.has_gallery_framing &&
        row?.has_gallery_card_size &&
        row?.has_gallery_frame_tone &&
        row?.has_featured_indexes &&
        row?.has_sold_out_check
      ) {
        return
      }
      await sql`
        CREATE TABLE IF NOT EXISTS public.admin_users (
          id BIGSERIAL PRIMARY KEY,
          username VARCHAR(255) NOT NULL UNIQUE,
          password_hash VARCHAR(255) NOT NULL,
          role VARCHAR(60) NOT NULL DEFAULT 'ROLE_ADMIN',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      await sql`
        CREATE TABLE IF NOT EXISTS public.auth_rate_limits (
          ip_hash VARCHAR(64) PRIMARY KEY,
          fail_count INTEGER NOT NULL DEFAULT 0,
          window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      await sql`
        CREATE TABLE IF NOT EXISTS public.songs (
          id BIGSERIAL PRIMARY KEY,
          title VARCHAR(255) NOT NULL,
          artist VARCHAR(255) NOT NULL,
          duration VARCHAR(40) NOT NULL,
          youtube_id VARCHAR(64) NOT NULL,
          cover_url TEXT NOT NULL,
          categories TEXT[] NOT NULL DEFAULT '{}',
          release_year INTEGER DEFAULT 2026,
          release_date VARCHAR(20),
          featured BOOLEAN NOT NULL DEFAULT FALSE,
          display_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      await sql`ALTER TABLE IF EXISTS public.songs ADD COLUMN IF NOT EXISTS release_date VARCHAR(20)`
      await sql`ALTER TABLE IF EXISTS public.songs ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT FALSE`
      await sql`ALTER TABLE IF EXISTS public.songs ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0`

      await sql`
        CREATE TABLE IF NOT EXISTS public.merch_items (
          id BIGSERIAL PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          edition_label VARCHAR(120) NOT NULL DEFAULT 'LIMITED EDITION',
          category VARCHAR(60) NOT NULL DEFAULT 'Collectibles',
          description TEXT NOT NULL,
          price VARCHAR(80) NOT NULL,
          status VARCHAR(40) NOT NULL DEFAULT 'PRE_ORDER',
          image_url TEXT NOT NULL,
          google_form_url VARCHAR(1000) NOT NULL,
          featured BOOLEAN NOT NULL DEFAULT TRUE,
          is_draft BOOLEAN NOT NULL DEFAULT FALSE,
          display_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      await sql`ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS category VARCHAR(60) NOT NULL DEFAULT 'Collectibles'`
      await sql`ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS categories TEXT[]`
      await sql`ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS statuses TEXT[]`
      await sql`ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS featured BOOLEAN NOT NULL DEFAULT TRUE`
      await sql`ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT FALSE`
      await sql`ALTER TABLE IF EXISTS public.merch_items ADD COLUMN IF NOT EXISTS display_order INTEGER NOT NULL DEFAULT 0`
      await sql`ALTER TABLE IF EXISTS public.merch_items DROP CONSTRAINT IF EXISTS merch_items_status_check`
      await sql`
        ALTER TABLE IF EXISTS public.merch_items
        ADD CONSTRAINT merch_items_status_check
        CHECK (status IN ('AVAILABLE', 'PRE_ORDER', 'LIMITED', 'COMING_SOON', 'SOLD_OUT'))
      `

      await sql`
        CREATE TABLE IF NOT EXISTS public.site_settings (
          setting_key VARCHAR(120) PRIMARY KEY,
          setting_value TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      await sql`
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
        )
      `
      await sql`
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
        )
      `
      await sql`ALTER TABLE IF EXISTS public.gallery_items ADD COLUMN IF NOT EXISTS image_fit VARCHAR(16) NOT NULL DEFAULT 'cover'`
      await sql`ALTER TABLE IF EXISTS public.gallery_items ADD COLUMN IF NOT EXISTS focus_x SMALLINT NOT NULL DEFAULT 50`
      await sql`ALTER TABLE IF EXISTS public.gallery_items ADD COLUMN IF NOT EXISTS focus_y SMALLINT NOT NULL DEFAULT 20`
      await sql`ALTER TABLE IF EXISTS public.gallery_items ADD COLUMN IF NOT EXISTS image_scale SMALLINT NOT NULL DEFAULT 100`
      await sql`ALTER TABLE IF EXISTS public.gallery_items ADD COLUMN IF NOT EXISTS card_size VARCHAR(16) NOT NULL DEFAULT 'auto'`
      await sql`ALTER TABLE IF EXISTS public.gallery_items ADD COLUMN IF NOT EXISTS frame_tone VARCHAR(16) NOT NULL DEFAULT 'auto'`
      await sql`CREATE INDEX IF NOT EXISTS idx_songs_display_order ON public.songs (display_order, id)`
      await sql`CREATE INDEX IF NOT EXISTS idx_songs_featured_order ON public.songs (display_order ASC, id ASC) WHERE featured = TRUE`
      await sql`CREATE INDEX IF NOT EXISTS idx_songs_release_date ON public.songs (release_date DESC, id DESC)`
      await sql`CREATE INDEX IF NOT EXISTS idx_merch_display_order ON public.merch_items (display_order, id)`
      await sql`CREATE INDEX IF NOT EXISTS idx_merch_featured_order ON public.merch_items (display_order ASC, id ASC) WHERE featured = TRUE`
      await sql`CREATE INDEX IF NOT EXISTS idx_upcoming_events_date ON public.upcoming_events (event_date ASC, id ASC)`
      await sql`CREATE INDEX IF NOT EXISTS idx_gallery_items_order ON public.gallery_items (display_order ASC, id ASC)`

      // Ensure Hibernate-created columns also have SQL-level defaults
      await sql`ALTER TABLE public.songs ALTER COLUMN created_at SET DEFAULT NOW(), ALTER COLUMN updated_at SET DEFAULT NOW(), ALTER COLUMN display_order SET DEFAULT 0`
      await sql`ALTER TABLE public.merch_items ALTER COLUMN created_at SET DEFAULT NOW(), ALTER COLUMN updated_at SET DEFAULT NOW(), ALTER COLUMN display_order SET DEFAULT 0`
      await sql`ALTER TABLE public.upcoming_events ALTER COLUMN created_at SET DEFAULT NOW(), ALTER COLUMN updated_at SET DEFAULT NOW(), ALTER COLUMN display_order SET DEFAULT 0`
      await sql`ALTER TABLE public.gallery_items ALTER COLUMN created_at SET DEFAULT NOW(), ALTER COLUMN updated_at SET DEFAULT NOW(), ALTER COLUMN display_order SET DEFAULT 0`
      await sql`ALTER TABLE public.admin_users ALTER COLUMN created_at SET DEFAULT NOW()`
    } catch (err) {
      schemaReadyPromise = null
      throw err
    }
  })()

  return schemaReadyPromise
}

export function mapSong(row) {
  const id = Number(row.id)
  return {
    id,
    title: row.title,
    artist: row.artist,
    duration: row.duration,
    youtubeId: row.youtube_id,
    coverUrl: toMediaUrl('songs', id, row.cover_url),
    categories: Array.isArray(row.categories) ? row.categories : [],
    releaseYear: row.release_year !== null && row.release_year !== undefined ? Number(row.release_year) : null,
    releaseDate: row.release_date || null,
    featured: Boolean(row.featured),
    displayOrder: row.display_order !== null && row.display_order !== undefined ? Number(row.display_order) : 0,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  }
}

export function mapMerch(row) {
  const fallbackCat = row.category || 'Collectibles'
  const rawCats = Array.isArray(row.categories) ? row.categories.filter(Boolean) : []
  const categories = rawCats.length > 0 ? rawCats.slice(0, 3) : [fallbackCat]

  const fallbackStatus = row.status || 'PRE_ORDER'
  const rawStatuses = Array.isArray(row.statuses) ? row.statuses.filter(Boolean) : []
  const statuses = rawStatuses.length > 0 ? rawStatuses.slice(0, 3) : [fallbackStatus]

  const id = Number(row.id)
  return {
    id,
    name: row.name,
    editionLabel: row.edition_label,
    category: categories[0] || fallbackCat,
    categories,
    description: row.description,
    price: row.price,
    status: statuses[0] || fallbackStatus,
    statuses,
    imageUrl: toMediaUrl('merch', id, row.image_url),
    googleFormUrl: row.google_form_url,
    featured: Boolean(row.featured),
    isDraft: Boolean(row.is_draft),
    displayOrder: row.display_order !== null && row.display_order !== undefined ? Number(row.display_order) : 0,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  }
}

export function mapUpcomingEvent(row) {
  const id = String(row.id)
  return {
    id,
    title: row.title,
    eventDate: row.event_date,
    subtitle: row.subtitle || 'YouTube Live',
    imageUrl: toMediaUrl('upcoming', id, row.image_url),
    ctaLabel: row.cta_label || 'Set Reminder',
    ctaUrl: row.cta_url || 'https://www.youtube.com/c/TAeOH',
    displayOrder: row.display_order !== null && row.display_order !== undefined ? Number(row.display_order) : 0,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  }
}

export function mapGalleryItem(row) {
  const fit = row.image_fit === 'contain' ? 'contain' : 'cover'
  const cardSize =
    row.card_size === 'wide' || row.card_size === 'compact' ? row.card_size : 'auto'
  const frameTone =
    row.frame_tone === 'white' || row.frame_tone === 'black' ? row.frame_tone : 'auto'
  const rawX = Number(row.focus_x)
  const rawY = Number(row.focus_y)
  const rawScale = Number(row.image_scale)
  const id = String(row.id)
  return {
    id,
    title: row.title,
    artist: row.artist,
    artistUrl: row.artist_url || '',
    description: row.description || '',
    imageUrl: toMediaUrl('gallery', id, row.image_url),
    imageFit: fit,
    focusX: Number.isFinite(rawX) ? Math.max(0, Math.min(100, Math.round(rawX))) : 50,
    focusY: Number.isFinite(rawY) ? Math.max(0, Math.min(100, Math.round(rawY))) : 20,
    imageScale: Number.isFinite(rawScale) ? Math.max(100, Math.min(160, Math.round(rawScale))) : 100,
    cardSize,
    frameTone,
    displayOrder: row.display_order !== null && row.display_order !== undefined ? Number(row.display_order) : 0,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  }
}

export async function loadGalleryItems(sql) {
  const rows = await sql`SELECT * FROM public.gallery_items ORDER BY display_order ASC, id ASC`
  return rows.map(mapGalleryItem)
}

/**
 * Parses eventDate ("YYYY-MM-DDTHH:mm" in Asia/Bangkok +07:00 or ISO with offset) into UTC epoch ms.
 */
export function parseBangkokEventMs(raw) {
  if (!raw || typeof raw !== 'string') return NaN
  const s = raw.trim()
  if (!s) return NaN
  if (s.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(s)) {
    return Date.parse(s)
  }
  const normalized = s.replace(' ', 'T')
  const withSec = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized) ? `${normalized}:00` : normalized
  return Date.parse(`${withSec}+07:00`)
}

/**
 * Filters out ended upcoming events and purges expired rows from PostgreSQL asynchronously.
 */
export async function loadActiveUpcomingEvents(sql) {
  const rows = await sql`SELECT * FROM public.upcoming_events ORDER BY event_date ASC, id ASC`
  const now = Date.now()
  const active = []
  const expiredIds = []

  for (const r of rows) {
    const ms = parseBangkokEventMs(r.event_date)
    if (Number.isFinite(ms) && ms <= now) {
      expiredIds.push(Number(r.id))
    } else {
      active.push(mapUpcomingEvent(r))
    }
  }

  if (expiredIds.length > 0) {
    try {
      await sql`DELETE FROM public.upcoming_events WHERE id = ANY(${expiredIds}::bigint[])`
    } catch {
      // Non-blocking cleanup; expired rows are already filtered out above
    }
  }

  return active
}

export function computeNearestUpcomingEventId(events, upcomingEventsJson) {
  const now = Date.now()
  let bestId = null
  let bestMs = Infinity

  if (Array.isArray(events) && events.length > 0) {
    for (const ev of events) {
      const ms = parseBangkokEventMs(ev.eventDate)
      if (Number.isFinite(ms) && ms > now && ms < bestMs) {
        bestMs = ms
        bestId = String(ev.id)
      }
    }
    if (bestId) return bestId
  }

  if (upcomingEventsJson && typeof upcomingEventsJson === 'string') {
    try {
      const arr = JSON.parse(upcomingEventsJson)
      if (Array.isArray(arr)) {
        for (const ev of arr) {
          const id = String(ev?.id || '').trim()
          const ms = parseBangkokEventMs(ev?.eventDate)
          if (id && Number.isFinite(ms) && ms > now && ms < bestMs) {
            bestMs = ms
            bestId = id
          }
        }
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  return bestId
}
