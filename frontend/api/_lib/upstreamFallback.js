const DEFAULT_RENDER_UPSTREAM = 'https://taeoh-spring-api.onrender.com'

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * Plan-B Zero-Downtime Proxy:
 * Only used if DATABASE_URL has not yet been configured in Vercel Environment Variables.
 * Transparently forwards public and admin requests to Render so nothing ever breaks during setup.
 */
export async function proxyToRenderFallback(req, res, cleanPathAndQuery) {
  const base = (
    process.env.LEGACY_UPSTREAM_API_URL ||
    process.env.VITE_API_BASE_URL ||
    DEFAULT_RENDER_UPSTREAM
  ).replace(/\/$/, '')

  const url = `${base}${cleanPathAndQuery}`
  const method = req.method || 'GET'
  const headers = { Accept: 'application/json' }

  if (req.headers?.authorization) {
    headers.Authorization = req.headers.authorization
  }
  if (req.headers?.['content-type']) {
    headers['Content-Type'] = req.headers['content-type']
  } else if (method !== 'GET' && method !== 'HEAD' && req.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let bodyPayload
  if (method !== 'GET' && method !== 'HEAD' && req.body !== undefined && req.body !== null) {
    bodyPayload = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const upstream = await fetch(url, {
        method,
        headers,
        body: bodyPayload,
        signal: AbortSignal.timeout(attempt === 0 ? 13000 : 10000),
      })

      if ((upstream.status === 502 || upstream.status === 503 || upstream.status === 504) && attempt === 0) {
        await sleep(1500)
        continue
      }

      if (upstream.status === 204) {
        return res.status(204).end()
      }

      const text = await upstream.text()
      const ct = upstream.headers.get('content-type') || 'application/json; charset=utf-8'
      res.setHeader('Content-Type', ct)
      res.setHeader('X-TAeOH-Engine', 'render-fallback')
      return res.status(upstream.status).send(text)
    } catch {
      if (attempt === 0) {
        await sleep(1500)
        continue
      }
      res.setHeader('Cache-Control', 'no-store')
      return res.status(503).json({ error: 'Upstream API is waking up — please retry in a few seconds.' })
    }
  }
}
