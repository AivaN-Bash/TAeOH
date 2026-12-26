const TWEET_URL_RE =
  /(?:https?:\/\/)?(?:(?:www|mobile|m)\.)?(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com|fixvx\.com)\/(?:i\/web|[a-zA-Z0-9_]{1,30})\/status(?:es)?\/(\d{1,22})(?:\/photo\/([1-4]))?/i
const PURE_ID_RE = /^\d{1,22}$/

const CACHE_TTL_MS = 60 * 60 * 1000 // 1 hour
const xPostCache = new Map()

function cachePut(key, data, now) {
  if (xPostCache.size >= 256) {
    const oldestKey = xPostCache.keys().next().value
    if (oldestKey !== undefined) xPostCache.delete(oldestKey)
  }
  xPostCache.set(key, { data, expiresAt: now + CACHE_TTL_MS })
}

export function parseXPostInput(rawInput) {
  const trimmed = String(rawInput || '').trim()
  if (!trimmed) return null
  if (PURE_ID_RE.test(trimmed)) {
    return { tweetId: trimmed, photoIndex: 0 }
  }
  const m = TWEET_URL_RE.exec(trimmed)
  if (!m) return null
  const photoNum = m[2] ? Math.max(1, Math.min(4, Number(m[2]))) : 1
  return { tweetId: m[1], photoIndex: photoNum - 1 }
}

const TRUSTED_X_MEDIA_HOST_RE = /^(?:pbs|video|ton|abs)\.twimg\.com$/i

/**
 * Normalizes pbs.twimg.com URLs to crisp `name=large` (up to 2048px) instead of massive 10MB `name=orig` files,
 * and rejects non-HTTPS or unexpected third-party hosts returned by mirror APIs.
 */
function normalizeTwimgUrl(rawUrl) {
  const s = String(rawUrl || '').trim()
  if (!/^https:\/\/\S+$/.test(s) || s.length > 2048) return ''
  try {
    const u = new URL(s)
    if (u.protocol !== 'https:' || !TRUSTED_X_MEDIA_HOST_RE.test(u.hostname)) {
      return ''
    }
    if (u.hostname === 'pbs.twimg.com' && u.pathname.startsWith('/media/')) {
      u.searchParams.set('name', 'large')
      return u.toString()
    }
    return u.toString()
  } catch {
    return ''
  }
}

