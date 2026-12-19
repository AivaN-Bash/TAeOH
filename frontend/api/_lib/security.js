import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { resolveDatabaseUrl } from './db.js'

const JWT_TTL_MS = Number(process.env.JWT_EXPIRATION_MS) || 86_400_000 // 24h
// Pre-computed bcrypt cost-10 dummy hash so cold starts never block CPU with bcrypt.hashSync()
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy'

// Per-container failed login rate-limit window (matches AuthController.java)
const MAX_FAILED_ATTEMPTS = 8
const WINDOW_MS = 5 * 60 * 1000
const failedAttempts = new Map()

function getJwtSecretBytes() {
  const explicit = (process.env.JWT_SECRET || '').trim()
  if (explicit.length >= 32) {
    return Buffer.from(explicit, 'utf8')
  }
  const seed = explicit || resolveDatabaseUrl() || 'local-dev-only-jwt-secret-key-min-32-chars!!'
  return crypto.createHash('sha256').update(`taeoh-jwt-v1:${seed}`).digest()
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
  if (!token || typeof token !== 'string') return null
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
    if (!claims?.exp || claims.exp <= nowSec) return null
    if (!claims?.sub || claims.role !== 'ROLE_ADMIN') return null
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

export function getClientIp(req) {
  const realIp = req.headers?.['x-real-ip'] || req.headers?.['x-vercel-forwarded-for']
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.split(',')[0].trim()
  }
  const xff = req.headers?.['x-forwarded-for']
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || 'unknown'
}

export function checkLoginRateLimit(ip) {
  const now = Date.now()
  const entry = failedAttempts.get(ip)
  if (entry && now - entry.startMs < WINDOW_MS && entry.count >= MAX_FAILED_ATTEMPTS) {
    return false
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

export function clearLoginFailures(ip) {
  failedAttempts.delete(ip)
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
    const a = Buffer.from(password, 'utf8')
    const b = Buffer.from(envPassword, 'utf8')
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const updatedHash = await bcrypt.hash(envPassword, 10)
      await sql`UPDATE public.admin_users SET password_hash = ${updatedHash} WHERE id = ${admin.id}`
      admin.password_hash = updatedHash
      ok = true
    }
  }

  if (!admin || !ok) return null
  return admin
}

/**
 * O(1) prefix validator for image URLs and data:image URIs — blocks XSS while allowing base64 images.
 */
export function isSafeImageUri(raw) {
  if (typeof raw !== 'string') return false
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 850_000) return false

  if (trimmed.startsWith('data:')) {
    const comma = trimmed.indexOf(',')
    if (comma <= 5 || comma > 64) return false
    const header = trimmed.slice(0, comma).toLowerCase()
    return (
      header === 'data:image/webp;base64' ||
      header === 'data:image/png;base64' ||
      header === 'data:image/jpeg;base64' ||
      header === 'data:image/jpg;base64' ||
      header === 'data:image/gif;base64'
    )
  }

  if (trimmed.includes('<') || trimmed.includes('>') || trimmed.includes('"') || /\s/.test(trimmed)) {
    return false
  }
  const lower = trimmed.toLowerCase()
  return (
    (lower.startsWith('/') && !lower.startsWith('//')) ||
    lower.startsWith('https://') ||
    lower.startsWith('http://')
  )
}
