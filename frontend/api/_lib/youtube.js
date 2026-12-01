const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{6,32}$/
const LENGTH_SECONDS_RE = /"lengthSeconds"\s*:\s*"(\d+)"/
const PUBLISH_DATE_RE = /"(?:publishDate|uploadDate)"\s*:\s*"(\d{4}-\d{2}-\d{2})/
const ISO_DATE_RE = /^(\d{4}-\d{2}-\d{2})/

const CACHE_TTL_MS = 60 * 60 * 1000 // 1 hour
const metaCache = new Map()

function formatSeconds(totalSeconds) {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function formatIsoDuration(iso) {
  if (!iso || typeof iso !== 'string') return ''
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso.trim())
  if (!m) return ''
  const h = Number(m[1] || 0)
  const min = Number(m[2] || 0)
  const s = Number(m[3] || 0)
  const total = h * 3600 + min * 60 + s
  return total > 0 ? formatSeconds(total) : ''
}

function parseYear(dateStr) {
  if (!dateStr || dateStr.length < 4) return null
  const y = Number(dateStr.slice(0, 4))
  return Number.isInteger(y) && y >= 2005 && y <= 2100 ? y : null
}

function parseIsoDate(publishedAt) {
  if (!publishedAt || typeof publishedAt !== 'string') return ''
  const m = ISO_DATE_RE.exec(publishedAt.trim())
  return m ? m[1] : ''
}

function pickBestThumbnail(thumbs, videoId) {
  if (thumbs && typeof thumbs === 'object') {
    for (const key of ['maxres', 'standard', 'high', 'medium', 'default']) {
      const url = thumbs[key]?.url
      if (typeof url === 'string' && url.trim()) return url.trim()
    }
  }
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
}

export async function resolveYouTubeMeta(rawId) {
  const videoId = String(rawId || '').trim()
  if (!VIDEO_ID_RE.test(videoId)) {
    return { status: 400, error: 'Invalid YouTube video ID' }
  }

  const now = Date.now()
  const cached = metaCache.get(videoId)
  if (cached && now < cached.expiresAt) {
    return { status: 200, data: cached.data }
  }

  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim()
  if (apiKey) {
    try {
      const url =
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=` +
        `${encodeURIComponent(videoId)}&key=${encodeURIComponent(apiKey)}`
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      })
      if (res.ok) {
        const root = await res.json()
        const items = root?.items
        if (!Array.isArray(items) || items.length === 0) {
          return { status: 404, error: 'YouTube video not found or is private' }
        }
        const item = items[0]
        const snippet = item.snippet || {}
        const details = item.contentDetails || {}
        const title = String(snippet.title || '').trim()
        const channelTitle = String(snippet.channelTitle || '').trim()
        let duration = formatIsoDuration(details.duration)
        if (!duration && String(snippet.liveBroadcastContent || '').toLowerCase() === 'live') {
          duration = 'LIVE'
        }
        const publishedAt = String(snippet.publishedAt || '')
        const releaseDate = parseIsoDate(publishedAt)
        const releaseYear = parseYear(publishedAt)
        const thumbnailUrl = pickBestThumbnail(snippet.thumbnails, videoId)
        const data = {
          youtubeId: videoId,
          title,
          channelTitle,
          duration,
          releaseYear,
          releaseDate,
          thumbnailUrl,
          source: 'youtube-api-v3',
        }
        cachePut(videoId, data, now)
        return { status: 200, data }
      }
    } catch {
      // Fall through to public oEmbed + bounded watch-page stream fallback
    }
  }

  let title = ''
  let channelTitle = ''
  let thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
  let duration = ''
  let releaseDate = ''

  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`
    const oRes = await fetch(oembedUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    })
    if (oRes.status === 404 || oRes.status === 401) {
      return { status: 404, error: 'YouTube video not found or is private' }
    }
    if (oRes.ok) {
      const node = await oRes.json()
      title = String(node?.title || '').trim()
      channelTitle = String(node?.author_name || '').trim()
      if (node?.thumbnail_url) thumbnailUrl = String(node.thumbnail_url).trim()
    }
  } catch {
    // Continue to watch-page stream scan
  }

  try {
    const pageRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(6000),
    })
    if (pageRes.ok && pageRes.body) {
      const scanned = await scanStreamForWatchMeta(pageRes.body, 256 * 1024)
      duration = scanned.duration
      releaseDate = scanned.releaseDate
    }
  } catch {
    // Keep oEmbed fields if watch page is rate-limited
  }

  if (!title && !duration) {
    return { status: 404, error: 'Could not fetch YouTube metadata for this video' }
  }

  const data = {
    youtubeId: videoId,
    title,
    channelTitle,
    duration,
    releaseYear: parseYear(releaseDate),
    releaseDate,
    thumbnailUrl,
    source: 'public-fallback',
  }
  cachePut(videoId, data, now)
  return { status: 200, data }
}

async function scanStreamForWatchMeta(readableStream, maxBytes) {
  const reader = readableStream.getReader()
  const decoder = new TextDecoder('utf-8')
  let total = 0
  let tail = ''
  let duration = ''
  let releaseDate = ''

  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read()
      if (done || !value) break
      total += value.byteLength
      const chunk = tail + decoder.decode(value, { stream: true })
      if (!duration) {
        const m = LENGTH_SECONDS_RE.exec(chunk)
        if (m && Number(m[1]) > 0) duration = formatSeconds(Number(m[1]))
      }
      if (!releaseDate) {
        const dm = PUBLISH_DATE_RE.exec(chunk)
        if (dm) releaseDate = dm[1]
      }
      if (duration && releaseDate) {
        await reader.cancel().catch(() => {})
        break
      }
      tail = chunk.slice(-160)
    }
  } finally {
    reader.releaseLock()
  }
  return { duration, releaseDate }
}

function cachePut(videoId, data, now) {
  if (metaCache.size >= 64) {
    const oldestKey = metaCache.keys().next().value
    if (oldestKey) metaCache.delete(oldestKey)
  }
  metaCache.set(videoId, { data, expiresAt: now + CACHE_TTL_MS })
}
