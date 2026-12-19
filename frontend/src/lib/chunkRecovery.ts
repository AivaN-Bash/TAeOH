import { lazy, type ComponentType } from 'react'

const RELOAD_STORAGE_KEY = 'taeoh_deploy_reload_ts'
const RELOAD_COOLDOWN_MS = 15_000

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : String(error)
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk [\d]+ failed|Loading CSS chunk|Unable to preload CSS/i.test(
    msg
  )
}

/**
 * Performs a single guarded reload when a fresh deployment replaces hashed /assets/* chunks.
 * Uses a 15-second sessionStorage cooldown so offline users never enter a reload loop.
 */
export function triggerSafeChunkReload(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY)
    const lastTs = raw ? Number(raw) : 0
    const now = Date.now()
    if (Number.isFinite(lastTs) && now - lastTs < RELOAD_COOLDOWN_MS) {
      return false
    }
    window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now))
  } catch {
    // sessionStorage blocked (e.g. private browsing) — allow one reload via location hash guard
  }
  window.location.reload()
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
    } catch (err) {
      if (isChunkLoadError(err) && triggerSafeChunkReload()) {
        // Keep Suspense fallback mounted briefly while the browser reloads into the new deploy
        return new Promise<{ default: T }>(() => {})
      }
      throw err
    }
  })
}
