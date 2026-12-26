import {
  computeNearestUpcomingEventId,
  ensureSchema,
  getSql,
  hasDatabaseConfig,
  loadActiveUpcomingEvents,
  loadGalleryItems,
  mapGalleryItem,
  mapMerch,
  mapSong,
  mapUpcomingEvent,
  withDbRetry,
  withSchemaRecovery,
} from './_lib/db.js'
import {
  decodeStoredRasterDataUri,
  isSelfMediaUrl,
  MAX_IMAGE_DATA_URI_CHARS,
  toMediaUrl,
} from './_lib/media.js'
import { renderDynamicOgHtml } from './_lib/og.js'
import {
  checkLoginRateLimitDistributed,
  clearLoginFailuresDistributed,
  generateJwt,
  getClientIp,
  isSafeHttpUrl,
  isSafeImageUri,
  recordLoginFailureDistributed,
  requireAdmin,
  verifyAdminCredentials,
} from './_lib/security.js'
import { resolveXPostMeta } from './_lib/xPost.js'
import { resolveYouTubeMeta } from './_lib/youtube.js'

export const maxDuration = 30

const HIDDEN_ORDER = 9999
const IMAGE_UPLOAD_ERROR = 'Image must be WebP/PNG/JPEG and <= 350 KB'
const PUBLIC_READ_CACHE_CONTROL =
  'public, max-age=5, s-maxage=15, stale-while-revalidate=300, stale-if-error=3600'
const VALID_MERCH_STATUS = new Set([
  'AVAILABLE',
  'PRE_ORDER',
  'LIMITED',
  'COMING_SOON',
  'SOLD_OUT',
])
const ALLOWED_SITE_COPY_KEYS = new Set([
  'heroFirstName',
  'heroLastName',
  'heroRoles',
  'heroHeadlineLine1',
  'heroHeadlineLine2',
  'heroDescription',
  'heroImageUrl',
  'heroImageScale',
  'heroImageOffsetX',
  'heroImageOffsetY',
  'heroImageLayer',
  'heroWord1Scale',
  'heroWord1OffsetX',
  'heroWord1OffsetY',
  'heroWord2Scale',
  'heroWord2OffsetX',
  'heroWord2OffsetY',
  'heroLayoutsJson',
  'letterEyebrow',
  'letterGreeting',
  'letterStamp',
  'letterMessage1',
  'letterMessage2',
  'letterMessage3',
  'scheduleTitle',
  'scheduleSubtitle',
  'scheduleImageUrl',
  'scheduleEventsJson',
  'upcomingTitle',
  'upcomingSubtitle',
  'upcomingEventsJson',
  'nearestUpcomingEventId',
  'homeSongsTitle',
  'pageSongsTitle',
  'homeMerchTitle',
  'pageMerchTitle',
  'merchPageSubtitle',
  'merchCategoriesJson',
  'dropAlertTitle',
  'dropAlertSubtitle',
  'dropAlertButton',
  'dropAlertUrl',
  'galleryPageTitle',
  'galleryPageSubtitle',
])

function parseJsonBody(req) {
  if (req.body === undefined || req.body === null || req.body === '') return {}
  if (typeof req.body === 'object') return req.body
  try {
    return JSON.parse(String(req.body))
  } catch {
    return null
  }
}

function resolveRequestPathAndQuery(req) {
  const rawUrl = req.url || '/'
  const parsed = new URL(rawUrl, 'http://localhost')
  let pathname = parsed.pathname

  // When invoked via vercel.json rewrite (/api/:path* or crawler /songs|/merch|/gallery -> /api/router?__path=...)
  const rewritten = parsed.searchParams.get('__path')
  if (
    rewritten !== null &&
    (pathname === '/api/router' ||
      pathname === '/api/router.js' ||
      pathname === '/songs' ||
      pathname === '/merch' ||
      pathname === '/gallery')
  ) {
    const cleanSub = rewritten.replace(/^\/+/, '')
    pathname = `/api/${cleanSub}`
    parsed.searchParams.delete('__path')
  }

  return { pathname: pathname.replace(/\/+$/, '') || '/', searchParams: parsed.searchParams }
}

