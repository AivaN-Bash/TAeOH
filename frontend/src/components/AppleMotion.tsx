import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Shared Apple Motion constants — quintic launch-and-settle deceleration curves
 * modeled after Apple's hardware reveal pages (snappy lift, whisper-soft landing).
 */
export const APPLE_EASE_OUT = [0.16, 1, 0.3, 1] as const
export const APPLE_EASE_STANDARD = [0.22, 1, 0.36, 1] as const
export const APPLE_SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 34,
  mass: 0.78,
}
export const APPLE_SPRING_STAGE = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 32,
  mass: 0.86,
}

type ScrollSubscriber = () => void

const scrollSubscribers = new Set<ScrollSubscriber>()
let listenerAttached = false
let rafScheduled = false

function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

function isMobileOrCoarseNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(max-width: 767px), (hover: none) and (pointer: coarse)').matches
  } catch {
    return false
  }
}

function flushSubscribers() {
  rafScheduled = false
  scrollSubscribers.forEach(fn => {
    try {
      fn()
    } catch {
      /* isolate subscriber errors */
    }
  })
}

function scheduleScrollFlush() {
  if (rafScheduled || typeof window === 'undefined') return
  rafScheduled = true
  window.requestAnimationFrame(flushSubscribers)
}

function attachGlobalListeners() {
  if (listenerAttached || typeof window === 'undefined') return
  listenerAttached = true
  window.addEventListener('scroll', scheduleScrollFlush, { passive: true })
  window.addEventListener('resize', scheduleScrollFlush, { passive: true })
}

function detachGlobalListenersIfIdle() {
  if (!listenerAttached || scrollSubscribers.size > 0 || typeof window === 'undefined') return
  listenerAttached = false
  window.removeEventListener('scroll', scheduleScrollFlush)
  window.removeEventListener('resize', scheduleScrollFlush)
}

function subscribeAppleScroll(fn: ScrollSubscriber): () => void {
  scrollSubscribers.add(fn)
  attachGlobalListeners()
  scheduleScrollFlush()
  return () => {
    scrollSubscribers.delete(fn)
    detachGlobalListenersIfIdle()
  }
}

/** Forces an immediate recomputation after route switches or dynamic layout changes. */
export function refreshAppleScroll() {
  scheduleScrollFlush()
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

/** Quintic smooth deceleration curve (fast crisp rise, whisper-soft arrival). */
function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t)
  return 1 - inv * inv * inv
}

/**
 * Razor-thin Apple-style Starlight scroll progress hairline fixed along the very top edge.
 * Driven purely by GPU `transform: scaleX(...)` via the shared RAF loop — zero React re-renders.
 */
export const AppleScrollProgress = memo(function AppleScrollProgress({
  routeKey,
  navDir = 1,
}: {
  routeKey: string
  navDir?: 1 | -1
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const shimmerRef = useRef<HTMLDivElement>(null)
  const mountedRef = useRef(false)

  // Directional Starlight hairline sweep on frame 1 of route change, locked to the 340ms page glide
  useLayoutEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    if (prefersReducedMotionNow()) return
    const shimmer = shimmerRef.current
    if (!shimmer) return
    shimmer.classList.remove('is-sweeping', 'is-sweeping-fwd', 'is-sweeping-back')
    void shimmer.offsetWidth
    shimmer.classList.add(navDir < 0 ? 'is-sweeping-back' : 'is-sweeping-fwd')
  }, [routeKey, navDir])

  // Continuous 60/120Hz GPU scroll progress tracking (cached maxScroll avoids per-frame scrollHeight reflows)
  useEffect(() => {
    let cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    let lastScale = ''
    let lastOpacity = ''

    const recomputeBounds = () => {
      cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    }

    const update = () => {
      const wrap = wrapRef.current
      const bar = barRef.current
      if (!wrap || !bar) return
      const y = window.scrollY
      if (cachedMaxScroll < 140 || y < 10) {
        if (lastOpacity !== '0') {
          wrap.style.opacity = '0'
          lastOpacity = '0'
        }
        if (lastScale !== '0') {
          bar.style.transform = 'scaleX(0)'
          lastScale = '0'
        }
        return
      }
      const p = clamp01(y / cachedMaxScroll)
      const nextOpacity = clamp01((y - 10) / 36).toFixed(2)
      const nextScale = p.toFixed(3)
      if (nextOpacity !== lastOpacity) {
        wrap.style.opacity = nextOpacity
        lastOpacity = nextOpacity
      }
      if (nextScale !== lastScale) {
        bar.style.transform = `scaleX(${nextScale})`
        lastScale = nextScale
      }
    }

    const onResize = () => {
      recomputeBounds()
      update()
    }
    const unsub = subscribeAppleScroll(update)
    window.addEventListener('resize', onResize, { passive: true })
    const settleId = window.setTimeout(() => {
      recomputeBounds()
      update()
    }, 450)
    const lateSettleId = window.setTimeout(() => {
      recomputeBounds()
      update()
    }, 1500)
    return () => {
      unsub()
      window.removeEventListener('resize', onResize)
      window.clearTimeout(settleId)
      window.clearTimeout(lateSettleId)
    }
  }, [routeKey])

  return (
    <div
      aria-hidden="true"
      className="taeoh-progress-vt pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] overflow-hidden"
    >
      {/* Continuous scroll-linked Starlight progress hairline */}
      <div
        ref={wrapRef}
        style={{ opacity: 0 }}
        className="absolute inset-0 transition-opacity duration-200"
      >
        <div
          ref={barRef}
          style={{ transform: 'scaleX(0)', transformOrigin: '0% 50%' }}
          className="h-full w-full bg-[linear-gradient(90deg,#7f5ec2_0%,#a288c7_36%,#9da8e8_68%,#e5b8dc_100%)] shadow-[0_0_10px_rgba(162,136,199,0.75)]"
        />
      </div>

      {/* Crisp route-change shimmer pulse */}
      <div ref={shimmerRef} className="apple-route-shimmer absolute inset-0" />
    </div>
  )
})

