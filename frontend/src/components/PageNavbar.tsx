import { useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { ArrowUpRightIcon, LockIcon, MenuIcon, XIcon } from 'lucide-react'
import { TaeohLogo } from '@/components/TaeohLogo'
import { cn } from '@/lib/utils'

export type PageRoute = 'home' | 'songs' | 'merch' | 'not-found'

interface PageNavbarProps {
  currentPage: PageRoute
  onNavigate: (page: PageRoute) => void
  onOpenAdmin: () => void
  isAdminLoggedIn: boolean
}

const EASE = [0.16, 1, 0.3, 1] as const

export function PageNavbar({
  currentPage,
  onNavigate,
  onOpenAdmin,
  isAdminLoggedIn,
}: PageNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const go = (page: PageRoute) => {
    setMobileOpen(false)
    onNavigate(page)
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#1d1d1f]/[0.08] bg-[#f5f5f7]/85 backdrop-blur-xl lg:static lg:bg-[#f5f5f7] lg:backdrop-blur-none">
      <div className="mx-auto flex h-14 w-[min(100%-32px,1440px)] items-center justify-between gap-3 sm:w-[min(100%-48px,1440px)] lg:grid lg:h-[76px] lg:w-[min(100%-80px,1440px)] lg:grid-cols-[1fr_auto_1fr] lg:items-center">
        {/* Brand */}
        <button
          type="button"
          onClick={() => go('home')}
          className="group inline-flex items-center gap-2.5 lg:justify-self-start"
        >
          <TaeohLogo size={30} className="transition duration-300 group-hover:scale-105 lg:h-8 lg:w-8" />
          <span className="text-[14px] font-semibold tracking-[-0.01em] text-[#1d1d1f]">
            TAeOH
          </span>
        </button>

        {/* Desktop Nav Pills — mathematically centered */}
        <nav aria-label="Main navigation" className="hidden items-center gap-1.5 lg:flex lg:justify-self-center">
          {(
            [
              { id: 'home', label: 'Home' },
              { id: 'songs', label: 'Songs' },
              { id: 'merch', label: 'Merchandise' },
            ] as const
          ).map(item => {
            const active = currentPage === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={cn(
                  'h-9 rounded-full px-4 text-[12px] font-bold tracking-[0.1em] uppercase transition',
                  active
                    ? '-skew-x-6 bg-[#af52de] text-white shadow-[3px_3px_0px_#1d1d1f]'
                    : 'text-[#1d1d1f] hover:bg-[#ede6f5] hover:text-[#7a29a8]'
                )}
              >
                {item.label}
              </button>
            )
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 lg:justify-self-end">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false)
              onOpenAdmin()
            }}
            className={cn(
              'inline-flex h-9 items-center justify-center gap-2 rounded-full border px-3 text-[11px] font-semibold tracking-[0.1em] uppercase transition lg:h-10 lg:px-4',
              isAdminLoggedIn
                ? 'border-[#af52de] bg-[#af52de]/10 text-[#7a29a8]'
                : 'border-[#1d1d1f]/15 bg-white/80 text-[#1d1d1f] hover:border-[#af52de] hover:text-[#af52de]'
            )}
            aria-label="Open TAeOH Studio Admin"
          >
            <LockIcon className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">{isAdminLoggedIn ? 'Studio' : 'Admin'}</span>
          </button>

          <a
            href="https://www.youtube.com/c/TAeOH"
            target="_blank"
            rel="noreferrer"
            className="hidden h-10 items-center gap-1.5 rounded-full bg-[#1d1d1f] px-4 text-[11px] font-bold tracking-[0.12em] text-white uppercase transition hover:bg-[#af52de] lg:inline-flex"
          >
            <span>YouTube</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen(prev => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="grid h-9 w-9 place-items-center rounded-full bg-[#1d1d1f]/[0.06] text-[#1d1d1f] lg:hidden"
          >
            {mobileOpen ? <XIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Slide-Down Sheet */}
      <AnimatePresence>
        {mobileOpen && (
          <m.nav
            aria-label="Mobile Navigation"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="overflow-hidden border-t border-[#1d1d1f]/[0.07] bg-white/95 backdrop-blur-2xl lg:hidden"
          >
            <div className="mx-auto flex w-[min(100%-32px,1440px)] flex-col gap-1 py-4">
              {(
                [
                  { id: 'home', label: 'Home' },
                  { id: 'songs', label: 'Songs & Covers' },
                  { id: 'merch', label: 'Merchandise' },
                ] as const
              ).map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  className={cn(
                    'flex h-12 items-center justify-between rounded-2xl px-4 text-left text-[17px] font-semibold transition',
                    currentPage === item.id
                      ? 'bg-[#ede6f5] text-[#7a29a8]'
                      : 'text-[#1d1d1f] active:bg-[#f5f5f7]'
                  )}
                >
                  <span>{item.label}</span>
                </button>
              ))}
              <a
                href="https://www.youtube.com/c/TAeOH"
                target="_blank"
                rel="noreferrer"
                className="mt-2 flex h-12 items-center justify-center gap-2 rounded-full bg-[#1d1d1f] text-[14px] font-semibold text-white"
              >
                <span>Watch on YouTube</span>
                <ArrowUpRightIcon className="h-4 w-4" />
              </a>
            </div>
          </m.nav>
        )}
      </AnimatePresence>
    </header>
  )
}
