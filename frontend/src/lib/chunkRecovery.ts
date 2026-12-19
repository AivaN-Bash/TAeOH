import { lazy, type ComponentType } from 'react'

const RELOAD_STORAGE_KEY = 'taeoh_deploy_reload_ts'
const BOOT_RELOAD_STORAGE_KEY = 'taeoh_boot_reload_ts'
const RELOAD_COOLDOWN_MS = 15_000
const CACHE_BUST_PARAM = '__taeoh_v'

let reloadInFlight = false

export function isChunkReloadInFlight(): boolean {
  return reloadInFlight
}

/**
 * Strips the transient cache-bust query parameter after a deployment recovery reload
 * so the address bar stays clean.
 */
export function clearBootReloadParam(): void {
  if (typeof window === 'undefined') return
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has(CACHE_BUST_PARAM)) return
    url.searchParams.delete(CACHE_BUST_PARAM)
    const clean = `${url.pathname}${url.search}${url.hash}` || '/'
    window.history.replaceState(window.history.state, '', clean)
  } catch {
    // Ignore history API restrictions
  }
}

function buildFreshNavigationUrl(targetPathname?: string): string {
  try {
    const url = new URL(window.location.href)
    if (targetPathname) {
      url.pathname = targetPathname
      url.search = ''
      url.hash = ''
    }
    url.searchParams.set(CACHE_BUST_PARAM, String(Date.now()))
    return url.toString()
  } catch {
    return `${targetPathname || window.location.pathname}?${CACHE_BUST_PARAM}=${Date.now()}`
  }
}

/**
 * Manual user-initiated recovery reload: clears cooldown guards and fetches fresh HTML.
 */
export function forceFreshReload(targetPathname?: string): void {
  if (typeof window === 'undefined') return
  reloadInFlight = true
  try {
    window.sessionStorage.removeItem(RELOAD_STORAGE_KEY)
    window.sessionStorage.removeItem(BOOT_RELOAD_STORAGE_KEY)
  } catch {
    // Ignore storage restrictions
  }
  window.location.replace(buildFreshNavigationUrl(targetPathname))
}

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : String(error)
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to load module script|TypeError:\s*Load failed|ChunkLoadError|Loading chunk [\d]+ failed|Loading CSS chunk|Unable to preload CSS/i.test(
    msg
  )
}

/**
 * Performs a single guarded cache-busting reload when a fresh deployment replaces hashed /assets/* chunks.
 * Returns true if a reload is already in flight so concurrent React.lazy sections never race into ErrorBoundary.
 */
export function triggerSafeChunkReload(): boolean {
  if (typeof window === 'undefined') return false
  if (reloadInFlight) return true
  try {
    const raw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY)
    const lastTs = raw ? Number(raw) : 0
    const now = Date.now()
    if (Number.isFinite(lastTs) && now - lastTs < RELOAD_COOLDOWN_MS) {
      return false
    }
    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now))
  } catch {
    if (window.location.search.includes(`${CACHE_BUST_PARAM}=`)) {
      return false
    }
  }
  reloadInFlight = true
  window.location.replace(buildFreshNavigationUrl())
  return true
}

/**
 * Installs global listeners so stale hashed JS/CSS assets from an earlier deployment
 * silently reload into the new build instead of crashing or showing unstyled HTML.
 */
export function installChunkRecoveryListeners(): void {
  if (typeof window === 'undefined') return

  window.addEventListener('vite:preloadError', event => {
    if (triggerSafeChunkReload()) {
      event.preventDefault()
    }
  })

  // Capture failed <link rel="stylesheet" href="/assets/..."> or <script src="/assets/...">
  window.addEventListener(
    'error',
    event => {
      const target = event.target
      if (!target || !(target instanceof HTMLElement)) return
      const isHashedCss =
        target instanceof HTMLLinkElement &&
        target.rel === 'stylesheet' &&
        target.getAttribute('href')?.startsWith('/assets/')
      const isHashedScript =
        target instanceof HTMLScriptElement &&
        target.getAttribute('src')?.startsWith('/assets/')
      if (isHashedCss || isHashedScript) {
        triggerSafeChunkReload()
      }
    },
    true
  )

  // If a hashed stylesheet in <head> failed or hit a stale poisoned immutable cache, heal it immediately
  const verifyLoadedStylesheets = () => {
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href^="/assets/"]')
    for (const link of links) {
      const href = link.getAttribute('href')
      if (!href || link.dataset.recovered === '1') continue
      let emptyOrFailed = !link.sheet
      if (!emptyOrFailed && link.sheet) {
        try {
          emptyOrFailed = link.sheet.cssRules.length === 0
        } catch {
          // Cross-origin stylesheet — treat as loaded
          emptyOrFailed = false
        }
      }
      if (emptyOrFailed) {
        link.dataset.recovered = '1'
        const cleanHref = href.split('?')[0]
        const fresh = document.createElement('link')
        fresh.rel = 'stylesheet'
        fresh.dataset.recovered = '1'
        fresh.href = `${cleanHref}?v=${Date.now()}`
        fresh.onerror = () => {
          triggerSafeChunkReload()
        }
        link.insertAdjacentElement('afterend', fresh)
      }
    }
  }
  if (document.readyState === 'complete') {
    verifyLoadedStylesheets()
  } else {
    window.addEventListener('load', verifyLoadedStylesheets, { once: true })
  }
}

/**
 * Wraps React.lazy so a stale dynamic import after a fresh deploy triggers a seamless reload
 * instead of flashing the ErrorBoundary recovery screen.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await loader()
    } catch (firstErr) {
      if (isChunkReloadInFlight()) {
        return new Promise<{ default: T }>(() => {})
      }
      // Transient mobile hiccup or edge propagation: retry once briefly before reloading
      if (isChunkLoadError(firstErr)) {
        await new Promise(resolve => window.setTimeout(resolve, 250))
        if (isChunkReloadInFlight()) {
          return new Promise<{ default: T }>(() => {})
        }
        try {
          return await loader()
        } catch (retryErr) {
          if (isChunkLoadError(retryErr) && triggerSafeChunkReload()) {
            return new Promise<{ default: T }>(() => {})
          }
          throw retryErr
        }
      }
      throw firstErr
    }
  })
}
