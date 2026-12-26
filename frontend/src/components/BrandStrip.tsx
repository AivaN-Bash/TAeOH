import { memo } from 'react'
import { TaeohLogo } from '@/components/TaeohLogo'
import type { PageRoute } from '@/components/PageNavbar'
import { ScrollReveal } from '@/components/ScrollReveal'
import { useSectionInView } from '@/lib/useInView'

interface BrandStripProps {
  onNavigate?: (page: PageRoute) => void
}

const PLATFORMS = [
  {
    name: 'YouTube',
    href: 'https://www.youtube.com/c/TAeOH',
    color: '#FF0033',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    ),
  },
  {
    name: 'TikTok',
    href: 'https://www.tiktok.com/@solacetaeoh',
    title: '@solacetaeoh',
    color: '#FFFFFF',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
      </svg>
    ),
  },
  {
    name: 'X',
    href: 'https://x.com/taeotsunaide',
    color: '#F5F5F7',
    icon: (
      <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="currentColor" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    name: 'Instagram',
    href: 'https://www.instagram.com/tae_lery',
    title: '@tae_lery',
    color: '#E1306C',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
      </svg>
    ),
  },
  {
    name: 'Merch',
    href: '/merch',
    color: '#C4B1E1',
    icon: <TaeohLogo size={24} />,
  },
  {
    name: 'Email',
    href: 'mailto:taeohnomemo@gmail.com',
    title: 'taeohnomemo@gmail.com',
    color: '#C4B1E1',
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-6 w-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect width="20" height="16" x="2" y="4" rx="3" />
        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      </svg>
    ),
  },
]

export const BrandStrip = memo(function BrandStrip({ onNavigate }: BrandStripProps) {
  const { ref, inView } = useSectionInView<HTMLElement>()

  return (
    <footer
      ref={ref}
      data-offscreen={inView ? undefined : 'true'}
      className="relative z-[2] overflow-hidden bg-[#0b0b0c] text-[#f5f5f7]"
    >
      {/* Sleek flowing prism glow edge along the top of the footer (zero-blur GPU-composited) */}
      <div aria-hidden="true" className="pointer-events-none relative w-full overflow-hidden">
        <div className="animate-prism h-[2px] w-[200%] bg-[linear-gradient(90deg,#a288c7,#9da8e8,#d4c4ec,#e5b8dc,#a288c7,#9da8e8,#d4c4ec,#e5b8dc,#a288c7)]" />
        <div
          className="taeoh-horizon-breath pointer-events-none absolute top-0 left-1/2 h-8 w-full max-w-[780px] -translate-x-1/2 opacity-40"
          style={{
            background:
              'radial-gradient(ellipse 50% 100% at 50% 0%, rgba(162, 136, 199, 0.72) 0%, rgba(157, 168, 232, 0.28) 46%, transparent 74%)',
          }}
        />
      </div>

      {/* Symmetrical equal-width 6-column icon grid (3x2 on mobile, 6x1 on sm+) */}
      <ScrollReveal variant="stage" className="mx-auto max-w-[680px] px-6 py-11 sm:py-12">
        <div className="grid grid-cols-3 items-center justify-items-center gap-x-4 gap-y-7 sm:grid-cols-6 sm:gap-x-4 sm:gap-y-0">
          {PLATFORMS.map((item, idx) => {
            const isExternal = item.href.startsWith('http')
            const isInternal = item.href.startsWith('/')
            return (
              <ScrollReveal key={item.name} delay={idx * 45} className="w-full">
                <a
                  href={item.href}
                  title={item.title ?? item.name}
                  target={isExternal ? '_blank' : undefined}
                  rel={isExternal ? 'noopener noreferrer' : undefined}
                  onClick={
                    isInternal && onNavigate
                      ? e => {
                          e.preventDefault()
                          onNavigate(item.href === '/merch' ? 'merch' : 'home')
                        }
                      : undefined
                  }
                  className="group flex w-full flex-col items-center justify-center gap-2.5 text-center transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none"
                >
                  <span
                    className="grid h-8 w-8 place-items-center transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5"
                    style={{ color: item.color }}
                  >
                    {item.icon}
                  </span>
                  <span className="relative inline-block not-italic text-[11.5px] leading-none font-medium tracking-wide text-white/75 transition group-hover:text-white group-focus-visible:text-white sm:text-[12px]">
                    {item.name}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-0 -bottom-1.5 left-0 h-[1.5px] origin-left scale-x-0 rounded-full bg-[#c4b1e1] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-x-100 group-focus-visible:scale-x-100"
                    />
                  </span>
                </a>
              </ScrollReveal>
            )
          })}
        </div>

        <div className="mt-7 flex justify-center border-t border-white/10 pt-5">
          <a
            href="mailto:taeohnomemo@gmail.com"
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[15px] font-semibold tracking-[0.02em] text-white/85 not-italic transition hover:bg-white/8 hover:text-[#d4c4ec] sm:text-[16.5px]"
          >
            taeohnomemo@gmail.com
          </a>
        </div>
      </ScrollReveal>
    </footer>
  )
})