function matchesIfNoneMatch(headerVal, etag) {
  if (!headerVal) return false
  const raw = Array.isArray(headerVal) ? headerVal.join(',') : String(headerVal)
  const target = etag.replace(/^W\//i, '')
  for (const part of raw.split(',')) {
    const token = part.trim()
    if (!token) continue
    if (token === '*' || token === etag || token.replace(/^W\//i, '') === target) {
      return true
    }
  }
  return false
}

function escapeLike(raw) {
  return raw.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

function normalizeReleaseDate(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null
}

function yearFromDate(normDate) {
  if (!normDate) return null
  const y = Number(normDate.slice(0, 4))
  return Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : null
}

async function batchUpdateDisplayOrder(sql, tableName, ids, orders) {
  if (ids.length === 0) return
  if (tableName === 'songs') {
    await sql`
      UPDATE public.songs AS t
      SET display_order = v.ord, updated_at = NOW()
      FROM unnest(${ids}::bigint[], ${orders}::integer[]) AS v(id, ord)
      WHERE t.id = v.id
    `
  } else if (tableName === 'merch_items') {
    await sql`
      UPDATE public.merch_items AS t
      SET display_order = v.ord, updated_at = NOW()
      FROM unnest(${ids}::bigint[], ${orders}::integer[]) AS v(id, ord)
      WHERE t.id = v.id
    `
  } else if (tableName === 'gallery_items') {
    await sql`
      UPDATE public.gallery_items AS t
      SET display_order = v.ord, updated_at = NOW()
      FROM unnest(${ids}::bigint[], ${orders}::integer[]) AS v(id, ord)
      WHERE t.id = v.id
    `
  }
}

async function repackFeaturedTable(sql, tableName, pinnedId, requestedPos) {
  const rows =
    tableName === 'songs'
      ? await sql`SELECT id, featured, display_order FROM public.songs ORDER BY display_order ASC, id ASC`
      : await sql`SELECT id, featured, display_order FROM public.merch_items WHERE is_draft = FALSE ORDER BY display_order ASC, id ASC`

  const featured = []
  let pinned = null
  for (const r of rows) {
    if (!r.featured) continue
    if (pinnedId !== null && pinnedId !== undefined && Number(r.id) === Number(pinnedId)) {
      pinned = r
    } else {
      featured.push(r)
    }
  }
  if (pinned && requestedPos !== null && requestedPos !== undefined) {
    const idx = Math.max(0, Math.min(featured.length, Number(requestedPos) - 1))
    featured.splice(idx, 0, pinned)
  }

  const dirtyIds = []
  const dirtyOrders = []
  for (let i = 0; i < featured.length; i++) {
    const expected = i + 1
    if (Number(featured[i].display_order) !== expected) {
      dirtyIds.push(Number(featured[i].id))
      dirtyOrders.push(expected)
    }
  }
  await batchUpdateDisplayOrder(sql, tableName, dirtyIds, dirtyOrders)
}

async function swapFeaturedOrder(sql, tableName, id, reqOrder) {
  const featured =
    tableName === 'songs'
      ? await sql`SELECT id, display_order FROM public.songs WHERE featured = TRUE ORDER BY display_order ASC, id ASC`
      : await sql`SELECT id, display_order FROM public.merch_items WHERE featured = TRUE AND is_draft = FALSE ORDER BY display_order ASC, id ASC`

  const oldIdx = featured.findIndex(r => Number(r.id) === id)
  if (oldIdx < 0 || featured.length <= 1) return

  const nextOrders = featured.map((_, i) => i + 1)
  const newIdx = Math.max(0, Math.min(featured.length - 1, reqOrder - 1))
  if (newIdx !== oldIdx) {
    nextOrders[oldIdx] = newIdx + 1
    nextOrders[newIdx] = oldIdx + 1
  }

  const dirtyIds = []
  const dirtyOrders = []
  for (let i = 0; i < featured.length; i++) {
    if (Number(featured[i].display_order) !== nextOrders[i]) {
      dirtyIds.push(Number(featured[i].id))
      dirtyOrders.push(nextOrders[i])
    }
  }
  await batchUpdateDisplayOrder(sql, tableName, dirtyIds, dirtyOrders)
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS')
    return res.status(204).end()
  }

  const { pathname, searchParams } = resolveRequestPathAndQuery(req)
  const method = (req.method || 'GET').toUpperCase()

  // Health endpoint wakes Neon immediately when Admin Studio opens and honestly reports DB status
  if (pathname === '/api/health' && method === 'GET') {
    res.setHeader('Cache-Control', 'no-store')
    if (!hasDatabaseConfig()) {
      return res.status(503).json({ error: 'Database not configured' })
    }
    const sql = getSql()
    res.setHeader('X-TAeOH-Engine', 'vercel-sin1-neon')
    try {
      await withDbRetry(() => sql`SELECT 1`)
      return res.status(200).json({
        status: 'UP',
        db: 'up',
        engine: 'vercel-sin1-neon',
        region: process.env.VERCEL_REGION || 'sin1',
      })
    } catch {
      return res.status(503).json({
        status: 'DEGRADED',
        db: 'down',
        engine: 'vercel-sin1-neon',
        region: process.env.VERCEL_REGION || 'sin1',
      })
    }
  }

  if (!hasDatabaseConfig()) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).json({ error: 'Database not configured' })
  }

  res.setHeader('X-TAeOH-Engine', 'vercel-sin1-neon')
  const sql = getSql()
  const isCacheBust = searchParams.has('_t')

  try {
    // 1. AUTH LOGIN
    if (pathname === '/api/auth/login' && method === 'POST') {
      res.setHeader('Cache-Control', 'no-store')
      const ip = getClientIp(req)
      const body = parseJsonBody(req)
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return res.status(400).json({ error: 'Invalid request body' })
      }
      const username = typeof body.username === 'string' ? body.username.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!username || !password || username.length > 120 || password.length > 200) {
        return res.status(400).json({ error: 'Username and password are required' })
      }
      await ensureSchema(sql)
      if (!(await checkLoginRateLimitDistributed(sql, ip))) {
        return res.status(429).json({
          error: 'Too many failed login attempts. Please wait a few minutes and try again.',
        })
      }
      const admin = await verifyAdminCredentials(sql, username, password)
      if (!admin) {
        await recordLoginFailureDistributed(sql, ip)
        return res.status(401).json({ error: 'Invalid credentials' })
      }
      await clearLoginFailuresDistributed(sql, ip)
      const token = generateJwt(admin.username, admin.role || 'ROLE_ADMIN')
      return res.status(200).json({
        token,
        username: admin.username,
        role: admin.role || 'ROLE_ADMIN',
      })
    }

    // 2. PUBLIC SONGS LIST
    if (pathname === '/api/songs' && method === 'GET') {
      const q = (searchParams.get('q') || '').trim()
      const cat = (searchParams.get('category') || '').trim().toLowerCase()
      const rows = await withSchemaRecovery(sql, () => {
        if (q) {
          const pattern = `%${escapeLike(q)}%`
          return sql`
            SELECT * FROM public.songs
            WHERE title ILIKE ${pattern} OR artist ILIKE ${pattern}
            ORDER BY display_order ASC, id ASC
          `
        }
        return sql`SELECT * FROM public.songs ORDER BY display_order ASC, id ASC`
      })
      let songs = rows.map(mapSong)
      if (cat && cat !== 'all') {
        songs = songs.filter(s => s.categories.some(c => String(c).toLowerCase() === cat))
      }
      res.setHeader('Cache-Control', isCacheBust ? 'no-store' : PUBLIC_READ_CACHE_CONTROL)
      return res.status(200).json(songs)
    }

    // 3. PUBLIC MERCH LIST (published items only — drafts stay hidden)
    if (pathname === '/api/merch' && method === 'GET') {
      const rows = await withSchemaRecovery(
        sql,
        () => sql`SELECT * FROM public.merch_items WHERE is_draft = FALSE ORDER BY display_order ASC, id ASC`
      )
      res.setHeader('Cache-Control', isCacheBust ? 'no-store' : PUBLIC_READ_CACHE_CONTROL)
      return res.status(200).json(rows.map(mapMerch))
    }

    // 4. PUBLIC UPCOMING EVENTS LIST
    if (pathname === '/api/upcoming-events' && method === 'GET') {
      const events = await withSchemaRecovery(sql, () => loadActiveUpcomingEvents(sql))
      res.setHeader('Cache-Control', isCacheBust ? 'no-store' : PUBLIC_READ_CACHE_CONTROL)
      return res.status(200).json(events)
    }

    // 4b. PUBLIC FAN ART GALLERY LIST
    if (pathname === '/api/gallery' && method === 'GET') {
      const items = await withSchemaRecovery(sql, () => loadGalleryItems(sql))
      res.setHeader('Cache-Control', isCacheBust ? 'no-store' : PUBLIC_READ_CACHE_CONTROL)
      return res.status(200).json(items)
    }

    // 5. PUBLIC SITE COPY
    if (pathname === '/api/site-copy' && method === 'GET') {
      const [settingRows, upcomingEvents] = await withSchemaRecovery(sql, () =>
        Promise.all([
          sql`SELECT setting_key, setting_value FROM public.site_settings`,
          loadActiveUpcomingEvents(sql),
        ])
      )
      const copy = {}
      for (const r of settingRows) {
        copy[r.setting_key] = r.setting_key.endsWith('ImageUrl')
          ? toMediaUrl('settings', r.setting_key, r.setting_value)
          : r.setting_value
      }
      const nearestId = computeNearestUpcomingEventId(upcomingEvents, copy.upcomingEventsJson)
      if (nearestId) copy.nearestUpcomingEventId = nearestId
      if (upcomingEvents.length > 0 || copy.upcomingEventsTableSeeded === 'true') {
        delete copy.upcomingEventsJson
      }
      res.setHeader('Cache-Control', isCacheBust ? 'no-store' : PUBLIC_READ_CACHE_CONTROL)
      return res.status(200).json(copy)
    }

    // 5b. PUBLIC BINARY MEDIA ENDPOINT (serves stored raster images with immutable ETag caching)
    const mediaMatch = /^\/api\/media\/(songs|merch|upcoming|gallery|settings)\/([a-zA-Z0-9_-]+)$/.exec(pathname)
    if (mediaMatch && (method === 'GET' || method === 'HEAD')) {
      const kind = mediaMatch[1]
      const rawId = mediaMatch[2]
      let rows = []

      if (kind === 'settings') {
        if (!ALLOWED_SITE_COPY_KEYS.has(rawId) || !rawId.endsWith('ImageUrl')) {
          res.setHeader('Cache-Control', 'no-store')
          return res.status(404).json({ error: 'Media not found' })
        }
        rows = await withSchemaRecovery(
          sql,
          () => sql`SELECT setting_value AS raw FROM public.site_settings WHERE setting_key = ${rawId} LIMIT 1`
        )
      } else {
        if (!/^\d{1,15}$/.test(rawId)) {
          res.setHeader('Cache-Control', 'no-store')
          return res.status(404).json({ error: 'Media not found' })
        }
        const numId = Number(rawId)
        if (!Number.isSafeInteger(numId) || numId <= 0) {
          res.setHeader('Cache-Control', 'no-store')
          return res.status(404).json({ error: 'Media not found' })
        }
        rows = await withSchemaRecovery(sql, () => {
          if (kind === 'songs') {
            return sql`SELECT cover_url AS raw FROM public.songs WHERE id = ${numId} LIMIT 1`
          }
          if (kind === 'merch') {
            return sql`SELECT image_url AS raw FROM public.merch_items WHERE id = ${numId} LIMIT 1`
          }
          if (kind === 'upcoming') {
            return sql`SELECT image_url AS raw FROM public.upcoming_events WHERE id = ${numId} LIMIT 1`
          }
          return sql`SELECT image_url AS raw FROM public.gallery_items WHERE id = ${numId} LIMIT 1`
        })
      }

      const raw = typeof rows[0]?.raw === 'string' ? rows[0].raw.trim() : ''
      if (!raw) {
        res.setHeader('Cache-Control', 'no-store')
        return res.status(404).json({ error: 'Media not found' })
      }

      if (raw.startsWith('data:')) {
        const decoded = decodeStoredRasterDataUri(raw)
        if (!decoded) {
          res.setHeader('Cache-Control', 'no-store')
          res.setHeader('X-Content-Type-Options', 'nosniff')
          return res.status(415).json({ error: 'Unsupported media type' })
        }
        res.setHeader('Content-Type', decoded.contentType)
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        res.setHeader('ETag', decoded.etag)
        res.setHeader('X-Content-Type-Options', 'nosniff')
        if (matchesIfNoneMatch(req.headers?.['if-none-match'], decoded.etag)) {
          return res.status(304).end()
        }
        res.setHeader('Content-Length', String(decoded.buffer.length))
        if (method === 'HEAD') return res.status(200).end()
        return res.status(200).send(decoded.buffer)
      }

      if (!isSelfMediaUrl(kind, rawId, raw) && isSafeHttpUrl(raw, { allowRelativePath: true, maxLen: 2048 })) {
        res.setHeader('Cache-Control', 'public, max-age=300')
        res.setHeader('Location', raw)
        return res.status(302).end()
      }

      res.setHeader('Cache-Control', 'no-store')
      return res.status(404).json({ error: 'Media not found' })
    }

    // 5c. PUBLIC CRAWLER-ONLY DYNAMIC OG HTML (X / Twitter, IG DM, LINE, Discord)
    if (pathname === '/api/og' && (method === 'GET' || method === 'HEAD')) {
      return renderDynamicOgHtml(req, res, sql, searchParams)
    }

    // --- ALL /api/admin/** ROUTES REQUIRE VALID ADMIN JWT ---
    if (pathname.startsWith('/api/admin/')) {
      res.setHeader('Cache-Control', 'no-store')
      const claims = requireAdmin(req, res)
      if (!claims) return
      await ensureSchema(sql)

      // 6. YOUTUBE METADATA RESOLVER
      if (pathname === '/api/admin/youtube-meta' && method === 'GET') {
        const id = searchParams.get('id') || ''
        const result = await resolveYouTubeMeta(id)
        if (result.status !== 200) {
          return res.status(result.status).json({ error: result.error })
        }
        return res.status(200).json(result.data)
      }

      // 6b. X (TWITTER) POST IMAGE & ARTIST METADATA RESOLVER
      if (pathname === '/api/admin/x-post-meta' && method === 'GET') {
        const urlParam = searchParams.get('url') || searchParams.get('id') || ''
        const result = await resolveXPostMeta(urlParam)
        if (result.status !== 200) {
          return res.status(result.status).json({ error: result.error })
        }
        return res.status(200).json(result.data)
      }

      // 7. ADMIN SONGS CRUD & ORDERING
      if (pathname === '/api/admin/songs' && method === 'POST') {
        const b = parseJsonBody(req)
        const vErr = validateSongBody(b)
        if (vErr) return res.status(400).json({ error: vErr })

        const isFeatured = Boolean(b.featured)
        const normDate = normalizeReleaseDate(b.releaseDate)
        const resolvedYear = yearFromDate(normDate) ?? (Number.isInteger(b.releaseYear) ? b.releaseYear : 2026)
        const cats = b.categories.map(c => String(c).trim()).filter(Boolean)

        let displayOrder = HIDDEN_ORDER
        if (isFeatured) {
          if (Number.isInteger(b.displayOrder) && b.displayOrder >= 1 && b.displayOrder < HIDDEN_ORDER) {
            displayOrder = b.displayOrder
          } else {
            const cRows = await sql`SELECT COUNT(*)::int AS cnt FROM public.songs WHERE featured = TRUE`
            displayOrder = (cRows[0]?.cnt ?? 0) + 1
          }
        }

        const inserted = await sql`
          INSERT INTO public.songs (
            title, artist, duration, youtube_id, cover_url, categories,
            release_year, release_date, featured, display_order, created_at, updated_at
          ) VALUES (
            ${b.title.trim()}, ${b.artist.trim()}, ${b.duration.trim()}, ${b.youtubeId.trim()},
            ${b.coverUrl.trim()}, ${cats}, ${resolvedYear}, ${normDate}, ${isFeatured}, ${displayOrder},
            NOW(), NOW()
          )
          RETURNING *
        `
        const saved = inserted[0]
        if (isFeatured) {
          await repackFeaturedTable(
            sql,
            'songs',
            Number.isInteger(b.displayOrder) && b.displayOrder < HIDDEN_ORDER ? saved.id : null,
            b.displayOrder
          )
          const refreshed = await sql`SELECT * FROM public.songs WHERE id = ${saved.id}`
          return res.status(201).json(mapSong(refreshed[0] || saved))
        }
        return res.status(201).json(mapSong(saved))
      }

      const songIdMatch = /^\/api\/admin\/songs\/(\d{1,15})(?:\/(featured|order))?$/.exec(pathname)
      if (songIdMatch) {
        const id = Number(songIdMatch[1])
        if (!Number.isSafeInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid song ID' })
        }
        const subAction = songIdMatch[2] || ''

        if (!subAction && method === 'PUT') {
          const b = parseJsonBody(req)
          const vErr = validateSongBody(b)
          if (vErr) return res.status(400).json({ error: vErr })

          const existingRows = await sql`SELECT * FROM public.songs WHERE id = ${id}`
          if (existingRows.length === 0) return res.status(404).json({ error: 'Song not found' })
          const existing = existingRows[0]

          const wasFeatured = Boolean(existing.featured)
          const nextFeatured = b.featured !== undefined && b.featured !== null ? Boolean(b.featured) : wasFeatured
          const cats = b.categories.map(c => String(c).trim()).filter(Boolean)

          let nextDate = existing.release_date
          let nextYear = existing.release_year
          if (b.releaseDate !== undefined && b.releaseDate !== null) {
            nextDate = normalizeReleaseDate(b.releaseDate)
            nextYear = yearFromDate(nextDate) ?? (Number.isInteger(b.releaseYear) ? b.releaseYear : nextYear)
          } else if (Number.isInteger(b.releaseYear)) {
            nextYear = b.releaseYear
          }

          let nextOrder = Number(existing.display_order) || HIDDEN_ORDER
          if (!nextFeatured) {
            nextOrder = HIDDEN_ORDER
          } else if (!wasFeatured && (!Number.isInteger(b.displayOrder) || b.displayOrder >= HIDDEN_ORDER)) {
            const cRows = await sql`SELECT COUNT(*)::int AS cnt FROM public.songs WHERE featured = TRUE`
            nextOrder = (cRows[0]?.cnt ?? 0) + 1
          } else if (Number.isInteger(b.displayOrder) && b.displayOrder >= 1 && b.displayOrder < HIDDEN_ORDER) {
            nextOrder = b.displayOrder
          }

          const incomingCoverUrl = b.coverUrl.trim()
          const preserveCover = isSelfMediaUrl('songs', id, incomingCoverUrl)

          await sql`
            UPDATE public.songs
            SET title = ${b.title.trim()},
                artist = ${b.artist.trim()},
                duration = ${b.duration.trim()},
                youtube_id = ${b.youtubeId.trim()},
                cover_url = CASE WHEN ${preserveCover} THEN cover_url ELSE ${incomingCoverUrl} END,
                categories = ${cats},
                release_year = ${nextYear},
                release_date = ${nextDate},
                featured = ${nextFeatured},
                display_order = ${nextOrder},
                updated_at = NOW()
            WHERE id = ${id}
          `
          if (!nextFeatured && wasFeatured) {
            await repackFeaturedTable(sql, 'songs', null, null)
          } else if (nextFeatured) {
            await repackFeaturedTable(
              sql,
              'songs',
              Number.isInteger(b.displayOrder) && b.displayOrder < HIDDEN_ORDER ? id : null,
              b.displayOrder
            )
          }
          const updated = await sql`SELECT * FROM public.songs WHERE id = ${id}`
          return res.status(200).json(mapSong(updated[0]))
        }

        if (subAction === 'featured' && method === 'PATCH') {
          const b = parseJsonBody(req)
          if (!b || typeof b.featured !== 'boolean') {
            return res.status(400).json({ error: 'featured boolean is required' })
          }
          const nextFeatured = b.featured
          const existing = await sql`SELECT * FROM public.songs WHERE id = ${id}`
          if (existing.length === 0) return res.status(404).json({ error: 'Song not found' })
          if (nextFeatured) {
            const cRows = await sql`SELECT COUNT(*)::int AS cnt FROM public.songs WHERE featured = TRUE AND id <> ${id}`
            await sql`UPDATE public.songs SET featured = TRUE, display_order = ${(cRows[0]?.cnt ?? 0) + 1}, updated_at = NOW() WHERE id = ${id}`
          } else {
            await sql`UPDATE public.songs SET featured = FALSE, display_order = ${HIDDEN_ORDER}, updated_at = NOW() WHERE id = ${id}`
          }
          await repackFeaturedTable(sql, 'songs', null, null)
          const refreshed = await sql`SELECT * FROM public.songs WHERE id = ${id}`
          return res.status(200).json(mapSong(refreshed[0]))
        }

        if (subAction === 'order' && method === 'PATCH') {
          const b = parseJsonBody(req)
          const reqOrder = Number(b?.displayOrder)
          if (!Number.isInteger(reqOrder) || reqOrder < 1 || reqOrder > 9999) {
            return res.status(400).json({ error: 'Invalid displayOrder' })
          }
          const exists = await sql`SELECT id FROM public.songs WHERE id = ${id}`
          if (exists.length === 0) return res.status(404).json({ error: 'Song not found' })
          await swapFeaturedOrder(sql, 'songs', id, reqOrder)
          const refreshed = await sql`SELECT * FROM public.songs WHERE id = ${id}`
          return res.status(200).json(mapSong(refreshed[0]))
        }

        if (!subAction && method === 'DELETE') {
          const existing = await sql`SELECT id, featured FROM public.songs WHERE id = ${id}`
          if (existing.length === 0) return res.status(404).json({ error: 'Song not found' })
          await sql`DELETE FROM public.songs WHERE id = ${id}`
          if (existing[0].featured) {
            await repackFeaturedTable(sql, 'songs', null, null)
          }
          return res.status(204).end()
        }
      }

      // 8. ADMIN MERCH CRUD, REASSIGN CATEGORY & ORDERING
      if (pathname === '/api/admin/merch/reassign-category' && method === 'POST') {
        const b = parseJsonBody(req)
        if (!b || typeof b !== 'object' || Array.isArray(b)) {
          return res.status(400).json({ error: 'Invalid request body' })
        }
        const fromCat = String(b?.fromCategory || '').trim()
        const toCat = String(b?.toCategory || '').trim()
        const itemIds = Array.isArray(b?.itemIds)
          ? b.itemIds.map(Number).filter(n => Number.isSafeInteger(n) && n > 0)
          : []
        if (!fromCat || !toCat || fromCat.length > 60 || toCat.length > 60) {
          return res.status(400).json({ error: 'fromCategory and toCategory are required (max 60 chars)' })
        }
        const idSet = new Set(itemIds)
        const allRows = await sql`SELECT id, category, categories FROM public.merch_items`
        const updates = []
        for (const r of allRows) {
          const curCats =
            Array.isArray(r.categories) && r.categories.length > 0
              ? r.categories.map(c => String(c).trim()).filter(Boolean)
              : [String(r.category || 'Collectibles').trim()]
          const hasMatch =
            idSet.has(Number(r.id)) ||
            curCats.some(c => c.toLowerCase() === fromCat.toLowerCase()) ||
            String(r.category || '').trim().toLowerCase() === fromCat.toLowerCase()

          if (hasMatch) {
            const replaced = []
            for (const c of curCats) {
              const nextC = c.toLowerCase() === fromCat.toLowerCase() ? toCat : c
              if (!replaced.some(x => x.toLowerCase() === nextC.toLowerCase())) {
                replaced.push(nextC)
              }
            }
            const finalCats = replaced.length > 0 ? replaced.slice(0, 3) : [toCat]
            updates.push({
              id: Number(r.id),
              category: finalCats[0],
              categories: finalCats,
            })
          }
        }
        if (updates.length > 0) {
          await sql`
            UPDATE public.merch_items AS m
            SET
              category = u.category,
              categories = ARRAY(SELECT jsonb_array_elements_text(u.categories)),
              updated_at = NOW()
            FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb)
              AS u(id bigint, category varchar, categories jsonb)
            WHERE m.id = u.id
          `
        }
        const all = await sql`SELECT * FROM public.merch_items ORDER BY display_order ASC, id ASC`
        return res.status(200).json(all.map(mapMerch))
      }

      if (pathname === '/api/admin/merch' && method === 'GET') {
        const rows = await sql`SELECT * FROM public.merch_items ORDER BY is_draft ASC, display_order ASC, id ASC`
        return res.status(200).json(rows.map(mapMerch))
      }

      if (pathname === '/api/admin/merch' && method === 'POST') {
        const b = parseJsonBody(req)
        const vErr = validateMerchBody(b)
        if (vErr) return res.status(400).json({ error: vErr })

        const isDraft = Boolean(b.isDraft)
        const isFeatured = isDraft
          ? false
          : b.featured === undefined || b.featured === null
            ? true
            : Boolean(b.featured)
        const editionLabel = String(b.editionLabel || '').trim() || 'LIMITED EDITION'
        const categories = normalizeMerchCategories(b.categories, b.category)
        const statuses = normalizeMerchStatuses(b.statuses, b.status)
        const primaryCategory = categories[0]
        const primaryStatus = pickPrimaryMerchStatus(statuses)

        let displayOrder = HIDDEN_ORDER
        if (isFeatured) {
          if (Number.isInteger(b.displayOrder) && b.displayOrder >= 1 && b.displayOrder < HIDDEN_ORDER) {
            displayOrder = b.displayOrder
          } else {
            const cRows = await sql`SELECT COUNT(*)::int AS cnt FROM public.merch_items WHERE featured = TRUE AND is_draft = FALSE`
            displayOrder = (cRows[0]?.cnt ?? 0) + 1
          }
        }

        const inserted = await sql`
          INSERT INTO public.merch_items (
            name, edition_label, category, categories, description, price,
            status, statuses, image_url, google_form_url, featured, is_draft, display_order, created_at, updated_at
          ) VALUES (
            ${b.name.trim()}, ${editionLabel}, ${primaryCategory}, ${categories},
            ${b.description.trim()}, ${b.price.trim()}, ${primaryStatus}, ${statuses},
            ${b.imageUrl.trim()}, ${b.googleFormUrl.trim()}, ${isFeatured}, ${isDraft}, ${displayOrder},
            NOW(), NOW()
          )
          RETURNING *
        `
        const saved = inserted[0]
        if (isFeatured) {
          await repackFeaturedTable(
            sql,
            'merch_items',
            Number.isInteger(b.displayOrder) && b.displayOrder < HIDDEN_ORDER ? saved.id : null,
            b.displayOrder
          )
          const refreshed = await sql`SELECT * FROM public.merch_items WHERE id = ${saved.id}`
          return res.status(201).json(mapMerch(refreshed[0] || saved))
        }
        return res.status(201).json(mapMerch(saved))
      }

      const merchIdMatch = /^\/api\/admin\/merch\/(\d{1,15})(?:\/(featured|order|draft))?$/.exec(pathname)
      if (merchIdMatch) {
        const id = Number(merchIdMatch[1])
        if (!Number.isSafeInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid merch ID' })
        }
        const subAction = merchIdMatch[2] || ''

        if (!subAction && method === 'PUT') {
          const b = parseJsonBody(req)
          const vErr = validateMerchBody(b)
          if (vErr) return res.status(400).json({ error: vErr })

          const existingRows = await sql`SELECT * FROM public.merch_items WHERE id = ${id}`
          if (existingRows.length === 0) return res.status(404).json({ error: 'Merch item not found' })
          const existing = existingRows[0]

          const wasFeatured = Boolean(existing.featured) && !Boolean(existing.is_draft)
          const nextDraft = typeof b.isDraft === 'boolean' ? b.isDraft : Boolean(existing.is_draft)
          const nextFeatured = nextDraft
            ? false
            : b.featured !== undefined && b.featured !== null
              ? Boolean(b.featured)
              : wasFeatured
          const editionLabel = String(b.editionLabel || '').trim() || 'LIMITED EDITION'
          const categories = normalizeMerchCategories(b.categories, b.category || existing.category)
          const statuses = normalizeMerchStatuses(b.statuses, b.status || existing.status)
          const primaryCategory = categories[0]
          const primaryStatus = pickPrimaryMerchStatus(statuses)

          let nextOrder = Number(existing.display_order) || HIDDEN_ORDER
          if (!nextFeatured) {
            nextOrder = HIDDEN_ORDER
          } else if (!wasFeatured && (!Number.isInteger(b.displayOrder) || b.displayOrder >= HIDDEN_ORDER)) {
            const cRows = await sql`SELECT COUNT(*)::int AS cnt FROM public.merch_items WHERE featured = TRUE AND is_draft = FALSE`
            nextOrder = (cRows[0]?.cnt ?? 0) + 1
          } else if (Number.isInteger(b.displayOrder) && b.displayOrder >= 1 && b.displayOrder < HIDDEN_ORDER) {
            nextOrder = b.displayOrder
          }

          const incomingImageUrl = b.imageUrl.trim()
          const preserveImage = isSelfMediaUrl('merch', id, incomingImageUrl)

          await sql`
            UPDATE public.merch_items
            SET name = ${b.name.trim()},
                edition_label = ${editionLabel},
                category = ${primaryCategory},
                categories = ${categories},
                description = ${b.description.trim()},
                price = ${b.price.trim()},
                status = ${primaryStatus},
                statuses = ${statuses},
                image_url = CASE WHEN ${preserveImage} THEN image_url ELSE ${incomingImageUrl} END,
                google_form_url = ${b.googleFormUrl.trim()},
                featured = ${nextFeatured},
                is_draft = ${nextDraft},
                display_order = ${nextOrder},
                updated_at = NOW()
            WHERE id = ${id}
          `
          if (!nextFeatured && wasFeatured) {
            await repackFeaturedTable(sql, 'merch_items', null, null)
          } else if (nextFeatured) {
            await repackFeaturedTable(
              sql,
              'merch_items',
              Number.isInteger(b.displayOrder) && b.displayOrder < HIDDEN_ORDER ? id : null,
              b.displayOrder
            )
          }
          const updated = await sql`SELECT * FROM public.merch_items WHERE id = ${id}`
          return res.status(200).json(mapMerch(updated[0]))
        }

        if (subAction === 'draft' && method === 'PATCH') {
          const b = parseJsonBody(req)
          if (!b || typeof b.isDraft !== 'boolean') {
            return res.status(400).json({ error: 'isDraft boolean is required' })
          }
          const existing = await sql`SELECT * FROM public.merch_items WHERE id = ${id}`
          if (existing.length === 0) return res.status(404).json({ error: 'Merch item not found' })
          const nextDraft = b.isDraft
          if (nextDraft) {
            await sql`UPDATE public.merch_items SET is_draft = TRUE, featured = FALSE, display_order = ${HIDDEN_ORDER}, updated_at = NOW() WHERE id = ${id}`
          } else {
            await sql`UPDATE public.merch_items SET is_draft = FALSE, updated_at = NOW() WHERE id = ${id}`
          }
          await repackFeaturedTable(sql, 'merch_items', null, null)
          const refreshed = await sql`SELECT * FROM public.merch_items WHERE id = ${id}`
          return res.status(200).json(mapMerch(refreshed[0]))
        }

        if (subAction === 'featured' && method === 'PATCH') {
          const b = parseJsonBody(req)
          if (!b || typeof b.featured !== 'boolean') {
            return res.status(400).json({ error: 'featured boolean is required' })
          }
          const nextFeatured = b.featured
          const existing = await sql`SELECT * FROM public.merch_items WHERE id = ${id}`
          if (existing.length === 0) return res.status(404).json({ error: 'Merch item not found' })
          if (nextFeatured && existing[0].is_draft) {
            return res.status(400).json({ error: 'Publish this draft merch before featuring it on Home' })
          }
          if (nextFeatured) {
            const cRows = await sql`SELECT COUNT(*)::int AS cnt FROM public.merch_items WHERE featured = TRUE AND is_draft = FALSE AND id <> ${id}`
            await sql`UPDATE public.merch_items SET featured = TRUE, display_order = ${(cRows[0]?.cnt ?? 0) + 1}, updated_at = NOW() WHERE id = ${id}`
          } else {
            await sql`UPDATE public.merch_items SET featured = FALSE, display_order = ${HIDDEN_ORDER}, updated_at = NOW() WHERE id = ${id}`
          }
          await repackFeaturedTable(sql, 'merch_items', null, null)
          const refreshed = await sql`SELECT * FROM public.merch_items WHERE id = ${id}`
          return res.status(200).json(mapMerch(refreshed[0]))
        }

        if (subAction === 'order' && method === 'PATCH') {
          const b = parseJsonBody(req)
          const reqOrder = Number(b?.displayOrder)
          if (!Number.isInteger(reqOrder) || reqOrder < 1 || reqOrder > 9999) {
            return res.status(400).json({ error: 'Invalid displayOrder' })
          }
          const exists = await sql`SELECT id FROM public.merch_items WHERE id = ${id}`
          if (exists.length === 0) return res.status(404).json({ error: 'Merch item not found' })
          await swapFeaturedOrder(sql, 'merch_items', id, reqOrder)
          const refreshed = await sql`SELECT * FROM public.merch_items WHERE id = ${id}`
          return res.status(200).json(mapMerch(refreshed[0]))
        }

        if (!subAction && method === 'DELETE') {
          const existing = await sql`SELECT id, featured FROM public.merch_items WHERE id = ${id}`
          if (existing.length === 0) return res.status(404).json({ error: 'Merch item not found' })
          await sql`DELETE FROM public.merch_items WHERE id = ${id}`
          if (existing[0].featured) {
            await repackFeaturedTable(sql, 'merch_items', null, null)
          }
          return res.status(204).end()
        }
      }

      // 9. ADMIN UPCOMING EVENTS CRUD
      if (pathname === '/api/admin/upcoming-events' && method === 'POST') {
        const b = parseJsonBody(req)
        const vErr = validateUpcomingEventBody(b)
        if (vErr) return res.status(400).json({ error: vErr })

        const countRows = await sql`
          SELECT
            COUNT(*)::int AS cnt,
            COALESCE(MAX(display_order), 0)::int AS max_order
          FROM public.upcoming_events
        `
        if ((countRows[0]?.cnt ?? 0) >= 30) {
          return res.status(400).json({ error: 'Maximum of 30 upcoming events reached' })
        }
        const nextOrder = (countRows[0]?.max_order ?? 0) + 1

        const inserted = await sql`
          INSERT INTO public.upcoming_events (
            title, event_date, subtitle, image_url, cta_label, cta_url,
            display_order, created_at, updated_at
          ) VALUES (
            ${b.title.trim()},
            ${b.eventDate.trim().replace(' ', 'T')},
            ${String(b.subtitle || '').trim() || 'YouTube Live'},
            ${b.imageUrl.trim()},
            ${String(b.ctaLabel || '').trim() || 'Set Reminder'},
            ${b.ctaUrl.trim()},
            ${nextOrder},
            NOW(),
            NOW()
          )
          RETURNING *
        `
        await sql`
          INSERT INTO public.site_settings (setting_key, setting_value, updated_at)
          VALUES ('upcomingEventsTableSeeded', 'true', NOW())
          ON CONFLICT (setting_key) DO UPDATE SET setting_value = 'true', updated_at = NOW()
        `
        return res.status(201).json(mapUpcomingEvent(inserted[0]))
      }

      const upcomingIdMatch = /^\/api\/admin\/upcoming-events\/(\d{1,15})$/.exec(pathname)
      if (upcomingIdMatch) {
        const id = Number(upcomingIdMatch[1])
        if (!Number.isSafeInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid event ID' })
        }
        if (method === 'PUT') {
          const b = parseJsonBody(req)
          const vErr = validateUpcomingEventBody(b)
          if (vErr) return res.status(400).json({ error: vErr })

          const incomingImageUrl = b.imageUrl.trim()
          const preserveImage = isSelfMediaUrl('upcoming', id, incomingImageUrl)

          const updated = await sql`
            UPDATE public.upcoming_events
            SET title = ${b.title.trim()},
                event_date = ${b.eventDate.trim().replace(' ', 'T')},
                subtitle = ${String(b.subtitle || '').trim() || 'YouTube Live'},
                image_url = CASE WHEN ${preserveImage} THEN image_url ELSE ${incomingImageUrl} END,
                cta_label = ${String(b.ctaLabel || '').trim() || 'Set Reminder'},
                cta_url = ${b.ctaUrl.trim()},
                updated_at = NOW()
            WHERE id = ${id}
            RETURNING *
          `
          if (updated.length === 0) return res.status(404).json({ error: 'Upcoming event not found' })
          return res.status(200).json(mapUpcomingEvent(updated[0]))
        }

        if (method === 'DELETE') {
          const deleted = await sql`DELETE FROM public.upcoming_events WHERE id = ${id} RETURNING id`
          if (deleted.length === 0) return res.status(404).json({ error: 'Upcoming event not found' })
          await sql`
            INSERT INTO public.site_settings (setting_key, setting_value, updated_at)
            VALUES ('upcomingEventsTableSeeded', 'true', NOW())
            ON CONFLICT (setting_key) DO UPDATE SET setting_value = 'true', updated_at = NOW()
          `
          return res.status(204).end()
        }
      }

      // 9b. ADMIN FAN ART GALLERY CRUD
      if (pathname === '/api/admin/gallery' && method === 'POST') {
        const b = parseJsonBody(req)
        const vErr = validateGalleryBody(b)
        if (vErr) return res.status(400).json({ error: vErr })

        const framing = sanitizeGalleryFraming(b)
        const countRows = await sql`
          SELECT
            COUNT(*)::int AS cnt,
            COALESCE(MAX(display_order), 0)::int AS max_order
          FROM public.gallery_items
        `
        if ((countRows[0]?.cnt ?? 0) >= 60) {
          return res.status(400).json({ error: 'Maximum of 60 gallery artworks reached' })
        }
        const nextOrder = (countRows[0]?.max_order ?? 0) + 1

        const inserted = await sql`
          INSERT INTO public.gallery_items (
            title, artist, artist_url, description, image_url, image_fit, focus_x, focus_y, image_scale, card_size, frame_tone, display_order, created_at, updated_at
          ) VALUES (
            ${b.title.trim()},
            ${b.artist.trim()},
            ${String(b.artistUrl || '').trim()},
            ${String(b.description || '').trim()},
            ${b.imageUrl.trim()},
            ${framing.imageFit},
            ${framing.focusX},
            ${framing.focusY},
            ${framing.imageScale},
            ${framing.cardSize},
            ${framing.frameTone},
            ${nextOrder},
            NOW(),
            NOW()
          )
          RETURNING *
        `
        return res.status(201).json(mapGalleryItem(inserted[0]))
      }

      const galleryIdMatch = /^\/api\/admin\/gallery\/(\d{1,15})(?:\/(order))?$/.exec(pathname)
      if (galleryIdMatch) {
        const id = Number(galleryIdMatch[1])
        if (!Number.isSafeInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'Invalid gallery item ID' })
        }
        const subAction = galleryIdMatch[2] || ''

        if (!subAction && method === 'PUT') {
          const b = parseJsonBody(req)
          const vErr = validateGalleryBody(b)
          if (vErr) return res.status(400).json({ error: vErr })

          const framing = sanitizeGalleryFraming(b)
          const incomingImageUrl = b.imageUrl.trim()
          const preserveImage = isSelfMediaUrl('gallery', id, incomingImageUrl)

          const updated = await sql`
            UPDATE public.gallery_items
            SET title = ${b.title.trim()},
                artist = ${b.artist.trim()},
                artist_url = ${String(b.artistUrl || '').trim()},
                description = ${String(b.description || '').trim()},
                image_url = CASE WHEN ${preserveImage} THEN image_url ELSE ${incomingImageUrl} END,
                image_fit = ${framing.imageFit},
                focus_x = ${framing.focusX},
                focus_y = ${framing.focusY},
                image_scale = ${framing.imageScale},
                card_size = ${framing.cardSize},
                frame_tone = ${framing.frameTone},
                updated_at = NOW()
            WHERE id = ${id}
            RETURNING *
          `
          if (updated.length === 0) return res.status(404).json({ error: 'Gallery item not found' })
          return res.status(200).json(mapGalleryItem(updated[0]))
        }

        if (subAction === 'order' && method === 'PATCH') {
          const b = parseJsonBody(req)
          if (!b || typeof b !== 'object' || Array.isArray(b)) {
            return res.status(400).json({ error: 'Invalid request body' })
          }
          const rawOrder = b.displayOrder !== undefined ? b.displayOrder : b.order
          const reqOrder =
            typeof rawOrder === 'boolean' || rawOrder === null || rawOrder === '' ? NaN : Number(rawOrder)
          if (!Number.isInteger(reqOrder) || reqOrder < 1 || reqOrder > 9999) {
            return res.status(400).json({ error: 'Invalid displayOrder' })
          }
          const rows = await sql`SELECT id, display_order FROM public.gallery_items ORDER BY display_order ASC, id ASC`
          const targetIdx = rows.findIndex(r => Number(r.id) === id)
          if (targetIdx < 0) return res.status(404).json({ error: 'Gallery item not found' })

          const reordered = rows.slice()
          const [target] = reordered.splice(targetIdx, 1)
          const clampedIdx = Math.max(0, Math.min(reordered.length, reqOrder - 1))
          reordered.splice(clampedIdx, 0, target)

          const dirtyIds = []
          const dirtyOrders = []
          for (let i = 0; i < reordered.length; i++) {
            const expected = i + 1
            if (Number(reordered[i].display_order) !== expected) {
              dirtyIds.push(Number(reordered[i].id))
              dirtyOrders.push(expected)
            }
          }
          if (dirtyIds.length > 0) {
            await batchUpdateDisplayOrder(sql, 'gallery_items', dirtyIds, dirtyOrders)
          }

          const items = await loadGalleryItems(sql)
          return res.status(200).json(items)
        }

        if (!subAction && method === 'DELETE') {
          const deleted = await sql`DELETE FROM public.gallery_items WHERE id = ${id} RETURNING id`
          if (deleted.length === 0) return res.status(404).json({ error: 'Gallery item not found' })
          return res.status(204).end()
        }
      }

      // 10. ADMIN SITE COPY UPSERT (validate all first, then single atomic batched SQL upsert)
      if (pathname === '/api/admin/site-copy' && method === 'PUT') {
        const updates = parseJsonBody(req)
        if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
          return res.status(400).json({ error: 'Invalid site copy payload' })
        }
        const entries = Object.entries(updates)
        if (entries.length === 0 || entries.length > 60) {
          return res.status(400).json({ error: 'Invalid site copy payload' })
        }

        const keys = []
        const vals = []
        const response = {}
        for (const [key, val] of entries) {
          if (key === 'nearestUpcomingEventId' || key === 'upcomingEventsTableSeeded') continue
          if (!ALLOWED_SITE_COPY_KEYS.has(key)) {
            return res.status(400).json({ error: 'Unknown setting key' })
          }
          if (typeof val !== 'string') {
            return res.status(400).json({ error: 'Invalid setting value' })
          }
          const maxLen = key.endsWith('ImageUrl') ? MAX_IMAGE_DATA_URI_CHARS : key.endsWith('Json') ? 1_200_000 : 2000
          if (val.length > maxLen) {
            return res.status(400).json({
              error: key.endsWith('ImageUrl') ? IMAGE_UPLOAD_ERROR : 'Setting value too long',
            })
          }
          if (key.endsWith('Json') && val.trim()) {
            try {
              const parsed = JSON.parse(val)
              if (key === 'upcomingEventsJson' && Array.isArray(parsed)) {
                for (const ev of parsed) {
                  if (ev?.ctaUrl && !isSafeHttpUrl(String(ev.ctaUrl), { allowRelativePath: true })) {
                    return res.status(400).json({ error: 'Invalid URL in upcomingEventsJson' })
                  }
                  if (ev?.imageUrl && !isSafeImageUri(String(ev.imageUrl))) {
                    return res.status(400).json({ error: IMAGE_UPLOAD_ERROR })
                  }
                }
              }
              if (key === 'scheduleEventsJson' && Array.isArray(parsed)) {
                for (const ev of parsed) {
                  if (
                    ev?.streamUrl &&
                    String(ev.streamUrl).trim() &&
                    !isSafeHttpUrl(String(ev.streamUrl), { allowRelativePath: false })
                  ) {
                    return res.status(400).json({ error: 'Invalid streamUrl in scheduleEventsJson' })
                  }
                }
              }
            } catch {
              return res.status(400).json({ error: 'Invalid JSON setting value' })
            }
          }
          if (
            key === 'dropAlertUrl' &&
            val.trim() &&
            !isSafeHttpUrl(val, { allowRelativePath: false })
          ) {
            return res.status(400).json({ error: 'Invalid dropAlertUrl' })
          }
          if (key.endsWith('ImageUrl') && val.trim() && !isSafeImageUri(val)) {
            return res.status(400).json({ error: IMAGE_UPLOAD_ERROR })
          }
          if (key.endsWith('ImageUrl') && isSelfMediaUrl('settings', key, val)) {
            response[key] = val.trim()
            continue
          }

          keys.push(key)
          vals.push(val)
          response[key] = key.endsWith('ImageUrl') ? toMediaUrl('settings', key, val) : val
        }

        if (keys.length > 0) {
          await sql`
            INSERT INTO public.site_settings (setting_key, setting_value, updated_at)
            SELECT k, v, NOW()
            FROM unnest(${keys}::varchar[], ${vals}::text[]) AS t(k, v)
            ON CONFLICT (setting_key)
            DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()
          `
        }

        if ('upcomingEventsJson' in response) {
          const activeEvents = await loadActiveUpcomingEvents(sql)
          const nearest = computeNearestUpcomingEventId(activeEvents, response.upcomingEventsJson)
          response.nearestUpcomingEventId = nearest || ''
        }
        return res.status(200).json(response)
      }
    }

    res.setHeader('Cache-Control', 'no-store')
    return res.status(404).json({ error: 'API route not found' })
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store')
    const pgCode = String(err?.code || '')
    console.error('[api/router]', method, pathname, pgCode || '', err instanceof Error ? err.message : err)
    if (pgCode === '23505') {
      return res.status(409).json({ error: 'A duplicate record already exists' })
    }
    if (pgCode === '22P02' || pgCode === '22001' || pgCode === '23502' || pgCode === '23514') {
      return res.status(400).json({ error: 'Invalid or out-of-range field value' })
    }
    return res.status(500).json({ error: 'Internal server error' })
  }
}

