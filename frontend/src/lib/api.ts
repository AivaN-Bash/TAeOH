import { SEED_MERCH, SEED_SONGS } from '@/data/seed'
import type { UpcomingEvent } from '@/data/siteCopy'
import type {
  AuthResponse,
  CreateMerchPayload,
  CreateSongPayload,
  GalleryItem,
  GalleryItemPayload,
  MerchItem,
  Song,
} from '@/types'

const LEGACY_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
// In production on Vercel, always use same-origin Vercel Serverless (sin1 + Neon) first!
// In local Vite dev (localhost:5173), use VITE_API_BASE_URL if provided.
const PRIMARY_API_BASE = import.meta.env.DEV ? LEGACY_API_BASE : ''
const TOKEN_KEY = 'taeoh_admin_jwt'
const SNAPSHOT_KEY = 'taeoh_catalog_snapshot_v1'
const LAST_ADMIN_WRITE_KEY = 'taeoh_last_admin_write_at'

function getLastAdminWriteAt(): number {
  try {
    const raw = localStorage.getItem(LAST_ADMIN_WRITE_KEY)
    const ts = raw ? Number(raw) : 0
    return Number.isFinite(ts) ? ts : 0
  } catch {
    return 0
  }
}

export interface CatalogSnapshot {
  songs: Song[]
  merch: MerchItem[]
  upcomingEvents?: UpcomingEvent[]
  galleryItems?: GalleryItem[]
  siteCopy: Record<string, string>
  savedAt: number
}

export interface BootstrapPayload {
  songs: Song[]
  merch: MerchItem[]
  upcomingEvents?: UpcomingEvent[]
  galleryItems?: GalleryItem[]
  siteCopy: Record<string, string>
  generatedAt?: number
}

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

/**
 * Checks whether a stored admin JWT exists and has not expired yet (client-side exp peek).
 * Automatically clears expired tokens so stale sessions never trigger ghost 401 requests.
 */
export function hasValidStoredToken(): boolean {
  const token = getStoredToken()
  if (!token) return false
  const parts = token.split('.')
  if (parts.length !== 3) {
    setStoredToken(null)
    return false
  }
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '==='.slice((b64.length + 3) % 4)
    const payload = JSON.parse(atob(padded)) as { exp?: number }
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now() + 5000) {
      setStoredToken(null)
      return false
    }
    return true
  } catch {
    setStoredToken(null)
    return false
  }
}

/**
 * Cross-browser AbortController timeout compatible with iOS Safari 12-15 and in-app WebViews
 * where AbortSignal.timeout() is not available.
 */
function createTimeoutController(timeoutMs: number): {
  signal: AbortSignal
  cancel: () => void
} {
  const controller = new AbortController()
  const timerId = window.setTimeout(() => controller.abort(), timeoutMs)
  return {
    signal: controller.signal,
    cancel: () => window.clearTimeout(timerId),
  }
}

export const AUTH_EXPIRED_EVENT = 'taeoh:auth-expired'

function notifyAuthExpired() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT))
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token)
    } else {
      localStorage.removeItem(TOKEN_KEY)
    }
  } catch {
    // Ignore storage restriction errors
  }
}

/**
 * Synchronously reads the last real catalog & settings snapshot from localStorage
 * so the site renders the exact latest admin state in 0ms even when the backend is asleep.
 */
export function readCachedSnapshot(): CatalogSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CatalogSnapshot>
    if (!Array.isArray(parsed.songs) || !Array.isArray(parsed.merch)) {
      return null
    }
    return {
      songs: parsed.songs,
      merch: parsed.merch,
      ...(Array.isArray(parsed.upcomingEvents) ? { upcomingEvents: parsed.upcomingEvents } : {}),
      ...(Array.isArray(parsed.galleryItems) ? { galleryItems: parsed.galleryItems } : {}),
      siteCopy: parsed.siteCopy && typeof parsed.siteCopy === 'object' ? parsed.siteCopy : {},
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    }
  } catch {
    return null
  }
}

