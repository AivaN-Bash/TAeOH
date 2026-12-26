import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

type RevealCallback = () => void

let sharedObserver: IntersectionObserver | null = null
const observedTargets = new WeakMap<Element, RevealCallback>()

function getSharedRevealObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            const cb = observedTargets.get(entry.target)
            if (cb) {
              observedTargets.delete(entry.target)
              sharedObserver?.unobserve(entry.target)
              cb()
            }
          }
        }
      },
      {
        rootMargin: '0px 0px -3% 0px',
        threshold: 0.02,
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
 * Apple iPhone-grade GPU compositor scroll reveal backed by a single shared IntersectionObserver.
 * Animates only transform & opacity on Apple's quintic ease-out curve, triggers once, and
 * immediately reveals anything already inside or above the viewport so fast mobile scrolling
 * never hits blank gaps.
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
  const [visible, setVisible] = useState(() => disabled || prefersReducedMotionNow())
  const [instant, setInstant] = useState(() => disabled || prefersReducedMotionNow())

  useLayoutEffect(() => {
    if (disabled || visible) return undefined
    const el = ref.current
    if (!el) return undefined

    // Synchronously snap elements already inside/above the viewport BEFORE first paint & View Transition snapshot
    // so incoming pages never double-animate or pop in late after the route glide settles.
    const rect = el.getBoundingClientRect()
    if (rect.top <= window.innerHeight * 0.98) {
      el.classList.add('is-visible', 'is-instant')
      setInstant(true)
      setVisible(true)
      return undefined
    }

    const observer = getSharedRevealObserver()
    if (!observer) {
      setVisible(true)
      return undefined
    }

    observedTargets.set(el, () => setVisible(true))
    observer.observe(el)

    return () => {
      observedTargets.delete(el)
      observer.unobserve(el)
    }
  }, [disabled, visible])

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
      className={cn(
        'apple-reveal',
        effectiveVariant === 'headline' && 'apple-reveal-headline',
        effectiveVariant === 'stage' && 'apple-reveal-stage',
        effectiveVariant === 'card' && 'apple-reveal-scale',
        visible && 'is-visible',
        instant && 'is-instant',
        className
      )}
      style={!instant && delay > 0 ? { ...style, transitionDelay: `${delay}ms` } : style}
    >
      {children}
    </div>
  )
})
