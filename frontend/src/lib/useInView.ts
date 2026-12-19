import { useEffect, useRef, useState } from 'react'

/**
 * Tracks whether a section is near/inside the viewport and the browser tab is visible.
 * Used to pause off-screen infinite CSS animations and 1-second timers for smooth scrolling & battery life.
 */
export function useSectionInView<T extends HTMLElement = HTMLElement>(rootMargin = '160px 0px') {
  const ref = useRef<T | null>(null)
  const [inView, setInView] = useState(true)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return undefined

    let intersecting = true
    const sync = () => {
      setInView(intersecting && !document.hidden)
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        intersecting = entry.isIntersecting
        sync()
      },
      { rootMargin }
    )

    observer.observe(el)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [rootMargin])

  return { ref, inView }
}
