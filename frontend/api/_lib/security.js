import crypto from 'node:crypto'
import { estimateBase64Bytes, MAX_IMAGE_DATA_URI_CHARS, MAX_IMAGE_UPLOAD_BYTES } from './media.js'
import bcrypt from 'bcryptjs'
import { resolveDatabaseUrl } from './db.js'

const JWT_TTL_MS = Number(process.env.JWT_EXPIRATION_MS) || 86_400_000 // 24h
// Pre-computed bcrypt cost-10 dummy hash so cold starts never block CPU with bcrypt.hashSync()
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'

// Login rate-limit window (matches AuthController.java) — enforced in-memory + PostgreSQL across all serverless containers
const MAX_FAILED_ATTEMPTS = 8
const WINDOW_MS = 5 * 60 * 1000
const failedAttempts = new Map()

function getJwtSecretBytes() {
  const isProd = Boolean(process.env.VERCEL || process.env.NODE_ENV === 'production')
  const explicit = (process.env.JWT_SECRET || '').trim()
  if (explicit) {
    if (explicit.length >= 32) {
      return Buffer.from(explicit, 'utf8')
    }
    if (isProd) {
      throw new Error('JWT_SECRET must be at least 32 characters in production')
    }
    return crypto.createHash('sha256').update(`taeoh-jwt-v1:${explicit}`).digest()
  }
  const dbSeed = resolveDatabaseUrl()
  if (dbSeed) {
    return crypto.createHash('sha256').update(`taeoh-jwt-v1:${dbSeed}`).digest()
  }
  // Fail closed in production so tokens can never be signed with a public repository fallback string
  if (isProd) {
    throw new Error('JWT_SECRET or DATABASE_URL must be configured in production')
  }
  return crypto
    .createHash('sha256')
    .update('taeoh-jwt-v1:local-dev-only-jwt-secret-key-min-32-chars!!')
    .digest()
}

function base64UrlEncode(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)
  return Buffer.from(padded, 'base64')
}

export function generateJwt(username, role = 'ROLE_ADMIN') {
  const nowSec = Math.floor(Date.now() / 1000)
  const expSec = Math.floor((Date.now() + JWT_TTL_MS) / 1000)
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: username,
      role,
      iat: nowSec,
      exp: expSec,
    })
  )
  const signingInput = `${header}.${payload}`
  const sig = crypto
    .createHmac('sha256', getJwtSecretBytes())
    .update(signingInput)
    .digest()
  return `${signingInput}.${base64UrlEncode(sig)}`
}

export function verifyAdminJwt(token) {
  if (!token || typeof token !== 'string' || token.length > 4096) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const [headerB64, payloadB64, sigB64] = parts
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'))
    if (header?.alg !== 'HS256') return null

    const expectedSig = crypto
      .createHmac('sha256', getJwtSecretBytes())
      .update(`${headerB64}.${payloadB64}`)
      .digest()
    const actualSig = base64UrlDecode(sigB64)
    if (expectedSig.length !== actualSig.length || !crypto.timingSafeEqual(expectedSig, actualSig)) {
      return null
    }

    const claims = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'))
    const nowSec = Math.floor(Date.now() / 1000)
    if (typeof claims?.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp <= nowSec) {
      return null
    }
    if (typeof claims?.nbf === 'number' && claims.nbf > nowSec + 60) {
      return null
    }
    if (typeof claims?.sub !== 'string' || !claims.sub.trim() || claims.role !== 'ROLE_ADMIN') {
      return null
    }
    return claims
  } catch {
    return null
  }
}

export function requireAdmin(req, res) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || ''
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    const claims = verifyAdminJwt(token)
    if (claims) return claims
  }
  res.status(401).json({ error: 'Unauthorized — please Sign Out and Sign In again.' })
  return null
}

/**
 * Extracts client IP prioritizing trusted Vercel Edge headers first so clients cannot spoof
 * X-Real-IP / X-Forwarded-For to bypass login brute-force protection.
 */