function validateSongBody(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'Invalid song payload'
  if (!b.title || typeof b.title !== 'string' || !b.title.trim() || b.title.length > 200) {
    return 'Title is required (max 200 chars)'
  }
  if (!b.artist || typeof b.artist !== 'string' || !b.artist.trim() || b.artist.length > 160) {
    return 'Artist is required (max 160 chars)'
  }
  if (!b.duration || typeof b.duration !== 'string' || !b.duration.trim() || b.duration.length > 24) {
    return 'Duration is required'
  }
  if (!b.youtubeId || !/^[a-zA-Z0-9_-]{6,32}$/.test(String(b.youtubeId).trim())) {
    return 'Valid YouTube video ID is required'
  }
  if (!isSafeImageUri(b.coverUrl)) {
    return IMAGE_UPLOAD_ERROR
  }
  if (!Array.isArray(b.categories) || b.categories.length === 0 || b.categories.length > 10) {
    return 'At least one song category is required'
  }
  const cleanCats = b.categories.map(c => (typeof c === 'string' ? c.trim() : '')).filter(Boolean)
  if (cleanCats.length === 0 || cleanCats.some(c => c.length > 40)) {
    return 'Each song category must be a non-empty label (max 40 chars)'
  }
  if (b.releaseYear !== undefined && b.releaseYear !== null) {
    if (!Number.isInteger(b.releaseYear) || b.releaseYear < 2000 || b.releaseYear > 2100) {
      return 'releaseYear must be an integer between 2000 and 2100'
    }
  }
  if (b.displayOrder !== undefined && b.displayOrder !== null) {
    if (!Number.isInteger(b.displayOrder) || b.displayOrder < 1 || b.displayOrder > 9999) {
      return 'displayOrder must be an integer between 1 and 9999'
    }
  }
  if (b.releaseDate && !/^(?:\d{4}-\d{2}-\d{2})?$/.test(String(b.releaseDate).trim())) {
    return 'releaseDate must be YYYY-MM-DD'
  }
  return null
}

