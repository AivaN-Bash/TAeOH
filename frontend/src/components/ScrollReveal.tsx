import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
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
        rootMargin: '0px 0px -4% 0px',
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

interface ScrollRevealProps {
  children: ReactNode
  className?: string
  style?: CSSProperties
  /** Stagger delay in milliseconds (kept subtle for Apple-style snappy choreography). */
  delay?: number
  /** Subtle scale-in (0.986 -> 1) alongside vertical glide for hero cards & showcase frames. */
  scale?: boolean
  /** When true, renders a plain wrapper without reveal animation (avoids conflicting with filter shuffle animations). */
  disabled?: boolean
}

/**
 * Apple-style GPU compositor scroll reveal backed by a single shared IntersectionObserver.
 * Animates only transform & opacity, triggers once, and immediately shows anything already
 * inside or above the viewport so fast mobile scrolling never hits blank gaps.
 */
export const ScrollReveal = memo(function ScrollReveal({
  children,
  className,
  style,
  delay = 0,
  scale = false,
  disabled = false,
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(() => disabled || prefersReducedMotionNow())

  useEffect(() => {
    if (disabled || visible) return undefined
    const el = ref.current
    if (!el) return undefined

    // Immediately reveal elements already within or above the viewport (e.g. direct page loads or fast jumps)
    const rect = el.getBoundingClientRect()
    if (rect.top <= window.innerHeight * 0.98) {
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

  return (
    <div
      ref={ref}
      className={cn(
        'apple-reveal',
        scale && 'apple-reveal-scale',
        visible && 'is-visible',
        className
      )}
      style={delay > 0 ? { ...style, transitionDelay: `${delay}ms` } : style}
    >
      {children}
    </div>
  )
})
