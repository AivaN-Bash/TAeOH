export const maxDuration = 60

const DEFAULT_UPSTREAM = 'https://taeoh-spring-api.onrender.com'
const EDGE_CACHE_CONTROL =
  'public, max-age=0, s-maxage=15, stale-while-revalidate=604800, stale-if-error=604800'

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function fetchBootstrapWithWakeRetry(base) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`${base}/api/bootstrap`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(attempt === 0 ? 32000 : 22000),
    })
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      if (attempt === 0) {
        await sleep(3500)
        continue
      }
    }
    return res
  }
  throw new Error('Upstream unavailable')
}

/**
 * Vercel Serverless proxy for /api/bootstrap with Global Edge CDN caching & 4-tier resilience:
 * - Plan A: Single round-trip /api/bootstrap cached at Edge (s-maxage=15, SWR/SIE=7 days).
 * - Plan B: Automatic 3.5s wake retry if Render returns transient 502/503/504 during container boot.
 * - Plan C: Legacy 3-endpoint bundle fallback if /api/bootstrap returns 404 during rollout.
 * - Plan D: Returns 503 with no-store so Vercel CDN keeps serving the last good 200 snapshot.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const base = (process.env.VITE_API_BASE_URL || DEFAULT_UPSTREAM).replace(/\/$/, '')

  try {
    const upstreamRes = await fetchBootstrapWithWakeRetry(base)

    if (upstreamRes.ok) {
      const data = await upstreamRes.json()
      res.setHeader('Cache-Control', EDGE_CACHE_CONTROL)
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      return res.status(200).send(JSON.stringify(data))
    }

    if (upstreamRes.status === 404) {
      const [songsRes, merchRes, copyRes] = await Promise.all([
        fetch(`${base}/api/songs`, { signal: AbortSignal.timeout(22000) }),
        fetch(`${base}/api/merch`, { signal: AbortSignal.timeout(22000) }),
        fetch(`${base}/api/site-copy`, { signal: AbortSignal.timeout(22000) }),
      ])

      if (songsRes.ok && merchRes.ok) {
        const [songs, merch, siteCopy] = await Promise.all([
          songsRes.json(),
          merchRes.json(),
          copyRes.ok ? copyRes.json() : Promise.resolve({}),
        ])
        res.setHeader('Cache-Control', EDGE_CACHE_CONTROL)
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        return res.status(200).send(
          JSON.stringify({ songs, merch, siteCopy, generatedAt: Date.now() })
        )
      }
    }

    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).json({ error: `Upstream unavailable (${upstreamRes.status})` })
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(503).json({ error: 'Backend waking up' })
  }
}