function normalizeMerchCategories(rawArr, fallbackSingle) {
  const list = Array.isArray(rawArr) ? rawArr : fallbackSingle ? [fallbackSingle] : ['Collectibles']
  const clean = []
  for (const item of list) {
    const s = String(item || '').trim().slice(0, 60)
    if (!s) continue
    if (!clean.some(x => x.toLowerCase() === s.toLowerCase())) {
      clean.push(s)
    }
    if (clean.length >= 3) break
  }
  return clean.length > 0 ? clean : ['Collectibles']
}

function normalizeMerchStatuses(rawArr, fallbackSingle) {
  const list = Array.isArray(rawArr) ? rawArr : fallbackSingle ? [fallbackSingle] : ['PRE_ORDER']
  const clean = []
  for (const item of list) {
    const s = String(item || '').trim()
    if (!VALID_MERCH_STATUS.has(s)) continue
    if (!clean.includes(s)) {
      clean.push(s)
    }
    if (clean.length >= 3) break
  }
  return clean.length > 0 ? clean : ['PRE_ORDER']
}

function pickPrimaryMerchStatus(statuses) {
  // Priority for legacy single-status column (satisfies PostgreSQL merch_items_status_check)
  for (const p of ['SOLD_OUT', 'COMING_SOON', 'LIMITED', 'PRE_ORDER', 'AVAILABLE']) {
    if (statuses.includes(p)) return p
  }
  return statuses[0] || 'PRE_ORDER'
}

