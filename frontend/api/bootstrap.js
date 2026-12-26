import { createHash } from 'node:crypto'
import {
  computeNearestUpcomingEventId,
  ensureSchema,
  getSql,
  hasDatabaseConfig,
  loadActiveUpcomingEvents,
  loadGalleryItems,
  mapMerch,
  mapSong,
  withDbRetry,
} from './_lib/db.js'
import { toMediaUrl } from './_lib/media.js'

export const maxDuration = 30

const EDGE_CACHE_CONTROL =
  'public, max-age=5, s-maxage=5, stale-while-revalidate=604800, stale-if-error=604800'

let seededCheckDone = false
let ytBackfillDone = false
let lastGoodBootstrapJson = null

function computeWeakEtag(jsonStr) {
  const canonical = jsonStr.replace(/,?"generatedAt":\d+,?/, m => (m.startsWith(',') && m.endsWith(',') ? ',' : ''))
  const digest = createHash('sha256').update(canonical).digest('hex').slice(0, 16)
  return `W/"${digest}"`
}

function matchesIfNoneMatch(headerVal, etag) {
  if (typeof headerVal !== 'string' || !headerVal.trim()) return false
  const trimmed = headerVal.trim()
  if (trimmed === '*') return true
  const target = etag.replace(/^W\//, '')
  return trimmed.split(',').some(part => part.trim().replace(/^W\//, '') === target)
}

function sendBootstrapJson(req, res, jsonStr, { cacheControl, engine, isCacheBust }) {
  const etag = computeWeakEtag(jsonStr)
  res.setHeader('Cache-Control', cacheControl)
  res.setHeader('ETag', etag)
  res.setHeader('X-TAeOH-Engine', engine)
  if (!isCacheBust && matchesIfNoneMatch(req.headers?.['if-none-match'], etag)) {
    return res.status(304).end()
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  return res.status(200).send(jsonStr)
}

async function queryBootstrapFromNeon(sql) {
  const [songRows, merchRows, upcomingEvents, galleryItems, settingRows] = await Promise.all([
    sql`SELECT * FROM public.songs ORDER BY display_order ASC, id ASC`,
    sql`SELECT * FROM public.merch_items WHERE is_draft = FALSE ORDER BY display_order ASC, id ASC`,
    loadActiveUpcomingEvents(sql),
    loadGalleryItems(sql),
    sql`SELECT setting_key, setting_value FROM public.site_settings`,
  ])

  const siteCopy = {}
  for (const r of settingRows) {
    const key = r.setting_key
    const val = r.setting_value
    siteCopy[key] =
      typeof key === 'string' && key.endsWith('ImageUrl') && typeof val === 'string'
        ? toMediaUrl('settings', key, val)
        : val
  }

  // One-time migration if site_settings had upcomingEventsJson before upcoming_events table existed
  let finalUpcoming = upcomingEvents
  if (!seededCheckDone) {
    seededCheckDone = true
    if (
      finalUpcoming.length === 0 &&
      !siteCopy.upcomingEventsTableSeeded &&
      siteCopy.upcomingEventsJson
    ) {
      try {
        const arr = JSON.parse(siteCopy.upcomingEventsJson)
        if (Array.isArray(arr) && arr.length > 0) {
          const claimed = await sql`
            INSERT INTO public.site_settings (setting_key, setting_value, updated_at)
            VALUES ('upcomingEventsTableSeeded', 'true', NOW())
            ON CONFLICT (setting_key) DO NOTHING
            RETURNING setting_key
          `
          if (claimed.length > 0) {
            let order = 1
            for (const ev of arr) {
              if (!ev?.title || !ev?.eventDate) continue
              await sql`
                INSERT INTO public.upcoming_events (
                  title, event_date, subtitle, image_url, cta_label, cta_url, display_order, created_at, updated_at
                )
                VALUES (
                  ${String(ev.title).trim()},
                  ${String(ev.eventDate).trim()},
                  ${String(ev.subtitle || 'YouTube Live').trim()},
                  ${String(ev.imageUrl || '/images/Song_1.jpg').trim()},
                  ${String(ev.ctaLabel || 'Set Reminder').trim()},
                  ${String(ev.ctaUrl || 'https://www.youtube.com/c/TAeOH').trim()},
                  ${order++},
                  NOW(),
                  NOW()
                )
              `
            }
          }
          siteCopy.upcomingEventsTableSeeded = 'true'
          finalUpcoming = await loadActiveUpcomingEvents(sql)
        }
      } catch {
        // Safe non-blocking migration
      }
    }
  }

  const songs = songRows.map(mapSong)
  const merch = merchRows.map(mapMerch)

  const nearestId = computeNearestUpcomingEventId(finalUpcoming, siteCopy.upcomingEventsJson)
  if (nearestId) {
    siteCopy.nearestUpcomingEventId = nearestId
  }

  // Strip redundant legacy upcomingEventsJson blob (~137KB) once dedicated upcoming_events table is active
  if (finalUpcoming.length > 0 || siteCopy.upcomingEventsTableSeeded === 'true') {
    delete siteCopy.upcomingEventsJson
  } else if (typeof siteCopy.upcomingEventsJson === 'string' && siteCopy.upcomingEventsJson.includes('data:')) {
    try {
      const parsed = JSON.parse(siteCopy.upcomingEventsJson)
      if (Array.isArray(parsed)) {
        siteCopy.upcomingEventsJson = JSON.stringify(
          parsed.map(ev =>
            ev && typeof ev.imageUrl === 'string' && ev.imageUrl.trim().startsWith('data:')
              ? { ...ev, imageUrl: '/images/Song_1.jpg' }
              : ev
          )
        )
      }
    } catch {
      delete siteCopy.upcomingEventsJson
    }
  }

  // Optional one-time YouTube release_date backfill per container if YOUTUBE_API_KEY is present
  const ytKey = (process.env.YOUTUBE_API_KEY || '').trim()
  if (!ytBackfillDone && ytKey && songs.some(s => !s.releaseDate)) {
    ytBackfillDone = true
    backfillMissingSongDates(sql, songs, ytKey).catch(() => {
      ytBackfillDone = false
    })
  }

  return {
    songs,
    merch,
    upcomingEvents: finalUpcoming,
    galleryItems,
    siteCopy,
    generatedAt: Date.now(),
  }
}

async function backfillMissingSongDates(sql, songs, ytKey) {
  const missing = songs.filter(
    s => !s.releaseDate && /^[a-zA-Z0-9_-]{6,32}$/.test(String(s.youtubeId || '').trim())
  )
  if (missing.length === 0) return

  for (let i = 0; i < missing.length; i += 50) {
    const chunk = missing.slice(i, i + 50)
    const ids = [...new Set(chunk.map(s => s.youtubeId.trim()))]
    const url =
      `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=` +
      `${encodeURIComponent(ids.join(','))}&key=${encodeURIComponent(ytKey)}`
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (!res.ok) continue
    const data = await res.json()
    const dateByYt = new Map()
    for (const item of data?.items || []) {
      const pub = String(item?.snippet?.publishedAt || '').trim()
      if (item?.id && /^\d{4}-\d{2}-\d{2}/.test(pub)) {
        dateByYt.set(item.id, pub.slice(0, 10))
      }
    }
    for (const s of chunk) {
      const date = dateByYt.get(s.youtubeId.trim())
      if (date) {
        const year = Number(date.slice(0, 4))
        await sql`
          UPDATE public.songs
          SET release_date = ${date}, release_year = ${year}, updated_at = NOW()
          WHERE id = ${s.id} AND (release_date IS NULL OR release_date = '')
        `
      }
    }
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const isCacheBust = typeof req.url === 'string' && req.url.includes('_t=')

  if (!hasDatabaseConfig()) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).json({ error: 'Database not configured' })
  }

  const sql = getSql()
  try {
    let payload
    try {
      payload = await withDbRetry(() => queryBootstrapFromNeon(sql))
    } catch (dbErr) {
      const code = dbErr?.code || ''
      if (code === '42P01' || code === '42703') {
        await ensureSchema(sql)
        payload = await queryBootstrapFromNeon(sql)
      } else {
        throw dbErr
      }
    }
    const jsonStr = JSON.stringify(payload)
    lastGoodBootstrapJson = jsonStr
    return sendBootstrapJson(req, res, jsonStr, {
      cacheControl: isCacheBust ? 'no-store' : EDGE_CACHE_CONTROL,
      engine: 'vercel-sin1-neon',
      isCacheBust,
    })
  } catch {
    if (!isCacheBust && lastGoodBootstrapJson) {
      return sendBootstrapJson(req, res, lastGoodBootstrapJson, {
        cacheControl: 'public, max-age=5, s-maxage=10, stale-while-revalidate=604800',
        engine: 'vercel-sin1-neon-stale',
        isCacheBust,
      })
    }
    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).json({ error: 'Database waking up' })
  }
}