export function writeCachedSnapshot(partial: {
  songs?: Song[]
  merch?: MerchItem[]
  upcomingEvents?: UpcomingEvent[]
  galleryItems?: GalleryItem[]
  siteCopy?: Record<string, string>
}) {
  const hasAll =
    partial.songs !== undefined &&
    partial.merch !== undefined &&
    partial.upcomingEvents !== undefined &&
    partial.galleryItems !== undefined &&
    partial.siteCopy !== undefined
  const prev = hasAll ? null : readCachedSnapshot()
  const resolvedUpcoming = partial.upcomingEvents !== undefined ? partial.upcomingEvents : prev?.upcomingEvents
  const resolvedGallery = partial.galleryItems !== undefined ? partial.galleryItems : prev?.galleryItems
  const next: CatalogSnapshot = {
    songs: partial.songs ?? prev?.songs ?? SEED_SONGS,
    merch: partial.merch ?? prev?.merch ?? SEED_MERCH,
    ...(resolvedUpcoming !== undefined ? { upcomingEvents: resolvedUpcoming } : {}),
    ...(resolvedGallery !== undefined ? { galleryItems: resolvedGallery } : {}),
    siteCopy: partial.siteCopy ?? prev?.siteCopy ?? {},
    savedAt: Date.now(),
  }
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next))
  } catch {
    // If large base64 data URIs exceed localStorage quota, store a compact fallback stripping data URIs
    try {
      const compact: CatalogSnapshot = {
        songs: next.songs.map(s => ({
          ...s,
          coverUrl: s.coverUrl?.startsWith('data:') ? '/images/Song_1.jpg' : s.coverUrl,
        })),
        merch: next.merch.map(m => ({
          ...m,
          imageUrl: m.imageUrl?.startsWith('data:') ? '/images/Merch_1.jpg' : m.imageUrl,
        })),
        ...(next.upcomingEvents
          ? {
              upcomingEvents: next.upcomingEvents.map(ev => ({
                ...ev,
                imageUrl: ev.imageUrl?.startsWith('data:') ? '/images/Song_1.jpg' : ev.imageUrl,
              })),
            }
          : {}),
        ...(next.galleryItems
          ? {
              galleryItems: next.galleryItems.map(g => ({
                ...g,
                imageUrl: g.imageUrl?.startsWith('data:') ? '/images/Body.jpg' : g.imageUrl,
              })),
            }
          : {}),
        siteCopy: Object.fromEntries(
          Object.entries(next.siteCopy).filter(([, v]) => typeof v === 'string' && !v.startsWith('data:'))
        ),
        savedAt: next.savedAt,
      }
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(compact))
    } catch {
      // Ignore if storage is completely unavailable
    }
  }
}

let edgeRefreshTimer: number | null = null

/**
 * Stamps the exact admin write timestamp locally and warms Vercel's Edge /api/bootstrap
 * cache once at 5.5s (right after s-maxage=5 expires) so newly added/edited Merch, Songs,
 * Gallery, and Site Settings refresh cleanly without redundant Serverless/Neon invocations.
 */
export function scheduleEdgeCacheRefresh() {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(LAST_ADMIN_WRITE_KEY, String(Date.now()))
  } catch {
    // Ignore storage errors
  }
  if (edgeRefreshTimer !== null) window.clearTimeout(edgeRefreshTimer)
  edgeRefreshTimer = window.setTimeout(() => {
    edgeRefreshTimer = null
    fetch('/api/bootstrap', { headers: { Accept: 'application/json' } }).catch(() => {})
  }, 5500)
}

/**
 * Proactively wakes up the Vercel (sin1) + Neon database connection when Admin Studio opens
 * so Sign In / Save responds in ~50-120ms with zero cold-wake wait.
 */
export function prewarmBackend() {
  const url = PRIMARY_API_BASE ? `${PRIMARY_API_BASE}/api/health` : '/api/health'
  fetch(url).catch(() => {})
}

function isTransientGatewayStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504
}

async function sleep(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, ms))
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || ''
  if (contentType && !/\bjson\b/i.test(contentType)) {
    throw new Error(`HTTP ${res.status}: Unexpected non-JSON response`)
  }
  try {
    return (await res.json()) as T
  } catch {
    throw new Error(`HTTP ${res.status}: Unexpected non-JSON response`)
  }
}

