import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type RevealDirection = 'bottom' | 'top'
type RevealHandler = (visible: boolean, from?: RevealDirection) => void

let sharedObserver: IntersectionObserver | null = null
const observedTargets = new WeakMap<Element, RevealHandler>()

const OFF_SCREEN_HYSTERESIS_PX = 40

function getSharedRevealObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      entries => {
        const vh = window.innerHeight || 800
        for (const entry of entries) {
          const handler = observedTargets.get(entry.target)
          if (!handler) continue

          if (entry.isIntersecting) {
            handler(true)
            continue
          }

          // Re-arm only when completely past the viewport + hysteresis buffer so edges never flicker
          const rect = entry.boundingClientRect
          if (rect.bottom < -OFF_SCREEN_HYSTERESIS_PX) {
            handler(false, 'top')
          } else if (rect.top > vh + OFF_SCREEN_HYSTERESIS_PX) {
            handler(false, 'bottom')
          }
        }
      },
      {
        rootMargin: '0px 0px -3% 0px',
        threshold: [0, 0.02],
      }
    )
  }
  return sharedObserver
}

function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export type ScrollRevealVariant = 'glide' | 'headline' | 'stage' | 'card'

interface ScrollRevealProps {
  children: ReactNode
  className?: string
  style?: CSSProperties
  /** Stagger delay in milliseconds (kept subtle for Apple-style snappy choreography). */
  delay?: number
  /** Subtle scale-in alongside vertical glide for hero cards & showcase frames. */
  scale?: boolean
  /** Apple choreography preset ('glide' default, 'headline' for chapter titles, 'stage' for hero frames, 'card' for tiles). */
  variant?: ScrollRevealVariant
  /** When true, renders a plain wrapper without reveal animation (avoids conflicting with filter shuffle animations). */
  disabled?: boolean
}

/**
 * Bidirectional GPU-composited scroll reveal backed by a single shared IntersectionObserver.
 * Animates only transform & opacity, snaps above-the-fold elements immediately on route mount
 * (preventing ViewTransition double-animation), and cleanly re-arms when scrolled completely off-screen
 * so scrolling both down and back up replays smoothly without edge flicker.
 */
export const ScrollReveal = memo(function ScrollReveal({
  children,
  className,
  style,
  delay = 0,
  scale = false,
  variant = 'glide',
  disabled = false,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const reduced = prefersReducedMotionNow()
  const [visible, setVisible] = useState(() => disabled || reduced)
  const [instant, setInstant] = useState(() => disabled || reduced)
  const [fromDir, setFromDir] = useState<RevealDirection>('bottom')

  useLayoutEffect(() => {
    if (disabled || prefersReducedMotionNow()) {
      setVisible(true)
      setInstant(true)
      return undefined
    }
    const el = ref.current
    if (!el) return undefined

    // Snap elements already inside the initial viewport BEFORE first paint / View Transition snapshot
    const rect = el.getBoundingClientRect()
    const vh = window.innerHeight || 800
    if (rect.top <= vh * 0.98 && rect.bottom >= 0) {
      el.classList.add('is-visible', 'is-instant')
      setInstant(true)
      setVisible(true)
    } else if (rect.bottom < -OFF_SCREEN_HYSTERESIS_PX) {
      setFromDir('top')
    }

    const observer = getSharedRevealObserver()
    if (!observer) {
      setVisible(true)
      return undefined
    }

    observedTargets.set(el, (nextVisible, nextFrom) => {
      if (nextVisible) {
        setVisible(true)
      } else {
        el.classList.remove('is-instant')
        setInstant(false)
        if (nextFrom) setFromDir(nextFrom)
        setVisible(false)
      }
    })
    observer.observe(el)

    return () => {
      observedTargets.delete(el)
      observer.unobserve(el)
    }
  }, [disabled])

  if (disabled) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    )
  }

  const effectiveVariant: ScrollRevealVariant =
    variant === 'glide' && scale ? 'card' : variant

  return (
    <div
      ref={ref}
      data-reveal-from={fromDir}
      className={cn(
        'apple-reveal',
        effectiveVariant === 'headline' && 'apple-reveal-headline',
        effectiveVariant === 'stage' && 'apple-reveal-stage',
        effectiveVariant === 'card' && 'apple-reveal-scale',
        visible && 'is-visible',
        instant && 'is-instant',
        className
      )}
      style={visible && !instant && delay > 0 ? { ...style, transitionDelay: `${delay}ms` } : style}
    >
      {children}
    </div>
  )
})