export function getClientIp(req) {
  const vercelIp = req.headers?.['x-vercel-forwarded-for']
  if (typeof vercelIp === 'string' && vercelIp.trim()) {
    return vercelIp.split(',')[0].trim()
  }
  const realIp = req.headers?.['x-real-ip']
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.split(',')[0].trim()
  }
  const xff = req.headers?.['x-forwarded-for']
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || 'unknown'
}

function hashIpForRateLimit(ip) {
  return crypto.createHash('sha256').update(`taeoh-rl-v1:${String(ip || 'unknown')}`).digest('hex')
}

export function checkLoginRateLimit(ip) {
  const now = Date.now()
  const entry = failedAttempts.get(ip)
  if (entry && now - entry.startMs < WINDOW_MS && entry.count >= MAX_FAILED_ATTEMPTS) {
    return false
  }
  return true
}

/**
 * Distributed PostgreSQL + in-memory rate limit check so parallel brute-force attempts across
 * separate Vercel Serverless instances share one lockout window.
 */
export async function checkLoginRateLimitDistributed(sql, ip) {
  if (!checkLoginRateLimit(ip)) return false
  if (!sql) return true
  try {
    const ipHash = hashIpForRateLimit(ip)
    const rows = await sql`
      SELECT fail_count, EXTRACT(EPOCH FROM (NOW() - window_start)) * 1000 AS age_ms
      FROM public.auth_rate_limits
      WHERE ip_hash = ${ipHash}
      LIMIT 1
    `
    const row = rows[0]
    if (row && Number(row.age_ms) < WINDOW_MS && Number(row.fail_count) >= MAX_FAILED_ATTEMPTS) {
      failedAttempts.set(ip, {
        count: Number(row.fail_count),
        startMs: Date.now() - Math.max(0, Number(row.age_ms)),
      })
      return false
    }
  } catch {
    // Fall back safely to in-memory check if table isn't migrated yet
  }
  return true
}

export function recordLoginFailure(ip) {
  const now = Date.now()
  if (failedAttempts.size >= 2048) {
    for (const [k, v] of failedAttempts.entries()) {
      if (now - v.startMs >= WINDOW_MS) failedAttempts.delete(k)
    }
    if (failedAttempts.size >= 2048) failedAttempts.clear()
  }
  const prev = failedAttempts.get(ip)
  if (!prev || now - prev.startMs >= WINDOW_MS) {
    failedAttempts.set(ip, { count: 1, startMs: now })
  } else {
    failedAttempts.set(ip, { count: prev.count + 1, startMs: prev.startMs })
  }
}

export async function recordLoginFailureDistributed(sql, ip) {
  recordLoginFailure(ip)
  if (!sql) return
  try {
    const ipHash = hashIpForRateLimit(ip)
    await sql`
      INSERT INTO public.auth_rate_limits (ip_hash, fail_count, window_start)
      VALUES (${ipHash}, 1, NOW())
      ON CONFLICT (ip_hash) DO UPDATE
      SET
        fail_count = CASE
          WHEN public.auth_rate_limits.window_start < NOW() - INTERVAL '5 minutes' THEN 1
          ELSE public.auth_rate_limits.fail_count + 1
        END,
        window_start = CASE
          WHEN public.auth_rate_limits.window_start < NOW() - INTERVAL '5 minutes' THEN NOW()
          ELSE public.auth_rate_limits.window_start
        END
    `
  } catch {
    // Non-blocking: in-memory counter already recorded
  }
}

export function clearLoginFailures(ip) {
  failedAttempts.delete(ip)
}

export async function clearLoginFailuresDistributed(sql, ip) {
  clearLoginFailures(ip)
  if (!sql) return
  try {
    const ipHash = hashIpForRateLimit(ip)
    await sql`DELETE FROM public.auth_rate_limits WHERE ip_hash = ${ipHash}`
  } catch {
    // Non-blocking cleanup
  }
}