function validateMerchBody(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'Invalid merch payload'
  if (!b.name || typeof b.name !== 'string' || !b.name.trim() || b.name.length > 200) {
    return 'Product name is required'
  }
  if (!b.description || typeof b.description !== 'string' || !b.description.trim() || b.description.length > 2000) {
    return 'Description is required'
  }
  if (!b.price || typeof b.price !== 'string' || !b.price.trim() || b.price.length > 60) {
    return 'Price is required'
  }
  if (Array.isArray(b.statuses)) {
    if (b.statuses.length === 0 || b.statuses.length > 3) {
      return 'Select between 1 and 3 valid merch statuses'
    }
    if (b.statuses.some(s => !VALID_MERCH_STATUS.has(String(s || '').trim()))) {
      return 'Invalid merch status value'
    }
  } else if (!b.status || !VALID_MERCH_STATUS.has(String(b.status).trim())) {
    return 'Valid merch status is required'
  }
  if (Array.isArray(b.categories) && b.categories.length > 3) {
    return 'Maximum of 3 merch types allowed per item'
  }
  if (b.displayOrder !== undefined && b.displayOrder !== null) {
    if (!Number.isInteger(b.displayOrder) || b.displayOrder < 1 || b.displayOrder > 9999) {
      return 'displayOrder must be an integer between 1 and 9999'
    }
  }
  if (!isSafeImageUri(b.imageUrl)) {
    return IMAGE_UPLOAD_ERROR
  }
  if (b.editionLabel && String(b.editionLabel).length > 120) {
    return 'Edition label is too long'
  }
  if (!isSafeHttpUrl(b.googleFormUrl, { allowRelativePath: false, maxLen: 1000 })) {
    return 'googleFormUrl must be a valid http(s) URL'
  }
  return null
}