function cleanTweetText(rawText) {
  return String(rawText || '')
    .replace(/https?:\/\/t\.co\/[a-zA-Z0-9]+/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function suggestTitleFromText(cleanedText, authorHandle) {
  if (cleanedText) {
    const firstLine = cleanedText
      .split(/\r?\n/)
      .map(line => line.replace(/#[^\s#]+/g, '').trim())
      .find(line => line.length >= 2)
    if (firstLine) {
      return firstLine.length > 72 ? `${firstLine.slice(0, 69).trim()}…` : firstLine
    }
  }
  return authorHandle ? `Fan Art by ${authorHandle}` : 'Starlight Fan Art'
}

function buildResult({
  tweetId,
  authorName,
  authorHandle,
  postUrl,
  text,
  photos,
  requestedPhotoIndex,
  source,
}) {
  const cleanPhotos = []
  const seen = new Set()
  for (const p of photos) {
    const url = normalizeTwimgUrl(typeof p === 'string' ? p : p?.url)
    if (!url || seen.has(url)) continue
    seen.add(url)
    cleanPhotos.push({
      url,
      width: Number(p?.width) || null,
      height: Number(p?.height) || null,
      altText: typeof p?.altText === 'string' ? p.altText.trim() : '',
    })
  }

  const handle = authorHandle
    ? authorHandle.startsWith('@')
      ? authorHandle
      : `@${authorHandle}`
    : ''
  const bareHandle = handle.replace(/^@/, '')
  const canonicalPostUrl =
    postUrl && /^https:\/\/(?:x|twitter)\.com\//.test(postUrl)
      ? postUrl.replace(/^https:\/\/twitter\.com\//, 'https://x.com/')
      : bareHandle
        ? `https://x.com/${bareHandle}/status/${tweetId}`
        : `https://x.com/i/status/${tweetId}`

  const cleanedText = cleanTweetText(text)
  const selectedIndex =
    cleanPhotos.length > 0
      ? Math.max(0, Math.min(cleanPhotos.length - 1, requestedPhotoIndex || 0))
      : 0

  return {
    tweetId,
    authorName: String(authorName || '').trim(),
    authorHandle: handle,
    artistDisplay: handle || String(authorName || '').trim(),
    postUrl: canonicalPostUrl,
    text: cleanedText,
    suggestedTitle: suggestTitleFromText(cleanedText, handle || authorName),
    photos: cleanPhotos,
    selectedIndex,
    source,
  }
}

/**
 * Resolves an X / Twitter post link into direct high-res image URLs + artist credit + caption.
 * Plan A: Official X API v2 (when X_BEARER_TOKEN or TWITTER_BEARER_TOKEN is set in env).
 * Plan B: FxTwitter public JSON API (zero API key required).
 * Plan C: VxTwitter public JSON API fallback.
 * Strictly validates numeric tweetId (zero SSRF).
 */
export async function resolveXPostMeta(rawUrlOrId) {
  const parsed = parseXPostInput(rawUrlOrId)
  if (!parsed) {
    return {
      status: 400,
      error: 'Please paste a valid X (Twitter) post link like https://x.com/user/status/...',
    }
  }

  const { tweetId, photoIndex } = parsed
  const now = Date.now()
  const cached = xPostCache.get(tweetId)
  if (cached && now < cached.expiresAt) {
    const selectedIndex =
      cached.data.photos.length > 0
        ? Math.max(0, Math.min(cached.data.photos.length - 1, photoIndex))
        : 0
    return { status: 200, data: { ...cached.data, selectedIndex } }
  }

  // Plan A: Official X API v2 if bearer token is configured
  const bearerToken = (process.env.X_BEARER_TOKEN || process.env.TWITTER_BEARER_TOKEN || '').trim()
  if (bearerToken) {
    try {
      const apiUrl =
        `https://api.x.com/2/tweets/${encodeURIComponent(tweetId)}` +
        `?expansions=attachments.media_keys,author_id` +
        `&media.fields=url,preview_image_url,type,width,height,alt_text` +
        `&user.fields=name,username`
      const r = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      })
      if (r.ok) {
        const root = await r.json()
        const tweet = root?.data
        if (tweet?.id) {
          const user = Array.isArray(root?.includes?.users) ? root.includes.users[0] : null
          const mediaList = Array.isArray(root?.includes?.media) ? root.includes.media : []
          const photos = mediaList
            .map(m => ({
              url: m?.url || m?.preview_image_url || '',
              width: m?.width,
              height: m?.height,
              altText: m?.alt_text || '',
            }))
            .filter(m => Boolean(m.url))

          if (photos.length > 0) {
            const data = buildResult({
              tweetId,
              authorName: user?.name || '',
              authorHandle: user?.username || '',
              postUrl: user?.username ? `https://x.com/${user.username}/status/${tweetId}` : '',
              text: tweet.text || '',
              photos,
              requestedPhotoIndex: photoIndex,
              source: 'x-api-v2',
            })
            cachePut(tweetId, data, now)
            return { status: 200, data }
          }
        }
      }
    } catch {
      // Fall through to public resolvers
    }
  }

  // Plan B + Plan C in parallel (FxTwitter & VxTwitter): returns as soon as the fastest mirror finds photos
  const fetchFromFx = async signal => {
    const r = await fetch(`https://api.fxtwitter.com/i/status/${encodeURIComponent(tweetId)}`, {
      headers: {
        'User-Agent': 'TAeOH-Starlight-Gallery/1.0',
        Accept: 'application/json',
      },
      signal,
    })
    if (!r.ok) return { kind: 'miss' }
    const contentType = String(r.headers.get('content-type') || '').toLowerCase()
    if (!contentType.includes('application/json')) return { kind: 'miss' }
    let root
    try {
      root = await r.json()
    } catch {
      return { kind: 'miss' }
    }
    const tweet = root?.tweet
    if (!tweet?.id) return { kind: 'miss' }

    const rawPhotos = Array.isArray(tweet?.media?.photos) ? tweet.media.photos : []
    const rawVideos = Array.isArray(tweet?.media?.videos) ? tweet.media.videos : []
    const photos =
      rawPhotos.length > 0
        ? rawPhotos.map(p => ({
            url: p?.url || '',
            width: p?.width,
            height: p?.height,
            altText: p?.altText || '',
          }))
        : rawVideos
            .map(v => ({
              url: v?.thumbnail_url || '',
              width: v?.width,
              height: v?.height,
              altText: '',
            }))
            .filter(v => Boolean(v.url))

    if (photos.length === 0) return { kind: 'no-media' }
    return {
      kind: 'ok',
      data: buildResult({
        tweetId,
        authorName: tweet?.author?.name || '',
        authorHandle: tweet?.author?.screen_name || '',
        postUrl: tweet?.url || '',
        text: tweet?.text || '',
        photos,
        requestedPhotoIndex: photoIndex,
        source: 'fxtwitter',
      }),
    }
  }

  const fetchFromVx = async signal => {
    const r = await fetch(`https://api.vxtwitter.com/i/status/${encodeURIComponent(tweetId)}`, {
      headers: {
        'User-Agent': 'TAeOH-Starlight-Gallery/1.0',
        Accept: 'application/json',
      },
      signal,
    })
    if (!r.ok) return { kind: 'miss' }
    const contentType = String(r.headers.get('content-type') || '').toLowerCase()
    if (!contentType.includes('application/json')) return { kind: 'miss' }
    let root
    try {
      root = await r.json()
    } catch {
      return { kind: 'miss' }
    }
    if (!root?.tweetID) return { kind: 'miss' }

    const ext = Array.isArray(root.media_extended) ? root.media_extended : []
    const photos = ext
      .map(m => ({
        url: m?.type === 'image' ? m?.url : m?.thumbnail_url || '',
        width: m?.size?.width,
        height: m?.size?.height,
        altText: m?.altText || '',
      }))
      .filter(m => Boolean(m.url))

    if (photos.length === 0) return { kind: 'no-media' }
    return {
      kind: 'ok',
      data: buildResult({
        tweetId,
        authorName: root.user_name || '',
        authorHandle: root.user_screen_name || '',
        postUrl: root.tweetURL || '',
        text: root.text || '',
        photos,
        requestedPhotoIndex: photoIndex,
        source: 'vxtwitter',
      }),
    }
  }

  const runWithTimeout = fn => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5500)
    const promise = fn(controller.signal).finally(() => clearTimeout(timer))
    return { controller, timer, promise }
  }

  const racers = [runWithTimeout(fetchFromFx), runWithTimeout(fetchFromVx)]
  const raceWinner = await new Promise(resolve => {
    let pending = racers.length
    let sawNoMedia = false
    let settled = false

    const abortOthers = winnerIdx => {
      for (let i = 0; i < racers.length; i++) {
        if (i !== winnerIdx) {
          clearTimeout(racers[i].timer)
          racers[i].controller.abort()
        }
      }
    }

    racers.forEach(({ promise }, idx) => {
      promise
        .then(res => {
          if (settled) return
          if (res.kind === 'ok') {
            settled = true
            abortOthers(idx)
            resolve(res)
            return
          }
          if (res.kind === 'no-media') sawNoMedia = true
        })
        .catch(() => {})
        .finally(() => {
          pending -= 1
          if (!settled && pending === 0) {
            settled = true
            resolve({ kind: sawNoMedia ? 'no-media' : 'miss' })
          }
        })
    })
  })

  if (raceWinner.kind === 'ok') {
    cachePut(tweetId, raceWinner.data, now)
    return { status: 200, data: raceWinner.data }
  }

  if (raceWinner.kind === 'no-media') {
    return {
      status: 422,
      error: 'That X post has no image attached — pick a post with fan art or upload from your device.',
    }
  }

  return {
    status: 404,
    error: 'Could not load that X post (it may be private, deleted, or restricted). You can still upload the image from your device.',
  }
}
