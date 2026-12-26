import { memo, useEffect, useRef, useState } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { ArrowUpIcon } from 'lucide-react'

/**
 * Minimal Apple-inspired Scroll-to-Top button.
 * Appears smoothly only when the visitor scrolls near the bottom of the page,
 * staying compact (40px) so it never gets in the way on mobile screens.
 */
export const BackToTop = memo(function BackToTop() {
  const [visible, setVisible] = useState(false)
  const visibleRef = useRef(false)
  const prefersReduced = useReducedMotion()

  useEffect(() => {
    let rafId = 0
    const evaluate = () => {
      rafId = 0
      const scrollY = window.scrollY
      const docHeight = document.documentElement.scrollHeight
      const viewHeight = window.innerHeight
      const maxScroll = docHeight - viewHeight

      const next =
        maxScroll >= 300 &&
        scrollY > 280 &&
        (scrollY + viewHeight >= docHeight - 450 || scrollY / maxScroll >= 0.72)

      if (next !== visibleRef.current) {
        visibleRef.current = next
        setVisible(next)
      }
    }

    const scheduleCheck = () => {
      if (rafId) return
      rafId = window.requestAnimationFrame(evaluate)
    }

    evaluate()
    window.addEventListener('scroll', scheduleCheck, { passive: true })
    window.addEventListener('resize', scheduleCheck, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', scheduleCheck)
      window.removeEventListener('resize', scheduleCheck)
    }
  }, [])

  const scrollToTop = () => {
    try {
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' })
    } catch {
      window.scrollTo(0, 0)
    }
  }

  return (
    <AnimatePresence>
      {visible && (
        <m.button
          type="button"
          onClick={scrollToTop}
          aria-label="Scroll back to top"
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.88 }}
          animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.88 }}
          transition={prefersReduced ? { duration: 0.12 } : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed right-4 bottom-[max(20px,env(safe-area-inset-bottom))] z-40 grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-[#1d1d1f]/12 bg-white/95 text-[#1d1d1f] shadow-[0_8px_24px_-6px_rgba(29,29,31,0.28)] touch-manipulation transition-[transform,background-color,border-color,color] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#a288c7] hover:bg-[#a288c7] hover:text-white active:scale-95 focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:ring-offset-2 focus-visible:outline-none sm:right-7 sm:bottom-7 sm:h-11 sm:w-11"
        >
          <ArrowUpIcon className="h-4 w-4" strokeWidth={2.2} />
        </m.button>
      )}
    </AnimatePresence>
  )
})