function validateUpcomingEventBody(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'Invalid event payload'
  if (!b.title || typeof b.title !== 'string' || !b.title.trim() || b.title.length > 200) {
    return 'Event title is required'
  }
  if (!b.eventDate || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?$/.test(String(b.eventDate).trim())) {
    return 'eventDate must be YYYY-MM-DDTHH:mm'
  }
  if (!isSafeImageUri(b.imageUrl)) {
    return IMAGE_UPLOAD_ERROR
  }
  if (b.subtitle && String(b.subtitle).length > 200) {
    return 'Subtitle is too long'
  }
  if (b.ctaLabel && String(b.ctaLabel).length > 80) {
    return 'Button label is too long'
  }
  if (!isSafeHttpUrl(b.ctaUrl, { allowRelativePath: true, maxLen: 1000 })) {
    return 'ctaUrl must be a valid http(s) URL or /path'
  }
  return null
}

function sanitizeGalleryFraming(b) {
  const imageFit = b?.imageFit === 'contain' ? 'contain' : 'cover'
  const cardSize = b?.cardSize === 'wide' || b?.cardSize === 'compact' ? b.cardSize : 'auto'
  const frameTone = b?.frameTone === 'white' || b?.frameTone === 'black' ? b.frameTone : 'auto'
  const rawX = Number(b?.focusX)
  const rawY = Number(b?.focusY)
  const rawScale = Number(b?.imageScale)
  return {
    imageFit,
    cardSize,
    frameTone,
    focusX: Number.isFinite(rawX) ? Math.max(0, Math.min(100, Math.round(rawX))) : 50,
    focusY: Number.isFinite(rawY) ? Math.max(0, Math.min(100, Math.round(rawY))) : 20,
    imageScale: Number.isFinite(rawScale) ? Math.max(100, Math.min(160, Math.round(rawScale))) : 100,
  }
}

function validateGalleryBody(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return 'Invalid gallery payload'
  if (!b.title || typeof b.title !== 'string' || !b.title.trim() || b.title.length > 200) {
    return 'Artwork title is required (max 200 chars)'
  }
  if (!b.artist || typeof b.artist !== 'string' || !b.artist.trim() || b.artist.length > 160) {
    return 'Artist credit is required (max 160 chars)'
  }
  if (b.artistUrl && String(b.artistUrl).trim()) {
    if (!isSafeHttpUrl(String(b.artistUrl), { allowRelativePath: false, maxLen: 1000 })) {
      return 'artistUrl must be a valid http(s) URL'
    }
  }
  if (b.description && String(b.description).length > 1500) {
    return 'Description is too long (max 1500 chars)'
  }
  if (!isSafeImageUri(b.imageUrl)) {
    return IMAGE_UPLOAD_ERROR
  }
  return null
}
