import { createHash } from 'node:crypto'

export const MAX_IMAGE_UPLOAD_BYTES = 350 * 1024 // 358,400 decoded bytes (350 KB)
// Base64 expands binary by 4/3 (~477,867 chars for 350 KB) plus ~30-char data URI header
export const MAX_IMAGE_DATA_URI_CHARS = 480_000

const ALLOWED_RASTER_MIME_MAP = new Map([
  ['image/webp', 'image/webp'],
  ['image/png', 'image/png'],
  ['image/jpeg', 'image/jpeg'],
  ['image/jpg', 'image/jpeg'],
])

/**
 * Computes exact decoded byte length for a base64 string without allocating a Buffer.
 */
export function estimateBase64Bytes(base64Payload) {
  const clean = base64Payload.replace(/\s+/g, '')
  if (!clean) return 0
  let padding = 0
  if (clean.endsWith('==')) padding = 2
  else if (clean.endsWith('=')) padding = 1
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding)
}

/**
 * Strictly parses and decodes a stored raster data URI.
 * Only image/webp, image/png, and image/jpeg are permitted (blocks image/svg+xml, HTML, GIF, etc.).
 * Returns null if invalid, unsupported MIME, or oversized.
 */
export function decodeStoredRasterDataUri(raw, { enforceUploadLimit = false } = {}) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('data:')) return null
  const comma = trimmed.indexOf(',')
  if (comma <= 5 || comma > 64) return null

  const header = trimmed.slice(5, comma).toLowerCase()
  if (!header.endsWith(';base64')) return null
  const rawMime = header.slice(0, -';base64'.length)
  const contentType = ALLOWED_RASTER_MIME_MAP.get(rawMime)
  if (!contentType) return null

  const payload = trimmed.slice(comma + 1).replace(/\s+/g, '')
  if (payload.length < 16 || !/^[A-Za-z0-9+/=]+$/.test(payload)) return null

  const byteLen = estimateBase64Bytes(payload)
  if (byteLen <= 0) return null
  if (enforceUploadLimit && byteLen > MAX_IMAGE_UPLOAD_BYTES) return null

  const buffer = Buffer.from(payload, 'base64')
  if (buffer.length === 0) return null
  if (enforceUploadLimit && buffer.length > MAX_IMAGE_UPLOAD_BYTES) return null

  const hash = createHash('sha256').update(buffer).digest('hex').slice(0, 16)
  return {
    contentType,
    buffer,
    etag: `"${hash}"`,
    version: hash.slice(0, 12),
  }
}

/**
 * Converts a stored `data:image/...` URI into a cache-busted `/api/media/:kind/:id?v=<hash>` URL
 * so bootstrap/API JSON payloads stay tiny and immutable browser/CDN caching busts on every edit.
 * External https:// and static /images/... URLs pass through unchanged.
 */
export function toMediaUrl(kind, id, rawUrl) {
  if (typeof rawUrl !== 'string') return rawUrl
  const trimmed = rawUrl.trim()
  if (!trimmed.startsWith('data:')) return trimmed
  const version = createHash('sha256').update(trimmed).digest('hex').slice(0, 12)
  return `/api/media/${encodeURIComponent(String(kind))}/${encodeURIComponent(String(id))}?v=${version}`
}

/**
 * Returns true if `incomingUrl` points back to this exact record's `/api/media/:kind/:id` URL,
 * allowing PUT updates to preserve the underlying stored image bytes when only metadata changed.
 */
export function isSelfMediaUrl(kind, id, incomingUrl) {
  if (typeof incomingUrl !== 'string') return false
  const trimmed = incomingUrl.trim()
  const prefix = `/api/media/${encodeURIComponent(String(kind))}/${encodeURIComponent(String(id))}`
  return trimmed === prefix || trimmed.startsWith(`${prefix}?`)
}