export async function verifyAdminCredentials(sql, username, password) {
  const defaultUsername = (process.env.ADMIN_USERNAME || 'admin').trim()
  const envPassword = (process.env.ADMIN_PASSWORD || '').trim()
  const hasRealEnvPassword = Boolean(envPassword && envPassword !== 'change-me-in-env')

  const rows = await sql`
    SELECT id, username, password_hash, role
    FROM public.admin_users
    WHERE username = ${username}
    LIMIT 1
  `
  let admin = rows[0] || null

  // First-boot auto-seed if admin user doesn't exist yet and ADMIN_PASSWORD is configured
  if (!admin && username === defaultUsername && hasRealEnvPassword) {
    const newHash = await bcrypt.hash(envPassword, 10)
    const inserted = await sql`
      INSERT INTO public.admin_users (username, password_hash, role, created_at)
      VALUES (${defaultUsername}, ${newHash}, 'ROLE_ADMIN', NOW())
      ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash
      RETURNING id, username, password_hash, role
    `
    admin = inserted[0] || null
  }

  // Single BCrypt verification in the common path (constant-time dummy check for unknown usernames)
  const hashToCheck = admin ? admin.password_hash : DUMMY_BCRYPT_HASH
  let ok = await bcrypt.compare(password, hashToCheck)

  // If ADMIN_PASSWORD was rotated in env, verify against envPassword and sync DB hash once
  if (!ok && admin && username === defaultUsername && hasRealEnvPassword) {
    const a = crypto.createHash('sha256').update(Buffer.from(password, 'utf8')).digest()
    const b = crypto.createHash('sha256').update(Buffer.from(envPassword, 'utf8')).digest()
    if (crypto.timingSafeEqual(a, b)) {
      const updatedHash = await bcrypt.hash(envPassword, 10)
      await sql`UPDATE public.admin_users SET password_hash = ${updatedHash} WHERE id = ${admin.id}`
      admin.password_hash = updatedHash
      ok = true
    }
  }

  if (!admin || !ok) return null
  return admin
}

function hasUnsafeUrlChars(str) {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i)
    if (code <= 0x20 || code === 0x7f || code === 0x3c || code === 0x3e || code === 0x22 || code === 0x27) {
      return true
    }
  }
  return false
}

/**
 * Strict URL validator for external links (merch forms, event CTAs, artist credit links).
 * Rejects javascript:, data:, protocol-relative //, control characters, and malformed URLs.
 */
export function isSafeHttpUrl(raw, { allowRelativePath = false, maxLen = 1000 } = {}) {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > maxLen || hasUnsafeUrlChars(trimmed)) return false

  if (allowRelativePath && trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('\\')
  }

  try {
    const parsed = new URL(trimmed)
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname)
  } catch {
    return false
  }
}

/**
 * Strict raster-only validator for image URLs and data:image URIs — blocks image/svg+xml & HTML XSS,
 * enforces the 350 KB decoded byte ceiling on uploaded data URIs, and allows safe /relative or http(s) URLs.
 */
export function isSafeImageUri(raw, maxBytes = MAX_IMAGE_UPLOAD_BYTES) {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (!trimmed) return false

  if (trimmed.startsWith('data:')) {
    if (trimmed.length > MAX_IMAGE_DATA_URI_CHARS) return false
    const comma = trimmed.indexOf(',')
    if (comma <= 5 || comma > 64) return false
    const header = trimmed.slice(0, comma).toLowerCase()
    const allowedHeader =
      header === 'data:image/webp;base64' ||
      header === 'data:image/png;base64' ||
      header === 'data:image/jpeg;base64' ||
      header === 'data:image/jpg;base64'
    if (!allowedHeader) return false
    const payload = trimmed.slice(comma + 1)
    if (payload.length < 16 || !/^[A-Za-z0-9+/=\r\n]+$/.test(payload)) return false
    const decodedBytes = estimateBase64Bytes(payload)
    return decodedBytes > 0 && decodedBytes <= maxBytes
  }

  return isSafeHttpUrl(trimmed, { allowRelativePath: true, maxLen: 2048 })
}
