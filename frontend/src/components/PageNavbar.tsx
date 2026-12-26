import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import { ArrowUpRightIcon, ChevronDownIcon, HeartIcon, LockIcon, MenuIcon, XIcon } from 'lucide-react'
import { TaeohLogo } from '@/components/TaeohLogo'
import { cn } from '@/lib/utils'

export type PageRoute = 'home' | 'songs' | 'merch' | 'gallery' | 'not-found'

interface PageNavbarProps {
  currentPage: PageRoute
  onNavigate: (page: PageRoute) => void
  onOpenAdmin: () => void
  isAdminLoggedIn: boolean
}

const EASE = [0.16, 1, 0.3, 1] as const
const FOCUS_RING =
  'focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:ring-offset-2 focus-visible:outline-none'

const DONATE_LINKS = [
  {
    name: 'EasyDonate',
    tag: 'Main',
    subtitle: 'Primary tip jar · PromptPay & TH',
    href: 'https://easydonate.app/taeoh',
    primary: true,
  },
  {
    name: 'SociaBuzz',
    tag: 'Global',
    subtitle: 'International cards & wallets',
    href: 'https://sociabuzz.com/taeohnomemo/donate',
    primary: false,
  },
] as const

export const PageNavbar = memo(function PageNavbar({
  currentPage,
  onNavigate,
  onOpenAdmin,
  isAdminLoggedIn,
}: PageNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [donateOpen, setDonateOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const donateRef = useRef<HTMLDivElement>(null)
  const prefersReduced = useReducedMotion()

  // Single passive boolean latch so mobile sticky navbar smoothly gains depth on scroll
  useEffect(() => {
    let raf = 0
    const check = () => {
      raf = 0
      const next = window.scrollY > 12
      setScrolled(prev => (prev === next ? prev : next))
    }
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(check)
    }
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  // Lock background page scroll while mobile overlay menu is open
  useEffect(() => {
    if (!mobileOpen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [mobileOpen])

  useEffect(() => {
    if (!donateOpen && !mobileOpen) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (donateOpen && donateRef.current && !donateRef.current.contains(target)) {
        setDonateOpen(false)
      }
      if (mobileOpen && headerRef.current && !headerRef.current.contains(target)) {
        setMobileOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDonateOpen(false)
        setMobileOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [donateOpen, mobileOpen])

  // Keep scrolled glass state synchronously aligned on route changes so mobile header never flickers mid-glide
  useLayoutEffect(() => {
    if (window.scrollY <= 12) {
      setScrolled(false)
    }
  }, [currentPage])

  const go = (page: PageRoute) => {
    const switchingPage = page !== currentPage
    if (mobileOpen || donateOpen || (switchingPage && scrolled)) {
      flushSync(() => {
        setMobileOpen(false)
        setDonateOpen(false)
        if (switchingPage) setScrolled(false)
      })
    }
    onNavigate(page)
  }

  return (
    <header
      ref={headerRef}
      className={cn(
        'taeoh-navbar-vt sticky top-0 z-40 w-full border-b transition-[background-color,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:static lg:border-[#1d1d1f]/[0.08] lg:bg-[#f5f5f7] lg:shadow-none',
        scrolled || mobileOpen
          ? 'border-[#1d1d1f]/12 bg-[#f5f5f7]/96 shadow-[0_8px_24px_-14px_rgba(29,29,31,0.16)]'
          : 'border-[#1d1d1f]/[0.08] bg-[#f5f5f7]'
      )}
    >
      <div className="mx-auto flex h-14 w-[min(100%-32px,1440px)] items-center justify-between gap-2 sm:w-[min(100%-48px,1440px)] lg:grid lg:h-[76px] lg:w-[min(100%-80px,1440px)] lg:grid-cols-[1fr_auto_1fr] lg:items-center">
        {/* Brand */}
        <button
          type="button"
          onClick={() => go('home')}
          className={cn(
            'group inline-flex shrink-0 items-center gap-2 rounded-xl lg:justify-self-start',
            FOCUS_RING
          )}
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
              { id: 'gallery', label: 'Gallery' },
            ] as const
          ).map(item => {
            const active = currentPage === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => go(item.id)}
                className={cn(
                  'relative h-9 cursor-pointer rounded-full px-4 text-[12px] font-bold tracking-[0.1em] uppercase transition-colors duration-200',
                  FOCUS_RING,
                  active
                    ? 'text-white'
                    : 'text-[#1d1d1f] hover:bg-[#f2eef8] hover:text-[#6f5894]'
                )}
              >
                {active && (
                  <m.span
                    layoutId={prefersReduced ? undefined : 'taeoh-nav-active-pill'}
                    transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.72 }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -skew-x-6 rounded-full bg-[#a288c7] shadow-[3px_3px_0px_#1d1d1f]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 lg:justify-self-end">
          {/* Donate Me Button with Orbiting Prism Light + Popover (Desktop; available inside mobile menu on < lg) */}
          <div ref={donateRef} className="relative hidden lg:block">
            <span className="p5-prism-donate inline-flex transition duration-200 hover:-translate-y-0.5">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={donateOpen}
                onClick={() => {
                  setMobileOpen(false)
                  setDonateOpen(v => !v)
                }}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FCE1EE] via-[#ECE0F8] to-[#E2EEFC] px-3 text-[11px] font-bold tracking-[0.06em] text-[#2A1E35] uppercase not-italic transition hover:brightness-[1.03] lg:h-9 lg:px-3.5',
                  FOCUS_RING
                )}
              >
                <HeartIcon className="h-3.5 w-3.5 shrink-0 fill-[#e05793] text-[#e05793]" />
                <span>Donate</span>
                <ChevronDownIcon
                  className={cn(
                    'h-3 w-3 shrink-0 text-[#6f5894] transition-transform duration-200',
                    donateOpen && 'rotate-180'
                  )}
                />
              </button>
            </span>

            <AnimatePresence>
              {donateOpen && (
                <m.div
                  role="menu"
                  aria-label="Donate to TAeOH"
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: EASE }}
                  className="absolute -right-14 z-50 mt-2.5 w-[min(262px,calc(100vw-32px))] origin-top-right overflow-hidden rounded-2xl border-2 border-[#1d1d1f] bg-white p-3 text-[#1d1d1f] shadow-[6px_6px_0px_#1d1d1f,0_20px_42px_-12px_rgba(29,29,31,0.35)] sm:right-0 sm:w-[278px]"
                >
                  <p className="px-1.5 pt-0 pb-2 text-[11px] font-extrabold tracking-[0.12em] text-[#1d1d1f] uppercase not-italic">
                    Support TAeOH
                  </p>
                  <div className="flex flex-col gap-2.5">
                    {DONATE_LINKS.map(link => (
                      <a
                        key={link.name}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        role="menuitem"
                        onClick={() => setDonateOpen(false)}
                        className={cn(
                          'group flex items-center justify-between gap-2.5 rounded-xl border-2 border-[#1d1d1f] px-3.5 py-3 shadow-[3px_3px_0px_#1d1d1f] transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[4px_4px_0px_#1d1d1f] active:translate-y-0',
                          FOCUS_RING,
                          link.primary
                            ? 'bg-gradient-to-r from-[#F9CCE2] via-[#E4C9F5] to-[#CBE2FA]'
                            : 'bg-gradient-to-r from-[#CBE2FA] via-[#D9D0F8] to-[#E8CEF5]'
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-extrabold tracking-[-0.01em] text-[#1d1d1f] not-italic">
                              {link.name}
                            </span>
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-[0.07em] uppercase not-italic',
                                link.primary
                                  ? 'bg-[#1d1d1f] text-white'
                                  : 'border-[1.5px] border-[#1d1d1f] bg-white/95 text-[#1d1d1f]'
                              )}
                            >
                              {link.tag}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11.5px] font-semibold text-[#2A1E35]/85 not-italic">
                            {link.subtitle}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'grid h-7 w-7 shrink-0 place-items-center rounded-full transition-[transform,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5',
                            link.primary
                              ? 'bg-[#1d1d1f] text-white'
                              : 'border-[1.5px] border-[#1d1d1f] bg-white/95 text-[#1d1d1f] group-hover:bg-[#1d1d1f] group-hover:text-white'
                          )}
                        >
                          <ArrowUpRightIcon className="h-3.5 w-3.5" />
                        </span>
                      </a>
                    ))}
                  </div>
                </m.div>
              )}
            </AnimatePresence>
          </div>

          {/* YouTube Primary CTA Button with Orbiting Crimson-Rose-Lavender Light (Main CTA on Mobile & Desktop) */}
          <span className="p5-prism-yt inline-flex shrink-0 transition duration-200 hover:-translate-y-0.5 active:scale-[0.97]">
            <a
              href="https://www.youtube.com/c/TAeOH"
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 text-[11px] font-bold tracking-[0.1em] text-white uppercase not-italic transition hover:bg-[#27242c] lg:h-9 lg:px-4 lg:tracking-[0.12em]',
                FOCUS_RING
              )}
            >
              <span>YouTube</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5 text-[#ff8fa3]" />
            </a>
          </span>

          {/* Minimized Admin / Studio Icon Button — orbiting prism ring when signed in, static when logged out */}
          {isAdminLoggedIn ? (
            <span className="p5-prism-pill inline-flex shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false)
                  setDonateOpen(false)
                  onOpenAdmin()
                }}
                title="Admin Studio (Signed In)"
                aria-label="Open Admin Studio (Signed In)"
                className={cn(
                  'grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-[#f2eef8] text-[#6f5894] transition hover:bg-white lg:h-9 lg:w-9',
                  FOCUS_RING
                )}
              >
                <LockIcon className="h-4 w-4" />
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false)
                setDonateOpen(false)
                onOpenAdmin()
              }}
              title="Admin Login"
              aria-label="Admin Login"
              className={cn(
                'grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full border border-[#1d1d1f]/15 bg-white/85 text-[#1d1d1f]/75 transition hover:border-[#a288c7] hover:text-[#6f5894] lg:h-10 lg:w-10',
                FOCUS_RING
              )}
            >
              <LockIcon className="h-4 w-4" />
            </button>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => {
              setDonateOpen(false)
              setMobileOpen(prev => !prev)
            }}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className={cn(
              'grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full touch-manipulation transition-[background-color,color,transform] duration-200 active:scale-90 lg:hidden',
              mobileOpen
                ? 'bg-[#1d1d1f] text-white'
                : 'bg-[#1d1d1f]/[0.07] text-[#1d1d1f]',
              FOCUS_RING
            )}
          >
            {mobileOpen ? <XIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile GPU Overlay Sheet + Dimmed Tap-Outside Scrim (zero layout reflow / zero page push) */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <m.div
              key="mobile-nav-scrim"
              aria-hidden="true"
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={prefersReduced ? { duration: 0 } : { duration: 0.18, ease: 'easeOut' }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 top-14 z-30 bg-[#16151a]/38 lg:hidden"
            />
            <m.nav
              key="mobile-nav-sheet"
              id="mobile-nav-drawer"
              aria-label="Mobile Navigation"
              initial={prefersReduced ? false : { opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }
              }
              className="fixed inset-x-0 top-14 z-40 max-h-[calc(100svh-56px)] overflow-y-auto overscroll-contain rounded-b-[24px] border-t border-[#1d1d1f]/[0.08] bg-white shadow-[0_24px_48px_-16px_rgba(22,21,26,0.34)] lg:hidden"
            >
              <div className="mx-auto flex w-[min(100%-32px,1440px)] flex-col gap-1.5 pt-3.5 pb-5">
                {(
                  [
                    { id: 'home', label: 'Home' },
                    { id: 'songs', label: 'Songs & Covers' },
                    { id: 'merch', label: 'Merchandise' },
                    { id: 'gallery', label: 'Fan Art Gallery' },
                  ] as const
                ).map(item => {
                  const active = currentPage === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => go(item.id)}
                      className={cn(
                        'flex h-12 w-full cursor-pointer items-center justify-between rounded-2xl px-4 text-left text-[16.5px] font-semibold not-italic touch-manipulation transition-[background-color,color,transform] duration-150 active:scale-[0.985]',
                        FOCUS_RING,
                        active
                          ? 'bg-[#f2eef8] text-[#5a4280]'
                          : 'text-[#1d1d1f] active:bg-[#f5f5f7]'
                      )}
                    >
                      <span>{item.label}</span>
                      {active && (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full bg-[#a288c7]"
                        />
                      )}
                    </button>
                  )
                })}

                {/* Mobile Quick Support Links */}
                <div className="mt-2.5 border-t border-[#1d1d1f]/[0.08] pt-3">
                  <p className="mb-2 px-1 text-[10.5px] font-bold tracking-[0.14em] text-[#6e6e73] uppercase not-italic">
                    Support TAeOH
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {DONATE_LINKS.map(link => (
                      <a
                        key={link.name}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          'flex h-11 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold not-italic touch-manipulation transition-[transform,box-shadow] duration-150 active:scale-[0.97]',
                          FOCUS_RING,
                          link.primary
                            ? 'p5-prism-donate'
                            : 'border-[1.5px] border-[#1d1d1f] bg-gradient-to-r from-[#D4E7FA] via-[#E1DAFA] to-[#EEDCF8] text-[#2A1E35] shadow-[2px_2px_0px_#1d1d1f]'
                        )}
                      >
                        {link.primary ? (
                          <span className="flex h-full w-full items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#FCE1EE] via-[#ECE0F8] to-[#E2EEFC] text-[#2A1E35]">
                            <HeartIcon className="h-3.5 w-3.5 fill-[#e05793] text-[#e05793]" />
                            <span>{link.name}</span>
                          </span>
                        ) : (
                          <>
                            <span>{link.name}</span>
                            <ArrowUpRightIcon className="h-3.5 w-3.5 text-[#1d1d1f]" />
                          </>
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </m.nav>
          </>
        )}
      </AnimatePresence>
    </header>
  )
})