function createAbortError(signal: AbortSignal): Error {
  const reason = (signal as AbortSignal & { reason?: unknown }).reason
  if (reason instanceof Error) return reason
  try {
    return new DOMException('The operation was aborted.', 'AbortError')
  } catch {
    const err = new Error('The operation was aborted.')
    err.name = 'AbortError'
    return err
  }
}

async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  options?: { baseOverride?: string; timeoutMs?: number; retriesOnWake?: number }
): Promise<T> {
  if (init?.signal?.aborted) {
    throw createAbortError(init.signal)
  }

  const base = options?.baseOverride !== undefined ? options.baseOverride : PRIMARY_API_BASE
  const timeoutMs = options?.timeoutMs ?? 28000
  const maxRetries = options?.retriesOnWake ?? 1
  const token = getStoredToken()

  const isAdminPath = path.startsWith('/api/admin/')
  const isSameOriginOrPrimary = base === '' || base === PRIMARY_API_BASE
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init?.headers as Record<string, string>),
  }
  if (token && isSameOriginOrPrimary && isAdminPath) {
    headers.Authorization = `Bearer ${token}`
  }

  let lastErr: unknown
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (init?.signal?.aborted) {
      throw createAbortError(init.signal)
    }
    const timeout = init?.signal ? null : createTimeoutController(timeoutMs)
    try {
      const res = await fetch(`${base}${path}`, {
        ...init,
        headers,
        signal: init?.signal ?? timeout?.signal,
      })

      if (!res.ok) {
        if (!init?.signal?.aborted && attempt < maxRetries && isTransientGatewayStatus(res.status)) {
          await sleep(1600 * (attempt + 1))
          continue
        }
        const text = await res.text().catch(() => res.statusText)
        if ((res.status === 401 || res.status === 403) && isAdminPath) {
          setStoredToken(null)
          notifyAuthExpired()
          throw new Error(`HTTP ${res.status}: Session expired — please Sign Out and Sign In again.`)
        }
        let cleanMsg = text
        try {
          const parsed = JSON.parse(text) as { error?: string }
          if (parsed?.error) cleanMsg = parsed.error
        } catch {
          // Plain text body
        }
        throw new Error(`HTTP ${res.status}${cleanMsg ? `: ${cleanMsg.slice(0, 140)}` : ''}`)
      }

      if (res.status === 204) {
        return undefined as T
      }

      return await parseJsonResponse<T>(res)
    } catch (err) {
      if (init?.signal?.aborted) {
        throw err instanceof Error ? err : createAbortError(init.signal)
      }
      lastErr = err
      const isHttpAuthOrClientErr =
        err instanceof Error && /^HTTP (4\d\d):/.test(err.message)
      const isNonJsonErr =
        err instanceof Error && err.message.includes('Unexpected non-JSON response')
      if (isHttpAuthOrClientErr || isNonJsonErr || attempt >= maxRetries) {
        break
      }
      await sleep(1600 * (attempt + 1))
    } finally {
      timeout?.cancel()
    }
  }

  // Plan-C Safety Net: for public GET reads only, try legacy upstream once if same-origin fails
  const method = (init?.method || 'GET').toUpperCase()
  const isAuthError = lastErr instanceof Error && /^HTTP (401|403|400|404|429):/.test(lastErr.message)
  if (!init?.signal?.aborted && !isAuthError && !isAdminPath && method === 'GET' && base === '' && LEGACY_API_BASE) {
    const fbTimeout = init?.signal ? null : createTimeoutController(35000)
    try {
      const fallbackRes = await fetch(`${LEGACY_API_BASE}${path}`, {
        ...init,
        headers,
        signal: init?.signal ?? fbTimeout?.signal,
      })
      if (fallbackRes.ok) {
        if (fallbackRes.status === 204) return undefined as T
        return await parseJsonResponse<T>(fallbackRes)
      }
    } catch {
      // Keep primary error
    } finally {
      fbTimeout?.cancel()
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Network error')
}

async function fetchDirectLegacyBundle(): Promise<BootstrapPayload> {
  const [songs, merch, upcomingEvents, galleryItems, siteCopy] = await Promise.all([
    apiFetch<Song[]>('/api/songs', undefined, { timeoutMs: 25000, retriesOnWake: 0 }),
    apiFetch<MerchItem[]>('/api/merch', undefined, { timeoutMs: 25000, retriesOnWake: 0 }),
    apiFetch<UpcomingEvent[]>('/api/upcoming-events', undefined, {
      timeoutMs: 25000,
      retriesOnWake: 0,
    }).catch(() => undefined),
    apiFetch<GalleryItem[]>('/api/gallery', undefined, {
      timeoutMs: 25000,
      retriesOnWake: 0,
    }).catch(() => undefined),
    apiFetch<Record<string, string>>('/api/site-copy', undefined, {
      timeoutMs: 25000,
      retriesOnWake: 0,
    }).catch(() => ({})),
  ])
  return {
    songs,
    merch,
    ...(Array.isArray(upcomingEvents) ? { upcomingEvents } : {}),
    ...(Array.isArray(galleryItems) ? { galleryItems } : {}),
    siteCopy,
    generatedAt: Date.now(),
  }
}

type BootstrapResult = {
  data: BootstrapPayload
  source: 'api' | 'edge' | 'cache' | 'local'
  needsDirectConfirm?: boolean
}

const inFlightBootstrap = new Map<boolean, Promise<BootstrapResult>>()

/**
 * Fetches songs, merch, and siteCopy in a single round-trip:
 * 1. Hits same-origin /api/bootstrap first (served in ~20ms from Vercel Edge CDN even when Render is asleep!).
 * 2. If API_BASE is configured and Edge isn't primed yet, falls back to direct API_BASE/api/bootstrap
 *    (or legacy 3-endpoint bundle during rollout).
 * Concurrent calls with the same bypassEdgeCache mode share a single in-flight Promise.
 */
export function fetchBootstrap(options?: {
  directOnly?: boolean
  timeoutMs?: number
}): Promise<BootstrapResult> {
  const timeoutMs = options?.timeoutMs ?? 12000
  const lastWriteAt = getLastAdminWriteAt()
  const recentAdminWrite = Date.now() - lastWriteAt < 45_000
  const bypassEdgeCache = Boolean(options?.directOnly) || recentAdminWrite

  const existing = inFlightBootstrap.get(bypassEdgeCache)
  if (existing) return existing

  const bootstrapPath = bypassEdgeCache ? `/api/bootstrap?_t=${Date.now()}` : '/api/bootstrap'

  const run = async (): Promise<BootstrapResult> => {
    try {
      const primaryData = await apiFetch<BootstrapPayload>(bootstrapPath, undefined, {
        baseOverride: PRIMARY_API_BASE,
        timeoutMs,
        retriesOnWake: 1,
      })
      if (Array.isArray(primaryData?.songs) && Array.isArray(primaryData?.merch)) {
        const isOlderThanWrite =
          lastWriteAt > 0 &&
          typeof primaryData.generatedAt === 'number' &&
          primaryData.generatedAt + 1500 < lastWriteAt

        if (!isOlderThanWrite || bypassEdgeCache) {
          writeCachedSnapshot({
            songs: primaryData.songs,
            merch: primaryData.merch,
            ...(Array.isArray(primaryData.upcomingEvents) ? { upcomingEvents: primaryData.upcomingEvents } : {}),
            ...(Array.isArray(primaryData.galleryItems) ? { galleryItems: primaryData.galleryItems } : {}),
            siteCopy: primaryData.siteCopy ?? {},
          })
          return {
            data: {
              songs: primaryData.songs,
              merch: primaryData.merch,
              ...(Array.isArray(primaryData.upcomingEvents) ? { upcomingEvents: primaryData.upcomingEvents } : {}),
              ...(Array.isArray(primaryData.galleryItems) ? { galleryItems: primaryData.galleryItems } : {}),
              siteCopy: primaryData.siteCopy ?? {},
              generatedAt: primaryData.generatedAt,
            },
            source: bypassEdgeCache ? 'api' : 'edge',
            needsDirectConfirm: false,
          }
        }
      }
    } catch {
      // Fall through to legacy upstream or localStorage snapshot
    }

    if (LEGACY_API_BASE && LEGACY_API_BASE !== PRIMARY_API_BASE) {
      try {
        const directData = await apiFetch<BootstrapPayload>('/api/bootstrap', undefined, {
          baseOverride: LEGACY_API_BASE,
          timeoutMs,
          retriesOnWake: 0,
        })
        if (Array.isArray(directData?.songs) && Array.isArray(directData?.merch)) {
          writeCachedSnapshot({
            songs: directData.songs,
            merch: directData.merch,
            ...(Array.isArray(directData.upcomingEvents) ? { upcomingEvents: directData.upcomingEvents } : {}),
            ...(Array.isArray(directData.galleryItems) ? { galleryItems: directData.galleryItems } : {}),
            siteCopy: directData.siteCopy ?? {},
          })
          return {
            data: {
              songs: directData.songs,
              merch: directData.merch,
              ...(Array.isArray(directData.upcomingEvents) ? { upcomingEvents: directData.upcomingEvents } : {}),
              ...(Array.isArray(directData.galleryItems) ? { galleryItems: directData.galleryItems } : {}),
              siteCopy: directData.siteCopy ?? {},
              generatedAt: directData.generatedAt,
            },
            source: 'api',
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('HTTP 404')) {
          try {
            const legacy = await fetchDirectLegacyBundle()
            writeCachedSnapshot(legacy)
            return { data: legacy, source: 'api' }
          } catch {
            // Fall through to cached snapshot
          }
        }
      }
    }

    const cached = readCachedSnapshot()
    if (cached) {
      return {
        data: {
          songs: cached.songs,
          merch: cached.merch,
          ...(Array.isArray(cached.upcomingEvents) ? { upcomingEvents: cached.upcomingEvents } : {}),
          ...(Array.isArray(cached.galleryItems) ? { galleryItems: cached.galleryItems } : {}),
          siteCopy: cached.siteCopy,
          generatedAt: cached.savedAt,
        },
        source: 'cache',
      }
    }

    return {
      data: { songs: SEED_SONGS, merch: SEED_MERCH, siteCopy: {} },
      source: 'local',
    }
  }

  let task!: Promise<BootstrapResult>
  task = run().finally(() => {
    if (inFlightBootstrap.get(bypassEdgeCache) === task) {
      inFlightBootstrap.delete(bypassEdgeCache)
    }
  })
  inFlightBootstrap.set(bypassEdgeCache, task)
  return task
}

export async function fetchSongs(): Promise<{ songs: Song[]; source: 'api' | 'local' }> {
  try {
    const songs = await apiFetch<Song[]>('/api/songs')
    writeCachedSnapshot({ songs })
    return { songs, source: 'api' }
  } catch {
    const cached = readCachedSnapshot()
    return { songs: cached?.songs ?? SEED_SONGS, source: cached ? 'api' : 'local' }
  }
}

export async function fetchMerch(): Promise<{ merch: MerchItem[]; source: 'api' | 'local' }> {
  try {
    const merch = await apiFetch<MerchItem[]>('/api/merch')
    writeCachedSnapshot({ merch })
    return { merch, source: 'api' }
  } catch {
    const cached = readCachedSnapshot()
    return { merch: cached?.merch ?? SEED_MERCH, source: cached ? 'api' : 'local' }
  }
}

export async function loginAdmin(username: string, password: string): Promise<AuthResponse> {
  const data = await apiFetch<AuthResponse>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    },
    { timeoutMs: 45000, retriesOnWake: 2 }
  )
  setStoredToken(data.token)
  return data
}

