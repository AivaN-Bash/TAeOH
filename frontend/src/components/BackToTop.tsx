import { useEffect, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { ArrowUpIcon } from 'lucide-react'

/**
 * Minimal Apple-inspired Scroll-to-Top button.
 * Appears smoothly only when the visitor scrolls near the bottom of the page,
 * staying compact (40px) so it never gets in the way on mobile screens.
 */
export function BackToTop() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const checkScroll = () => {
      const scrollY = window.scrollY
      const docHeight = document.documentElement.scrollHeight
      const viewHeight = window.innerHeight
      const maxScroll = docHeight - viewHeight

      if (maxScroll < 300) {
        setVisible(false)
        return
      }

      // Show only when near the bottom (last 450px or past 70% of the page)
      const nearBottom = scrollY + viewHeight >= docHeight - 450 || scrollY / maxScroll >= 0.72
      setVisible(scrollY > 280 && nearBottom)
    }

    checkScroll()
    window.addEventListener('scroll', checkScroll, { passive: true })
    window.addEventListener('resize', checkScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', checkScroll)
      window.removeEventListener('resize', checkScroll)
    }
  }, [])

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <AnimatePresence>
      {visible && (
        <m.button
          type="button"
          onClick={scrollToTop}
          aria-label="Scroll back to top"
          initial={{ opacity: 0, y: 14, scale: 0.88 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.88 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed right-4 bottom-5 z-40 grid h-10 w-10 place-items-center rounded-full border border-[#1d1d1f]/12 bg-white/85 text-[#1d1d1f] shadow-[0_8px_24px_-6px_rgba(29,29,31,0.28)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-[#a288c7] hover:bg-[#a288c7] hover:text-white active:scale-95 sm:right-7 sm:bottom-7 sm:h-11 sm:w-11"
        >
          <ArrowUpIcon className="h-4 w-4" strokeWidth={2.2} />
        </m.button>
      )}
    </AnimatePresence>
  )
}