interface AppleShowcaseStageProps {
  children: ReactNode
  className?: string
  style?: CSSProperties
  /** Starting scale before the showcase blooms into full presence on scroll (default 0.964). */
  fromScale?: number
  /** Starting vertical offset in px before settling cleanly to 0 (default 20). */
  fromY?: number
  /** Disable scroll-linked transform cleanly when reduced motion or conditional off. */
  disabled?: boolean
}

/**
 * Apple iPhone-style continuous scroll-linked Showcase Stage.
 * As a hero frame or exhibition showcase scrolls up into view, it physically scales
 * and glides into crisp 1.0 full presence — then clears `transform` completely when
 * settled so typography stays pixel-sharp and GPU memory stays minimal on mobile.
 *
 * Zero React re-renders during scroll; driven by one shared passive RAF batcher.
 */
export const AppleShowcaseStage = memo(function AppleShowcaseStage({
  children,
  className,
  style,
  fromScale = 0.964,
  fromY = 20,
  disabled = false,
}: AppleShowcaseStageProps) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined

    if (disabled || prefersReducedMotionNow() || isMobileOrCoarseNow()) {
      el.style.transform = ''
      el.style.opacity = ''
      el.style.willChange = ''
      return undefined
    }

    let settled = false
    let maxProgress = 0
    let isInitialPass = true

    const update = () => {
      const node = ref.current
      if (!node) return
      const vh = window.innerHeight || 800
      const isCompact = window.innerWidth < 768
      const rect = node.getBoundingClientRect()

      // Above-the-fold showcase stages settle immediately on mount so View Transitions never snapshot them faded
      if (isInitialPass) {
        isInitialPass = false
        if (rect.top < vh * 0.88) {
          maxProgress = 1
          settled = true
          node.style.transform = ''
          node.style.opacity = ''
          node.style.willChange = ''
          return
        }
      }

      // Normalize progress: 0 when top enters bottom edge of viewport, 1 once ~36% inside viewport
      const startY = vh * 1.02
      const endY = vh * (isCompact ? 0.72 : 0.64)
      const raw = (startY - rect.top) / Math.max(1, startY - endY)
      const atBottom = window.scrollY + vh >= document.documentElement.scrollHeight - 24
      const p = atBottom && rect.top < vh ? 1 : clamp01(raw)

      // Smoothly progress forward (never flicker backward if user micro-bounces on iOS rubber band)
      // while allowing subtle re-settle only if scrolled well above the element again
      if (rect.top > vh * 1.15) {
        maxProgress = 0
        settled = false
      } else if (p > maxProgress) {
        maxProgress = p
      }

      const eased = easeOutCubic(maxProgress)

      if (eased >= 0.996) {
        if (!settled) {
          node.style.transform = ''
          node.style.opacity = ''
          node.style.willChange = ''
          settled = true
        }
        return
      }

      settled = false
      const effScaleFrom = isCompact ? Math.max(fromScale, 0.974) : fromScale
      const effYFrom = isCompact ? Math.min(fromY, 14) : fromY
      const curScale = effScaleFrom + (1 - effScaleFrom) * eased
      const curY = effYFrom * (1 - eased)
      const curOpacity = 0.35 + 0.65 * Math.min(1, eased * 1.35)

      node.style.willChange = 'transform, opacity'
      node.style.transform = `translate3d(0, ${curY.toFixed(2)}px, 0) scale(${curScale.toFixed(4)})`
      node.style.opacity = curOpacity.toFixed(3)
    }

    // Run synchronously before first paint so above-the-fold stages are 100% crisp during page transitions
    update()
    const unsub = subscribeAppleScroll(update)
    const settleId = window.setTimeout(update, 500)
    return () => {
      unsub()
      window.clearTimeout(settleId)
      if (ref.current) {
        ref.current.style.transform = ''
        ref.current.style.opacity = ''
        ref.current.style.willChange = ''
      }
    }
  }, [disabled, fromScale, fromY])

  return (
    <div ref={ref} className={cn('origin-top', className)} style={style}>
      {children}
    </div>
  )
})