export async function createSong(payload: CreateSongPayload): Promise<Song> {
  const created = await apiFetch<Song>(
    '/api/admin/songs',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, retriesOnWake: 0 }
  )
  scheduleEdgeCacheRefresh()
  return created
}

export async function updateSong(id: number, payload: CreateSongPayload): Promise<Song> {
  const updated = await apiFetch<Song>(
    `/api/admin/songs/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return updated
}

export async function deleteSong(id: number): Promise<void> {
  await apiFetch<void>(
    `/api/admin/songs/${id}`,
    {
      method: 'DELETE',
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
}

export async function toggleSongFeatured(id: number, featured: boolean): Promise<Song> {
  const updated = await apiFetch<Song>(
    `/api/admin/songs/${id}/featured`,
    {
      method: 'PATCH',
      body: JSON.stringify({ featured }),
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return updated
}

export async function updateSongOrder(id: number, displayOrder: number): Promise<Song> {
  const updated = await apiFetch<Song>(
    `/api/admin/songs/${id}/order`,
    {
      method: 'PATCH',
      body: JSON.stringify({ displayOrder }),
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return updated
}

export async function createMerch(payload: CreateMerchPayload): Promise<MerchItem> {
  const created = await apiFetch<MerchItem>(
    '/api/admin/merch',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, retriesOnWake: 0 }
  )
  scheduleEdgeCacheRefresh()
  return created
}

export async function updateMerch(id: number, payload: CreateMerchPayload): Promise<MerchItem> {
  const updated = await apiFetch<MerchItem>(
    `/api/admin/merch/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return updated
}

export async function toggleMerchFeatured(id: number, featured: boolean): Promise<MerchItem> {
  const updated = await apiFetch<MerchItem>(
    `/api/admin/merch/${id}/featured`,
    {
      method: 'PATCH',
      body: JSON.stringify({ featured }),
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return updated
}

export async function updateMerchOrder(id: number, displayOrder: number): Promise<MerchItem> {
  const updated = await apiFetch<MerchItem>(
    `/api/admin/merch/${id}/order`,
    {
      method: 'PATCH',
      body: JSON.stringify({ displayOrder }),
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return updated
}

export async function deleteMerch(id: number): Promise<void> {
  await apiFetch<void>(
    `/api/admin/merch/${id}`,
    {
      method: 'DELETE',
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
}

export async function reassignMerchCategory(
  fromCategory: string,
  toCategory: string,
  itemIds: number[]
): Promise<MerchItem[]> {
  const updated = await apiFetch<MerchItem[]>(
    '/api/admin/merch/reassign-category',
    {
      method: 'POST',
      body: JSON.stringify({ fromCategory, toCategory, itemIds }),
    },
    { timeoutMs: 45000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return updated
}

export async function fetchSiteCopy(): Promise<Record<string, string>> {
  try {
    const copy = await apiFetch<Record<string, string>>('/api/site-copy')
    writeCachedSnapshot({ siteCopy: copy })
    return copy
  } catch {
    return readCachedSnapshot()?.siteCopy ?? {}
  }
}

export async function saveSiteCopy(updates: Record<string, string>): Promise<Record<string, string>> {
  const saved = await apiFetch<Record<string, string>>(
    '/api/admin/site-copy',
    {
      method: 'PUT',
      body: JSON.stringify(updates),
    },
    { timeoutMs: 45000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return saved
}

export type UpcomingEventPayload = Omit<UpcomingEvent, 'id'>

export async function createUpcomingEvent(payload: UpcomingEventPayload): Promise<UpcomingEvent> {
  const created = await apiFetch<UpcomingEvent>(
    '/api/admin/upcoming-events',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, retriesOnWake: 0 }
  )
  scheduleEdgeCacheRefresh()
  return { ...created, id: String(created.id) }
}

export async function updateUpcomingEvent(
  id: string,
  payload: UpcomingEventPayload
): Promise<UpcomingEvent> {
  // If editing a legacy local/seed ID (e.g. "up-1"), promote it into a real PostgreSQL row
  if (!/^\d+$/.test(id)) {
    return createUpcomingEvent(payload)
  }
  const updated = await apiFetch<UpcomingEvent>(
    `/api/admin/upcoming-events/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return { ...updated, id: String(updated.id) }
}

export async function deleteUpcomingEvent(id: string): Promise<void> {
  if (!/^\d+$/.test(id)) {
    scheduleEdgeCacheRefresh()
    return
  }
  await apiFetch<void>(
    `/api/admin/upcoming-events/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
}

export async function createGalleryItem(payload: GalleryItemPayload): Promise<GalleryItem> {
  const created = await apiFetch<GalleryItem>(
    '/api/admin/gallery',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, retriesOnWake: 0 }
  )
  scheduleEdgeCacheRefresh()
  return { ...created, id: String(created.id) }
}

export async function updateGalleryItem(
  id: string,
  payload: GalleryItemPayload
): Promise<GalleryItem> {
  // Editing a placeholder promotes it cleanly into a real PostgreSQL artwork row
  if (!/^\d+$/.test(id)) {
    return createGalleryItem(payload)
  }
  const updated = await apiFetch<GalleryItem>(
    `/api/admin/gallery/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  return { ...updated, id: String(updated.id) }
}

export async function deleteGalleryItem(id: string): Promise<void> {
  if (!/^\d+$/.test(id)) {
    scheduleEdgeCacheRefresh()
    return
  }
  await apiFetch<void>(
    `/api/admin/gallery/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
}

export async function updateGalleryOrder(
  id: string,
  displayOrder: number
): Promise<GalleryItem | GalleryItem[]> {
  if (!/^\d+$/.test(id)) {
    throw new Error('Cannot reorder unsaved placeholder artwork.')
  }
  const result = await apiFetch<GalleryItem | GalleryItem[]>(
    `/api/admin/gallery/${encodeURIComponent(id)}/order`,
    {
      method: 'PATCH',
      body: JSON.stringify({ displayOrder }),
    },
    { timeoutMs: 40000, retriesOnWake: 1 }
  )
  scheduleEdgeCacheRefresh()
  if (Array.isArray(result)) {
    return result.map(item => ({ ...item, id: String(item.id) }))
  }
  return { ...result, id: String(result.id) }
}

export interface YouTubeMeta {
  youtubeId: string
  title: string
  channelTitle: string
  duration: string
  releaseYear: number | null
  releaseDate: string
  thumbnailUrl: string
  source: 'youtube-api-v3' | 'public-fallback'
}

export async function fetchYouTubeMeta(videoId: string): Promise<YouTubeMeta> {
  // Plan A: Backend YouTube Data API v3 (+ server fallback)
  try {
    const meta = await apiFetch<YouTubeMeta>(
      `/api/admin/youtube-meta?id=${encodeURIComponent(videoId)}`,
      undefined,
      { timeoutMs: 14000, retriesOnWake: 1 }
    )
    return {
      ...meta,
      releaseDate: meta.releaseDate ?? '',
    }
  } catch (primaryErr) {
    // Plan B: Client-side CORS oEmbed + deterministic ytimg thumbnail if backend is still cold-booting
    const oeTimeout = createTimeoutController(5000)
    try {
      const url = `https://noembed.com/embed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`
      const res = await fetch(url, { signal: oeTimeout.signal })
      if (res.ok) {
        const data = (await res.json()) as { title?: string; author_name?: string; thumbnail_url?: string }
        if (data?.title) {
          return {
            youtubeId: videoId,
            title: data.title.trim(),
            channelTitle: (data.author_name || '').trim(),
            duration: '',
            releaseYear: null,
            releaseDate: '',
            thumbnailUrl: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            source: 'public-fallback',
          }
        }
      }
    } catch {
      // Ignore client oEmbed error and rethrow primary error
    } finally {
      oeTimeout.cancel()
    }
    throw primaryErr
  }
}

export interface XPostPhoto {
  url: string
  width: number | null
  height: number | null
  altText: string
}

export interface XPostMeta {
  tweetId: string
  authorName: string
  authorHandle: string
  artistDisplay: string
  postUrl: string
  text: string
  suggestedTitle: string
  photos: XPostPhoto[]
  selectedIndex: number
  source: 'x-api-v2' | 'fxtwitter' | 'vxtwitter'
}

const X_POST_URL_RE =
  /(?:https?:\/\/)?(?:(?:www|mobile|m)\.)?(?:x\.com|twitter\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com|fixvx\.com)\/(?:i\/web|[a-zA-Z0-9_]{1,30})\/status(?:es)?\/(\d{1,22})(?:\/photo\/([1-4]))?/i

export function isXPostUrl(input: string): boolean {
  return X_POST_URL_RE.test(input.trim())
}

export async function fetchXPostMeta(urlOrId: string): Promise<XPostMeta> {
  return apiFetch<XPostMeta>(
    `/api/admin/x-post-meta?url=${encodeURIComponent(urlOrId.trim())}`,
    undefined,
    { timeoutMs: 14000, retriesOnWake: 1 }
  )
}
