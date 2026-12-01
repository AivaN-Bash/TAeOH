export const maxDuration = 60

const DEFAULT_UPSTREAM = 'https://taeoh-spring-api.onrender.com'
const EDGE_CACHE_CONTROL =
  'public, max-age=0, s-maxage=15, stale-while-revalidate=604800, stale-if-error=604800'

/**
 * Vercel Serverless proxy for /api/bootstrap with Global Edge CDN caching.
 * Even when the Render Spring Boot container is asleep, Vercel's CDN serves the last
 * admin-saved songs, merch, and site settings in ~20ms (for up to 7 days via
 * stale-while-revalidate / stale-if-error) while waking Render in the background.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const base = (process.env.VITE_API_BASE_URL || DEFAULT_UPSTREAM).replace(/\/$/, '')

  try {
    const upstreamRes = await fetch(`${base}/api/bootstrap`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(52000),
    })

    if (upstreamRes.ok) {
      const data = await upstreamRes.json()
      res.setHeader('Cache-Control', EDGE_CACHE_CONTROL)
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      return res.status(200).send(JSON.stringify(data))
    }

    // Seamless fallback during rollout if backend hasn't exposed /api/bootstrap yet
    if (upstreamRes.status === 404) {
      const [songsRes, merchRes, copyRes] = await Promise.all([
        fetch(`${base}/api/songs`, { signal: AbortSignal.timeout(25000) }),
        fetch(`${base}/api/merch`, { signal: AbortSignal.timeout(25000) }),
        fetch(`${base}/api/site-copy`, { signal: AbortSignal.timeout(25000) }),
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
