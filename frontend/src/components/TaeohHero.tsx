import { createContext, Fragment, useCallback, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { PointerEvent as ReactPointerEvent, SVGProps } from 'react'
import {
  animate,
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react'
import type { MotionStyle, Transition } from 'motion/react'
import {
  ArrowUpRightIcon,
  CheckIcon,
  ImagePlusIcon,
  LayersIcon,
  MinusIcon,
  MoveIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  XIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { encodeTransparentCanvasSafe } from '@/lib/imageUtils'

/* ------------------------------ Props ------------------------------ */

export interface TaeohShowcaseDisc {
  label: string
  title: string
  coverLines: string[]
  topics: string[]
  art: 'starlight' | 'violet' | 'midnight' | 'sakura'
  imageUrl?: string
  colors: { cover: string; type: string; spine: string }
  chapter: string
  chapterTitle: string
  text: string
  youtubeId?: string
}

export interface TaeohLetter {
  eyebrow: string
  greeting: string
  stamp: string
  postmark: string
  seal: string
  sealing: string
  messages: string[]
  counter: string
}

export interface TaeohSocialLink {
  label: string
  href: string
}

export interface TaeohMotion {
  delays: {
    nav: number
    first: number
    last: number
    portrait: number
    book: number
    pad: number
    intro: number
    socials: number
  }
  letterStagger: number
  depth: { portrait: number; first: number; last: number }
  letter: {
    perCharacter: number
    pauseAfterPunctuation: number
    beforeSeal: number
    press: number
    sealHold: number
  }
  bookTilt: number
  bookOpen: number
  bookCycle: number
  spotlight: { radius: number; readyAfter: number }
  cursor: { dot: number; ring: number; disc: number; readLabel: string }
}

export interface TaeohSplash {
  drawAt: number
  drawDuration: number
  floodAt: number
  floodDuration: number
  openAt: number
  openDuration: number
  fontTimeout: number
}

export interface TaeohHeroProps {
  brand: { name: string; href: string }
  navCta?: { label: string; href: string }
  navStatus?: { label: string; detail: string }
  name: {
    first: string
    last: string
    word1Scale?: number
    word1OffsetX?: number
    word1OffsetY?: number
    word2Scale?: number
    word2OffsetX?: number
    word2OffsetY?: number
  }
  intro: { roles: string[]; headline: string[]; description: string }
  portrait?: {
    src: string
    alt: string
    width: number
    height: number
    scale?: number
    offsetX?: number
    offsetY?: number
    layer?: 'front' | 'back'
  }
  onSaveHeroModel?: (next: {
    src: string
    scale: number
    offsetX: number
    offsetY: number
    layer: 'front' | 'back'
    word1Scale: number
    word1OffsetX: number
    word1OffsetY: number
    word2Scale: number
    word2OffsetX: number
    word2OffsetY: number
  }) => Promise<void>
  discs?: TaeohShowcaseDisc[]
  discCard?: { href: string; open: string; close: string; folio: string }
  letter?: TaeohLetter
  socialLinks?: TaeohSocialLink[]
  onSelectSongFilter?: (filter: string) => void
  onNavigate?: (page: 'home' | 'songs' | 'merch') => void
  onOpenAdmin?: () => void
  isAdminLoggedIn?: boolean
  editMode?: boolean
  onEditSection?: (section: 'hero' | 'letter') => void
  reducedMotion?: boolean
  className?: string
}

/* ----------------------------- Defaults ----------------------------- */

const EASE = [0.16, 1, 0.3, 1] as const

const DEFAULT_MOTION: TaeohMotion = {
  delays: { nav: 0, first: 0.1, last: 0.25, portrait: 0.4, book: 0.6, pad: 0.7, intro: 0.8, socials: 1.15 },
  letterStagger: 0.055,
  depth: { portrait: 14, first: 6, last: 9 },
  letter: { perCharacter: 0.065, pauseAfterPunctuation: 0.32, beforeSeal: 1.4, press: 0.8, sealHold: 4.5 },
  bookTilt: 14,
  bookOpen: 34,
  bookCycle: 3.6,
  spotlight: { radius: 150, readyAfter: 2.0 },
  cursor: { dot: 10, ring: 44, disc: 76, readLabel: 'Snap' },
}

const DEFAULT_SPLASH: TaeohSplash = {
  drawAt: 0.08,
  drawDuration: 0.65,
  floodAt: 0.6,
  floodDuration: 0.55,
  openAt: 1.2,
  openDuration: 0.75,
  fontTimeout: 1.0,
}

const MEDIA = {
  finePointer: '(hover: hover) and (pointer: fine)',
  composition: '(min-width: 1024px) and (min-aspect-ratio: 5/4)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
}

interface HeroContextValue {
  BRAND: { name: string; href: string }
  NAV_CTA: { label: string; href: string } | undefined
  NAV_STATUS: { label: string; detail: string }
  NAME: {
    first: string
    last: string
    word1Scale?: number
    word1OffsetX?: number
    word1OffsetY?: number
    word2Scale?: number
    word2OffsetX?: number
    word2OffsetY?: number
  }
  INTRO: { roles: string[]; headline: string[]; description: string }
  IMAGES: {
    portrait:
      | {
          src: string
          alt: string
          width: number
          height: number
          scale?: number
          offsetX?: number
          offsetY?: number
          layer?: 'front' | 'back'
        }
      | undefined
  }
  onSaveHeroModel?: (next: {
    src: string
    scale: number
    offsetX: number
    offsetY: number
    layer: 'front' | 'back'
    word1Scale: number
    word1OffsetX: number
    word1OffsetY: number
    word2Scale: number
    word2OffsetX: number
    word2OffsetY: number
  }) => Promise<void>
  DISCS: TaeohShowcaseDisc[]
  DISC_CARD: { href: string; open: string; close: string; folio: string }
  LETTER: TaeohLetter
  SOCIAL_LINKS: TaeohSocialLink[]
  MOTION: TaeohMotion
  SPLASH: TaeohSplash
  REDUCED: boolean | undefined
  onSelectSongFilter?: (filter: string) => void
  onNavigate?: (page: 'home' | 'songs' | 'merch') => void
  onOpenAdmin?: () => void
  isAdminLoggedIn?: boolean
  editMode?: boolean
  onEditSection?: (section: 'hero' | 'letter') => void
}

const EMPTY_LETTER: TaeohLetter = {
  eyebrow: '',
  greeting: '',
  stamp: '',
  postmark: '',
  seal: '',
  sealing: '',
  messages: [],
  counter: '',
}

const HeroContext = createContext<HeroContextValue | null>(null)

const useHeroCtx = () => {
  const value = useContext(HeroContext)
  if (!value) throw new Error('TaeohHero parts must render inside <TaeohHero>')
  return value
}

const useReduce = () => {
  const { REDUCED } = useHeroCtx()
  const system = useReducedMotion()
  return REDUCED ?? system
}

const IntroContext = createContext(true)
const useIntroStarted = () => useContext(IntroContext)

const OnScreenContext = createContext(true)
const useHeroOnScreen = () => useContext(OnScreenContext)

const useMediaQuery = (query: string) => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query]
  )

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  )
}

const reveal = (reduceMotion: boolean | null, delay: number, duration = 1): Transition => {
  return reduceMotion ? { duration: 0 } : { delay, duration, ease: EASE }
}

/**
 * Apple-Purple ink duotone & silhouette outline filters.
 * Maps portrait luminance from Apple Space Black (#1d1d1f) through Apple Purple (#a288c7) to Apple Light (#f5f5f7).
 */
const PurpleInkFilters = (props: SVGProps<SVGSVGElement>) => {
  return (
    <svg width="0" height="0" aria-hidden focusable="false" className="absolute" {...props}>
      <filter id="ea-ink-duotone" colorInterpolationFilters="sRGB">
        <feColorMatrix
          type="matrix"
          values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0"
        />
        <feComponentTransfer>
          <feFuncR type="table" tableValues="0.114 0.38 0.635 0.961" />
          <feFuncG type="table" tableValues="0.114 0.32 0.533 0.961" />
          <feFuncB type="table" tableValues="0.122 0.52 0.780 0.969" />
        </feComponentTransfer>
      </filter>

      <filter id="ea-ink-outline">
        <feMorphology in="SourceAlpha" operator="erode" radius="2" result="inside" />
        <feComposite in="SourceGraphic" in2="inside" operator="out" />
      </filter>
    </svg>
  )
}

type MaskedWordProps = {
  text: string
  delay: number
  from: 'below' | 'above'
  reverse?: boolean
}

const measureKerning = (element: HTMLElement, text: string) => {
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return []
  const style = getComputedStyle(element)
  const shown = style.textTransform === 'uppercase' ? text.toUpperCase() : text
  context.font = `${style.fontWeight} 100px ${style.fontFamily}`
  const width = (value: string) => context.measureText(value).width

  return [...shown].map((letter, index) => {
    const next = shown[index + 1]
    return next ? (width(letter + next) - width(letter) - width(next)) / 100 : 0
  })
}

const MaskedWord = ({ text, delay, from, reverse = false }: MaskedWordProps) => {
  const { MOTION } = useHeroCtx()
  const [kerning, setKerning] = useState<number[]>([])
  const wordRef = useRef<HTMLSpanElement>(null)
  const reduceMotion = useReduce()
  const started = useIntroStarted()

  const letters = [...text]
  const offset = from === 'below' ? '105%' : '-105%'

  useEffect(() => {
    let active = true
    document.fonts.ready.then(() => {
      if (active && wordRef.current) setKerning(measureKerning(wordRef.current, text))
    })
    return () => {
      active = false
    }
  }, [text])

  return (
    <span ref={wordRef} aria-hidden className="inline-block whitespace-nowrap">
      {letters.map((letter, index) => {
        const order = reverse ? letters.length - 1 - index : index
        return (
          <span
            key={`${letter}-${index}`}
            className="ea-letter-mask inline-block"
            style={kerning[index] ? { marginRight: `${kerning[index]}em` } : undefined}
          >
            <m.span
              className="inline-block"
              initial={{ transform: `translateY(${offset})` }}
              animate={started ? { transform: 'translateY(0%)' } : undefined}
              transition={reveal(reduceMotion, delay + order * MOTION.letterStagger, 1.05)}
            >
              {letter}
            </m.span>
          </span>
        )
      })}
    </span>
  )
}

type CursorMode = 'dot' | 'link' | 'read'
const TRAIL_SPRING = { stiffness: 420, damping: 34, mass: 0.5 }

const modeFor = (target: EventTarget | null): CursorMode => {
  if (!(target instanceof Element)) return 'dot'
  if (target.closest('.ea-book-frame')) return 'read'
  if (target.closest('a, button')) return 'link'
  return 'dot'
}

const InkCursor = () => {
  const [mode, setMode] = useState<CursorMode>('dot')
  const rootRef = useRef<HTMLDivElement>(null)
  const modeRef = useRef<CursorMode>('dot')

  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const visible = useMotionValue(0)
  const trailX = useSpring(x, TRAIL_SPRING)
  const trailY = useSpring(y, TRAIL_SPRING)

  const { MOTION } = useHeroCtx()
  const { dot, ring, disc, readLabel } = MOTION.cursor

  useEffect(() => {
    const hero = rootRef.current?.parentElement
    if (!hero) return

    const handleMove = (event: PointerEvent) => {
      const rect = hero.getBoundingClientRect()
      const next = modeFor(event.target)
      x.set(event.clientX - rect.left)
      y.set(event.clientY - rect.top)
      visible.set(1)
      if (next !== modeRef.current) {
        modeRef.current = next
        setMode(next)
      }
    }

    const handleLeave = () => visible.set(0)

    hero.addEventListener('pointermove', handleMove, { passive: true })
    hero.addEventListener('pointerleave', handleLeave)
    return () => {
      hero.removeEventListener('pointermove', handleMove)
      hero.removeEventListener('pointerleave', handleLeave)
    }
  }, [x, y, visible])

  return (
    <div ref={rootRef} aria-hidden className="pointer-events-none absolute inset-0 z-[60] overflow-hidden">
      <m.div className="absolute top-0 left-0" style={{ x: trailX, y: trailY, opacity: visible }}>
        <m.div
          className="border-ea-accent absolute rounded-full border-[1.5px]"
          style={{ width: ring, height: ring, left: -ring / 2, top: -ring / 2 }}
          initial={{ transform: 'scale(0.2)', opacity: 0 }}
          animate={mode === 'link' ? { transform: 'scale(1)', opacity: 1 } : { transform: 'scale(0.2)', opacity: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
        />
        <m.div
          className="bg-ea-accent text-ea-page absolute grid place-items-center rounded-full text-[11px] font-medium tracking-[0.18em] uppercase"
          style={{ width: disc, height: disc, left: -disc / 2, top: -disc / 2 }}
          initial={{ transform: 'scale(0)', opacity: 0 }}
          animate={mode === 'read' ? { transform: 'scale(1)', opacity: 1 } : { transform: 'scale(0)', opacity: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
        >
          {readLabel}
        </m.div>
      </m.div>

      <m.div className="absolute top-0 left-0" style={{ x, y, opacity: visible }}>
        <m.div
          className="bg-ea-accent ring-ea-page absolute rounded-full ring-2"
          style={{ width: dot, height: dot, left: -dot / 2, top: -dot / 2 }}
          animate={{ transform: mode === 'dot' ? 'scale(1)' : mode === 'link' ? 'scale(0.5)' : 'scale(0)' }}
          transition={{ duration: 0.3, ease: EASE }}
        />
      </m.div>
    </div>
  )
}

const SWEEP_EASE = [0.76, 0, 0.24, 1] as const
const FLOOD = { fromRadius: 70, toRadius: 760 }

const InkSplash = ({ onOpen }: { onOpen: () => void }) => {
  const { INTRO, NAME, SPLASH } = useHeroCtx()
  const [tracing, setTracing] = useState(false)
  const [done, setDone] = useState(false)
  const openedRef = useRef(false)

  const clipId = useId()
  const wipeId = useId()
  const hole = useMotionValue(0)
  const holeEdge = useTransform(hole, value => value - 1)
  const maskImage = useMotionTemplate`radial-gradient(circle ${hole}px at 50% 50%, transparent ${holeEdge}px, #000 ${hole}px)`

  const open = useCallback(() => {
    if (openedRef.current) return
    openedRef.current = true
    onOpen()
    const radius = Math.hypot(window.innerWidth, window.innerHeight) / 2 + 24
    animate(hole, radius, { duration: SPLASH.openDuration, ease: SWEEP_EASE }).then(() => setDone(true))
  }, [hole, onOpen, SPLASH.openDuration])

  useEffect(() => {
    let active = true
    const timeout = new Promise(resolve => window.setTimeout(resolve, SPLASH.fontTimeout * 1000))
    Promise.race([document.fonts.ready, timeout]).then(() => {
      if (active) setTracing(true)
    })
    return () => {
      active = false
    }
  }, [SPLASH.fontTimeout])

  useEffect(() => {
    if (!tracing) return
    const timer = window.setTimeout(open, SPLASH.openAt * 1000)
    return () => window.clearTimeout(timer)
  }, [tracing, open, SPLASH.openAt])

  useEffect(() => {
    if (done) return
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    window.addEventListener('keydown', open)
    return () => {
      root.style.overflow = previous
      window.removeEventListener('keydown', open)
    }
  }, [done, open])

  if (done) return null

  return (
    <m.div
      aria-hidden
      className="ea-splash bg-ea-ink fixed top-0 left-0 z-50 flex h-svh w-full flex-col"
      style={{ maskImage, WebkitMaskImage: maskImage }}
      onPointerDown={open}
    >
      <div className="ea-wrap flex h-19 shrink-0 items-center justify-center sm:justify-between">
        <m.p
          className="text-ea-page/70 flex gap-[0.6em] text-[10px] font-medium tracking-[0.18em] uppercase sm:text-[11px] sm:tracking-[0.2em]"
          initial={{ opacity: 0 }}
          animate={tracing ? { opacity: 1 } : undefined}
          transition={{ delay: 0.15, duration: 0.7 }}
        >
          {INTRO.roles.map((role, index) => (
            <Fragment key={role}>
              {index > 0 && <span className="text-ea-accent">/</span>}
              <span>{role}</span>
            </Fragment>
          ))}
        </m.p>
        <span className="hidden text-[11px] font-medium tracking-[0.16em] text-[#f5f5f7]/50 uppercase sm:inline">
          Click or press any key
        </span>
      </div>

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5">
        <svg viewBox="0 0 1280 440" className="ea-splash-name font-ea-display font-extrabold">
          <defs>
            <clipPath id={wipeId}>
              <m.rect
                x={0}
                y={0}
                width={1280}
                height={440}
                style={{ originX: 0 }}
                initial={{ scaleX: 0 }}
                animate={tracing ? { scaleX: 1 } : undefined}
                transition={{ delay: SPLASH.drawAt, duration: SPLASH.drawDuration, ease: EASE }}
              />
            </clipPath>
            <clipPath id={clipId}>
              <m.circle
                cx={0}
                cy={230}
                r={FLOOD.fromRadius}
                initial={{ x: -260, scale: 1 }}
                animate={tracing ? { x: 640, scale: (FLOOD.toRadius * 1.2) / FLOOD.fromRadius } : undefined}
                transition={{ delay: SPLASH.floodAt, duration: SPLASH.floodDuration, ease: SWEEP_EASE }}
              />
            </clipPath>
          </defs>

          <g clipPath={`url(#${wipeId})`} filter="url(#ea-ink-outline)" textAnchor="middle">
            <text x={640} y={230} fontSize={190} letterSpacing="-0.02em" fill="var(--color-ea-accent)">
              {NAME.first.toUpperCase()}
            </text>
            <text x={640} y={390} fontSize={145} letterSpacing="-0.02em" fill="var(--color-ea-page)">
              {NAME.last.toUpperCase()}
            </text>
          </g>

          <g clipPath={`url(#${clipId})`} textAnchor="middle">
            <text x={640} y={230} fontSize={190} letterSpacing="-0.02em" fill="var(--color-ea-accent)">
              {NAME.first.toUpperCase()}
            </text>
            <text x={640} y={390} fontSize={145} letterSpacing="-0.02em" fill="var(--color-ea-page)">
              {NAME.last.toUpperCase()}
            </text>
          </g>
        </svg>
      </div>

      {/* Mobile-friendly bottom hint */}
      <div className="pointer-events-none mt-auto pb-8 text-center sm:hidden">
        <span className="text-[11px] font-medium tracking-[0.18em] text-[#f5f5f7]/45 uppercase">
          Tap anywhere to skip
        </span>
      </div>
    </m.div>
  )
}

const WRITTEN = {
  hidden: { opacity: 0, transform: 'translateY(0.45em)', clipPath: 'inset(0% 0% 100% 0%)' },
  shown: { opacity: 1, transform: 'translateY(0em)', clipPath: 'inset(-20% -5% -35% -5%)' },
}

const VtuberIntro = () => {
  const { INTRO, MOTION, isAdminLoggedIn, editMode, onEditSection } = useHeroCtx()
  const reduceMotion = useReduce()
  const started = useIntroStarted()
  const start = MOTION.delays.intro

  return (
    <div className="ea-intro">
      {(isAdminLoggedIn || editMode) && onEditSection && (
        <button
          type="button"
          onClick={() => onEditSection('hero')}
          className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#a288c7] bg-white/95 px-2.5 py-1 text-[10.5px] font-semibold text-[#6f5894] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
        >
          <PencilIcon className="h-3 w-3" />
          Edit Hero
        </button>
      )}
      <m.p
        className="ea-intro-roles text-ea-ink font-semibold uppercase"
        initial={WRITTEN.hidden}
        animate={started ? WRITTEN.shown : undefined}
        transition={reveal(reduceMotion, start, 0.9)}
      >
        {INTRO.roles.map((role, index) => (
          <Fragment key={role}>
            {index > 0 && (
              <span aria-hidden className="text-ea-accent">
                /
              </span>
            )}
            <span>{role}</span>
          </Fragment>
        ))}
      </m.p>

      <p className="ea-intro-headline text-ea-ink font-medium">
        {INTRO.headline.map((line, index) => (
          <m.span
            key={line}
            className="block"
            initial={WRITTEN.hidden}
            animate={started ? WRITTEN.shown : undefined}
            transition={reveal(reduceMotion, start + 0.1 + index * 0.09, 1)}
          >
            {line}
          </m.span>
        ))}
      </p>

      <m.hr
        className="ea-intro-rule bg-ea-accent origin-left border-0"
        initial={{ transform: 'scaleX(0)' }}
        animate={started ? { transform: 'scaleX(1)' } : undefined}
        transition={reveal(reduceMotion, start + 0.45, 0.9)}
      />

      <m.p
        className="ea-intro-description text-ea-muted font-normal"
        initial={{ opacity: 0, transform: 'translateY(10px)' }}
        animate={started ? { opacity: 1, transform: 'translateY(0px)' } : undefined}
        transition={reveal(reduceMotion, start + 0.55, 0.9)}
      >
        {INTRO.description}
      </m.p>
    </div>
  )
}

const SocialLinks = () => {
  const { MOTION, SOCIAL_LINKS, onNavigate } = useHeroCtx()
  const reduceMotion = useReduce()
  const started = useIntroStarted()
  const enter = (step: number) => reveal(reduceMotion, MOTION.delays.socials + step * 0.07, 0.8)

  return (
    <ul
      aria-label="Social links"
      className="ea-socials text-ea-ink flex items-center gap-2.5 text-[14px] lg:gap-2 lg:text-[13px]"
    >
      {SOCIAL_LINKS.map((link, index) => {
        const isExternal = /^https?:\/\//i.test(link.href)
        const internalPage =
          link.href === '/songs' ? 'songs' : link.href === '/merch' ? 'merch' : link.href === '/' ? 'home' : null

        return (
          <Fragment key={link.label}>
            {index > 0 && (
              <m.li
                aria-hidden
                className="text-ea-accent"
                initial={{ opacity: 0 }}
                animate={started ? { opacity: 1 } : undefined}
                transition={enter(index * 2 - 1)}
              >
                /
              </m.li>
            )}
            <m.li
              initial={{ opacity: 0, transform: 'translateY(8px)' }}
              animate={started ? { opacity: 1, transform: 'translateY(0px)' } : undefined}
              transition={enter(index * 2)}
            >
              <a
                href={link.href}
                target={isExternal ? '_blank' : undefined}
                rel={isExternal ? 'noopener noreferrer' : undefined}
                onClick={
                  internalPage && onNavigate
                    ? e => {
                        e.preventDefault()
                        onNavigate(internalPage)
                      }
                    : undefined
                }
                className="ea-link inline-flex min-h-10 items-center"
              >
                {link.label}
              </a>
            </m.li>
          </Fragment>
        )
      })}
    </ul>
  )
}

type Stage = 'typing' | 'pressing' | 'sealing'

const tomorrowLabel = () => {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const pad = (value: number) => String(value).padStart(2, '0')

const Envelope = ({ date }: { date: string }) => {
  const { LETTER } = useHeroCtx()
  const reduceMotion = useReduce()
  const timing = (delay: number, duration: number) =>
    reduceMotion ? { duration: 0 } : { delay, duration, ease: EASE }

  return (
    <span aria-hidden className="ea-envelope">
      <m.span
        className="ea-envelope-letter"
        initial={{ transform: 'translateY(-78%)' }}
        animate={{ transform: 'translateY(6%)' }}
        transition={timing(0.2, 1.05)}
      />
      <span className="ea-envelope-side ea-envelope-left" />
      <span className="ea-envelope-side ea-envelope-right" />
      <span className="ea-envelope-bottom" />
      <m.span
        className="ea-envelope-flap"
        initial={{ transform: 'rotateX(180deg)', opacity: 0 }}
        animate={{ transform: 'rotateX(0deg)', opacity: 1 }}
        transition={timing(1.2, 0.95)}
      >
        <span className="ea-envelope-flap-shape" />
      </m.span>
      <m.span
        className="ea-wax-seal font-ea-display"
        initial={{ transform: 'scale(2.2)', opacity: 0 }}
        animate={{ transform: 'scale(1)', opacity: 1 }}
        transition={timing(2.25, 0.55)}
      >
        {LETTER.seal}
      </m.span>
      <m.span
        className="ea-postmark"
        initial={{ transform: 'scale(1.7) rotate(-34deg)', opacity: 0 }}
        animate={{ transform: 'scale(1) rotate(-12deg)', opacity: 1 }}
        transition={timing(2.75, 0.55)}
      >
        <span>{LETTER.postmark}</span>
        <span className="ea-postmark-date">{date}</span>
      </m.span>
    </span>
  )
}

const StarlightLetter = () => {
  const { LETTER, MOTION, isAdminLoggedIn, editMode, onEditSection } = useHeroCtx()
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState(0)
  const [stage, setStage] = useState<Stage>('typing')
  const waitedRef = useRef({ step: '', ms: 0 })

  const reduceMotion = useReduce()
  const started = useIntroStarted()
  const onScreen = useHeroOnScreen()

  const timing = MOTION.letter
  const message = LETTER.messages[index]
  const shown = reduceMotion ? message : message.slice(0, typed)
  const finished = shown.length === message.length
  const swap = reduceMotion ? { duration: 0 } : { duration: 0.75, ease: EASE }

  useEffect(() => {
    if (!started || reduceMotion || !onScreen) return
    let delay: number
    let step: () => void

    if (stage === 'typing' && typed < message.length) {
      const previous = message[typed - 1] ?? ''
      delay = timing.perCharacter + (/[,.]/.test(previous) ? timing.pauseAfterPunctuation : 0)
      step = () => setTyped(count => count + 1)
    } else if (stage === 'typing') {
      delay = timing.beforeSeal
      step = () => setStage('pressing')
    } else if (stage === 'pressing') {
      delay = timing.press
      step = () => setStage('sealing')
    } else {
      delay = timing.sealHold
      step = () => {
        setIndex(current => (current + 1) % LETTER.messages.length)
        setTyped(0)
        setStage('typing')
      }
    }

    const key = `${index}:${stage}:${typed}`
    const waited = waitedRef.current.step === key ? waitedRef.current.ms : 0
    const begun = performance.now() - waited
    const timer = window.setTimeout(step, Math.max(0, delay * 1000 - waited))

    return () => {
      waitedRef.current = { step: key, ms: performance.now() - begun }
      window.clearTimeout(timer)
    }
  }, [started, reduceMotion, onScreen, index, stage, typed, message, timing, LETTER.messages.length])

  return (
    <m.section
      aria-label={LETTER.eyebrow}
      className="ea-pad"
      initial={{ clipPath: 'inset(0% 0% 0% 100%)' }}
      animate={started ? { clipPath: 'inset(-10% -10% 0% -10%)' } : undefined}
      transition={reveal(reduceMotion, MOTION.delays.pad, 1.15)}
    >
      <p className="sr-only">{`${LETTER.greeting} ${LETTER.messages[0]}`}</p>
      {(isAdminLoggedIn || editMode) && onEditSection && (
        <button
          type="button"
          onClick={() => onEditSection('letter')}
          className="absolute top-2 right-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#a288c7] bg-white/95 px-2.5 py-1 text-[10.5px] font-semibold text-[#6f5894] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
        >
          <PencilIcon className="h-3 w-3" />
          Edit Note
        </button>
      )}
      <div aria-hidden className="ea-pad-inner">
        <AnimatePresence mode="wait" initial={false}>
          {stage !== 'sealing' ? (
            <m.div
              key={`sheet-${index}`}
              className="ea-letter-sheet"
              initial={{ opacity: 0, transform: 'translateY(28px) rotate(-1.4deg)' }}
              animate={{ opacity: 1, transform: 'translateY(0px) rotate(-1.4deg)' }}
              exit={{ opacity: 0, transform: 'translateY(40px) scale(0.94) rotate(-1.4deg)' }}
              transition={swap}
            >
              <p className="ea-letter-eyebrow">
                <span className="ea-letter-eyebrow-dot" aria-hidden />
                {LETTER.eyebrow}
              </p>
              <span className={cn('ea-letter-stamp', finished && 'is-ready', stage === 'pressing' && 'is-pressed')}>
                {LETTER.stamp}
              </span>
              <p className="ea-letter-greeting">
                <span className="ea-letter-greeting-hl">{LETTER.greeting}</span>
              </p>
              <p className="ea-letter-field ea-letter-read">
                {shown}
                {stage === 'typing' && !reduceMotion && <span className="ea-letter-caret" />}
              </p>
              <p className="ea-letter-meta">
                {LETTER.counter} {pad(index + 1)} / {pad(LETTER.messages.length)}
              </p>
            </m.div>
          ) : (
            <m.div
              key={`envelope-${index}`}
              className="ea-letter-envelope-view"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, x: '70%', rotate: 8 }}
              transition={reduceMotion ? { duration: 0 } : { duration: 0.9, ease: [0.6, 0, 0.35, 1] }}
            >
              <p className="ea-letter-eyebrow">
                {LETTER.sealing} · {tomorrowLabel()}
              </p>
              <Envelope date={tomorrowLabel()} />
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </m.section>
  )
}

const TURN_SPRING = { stiffness: 180, damping: 22, mass: 0.7 }

/**
 * Interactive Polaroid Instant-Photo Deck for TAeOH (📸).
 * Shows the active track as a rounded Polaroid print with peeking neighbor prints on the left & right,
 * subtle 3D pointer tilt, and a crisp camera-shutter flash when clicking to advance to the next photo.
 */
const FeaturedDiscShowcase = () => {
  const { DISC_CARD, DISCS, MOTION } = useHeroCtx()
  const [index, setIndex] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [flashing, setFlashing] = useState(false)

  const shownRef = useRef<{ index: number; ms: number } | null>(null)
  const flashTimerRef = useRef<number | null>(null)

  const reduceMotion = useReduce()
  const started = useIntroStarted()
  const onScreen = useHeroOnScreen()
  const finePointer = useMediaQuery(MEDIA.finePointer)

  const pointerX = useMotionValue(0)
  const pointerY = useMotionValue(0)
  const springX = useSpring(pointerX, TURN_SPRING)
  const springY = useSpring(pointerY, TURN_SPRING)

  const rotateY = useTransform(springX, x => x * 10)
  const rotateX = useTransform(springY, y => -y * 7)

  const turnActive = finePointer && !reduceMotion
  const { delays } = MOTION
  const total = DISCS.length
  const safeIndex = total > 0 ? index % total : 0
  const disc = DISCS[safeIndex]

  useEffect(() => {
    if (total > 0 && index >= total) {
      setIndex(0)
    }
  }, [total, index])

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!started || hovered || reduceMotion || !onScreen || total <= 1) return
    const shown = shownRef.current?.index === safeIndex ? shownRef.current.ms : 0
    const begun = performance.now() - shown
    const timer = window.setTimeout(
      () => {
        setIndex(current => (current + 1) % total)
      },
      Math.max(0, MOTION.bookCycle * 1000 - shown)
    )
    return () => {
      shownRef.current = { index: safeIndex, ms: performance.now() - begun }
      window.clearTimeout(timer)
    }
  }, [started, hovered, reduceMotion, onScreen, safeIndex, total, MOTION.bookCycle])

  useEffect(() => {
    shownRef.current = null
  }, [hovered])

  if (!disc) return null

  const handleClick = () => {
    if (total <= 1) return
    if (!reduceMotion) {
      setFlashing(true)
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current)
      flashTimerRef.current = window.setTimeout(() => setFlashing(false), 180)
    }
    setIndex(current => (current + 1) % total)
  }

  const handlePointerEnter = () => setHovered(true)

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!turnActive) return
    const rect = event.currentTarget.getBoundingClientRect()
    pointerX.set(((event.clientX - rect.left) / rect.width) * 2 - 1)
    pointerY.set(((event.clientY - rect.top) / rect.height) * 2 - 1)
  }

  const handlePointerLeave = () => {
    setHovered(false)
    pointerX.set(0)
    pointerY.set(0)
  }

  const listenHref = disc.youtubeId
    ? `https://www.youtube.com/watch?v=${disc.youtubeId}`
    : DISC_CARD.href

  // Build ordered slots around safeIndex so cards glide smoothly from right -> center -> left
  const slideSpring = reduceMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 210, damping: 28, mass: 0.9 }

  const getOffset = (itemIndex: number) => {
    let diff = itemIndex - safeIndex
    if (diff > total / 2) diff -= total
    if (diff < -total / 2) diff += total
    return diff
  }

  return (
    <figure className="ea-book">
      <m.button
        type="button"
        aria-label={`Next polaroid snapshot (${disc.title})`}
        className="ea-book-frame relative block w-full overflow-hidden !bg-transparent"
        initial={{ clipPath: 'inset(0% 0% 100% 0%)' }}
        animate={started ? { clipPath: 'inset(0% 0% 0% 0%)' } : undefined}
        transition={reveal(reduceMotion, delays.book, 1.05)}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      >
        {/* Soft horizontal edge-fade mask so peeking Polaroids blend seamlessly into #f5f5f7 */}
        <span
          aria-hidden
          className="relative flex h-full w-full items-center justify-center overflow-hidden [perspective:900px] [mask-image:linear-gradient(to_right,transparent_0%,#000_13%,#000_87%,transparent_100%)] [-webkit-mask-image:linear-gradient(to_right,transparent_0%,#000_13%,#000_87%,transparent_100%)]"
        >
          {/* Soft ambient lavender glow behind center Polaroid */}
          <span className="pointer-events-none absolute h-[75%] w-[52%] rounded-full bg-[#a288c7]/14 blur-2xl" />

          {DISCS.map((item, idx) => {
            const offset = getOffset(idx)
            const isCenter = offset === 0
            const isVisible = Math.abs(offset) <= 1
            const itemTitle = item.title.replace(/〖歌ってみた〗/g, '').trim()

            return (
              <m.span
                key={`${item.title}-${idx}`}
                initial={false}
                animate={{
                  x: `${offset * 78}%`,
                  scale: isCenter ? 1 : 0.82,
                  rotate: isCenter ? -1 : offset * 7,
                  opacity: isCenter ? 1 : isVisible ? 0.55 : 0,
                  zIndex: isCenter ? 20 : isVisible ? 10 : 0,
                }}
                transition={slideSpring}
                style={isCenter ? { rotateX, rotateY } : undefined}
                className="pointer-events-none absolute flex h-[86%] aspect-[4/4.5] flex-col rounded-[14px] border border-[#1d1d1f]/[0.07] bg-white p-[6px] pb-[8px] shadow-[0_14px_34px_-12px_rgba(29,29,31,0.28)]"
              >
                <span className="relative min-h-0 flex-1 overflow-hidden rounded-[10px] bg-[#1d1d1f]">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={isCenter ? item.title : ''}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="block h-full w-full bg-gradient-to-br from-[#a288c7] to-[#1d1d1f]" />
                  )}
                </span>
                <span className="mt-1.5 flex items-center justify-between gap-1.5 px-1">
                  <span className="truncate text-[10px] font-semibold tracking-[-0.01em] text-[#1d1d1f]">
                    {itemTitle}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[9px] font-semibold text-[#a288c7] tabular-nums">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#a288c7]" />
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </span>
              </m.span>
            )
          })}

          {/* Subtle Polaroid Camera Flash Pulse on Click */}
          <m.span
            aria-hidden
            animate={{ opacity: flashing ? 0.55 : 0 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-none absolute inset-0 z-30 bg-white"
          />
        </span>
      </m.button>

      <figcaption className="ea-book-caption flex items-center gap-3">
        <m.span
          className="ea-book-label text-ea-ink mr-auto text-[14px] font-semibold whitespace-nowrap"
          initial={{ opacity: 0, transform: 'translateX(-12px)' }}
          animate={started ? { opacity: 1, transform: 'translateX(0px)' } : undefined}
          transition={reveal(reduceMotion, delays.book + 0.45, 0.8)}
        >
          <m.span
            key={safeIndex}
            className="block"
            initial={{ opacity: 0, transform: 'translateY(6px)' }}
            animate={{ opacity: 1, transform: 'translateY(0px)' }}
          >
            {disc.label}
          </m.span>
        </m.span>
        <m.span
          className="ea-book-topics text-ea-muted text-[12.5px] whitespace-nowrap"
          initial={{ opacity: 0 }}
          animate={started ? { opacity: 1 } : undefined}
          transition={reveal(reduceMotion, delays.book + 0.6, 0.8)}
        >
          <m.span
            key={safeIndex}
            className="block"
            initial={{ opacity: 0, transform: 'translateY(6px)' }}
            animate={{ opacity: 1, transform: 'translateY(0px)' }}
          >
            {disc.topics.map((topic, position) => (
              <Fragment key={topic}>
                {position > 0 && (
                  <span aria-hidden className="text-ea-accent">
                    {' / '}
                  </span>
                )}
                {topic}
              </Fragment>
            ))}
          </m.span>
        </m.span>
        <m.a
          href={listenHref}
          target={disc.youtubeId ? '_blank' : undefined}
          rel={disc.youtubeId ? 'noreferrer' : undefined}
          aria-label={`Listen to ${disc.title}`}
          className="ea-book-arrow relative shrink-0 rounded-full after:absolute after:-inset-2"
          initial={{ transform: 'scale(0) rotate(-90deg)' }}
          animate={started ? { transform: 'scale(1) rotate(0deg)' } : undefined}
          transition={reveal(reduceMotion, delays.book + 0.7, 0.7)}
        >
          <span className="ea-cta-mark ea-cta-diagonal">
            <ArrowUpRightIcon aria-hidden className="ea-cta-arrow ea-cta-arrow-out" strokeWidth={2} />
            <ArrowUpRightIcon aria-hidden className="ea-cta-arrow ea-cta-arrow-in" strokeWidth={2} />
          </span>
        </m.a>
      </figcaption>
    </figure>
  )
}

const DEPTH_SPRING = { stiffness: 50, damping: 18, mass: 0.9 }
const SPOT_SPRING = { stiffness: 380, damping: 36, mass: 0.6 }

const HeroStage = () => {
  const {
    DISCS,
    IMAGES,
    LETTER: letter,
    MOTION,
    NAME,
    REDUCED,
    isAdminLoggedIn,
    onSaveHeroModel,
  } = useHeroCtx()
  const [opened, setOpened] = useState(false)
  const [spotReady, setSpotReady] = useState(false)
  const [onScreen, setOnScreen] = useState(true)

  // Direct on-stage X / Y / Z multi-box transform studio state (Model + Word 1 + Word 2)
  type StageBoxId = 'model' | 'word1' | 'word2'
  const [modelEditing, setModelEditing] = useState(false)
  const [selectedBox, setSelectedBox] = useState<StageBoxId>('model')
  const [draftSrc, setDraftSrc] = useState('')
  const [draftX, setDraftX] = useState(0)
  const [draftY, setDraftY] = useState(0)
  const [draftZ, setDraftZ] = useState(1)
  const [draftLayer, setDraftLayer] = useState<'front' | 'back'>('front')
  const [draftW1X, setDraftW1X] = useState(0)
  const [draftW1Y, setDraftW1Y] = useState(0)
  const [draftW1Z, setDraftW1Z] = useState(1)
  const [draftW2X, setDraftW2X] = useState(0)
  const [draftW2Y, setDraftW2Y] = useState(0)
  const [draftW2Z, setDraftW2Z] = useState(1)
  const [modelSaving, setModelSaving] = useState(false)
  const [modelToast, setModelToast] = useState<string | null>(null)
  const dragOverlayRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const modelBoxRef = useRef<HTMLImageElement>(null)
  const word1BoxRef = useRef<HTMLSpanElement>(null)
  const word2BoxRef = useRef<HTMLSpanElement>(null)
  const dragStartRef = useRef<{
    box: StageBoxId
    px: number
    py: number
    startX: number
    startY: number
  } | null>(null)

  const sectionRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const spotOpenRef = useRef(false)

  const reduceMotion = useReduce()
  const finePointer = useMediaQuery(MEDIA.finePointer)
  const composition = useMediaQuery(MEDIA.composition)
  const isTabletUp = useMediaQuery('(min-width: 640px)')
  const isDesktopUp = useMediaQuery('(min-width: 1024px)')
  const coordScale = isDesktopUp ? 1 : isTabletUp ? 0.75 : 0.55
  const mediaReduced = useMediaQuery(MEDIA.reducedMotion)
  const prefersReduced = REDUCED ?? mediaReduced

  const activePortraitSrc = modelEditing ? draftSrc : IMAGES.portrait?.src ?? '/images/vtuber-model-hd.png'
  const activeX = modelEditing ? draftX : IMAGES.portrait?.offsetX ?? 0
  const activeY = modelEditing ? draftY : IMAGES.portrait?.offsetY ?? 0
  const activeZ = modelEditing ? draftZ : IMAGES.portrait?.scale ?? 1
  const activeLayer = modelEditing ? draftLayer : IMAGES.portrait?.layer ?? 'front'

  const activeW1X = modelEditing ? draftW1X : NAME.word1OffsetX ?? 0
  const activeW1Y = modelEditing ? draftW1Y : NAME.word1OffsetY ?? 0
  const activeW1Z = modelEditing ? draftW1Z : NAME.word1Scale ?? 1

  const activeW2X = modelEditing ? draftW2X : NAME.word2OffsetX ?? 0
  const activeW2Y = modelEditing ? draftW2Y : NAME.word2OffsetY ?? 0
  const activeW2Z = modelEditing ? draftW2Z : NAME.word2Scale ?? 1

  const curBoxX = selectedBox === 'word1' ? draftW1X : selectedBox === 'word2' ? draftW2X : draftX
  const curBoxY = selectedBox === 'word1' ? draftW1Y : selectedBox === 'word2' ? draftW2Y : draftY
  const curBoxZ = selectedBox === 'word1' ? draftW1Z : selectedBox === 'word2' ? draftW2Z : draftZ

  const setCurBoxX = useCallback(
    (updater: number | ((prev: number) => number)) => {
      if (selectedBox === 'word1') setDraftW1X(updater)
      else if (selectedBox === 'word2') setDraftW2X(updater)
      else setDraftX(updater)
    },
    [selectedBox]
  )

  const setCurBoxY = useCallback(
    (updater: number | ((prev: number) => number)) => {
      if (selectedBox === 'word1') setDraftW1Y(updater)
      else if (selectedBox === 'word2') setDraftW2Y(updater)
      else setDraftY(updater)
    },
    [selectedBox]
  )

  const setCurBoxZ = useCallback(
    (updater: number | ((prev: number) => number)) => {
      if (selectedBox === 'word1') setDraftW1Z(updater)
      else if (selectedBox === 'word2') setDraftW2Z(updater)
      else setDraftZ(updater)
    },
    [selectedBox]
  )

  const startModelEditing = () => {
    if (!IMAGES.portrait) return
    setDraftSrc(IMAGES.portrait.src)
    setDraftX(IMAGES.portrait.offsetX ?? 0)
    setDraftY(IMAGES.portrait.offsetY ?? 0)
    setDraftZ(IMAGES.portrait.scale ?? 1)
    setDraftLayer(IMAGES.portrait.layer ?? 'front')
    setDraftW1X(NAME.word1OffsetX ?? 0)
    setDraftW1Y(NAME.word1OffsetY ?? 0)
    setDraftW1Z(NAME.word1Scale ?? 1)
    setDraftW2X(NAME.word2OffsetX ?? 0)
    setDraftW2Y(NAME.word2OffsetY ?? 0)
    setDraftW2Z(NAME.word2Scale ?? 1)
    setSelectedBox('model')
    setModelToast(null)
    setModelEditing(true)
  }

  // Mouse wheel zoom (Z) on whichever box is currently selected
  useEffect(() => {
    if (!modelEditing) return
    const el = dragOverlayRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = e.deltaY < 0 ? 0.04 : -0.04
      setCurBoxZ(prev => Math.round(Math.min(3, Math.max(0.35, prev + delta)) * 100) / 100)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [modelEditing, setCurBoxZ])

  // Keyboard arrow nudge (X/Y), +/- zoom (Z), and Esc to exit on active box
  useEffect(() => {
    if (!modelEditing) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      const step = e.shiftKey ? 10 : 2
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setCurBoxX(v => v - step)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setCurBoxX(v => v + step)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setCurBoxY(v => v - step)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setCurBoxY(v => v + step)
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        setCurBoxZ(v => Math.round(Math.min(3, v + 0.05) * 100) / 100)
      } else if (e.key === '-') {
        e.preventDefault()
        setCurBoxZ(v => Math.round(Math.max(0.35, v - 0.05) * 100) / 100)
      } else if (e.key === 'Escape') {
        setModelEditing(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modelEditing, setCurBoxX, setCurBoxY, setCurBoxZ])

  const hitTestStageBox = (clientX: number, clientY: number): StageBoxId => {
    const inside = (el: HTMLElement | null) => {
      if (!el) return false
      const r = el.getBoundingClientRect()
      return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom
    }
    const refFor = (box: StageBoxId) =>
      box === 'word1' ? word1BoxRef.current : box === 'word2' ? word2BoxRef.current : modelBoxRef.current
    // Keep current box if pointer pressed inside it (prevents accidental switching where layers overlap)
    if (inside(refFor(selectedBox))) return selectedBox
    if (inside(word1BoxRef.current)) return 'word1'
    if (inside(word2BoxRef.current)) return 'word2'
    if (inside(modelBoxRef.current)) return 'model'
    return selectedBox
  }

  const handleUploadStagePng = (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') return
      const img = new Image()
      img.onload = () => {
        const nw = img.naturalWidth || img.width
        const nh = img.naturalHeight || img.height
        const maxDim = 1560
        const ratio = Math.min(1, maxDim / Math.max(nw, nh))
        const outW = Math.max(1, Math.round(nw * ratio))
        const outH = Math.max(1, Math.round(nh * ratio))
        const canvas = document.createElement('canvas')
        canvas.width = outW
        canvas.height = outH
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.clearRect(0, 0, outW, outH)
        ctx.drawImage(img, 0, 0, outW, outH)
        const transparentDataUrl = encodeTransparentCanvasSafe(canvas)
        setDraftSrc(transparentDataUrl)
        // If user uploaded a tall full-body PNG, start zoomed nicely on upper body so they can drag freely
        if (nh > nw * 2.1) {
          setDraftZ(1.9)
          setDraftY(165)
        }
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  }

  const handleSaveStageModel = async () => {
    if (!onSaveHeroModel || modelSaving) return
    setModelSaving(true)
    setModelToast(null)
    try {
      await onSaveHeroModel({
        src: draftSrc,
        scale: draftZ,
        offsetX: draftX,
        offsetY: draftY,
        layer: draftLayer,
        word1Scale: draftW1Z,
        word1OffsetX: draftW1X,
        word1OffsetY: draftW1Y,
        word2Scale: draftW2Z,
        word2OffsetX: draftW2X,
        word2OffsetY: draftW2Y,
      })
      setModelEditing(false)
      setModelToast('Stage layout saved!')
      window.setTimeout(() => setModelToast(null), 2400)
    } catch {
      setModelToast('Could not save — check Studio login.')
    } finally {
      setModelSaving(false)
    }
  }

  const pointerX = useMotionValue(0)
  const pointerY = useMotionValue(0)
  const depthX = useSpring(pointerX, DEPTH_SPRING)
  const depthY = useSpring(pointerY, DEPTH_SPRING)
  const firstX = useTransform(depthX, value => value * -MOTION.depth.first)
  const firstY = useTransform(depthY, value => value * -MOTION.depth.first * 0.4)
  const lastX = useTransform(depthX, value => value * -MOTION.depth.last)
  const lastY = useTransform(depthY, value => value * -MOTION.depth.last * 0.3)
  const portraitX = useTransform(depthX, value => value * MOTION.depth.portrait)

  const spotX = useMotionValue(0)
  const spotY = useMotionValue(0)
  const spotRadius = useMotionValue(0)
  const spotCentreX = useSpring(spotX, SPOT_SPRING)
  const spotCentreY = useSpring(spotY, SPOT_SPRING)
  const spotXVar = useMotionTemplate`${spotCentreX}px`
  const spotYVar = useMotionTemplate`${spotCentreY}px`
  const spotRadiusVar = useMotionTemplate`${spotRadius}px`

  const { delays, spotlight } = MOTION
  const depthActive = finePointer && !reduceMotion && !modelEditing
  const spotActive = depthActive && composition && spotReady
  const started = opened || prefersReduced
  const cursorActive = finePointer && composition && !prefersReduced && !modelEditing

  const spotStyle = {
    '--ea-spot-x': spotXVar,
    '--ea-spot-y': spotYVar,
    '--ea-spot-r': spotRadiusVar,
  } as MotionStyle

  useEffect(() => {
    if (!started) return
    const timer = window.setTimeout(() => setSpotReady(true), spotlight.readyAfter * 1000)
    return () => window.clearTimeout(timer)
  }, [started, spotlight.readyAfter])

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    let visible = true
    const update = () => setOnScreen(visible && !document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      update()
    })
    observer.observe(section)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const handleSplashOpen = useCallback(() => setOpened(true), [])

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!depthActive) return
    pointerX.set((event.clientX / window.innerWidth) * 2 - 1)
    pointerY.set((event.clientY / window.innerHeight) * 2 - 1)

    if (!spotActive || !canvasRef.current) return
    const rect = canvasRef.current.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top

    if (!spotOpenRef.current) {
      spotOpenRef.current = true
      if (spotRadius.get() < 1) {
        spotCentreX.jump(x)
        spotCentreY.jump(y)
      }
      animate(spotRadius, spotlight.radius, { duration: 0.6, ease: EASE })
    }
    spotX.set(x)
    spotY.set(y)
  }

  const handlePointerLeave = () => {
    pointerX.set(0)
    pointerY.set(0)
    spotOpenRef.current = false
    animate(spotRadius, 0, { duration: 0.45, ease: EASE })
  }

  return (
    <section
      ref={sectionRef}
      id="top"
      aria-label={`${NAME.first} ${NAME.last}`}
      className={cn('ea-hero bg-ea-page text-ea-ink font-ea-sans relative', cursorActive && 'ea-has-cursor')}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <PurpleInkFilters />
      {cursorActive && <InkCursor />}
      {!prefersReduced && <InkSplash onOpen={handleSplashOpen} />}

      <IntroContext.Provider value={started}>
        <div className="ea-wrap ea-stage">
          <m.div ref={canvasRef} className="ea-canvas" style={spotStyle}>
            <div className="ea-figure">
              <div
                className="ea-layer ea-layer-name ea-layer-base"
                style={activeLayer === 'back' ? { zIndex: 3 } : undefined}
              >
                <h1
                  className="ea-name font-ea-display font-extrabold uppercase"
                  style={activeLayer === 'back' ? { zIndex: 3 } : undefined}
                >
                  <span className="sr-only">{`${NAME.first} ${NAME.last}`}</span>
                  <m.span
                    className="ea-name-first text-ea-accent"
                    style={{ x: modelEditing ? 0 : firstX, y: modelEditing ? 0 : firstY }}
                  >
                    <span
                      ref={word1BoxRef}
                      className={cn(
                        'relative inline-block origin-center',
                        modelEditing &&
                          (selectedBox === 'word1'
                            ? 'rounded-xl bg-[#a288c7]/[0.08] ring-2 ring-[#a288c7]'
                            : 'rounded-xl ring-1 ring-dashed ring-[#6f5894]/45')
                      )}
                      style={{
                        transform: `translate3d(${activeW1X * coordScale}px, ${activeW1Y * coordScale}px, 0) scale(${activeW1Z})`,
                      }}
                    >
                      {modelEditing && (
                        <span className="pointer-events-none absolute -top-5 left-1 rounded-md bg-[#6f5894] px-1.5 py-0.5 font-sans text-[9.5px] leading-none font-bold tracking-[0.08em] text-white not-italic">
                          BOX 1 · {NAME.first}
                        </span>
                      )}
                      <MaskedWord text={NAME.first} delay={delays.first} from="below" />
                      {!modelEditing && (
                        <m.span
                          aria-hidden
                          initial={{ opacity: 0, rotate: -10, y: 6 }}
                          animate={started ? { opacity: 1, rotate: -6, y: 0 } : undefined}
                          transition={reveal(reduceMotion, delays.first + 0.48, 0.7)}
                          className="font-script pointer-events-none absolute -top-[0.44em] right-[0.04em] z-10 text-[0.34em] leading-none font-bold tracking-normal text-[#1d1d1f] normal-case select-none [text-shadow:0_2px_0_rgba(255,255,255,0.96),0_0_12px_rgba(255,255,255,0.92)] lg:top-auto lg:-bottom-[0.22em] lg:text-[0.23em]"
                        >
                          TAeOH テオ
                        </m.span>
                      )}
                    </span>
                  </m.span>
                  <m.span
                    className="ea-name-last text-ea-ink"
                    style={{ x: modelEditing ? 0 : lastX, y: modelEditing ? 0 : lastY }}
                  >
                    <span
                      ref={word2BoxRef}
                      className={cn(
                        'relative inline-block origin-center',
                        modelEditing &&
                          (selectedBox === 'word2'
                            ? 'rounded-xl bg-[#a288c7]/[0.08] ring-2 ring-[#a288c7]'
                            : 'rounded-xl ring-1 ring-dashed ring-[#6f5894]/45')
                      )}
                      style={{
                        transform: `translate3d(${activeW2X * coordScale}px, ${activeW2Y * coordScale}px, 0) scale(${activeW2Z})`,
                      }}
                    >
                      {modelEditing && (
                        <span className="pointer-events-none absolute -top-5 right-1 rounded-md bg-[#1d1d1f] px-1.5 py-0.5 font-sans text-[9.5px] leading-none font-bold tracking-[0.08em] text-white not-italic">
                          BOX 2 · {NAME.last}
                        </span>
                      )}
                      <MaskedWord text={NAME.last} delay={delays.last} from="above" reverse />
                    </span>
                  </m.span>
                </h1>
              </div>

              {spotActive && (
                <div
                  aria-hidden
                  className="ea-layer ea-layer-name ea-layer-ink"
                  style={activeLayer === 'back' ? { zIndex: 3 } : undefined}
                >
                  <div className="ea-name font-ea-display font-extrabold uppercase">
                    <m.span className="ea-name-first" style={{ x: firstX, y: firstY, textShadow: 'none' }}>
                      <span
                        className="relative inline-block origin-center"
                        style={{
                          transform: `translate3d(${activeW1X * coordScale}px, ${activeW1Y * coordScale}px, 0) scale(${activeW1Z})`,
                        }}
                      >
                        <span className="ea-ink-first">{NAME.first}</span>
                        {!modelEditing && (
                          <span
                            aria-hidden
                            className="font-script pointer-events-none absolute -top-[0.44em] right-[0.04em] z-10 -rotate-6 text-[0.34em] leading-none font-bold tracking-normal text-[#4c3473] normal-case select-none [text-shadow:0_2px_0_rgba(255,255,255,0.96),0_0_12px_rgba(255,255,255,0.92)] lg:top-auto lg:-bottom-[0.22em] lg:text-[0.23em]"
                          >
                            TAeOH テオ
                          </span>
                        )}
                      </span>
                    </m.span>
                    <m.span className="ea-name-last ea-ink-last" style={{ x: lastX, y: lastY }}>
                      <span
                        className="inline-block origin-center"
                        style={{
                          transform: `translate3d(${activeW2X * coordScale}px, ${activeW2Y * coordScale}px, 0) scale(${activeW2Z})`,
                        }}
                      >
                        {NAME.last}
                      </span>
                    </m.span>
                  </div>
                </div>
              )}

              <div
                className="ea-layer ea-layer-portrait ea-layer-base"
                style={activeLayer === 'back' ? { zIndex: 1 } : undefined}
              >
                {IMAGES.portrait && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      transform: `translate3d(${activeX * coordScale}px, ${activeY * coordScale}px, 0) scale(${activeZ})`,
                      transformOrigin: '50% 85%',
                    }}
                  >
                    <m.img
                      ref={modelBoxRef}
                      src={activePortraitSrc}
                      alt={IMAGES.portrait.alt}
                      width={IMAGES.portrait.width}
                      height={IMAGES.portrait.height}
                      fetchPriority="high"
                      decoding="async"
                      className={cn(
                        'ea-portrait origin-bottom',
                        modelEditing &&
                          (selectedBox === 'model'
                            ? 'rounded-xl ring-2 ring-[#a288c7]'
                            : 'rounded-xl ring-1 ring-dashed ring-[#6f5894]/45')
                      )}
                      style={{ x: modelEditing ? 0 : portraitX }}
                      initial={{ clipPath: 'inset(100% 0% 0% 0%)', scale: 1.06 }}
                      animate={started ? { clipPath: 'inset(0% 0% 0% 0%)', scale: 1 } : undefined}
                      transition={reveal(reduceMotion, delays.portrait, 1.3)}
                    />
                  </div>
                )}
              </div>

              {spotActive && IMAGES.portrait && (
                <div
                  aria-hidden
                  className="ea-layer ea-layer-portrait ea-layer-ink"
                  style={activeLayer === 'back' ? { zIndex: 1 } : undefined}
                >
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      transform: `translate3d(${activeX * coordScale}px, ${activeY * coordScale}px, 0) scale(${activeZ})`,
                      transformOrigin: '50% 85%',
                    }}
                  >
                    <m.img
                      src={activePortraitSrc}
                      alt=""
                      width={IMAGES.portrait.width}
                      height={IMAGES.portrait.height}
                      decoding="async"
                      className="ea-portrait ea-ink-portrait"
                      style={{ x: modelEditing ? 0 : portraitX }}
                    />
                  </div>
                </div>
              )}

              {/* Direct On-Stage Admin Trigger & Interactive Drag/Zoom Gizmo */}
              {isAdminLoggedIn && IMAGES.portrait && onSaveHeroModel && !modelEditing && (
                <div className="pointer-events-auto absolute bottom-3 left-3 z-30 flex items-center gap-2 lg:bottom-4 lg:left-[max(248px,calc(100cqw-1030*var(--ea-u)))]">
                  <button
                    type="button"
                    onClick={startModelEditing}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#a288c7]/80 bg-white/92 px-3.5 text-[11px] font-bold tracking-[0.05em] text-[#6f5894] uppercase not-italic shadow-[3px_3px_0px_#1d1d1f] backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-[#a288c7] hover:text-white"
                  >
                    <MoveIcon className="h-3.5 w-3.5" />
                    <span>Move Stage / Boxes</span>
                  </button>
                  {modelToast && (
                    <span className="rounded-full bg-[#1d1d1f]/90 px-3 py-1 text-[11px] font-semibold text-white not-italic shadow-md">
                      {modelToast}
                    </span>
                  )}
                </div>
              )}

              {modelEditing && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/webp,image/*"
                    className="hidden"
                    onChange={e => {
                      handleUploadStagePng(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />

                  {/* Full-stage interactive click-to-select, drag & wheel-zoom surface */}
                  <div
                    ref={dragOverlayRef}
                    onPointerDown={e => {
                      e.currentTarget.setPointerCapture(e.pointerId)
                      const targetBox = hitTestStageBox(e.clientX, e.clientY)
                      setSelectedBox(targetBox)
                      const sx =
                        targetBox === 'word1' ? draftW1X : targetBox === 'word2' ? draftW2X : draftX
                      const sy =
                        targetBox === 'word1' ? draftW1Y : targetBox === 'word2' ? draftW2Y : draftY
                      dragStartRef.current = {
                        box: targetBox,
                        px: e.clientX,
                        py: e.clientY,
                        startX: sx,
                        startY: sy,
                      }
                    }}
                    onPointerMove={e => {
                      if (!dragStartRef.current) return
                      const dx = Math.round((e.clientX - dragStartRef.current.px) / coordScale)
                      const dy = Math.round((e.clientY - dragStartRef.current.py) / coordScale)
                      const nx = dragStartRef.current.startX + dx
                      const ny = dragStartRef.current.startY + dy
                      if (dragStartRef.current.box === 'word1') {
                        setDraftW1X(nx)
                        setDraftW1Y(ny)
                      } else if (dragStartRef.current.box === 'word2') {
                        setDraftW2X(nx)
                        setDraftW2Y(ny)
                      } else {
                        setDraftX(nx)
                        setDraftY(ny)
                      }
                    }}
                    onPointerUp={() => {
                      dragStartRef.current = null
                    }}
                    onPointerCancel={() => {
                      dragStartRef.current = null
                    }}
                    className="pointer-events-auto absolute inset-0 z-20 cursor-grab touch-none rounded-2xl ring-2 ring-dashed ring-[#a288c7]/80 active:cursor-grabbing"
                  >
                    <span className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#1d1d1f]/88 px-3.5 py-1 text-[11px] font-semibold whitespace-nowrap text-white not-italic shadow-md backdrop-blur-md">
                      Click or pick a box below (Model / {NAME.first} / {NAME.last}) · Drag X·Y · Scroll Z
                    </span>
                  </div>

                  {/* Compact Floating Multi-Box X / Y / Z Studio Toolbar */}
                  <div className="pointer-events-auto absolute right-2 bottom-2 left-2 z-30 mx-auto max-w-[780px] rounded-2xl border-2 border-[#1d1d1f] bg-white/98 p-2.5 text-[#1d1d1f] shadow-[5px_5px_0px_#a288c7,0_20px_40px_-14px_rgba(29,29,31,0.35)] backdrop-blur-xl sm:right-4 sm:bottom-3 sm:left-4 sm:p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {/* 3 Independent Selectable Boxes: Model | Word 1 | Word 2 */}
                      <div className="inline-flex rounded-xl border border-[#1d1d1f]/12 bg-[#f5f5f7] p-0.5">
                        {(
                          [
                            { id: 'model', label: 'Model' },
                            { id: 'word1', label: `Box 1: ${NAME.first}` },
                            { id: 'word2', label: `Box 2: ${NAME.last}` },
                          ] as const
                        ).map(item => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedBox(item.id)}
                            className={cn(
                              'h-7 rounded-lg px-2.5 text-[11px] font-bold not-italic transition',
                              selectedBox === item.id
                                ? 'bg-[#1d1d1f] text-white shadow-xs'
                                : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                            )}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>

                      {/* Live X & Y numeric inputs + Z zoom slider for selected box */}
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <label className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#d2d2d7] bg-[#f5f5f7] px-2 text-[11px] font-bold not-italic">
                          <span className="text-[#6f5894]">X</span>
                          <input
                            type="number"
                            value={curBoxX}
                            onChange={e => setCurBoxX(parseInt(e.target.value || '0', 10) || 0)}
                            className="w-11 bg-transparent text-right text-[11.5px] font-semibold text-[#1d1d1f] tabular-nums focus:outline-none"
                          />
                        </label>

                        <label className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#d2d2d7] bg-[#f5f5f7] px-2 text-[11px] font-bold not-italic">
                          <span className="text-[#6f5894]">Y</span>
                          <input
                            type="number"
                            value={curBoxY}
                            onChange={e => setCurBoxY(parseInt(e.target.value || '0', 10) || 0)}
                            className="w-11 bg-transparent text-right text-[11.5px] font-semibold text-[#1d1d1f] tabular-nums focus:outline-none"
                          />
                        </label>

                        <div className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#d2d2d7] bg-[#f5f5f7] px-2 text-[11px] font-bold not-italic">
                          <span className="text-[#6f5894]">Z</span>
                          <button
                            type="button"
                            aria-label="Zoom out"
                            onClick={() =>
                              setCurBoxZ(v => Math.round(Math.max(0.35, v - 0.05) * 100) / 100)
                            }
                            className="grid h-5 w-5 place-items-center rounded-md bg-white text-[#1d1d1f] hover:bg-[#f2eef8]"
                          >
                            <MinusIcon className="h-3 w-3" />
                          </button>
                          <input
                            type="range"
                            min={0.35}
                            max={3}
                            step={0.02}
                            value={curBoxZ}
                            onChange={e => setCurBoxZ(parseFloat(e.target.value))}
                            aria-label="Zoom Z scale"
                            className="w-16 accent-[#a288c7] sm:w-20"
                          />
                          <button
                            type="button"
                            aria-label="Zoom in"
                            onClick={() =>
                              setCurBoxZ(v => Math.round(Math.min(3, v + 0.05) * 100) / 100)
                            }
                            className="grid h-5 w-5 place-items-center rounded-md bg-white text-[#1d1d1f] hover:bg-[#f2eef8]"
                          >
                            <PlusIcon className="h-3 w-3" />
                          </button>
                          <span className="w-10 text-right text-[11px] text-[#6e6e73] tabular-nums">
                            {curBoxZ.toFixed(2)}x
                          </span>
                        </div>

                        {selectedBox === 'model' && (
                          <button
                            type="button"
                            onClick={() => setDraftLayer(l => (l === 'front' ? 'back' : 'front'))}
                            title="Toggle Z-depth layer (In Front of Text vs Behind Text)"
                            className={cn(
                              'inline-flex h-8 items-center gap-1 rounded-xl border px-2 text-[11px] font-bold not-italic transition',
                              draftLayer === 'front'
                                ? 'border-[#a288c7] bg-[#f2eef8] text-[#6f5894]'
                                : 'border-[#d2d2d7] bg-white text-[#6e6e73]'
                            )}
                          >
                            <LayersIcon className="h-3.5 w-3.5" />
                            <span>{draftLayer === 'front' ? 'Front' : 'Behind'}</span>
                          </button>
                        )}
                      </div>

                      {/* Upload PNG / Reset Active Box / Cancel / Save Actions */}
                      <div className="flex items-center gap-1.5">
                        {selectedBox === 'model' && (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            title="Upload transparent PNG / WebP"
                            className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#d2d2d7] bg-white px-2.5 text-[11px] font-semibold text-[#1d1d1f] not-italic transition hover:border-[#a288c7] hover:text-[#6f5894]"
                          >
                            <ImagePlusIcon className="h-3.5 w-3.5 text-[#a288c7]" />
                            <span>PNG</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setCurBoxX(0)
                            setCurBoxY(0)
                            setCurBoxZ(1)
                            if (selectedBox === 'model') setDraftLayer('front')
                          }}
                          title={`Reset ${selectedBox === 'model' ? 'Model' : selectedBox === 'word1' ? NAME.first : NAME.last} box`}
                          className="grid h-8 w-8 place-items-center rounded-xl border border-[#d2d2d7] bg-white text-[#6e6e73] transition hover:text-[#1d1d1f]"
                        >
                          <RotateCcwIcon className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setModelEditing(false)}
                          title="Cancel"
                          className="grid h-8 w-8 place-items-center rounded-xl border border-[#d2d2d7] bg-white text-[#6e6e73] transition hover:text-[#1d1d1f]"
                        >
                          <XIcon className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          disabled={modelSaving}
                          onClick={() => void handleSaveStageModel()}
                          className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#a288c7] px-3.5 text-[11.5px] font-bold text-white not-italic shadow-sm transition hover:bg-[#8d72b5] disabled:opacity-50"
                        >
                          <CheckIcon className="h-3.5 w-3.5" />
                          <span>{modelSaving ? 'Saving...' : 'Save'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            <VtuberIntro />
            <OnScreenContext.Provider value={onScreen}>
              {letter.messages.length > 0 && <StarlightLetter />}
              {DISCS.length > 0 && <FeaturedDiscShowcase />}
            </OnScreenContext.Provider>
            <SocialLinks />
          </m.div>
        </div>

        {/* Minimal Music-Magazine Colophon Micro-Strip */}
        <div
          aria-hidden
          className="relative z-10 border-t border-[#1d1d1f]/10 bg-white/55 backdrop-blur-md"
        >
          <div className="ea-wrap flex h-9 items-center justify-between gap-3 text-[10px] font-semibold tracking-[0.16em] text-[#6e6e73] uppercase select-none">
            <div className="flex items-center gap-2">
              <span className="rounded bg-[#1d1d1f] px-1.5 py-0.5 text-[9.5px] font-bold tracking-[0.14em] text-white">
                TAeOH
              </span>
              <span className="truncate text-[#1d1d1f]/75">THE MUSIC ARCHIVE</span>
            </div>

            <div className="taeoh-colophon-ticks hidden h-2.5 flex-1 max-w-[320px] rounded-full sm:block" />

            <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
              <span className="hidden text-[#6f5894] sm:inline">STARLIGHT</span>
              <span className="rounded border border-[#a288c7]/45 bg-[#f2eef8] px-1.5 py-0.5 text-[9.5px] font-bold text-[#6f5894]">
                VOL. 01
              </span>
            </div>
          </div>
        </div>
      </IntroContext.Provider>
    </section>
  )
}

/* ----------------------------- Scoped Apple-Purple Hero Styles ----------------------------- */

const HERO_CSS = `
[data-slot='taeoh-hero'],
.ea-hero {
  --color-ea-page: #f5f5f7;
  --color-ea-accent: #a288c7;
  --color-ea-ink: #1d1d1f;
  --color-ea-muted: #6e6e73;
  --color-ea-paper: #f2eef8;

  --font-ea-display: 'Syne', 'Anton', ui-sans-serif, system-ui, sans-serif;
  --font-ea-sans: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Noto Sans Thai', 'Helvetica Neue', sans-serif;
  --font-ea-mono: 'IBM Plex Mono', ui-monospace, monospace;
}

.bg-ea-page { background-color: var(--color-ea-page); }
.bg-ea-ink { background-color: var(--color-ea-ink); }
.bg-ea-accent { background-color: var(--color-ea-accent); }
.text-ea-page { color: var(--color-ea-page); }
.text-ea-page\\/70 { color: color-mix(in oklab, var(--color-ea-page) 70%, transparent); }
.text-ea-ink { color: var(--color-ea-ink); }
.text-ea-accent { color: var(--color-ea-accent); }
.text-ea-muted { color: var(--color-ea-muted); }
.border-ea-accent { border-color: var(--color-ea-accent); }
.ring-ea-page { --tw-ring-color: var(--color-ea-page); }
.font-ea-display { font-family: var(--font-ea-display); }
.font-ea-sans { font-family: var(--font-ea-sans); }
.font-ea-mono { font-family: var(--font-ea-mono); }

.ea-hero {
  --ea-gutter: 16px;
  --ea-nav-h: 76px;
  --ea-w: min(100cqw - 2 * var(--ea-gutter), 1440px);
  container-type: inline-size;
  min-height: calc(100svh - var(--ea-nav-h));
  overflow: clip;
  background:
    radial-gradient(64% 58% at 50% 24%, rgba(162, 136, 199, 0.22) 0%, rgba(157, 168, 232, 0.14) 44%, rgba(245, 245, 247, 0) 76%),
    linear-gradient(180deg, #eae4f6 0%, #f1edf9 38%, #f5f5f7 86%, #f5f5f7 100%);
}
.ea-hero::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  background-image: radial-gradient(rgba(111, 88, 148, 0.12) 1px, transparent 1.25px);
  background-size: 18px 18px;
  mask-image: radial-gradient(ellipse 72% 58% at 50% 22%, #000 0%, rgba(0, 0, 0, 0.45) 55%, transparent 100%);
  -webkit-mask-image: radial-gradient(ellipse 72% 58% at 50% 22%, #000 0%, rgba(0, 0, 0, 0.45) 55%, transparent 100%);
}
@media (min-width: 640px) { .ea-hero { --ea-gutter: 24px; } }
@media (min-width: 1024px) { .ea-hero { --ea-gutter: 40px; } }

.ea-wrap {
  width: var(--ea-w);
  margin-inline: auto;
}

.ea-nav-status-dot {
  position: relative;
  width: 7px;
  height: 7px;
  margin-right: 2px;
  border-radius: 50%;
  background: var(--color-ea-accent);
}
.ea-nav-status-dot::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: var(--color-ea-accent);
  animation: ea-breathe 2.4s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.ea-cta {
  --ea-cta-mark: 34px;
  position: relative;
  isolation: isolate;
  display: inline-flex;
  align-items: center;
  gap: 14px;
  height: 44px;
  padding-inline: 20px 5px;
  overflow: hidden;
  border: 1px solid rgb(29 29 31 / 0.35);
  border-radius: 999px;
  color: var(--color-ea-ink);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  transition: color 0.4s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}
.ea-cta::before {
  content: '';
  position: absolute;
  z-index: -1;
  top: 50%;
  right: calc(5px + var(--ea-cta-mark) / 2);
  width: var(--ea-cta-mark);
  height: var(--ea-cta-mark);
  margin: calc(var(--ea-cta-mark) / -2) calc(var(--ea-cta-mark) / -2) 0 0;
  border-radius: 50%;
  background: var(--color-ea-ink);
  transform: scale(0);
  transition: transform 0.65s cubic-bezier(0.16, 1, 0.3, 1);
}
.ea-cta-mark {
  position: relative;
  display: grid;
  place-items: center;
  width: var(--ea-cta-mark);
  height: var(--ea-cta-mark);
  overflow: hidden;
  border-radius: 50%;
  background: var(--color-ea-accent);
  color: var(--color-ea-page);
  transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}
.ea-cta-arrow {
  position: absolute;
  width: 44%;
  height: 44%;
  transition: transform 0.5s cubic-bezier(0.16, 1, 0.3, 1);
}
.ea-cta-arrow-in { transform: translateX(-160%); }
.ea-cta-diagonal .ea-cta-arrow-in { transform: translate(-160%, 160%); }
.ea-cta:disabled { opacity: 0.4; }

@media (hover: hover) {
  .ea-cta:not(:disabled):hover { border-color: var(--color-ea-ink); color: var(--color-ea-page); }
  .ea-cta:not(:disabled):hover::before { transform: scale(14); }
  .ea-cta:not(:disabled):hover .ea-cta-mark { transform: scale(1.06); }
  .ea-cta:not(:disabled):hover .ea-cta-arrow-out { transform: translateX(160%); }
  .ea-cta-diagonal:not(:disabled):hover .ea-cta-arrow-out { transform: translate(160%, -160%); }
  .ea-cta:not(:disabled):hover .ea-cta-arrow-in { transform: translate(0, 0); }
}

.ea-stage { position: relative; z-index: 1; padding-block: 16px 44px; }
.ea-canvas {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas: 'figure' 'intro' 'book' 'pad' 'socials';
  row-gap: 32px;
}
.ea-figure { grid-area: figure; position: relative; container-type: inline-size; overflow: hidden; border-radius: 24px; }
.ea-layer { display: contents; }

.ea-ink-first, .ea-ink-last { color: var(--color-ea-accent); filter: url(#ea-ink-outline); text-shadow: none !important; }
.ea-ink-last { color: var(--color-ea-ink); }
.ea-ink-portrait { filter: url(#ea-ink-duotone); }

.ea-name { position: relative; display: flex; flex-direction: column; gap: 4px; line-height: 0.92; --ea-mask-top: 0.015em; --ea-mask-bottom: 0.015em; padding-top: 24px; }
.ea-name-first, .ea-name-last { letter-spacing: -0.025em; }
.ea-letter-mask { clip-path: inset(var(--ea-mask-top) -0.25em var(--ea-mask-bottom) -0.25em); }

.ea-name-first { font-size: 15.2cqw; margin-left: 0; text-shadow: 0.028em 0.028em 0 #1d1d1f; }
.ea-name-last { align-self: flex-end; font-size: 12.8cqw; margin-right: 0; text-shadow: 0.028em 0.028em 0 #a288c7; }

.ea-figure::after {
  content: '';
  display: block;
  width: 100%;
  height: 78cqw;
  margin: 6cqw 0 0;
  border-radius: 24px;
  border-bottom: 1.5px solid rgba(162, 136, 199, 0.28);
  background: radial-gradient(78% 72% at 50% 45%, rgba(255, 255, 255, 0.85) 0%, rgba(242, 238, 248, 0.45) 68%, rgba(242, 238, 248, 0) 100%);
}
.ea-portrait {
  position: absolute;
  z-index: 1;
  bottom: 0;
  left: 0;
  right: 0;
  margin-inline: auto;
  height: 82cqw;
  width: auto;
  max-width: 92%;
  object-fit: contain;
  object-position: bottom center;
}

.ea-intro { grid-area: intro; }
.ea-intro-roles { display: flex; flex-wrap: wrap; gap: 0.65em; font-size: 11px; letter-spacing: 0.18em; margin-bottom: 12px; }
.ea-intro-headline { font-size: clamp(26px, 7vw, 34px); line-height: 1.12; letter-spacing: -0.02em; margin-bottom: 18px; }
.ea-intro-rule { width: 48px; height: 2px; margin-bottom: 18px; }
.ea-intro-description { max-width: 440px; font-size: 15px; line-height: 1.65; }

.ea-book { grid-area: book; }
.ea-book-frame { position: relative; aspect-ratio: 324 / 207; border-radius: 12px; background: var(--color-ea-paper); container-type: size; }
.ea-book-caption { margin-top: 12px; }
.ea-socials { grid-area: socials; }

@media (min-width: 640px) {
  .ea-canvas {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: 'figure figure' 'intro book' 'pad pad' 'socials socials';
    column-gap: 32px;
  }
  .ea-figure::after { height: 48cqw; }
}

.ea-pad { grid-area: pad; position: relative; }
.ea-pad-inner { display: flex; flex-direction: column; height: 100%; min-height: 360px; }
.ea-letter-sheet, .ea-letter-envelope-view { position: relative; display: flex; flex: 1; flex-direction: column; }
.ea-letter-sheet {
  padding: 24px 22px 18px;
  border-radius: 10px;
  background: linear-gradient(180deg, #ffffff 0%, #fcfbfe 100%);
  border: 1.5px solid #1d1d1f;
  border-top: 3.5px solid var(--color-ea-accent);
  box-shadow: 6px 6px 0px #1d1d1f, 0 18px 38px -18px rgba(29, 29, 31, 0.22);
}
.ea-letter-eyebrow { display: inline-flex; align-items: center; gap: 7px; padding-right: 64px; color: #6f5894; font-size: 11px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; }
.ea-letter-eyebrow-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--color-ea-accent); flex-shrink: 0; }
.ea-letter-stamp {
  position: absolute; top: 14px; right: 14px; display: grid; place-items: center;
  width: 76px; height: 76px; padding: 0 0 0 0.16em;
  border: 2px solid var(--color-ea-accent); border-radius: 50%;
  color: var(--color-ea-accent); font-size: 10px; font-weight: 700; line-height: 1.3;
  text-align: center; letter-spacing: 0.16em; text-transform: uppercase;
  transform: rotate(12deg); opacity: 0.35;
  transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1), background-color 0.3s, color 0.3s, opacity 0.4s;
}
.ea-letter-stamp.is-ready { opacity: 1; }
.ea-letter-stamp.is-pressed { background: var(--color-ea-accent); color: var(--color-ea-page); transform: rotate(0deg) scale(0.86); }
.ea-letter-greeting { display: block; margin-top: 18px; color: var(--color-ea-ink); font-family: var(--font-ea-mono); font-size: 16px; font-weight: 600; }
.ea-letter-greeting-hl {
  background: linear-gradient(transparent 60%, rgba(162, 136, 199, 0.24) 60% 94%, transparent 94%);
  padding-inline: 2px;
  border-radius: 2px;
}
.ea-letter-field { flex: 1; width: 100%; min-height: 84px; margin-top: 6px; color: var(--color-ea-ink); font-family: var(--font-ea-mono); font-size: 15.5px; line-height: 1.65; }
.ea-letter-read { white-space: pre-wrap; }
.ea-letter-caret { display: inline-block; width: 0.55em; height: 1.1em; margin-left: 2px; background: var(--color-ea-accent); vertical-align: -0.2em; animation: ea-caret 1s steps(2, jump-none) infinite; }
@keyframes ea-caret { 50% { opacity: 0; } }
.ea-letter-meta { margin-top: auto; color: var(--color-ea-muted); font-size: 11px; font-weight: 500; letter-spacing: 0.18em; text-transform: uppercase; }

.ea-letter-envelope-view { align-items: center; justify-content: center; gap: 18px; text-align: center; }
.ea-letter-envelope-view .ea-letter-eyebrow { padding-right: 0; }
.ea-envelope {
  position: relative; display: block; width: min(100%, 320px); aspect-ratio: 1.62;
  border-radius: 6px; background: #dfd5eb;
  box-shadow: 0 22px 40px -22px rgba(29, 29, 31, 0.45), 0 2px 6px -2px rgba(29, 29, 31, 0.15);
  container-type: inline-size; perspective: 900px;
}
.ea-envelope > span { position: absolute; }
.ea-envelope-letter {
  inset: 6% 7% auto; height: 86%; border-radius: 3px;
  background: repeating-linear-gradient(to bottom, transparent 0 9cqw, rgba(29, 29, 31, 0.18) 9cqw 9.6cqw) 12% 22% / 62% 40% no-repeat, #ffffff;
  box-shadow: 0 2px 6px rgba(29, 29, 31, 0.12);
}
.ea-envelope-side { inset: 0; border-radius: 6px; background: #e8dff2; }
.ea-envelope-left { clip-path: polygon(0 0, 52% 56%, 0 100%); }
.ea-envelope-right { clip-path: polygon(100% 0, 48% 56%, 100% 100%); }
.ea-envelope-bottom { inset: 0; border-radius: 6px; background: #f2ecf9; clip-path: polygon(0 100%, 50% 47%, 100% 100%); }
.ea-envelope-flap { inset: 0 0 auto; height: 60%; filter: drop-shadow(0 3px 3px rgba(29, 29, 31, 0.16)); transform-origin: top center; }
.ea-envelope-flap-shape { position: absolute; inset: 0; border-radius: 6px 6px 0 0; background: linear-gradient(to bottom, #d4c4e8, #dfd2ef); clip-path: polygon(0 0, 100% 0, 50% 100%); }
.ea-wax-seal {
  top: 60%; left: 50%; display: grid; place-items: center; width: 17cqw; aspect-ratio: 1;
  margin: -8.5cqw 0 0 -8.5cqw; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #d4c4ec, var(--color-ea-accent) 55%, #6f5894);
  box-shadow: 0 3px 6px rgba(29, 29, 31, 0.3), inset 0 0 0 0.9cqw rgba(255, 255, 255, 0.18);
  color: rgba(245, 245, 247, 0.95); font-size: 7.5cqw; font-weight: 800; line-height: 1;
}
.ea-postmark {
  right: 7%; bottom: 9%; display: grid; place-items: center; align-content: center;
  width: 23cqw; aspect-ratio: 1; border: 0.5cqw solid var(--color-ea-accent); border-radius: 50%;
  color: var(--color-ea-accent); font-size: 2.5cqw; font-weight: 700; line-height: 1.35;
  letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.88;
}
.ea-postmark::before { content: ''; position: absolute; inset: 7%; border: 0.25cqw solid currentColor; border-radius: 50%; }
.ea-postmark::after { content: ''; position: absolute; top: 30%; right: 100%; width: 26cqw; height: 40%; background: repeating-linear-gradient(to bottom, currentColor 0 0.4cqw, transparent 0.4cqw 2.2cqw); opacity: 0.7; }
.ea-postmark-date { font-family: var(--font-ea-mono); font-weight: 400; letter-spacing: 0.04em; }

@media (min-width: 1024px) and (min-aspect-ratio: 5/4) {
  .ea-hero { display: grid; grid-template-rows: 1fr auto; }
  .ea-stage { position: relative; min-height: calc(var(--ea-w) * 621 / 1600 + 40px); padding: 0; }
  .ea-canvas {
    --ea-u: max(min(100cqw / 1280, (100cqh - 40px) / 621), 100cqw / 1600);
    --ea-slack: max(0px, 100cqh - 685 * var(--ea-u));
    --ea-head: calc(55 * var(--ea-u));
    --ea-portrait-max: max(720 * var(--ea-u), 620px);
    --ea-portrait-left: max(100cqw - 1040 * var(--ea-u), 240px);
    --ea-top: max(10 * var(--ea-u) + var(--ea-slack) * 0.15, 100cqh - var(--ea-portrait-max) - var(--ea-head));
    --ea-portrait-h: min(100cqh - var(--ea-top) - var(--ea-head), var(--ea-portrait-max));
    --ea-last-top: calc(var(--ea-top) + 235 * var(--ea-u));
    --ea-last-base: calc(var(--ea-top) + 395 * var(--ea-u));
    position: absolute; inset: 0; display: block; container-type: size;
  }
  .ea-figure { display: contents; }
  .ea-layer { position: absolute; inset: 0; display: block; pointer-events: none; }
  .ea-layer-name { z-index: 0; }
  .ea-layer-portrait { z-index: 2; }
  .ea-layer-base {
    --ea-spot: radial-gradient(circle var(--ea-spot-r, 0px) at var(--ea-spot-x, 0px) var(--ea-spot-y, 0px), transparent calc(var(--ea-spot-r, 0px) - 1px), #000 calc(var(--ea-spot-r, 0px) + 1px));
    mask-image: var(--ea-spot); -webkit-mask-image: var(--ea-spot);
  }
  .ea-layer-ink {
    --ea-spot: radial-gradient(circle var(--ea-spot-r, 0px) at var(--ea-spot-x, 0px) var(--ea-spot-y, 0px), #000 calc(var(--ea-spot-r, 0px) + 1px), transparent calc(var(--ea-spot-r, 0px) + 2px));
    mask-image: var(--ea-spot); -webkit-mask-image: var(--ea-spot);
  }
  .ea-name { --ea-mask-top: 0.115em; --ea-mask-bottom: 0.115em; position: static; display: block; gap: 0; padding-top: 0; line-height: 1; }
  .ea-name-first, .ea-name-last { position: absolute; white-space: nowrap; }
  .ea-name-first { top: calc(var(--ea-top) - 0.06em); left: -0.02em; margin: 0; font-size: calc(166 * var(--ea-u)); letter-spacing: -0.035em; }
  .ea-name-last { top: calc(var(--ea-last-top) - 0.06em); right: calc(18 * var(--ea-u)); margin: 0; font-size: calc(150 * var(--ea-u)); letter-spacing: -0.03em; }
  .ea-figure::after { display: none; }

  .ea-pad {
    position: absolute; z-index: 1;
    top: calc(var(--ea-last-base) + 16 * var(--ea-u));
    left: calc(640 * var(--ea-u));
    width: calc(100% - 640 * var(--ea-u));
    height: calc(100% - var(--ea-last-base) - 16 * var(--ea-u));
  }
  .ea-pad-inner {
    min-height: 0;
    padding: calc(14 * var(--ea-u)) calc(18 * var(--ea-u)) 0 max(120 * var(--ea-u), 150 * var(--ea-u));
  }
  .ea-letter-sheet { padding: calc(24 * var(--ea-u)) calc(26 * var(--ea-u)) calc(18 * var(--ea-u)); border-radius: 8px 8px 0 0; }
  .ea-letter-eyebrow, .ea-letter-meta { font-size: max(10px, 11 * var(--ea-u)); }
  .ea-letter-stamp { top: calc(16 * var(--ea-u)); right: calc(18 * var(--ea-u)); width: max(64px, 76 * var(--ea-u)); height: max(64px, 76 * var(--ea-u)); font-size: max(9px, 10 * var(--ea-u)); }
  .ea-letter-greeting { margin-top: calc(20 * var(--ea-u)); font-size: max(14px, 16 * var(--ea-u)); }
  .ea-letter-field { min-height: 0; font-size: max(13.5px, 16 * var(--ea-u)); }
  .ea-envelope { width: min(100%, 330 * var(--ea-u)); }

  .ea-portrait { z-index: 2; top: calc(100% - var(--ea-portrait-h)); bottom: auto; left: var(--ea-portrait-left); right: auto; margin-inline: 0; height: var(--ea-portrait-h); max-width: none; }

  .ea-intro { position: absolute; z-index: 3; top: calc(var(--ea-last-top) + 72 * var(--ea-u)); left: 0; width: calc(240 * var(--ea-u)); }
  .ea-intro-roles { gap: 0.4em 0.55em; font-size: max(10px, 11 * var(--ea-u)); letter-spacing: 0.15em; margin-bottom: calc(16 * var(--ea-u)); }
  .ea-intro-headline { font-size: max(19px, 25 * var(--ea-u)); line-height: 1.14; margin-bottom: calc(22 * var(--ea-u)); }
  .ea-intro-rule { width: calc(52 * var(--ea-u)); margin-bottom: calc(22 * var(--ea-u)); }
  .ea-intro-description { max-width: calc(250 * var(--ea-u)); font-size: max(14px, 15 * var(--ea-u)); line-height: 1.6; text-wrap: pretty; }

  .ea-book { position: absolute; z-index: 1; top: var(--ea-top); right: 0; width: calc(320 * var(--ea-u)); }
  .ea-book-frame { border-radius: calc(14 * var(--ea-u)); height: calc(200 * var(--ea-u)); aspect-ratio: auto; }
  .ea-book-caption { gap: calc(10 * var(--ea-u)); margin-top: calc(8 * var(--ea-u)); }
  .ea-book-label { font-size: max(12px, 14 * var(--ea-u)); }
  .ea-book-topics { font-size: max(11px, 12.5 * var(--ea-u)); }

  .ea-socials {
    position: absolute; z-index: 3; font-size: max(13px, 13 * var(--ea-u));
    top: max(var(--ea-last-top) + 40 * var(--ea-u) + max(300 * var(--ea-u), 275px), 100% - 76 * var(--ea-u) - 40px);
    left: 0;
  }
}

.ea-link { position: relative; }
.ea-book-arrow .ea-cta-mark { --ea-cta-mark: clamp(22px, 28 * var(--ea-u, 1px), 28px); }
@media (hover: hover) {
  .ea-link::after {
    content: ''; position: absolute; inset-inline: 0; bottom: calc(50% - 0.95em); height: 1px;
    background: currentColor; transform: scaleX(0); transform-origin: right;
    transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .ea-link:hover::after { transform: scaleX(1); transform-origin: left; }
  .ea-book:hover .ea-book-arrow .ea-cta-arrow-out { transform: translate(160%, -160%); }
  .ea-book:hover .ea-book-arrow .ea-cta-arrow-in { transform: translate(0, 0); }
}

.ea-splash-name { width: min(88vw, 130svh); max-height: 70%; height: auto; overflow: visible; }
@media (prefers-reduced-motion: reduce) { .ea-splash { display: none; } }
.ea-has-cursor, .ea-has-cursor * { cursor: none; }

.ea-book-slot { position: absolute; inset: 0; display: grid; place-items: center; transform-style: preserve-3d; }
.ea-book-stage { position: absolute; inset: 0; text-align: left; display: grid; place-items: center; perspective: 900px; }
.ea-book-shadow { position: absolute; bottom: 9cqh; width: 46cqh; height: 7cqh; border-radius: 50%; background: radial-gradient(closest-side, rgba(29, 29, 31, 0.35), transparent); filter: blur(4px); }
.ea-book-3d { --ea-book-depth: 9cqh; position: relative; display: block; height: 74cqh; aspect-ratio: 0.72; transform-style: preserve-3d; }
.ea-book-3d > span { position: absolute; }
.ea-book-back { display: block; inset: 0; border-radius: 2px 5px 5px 2px; background: color-mix(in srgb, var(--ea-cover, #1d1d1f) 78%, black); transform: translateZ(calc(var(--ea-book-depth) / -2)); }
.ea-book-edge { display: block; top: 2%; right: 0; width: var(--ea-book-depth); height: 96%; background: repeating-linear-gradient(to right, #f5f5f7 0 1.5px, #ded9e6 1.5px 2.5px); transform: translateX(50%) rotateY(90deg); }
.ea-book-spine { top: 0; left: 0; width: var(--ea-book-depth); height: 100%; display: grid; place-items: center; overflow: hidden; background: var(--ea-spine, var(--color-ea-accent)); transform: translateX(-50%) rotateY(-90deg); }
.ea-book-spine > span { color: var(--ea-cover-type, var(--color-ea-page)); font-size: 3.4cqh; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; white-space: nowrap; transform: rotate(90deg); }
.ea-book-page { inset: 2% 3% 2% 0; display: flex; flex-direction: column; justify-content: center; gap: 2.5cqh; padding: 0 10% 0 14%; background: linear-gradient(to right, rgba(29, 29, 31, 0.12), transparent 14%), #ffffff; transform: translateZ(calc(var(--ea-book-depth) / 2 - 2px)); }
.ea-book-page-chapter { color: var(--color-ea-accent); font-size: 3cqh; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; }
.ea-book-page-text { color: #2a252d; font-size: 3.8cqh; line-height: 1.5; }
.ea-book-folio { position: absolute; bottom: 6%; left: 0; right: 0; color: var(--color-ea-muted); font-size: 3cqh; text-align: center; }
.ea-book-hinge { inset: 0; transform: translateZ(calc(var(--ea-book-depth) / 2)); transform-style: preserve-3d; }
.ea-book-cover { position: absolute; inset: 0; transform-origin: left center; transform-style: preserve-3d; }
.ea-book-cover-front, .ea-book-cover-inside { position: absolute; inset: 0; display: flex; flex-direction: column; backface-visibility: hidden; }
.ea-book-cover-front { justify-content: space-between; padding: 11% 10% 9%; border-radius: 2px 5px 5px 2px; overflow: hidden; background: var(--ea-cover, var(--color-ea-ink)); color: var(--ea-cover-type, var(--color-ea-page)); box-shadow: inset 3px 0 0 rgba(255, 255, 255, 0.25); }
.ea-book-cover-inside { justify-content: center; gap: 2.5cqh; padding: 0 12%; border-radius: 5px 2px 2px 5px; background: linear-gradient(to left, rgba(29, 29, 31, 0.12), transparent 14%), #ffffff; transform: rotateY(180deg); }
.ea-book-inside-title { color: var(--color-ea-ink); font-size: 7.5cqh; font-weight: 800; line-height: 0.95; letter-spacing: -0.02em; text-transform: uppercase; }
.ea-book-title { font-size: 8.6cqh; font-weight: 800; line-height: 0.95; letter-spacing: -0.02em; text-transform: uppercase; }
.ea-book-byline { display: flex; align-items: flex-end; justify-content: space-between; font-size: 2.8cqh; font-weight: 600; letter-spacing: 0.22em; text-transform: uppercase; }
.ea-book-art { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; }
.ea-book-title, .ea-book-byline { position: relative; }

@keyframes ea-breathe {
  0% { opacity: 0.55; transform: scale(1); }
  70%, 100% { opacity: 0; transform: scale(3); }
}
@media (prefers-reduced-motion: reduce) {
  .ea-nav-status-dot::after, .ea-letter-caret { animation: none; }
}
`

export function TaeohHero({
  brand,
  navCta,
  navStatus = { label: 'ON AIR', detail: 'STARLIGHT ARCHIVE' },
  name,
  intro,
  portrait,
  discs = [],
  discCard = { href: '#songs', open: 'Open', close: 'Close and show next release', folio: '01' },
  letter,
  socialLinks = [],
  onSelectSongFilter,
  onNavigate,
  onOpenAdmin,
  isAdminLoggedIn,
  editMode,
  onEditSection,
  onSaveHeroModel,
  reducedMotion,
  className,
}: TaeohHeroProps) {
  const value: HeroContextValue = {
    BRAND: brand,
    NAV_CTA: navCta,
    NAV_STATUS: navStatus,
    NAME: name,
    INTRO: intro,
    IMAGES: { portrait },
    DISCS: discs,
    DISC_CARD: discCard,
    LETTER: letter ?? EMPTY_LETTER,
    SOCIAL_LINKS: socialLinks,
    MOTION: DEFAULT_MOTION,
    SPLASH: DEFAULT_SPLASH,
    REDUCED: reducedMotion,
    onSelectSongFilter,
    onNavigate,
    onOpenAdmin,
    isAdminLoggedIn,
    editMode,
    onEditSection,
    onSaveHeroModel,
  }

  return (
    <HeroContext.Provider value={value}>
      <LazyMotion features={domAnimation}>
        <style>{HERO_CSS}</style>
        <div data-slot="taeoh-hero" className={cn('bg-ea-page w-full', className)}>
          <HeroStage />
        </div>
      </LazyMotion>
    </HeroContext.Provider>
  )
}

export default TaeohHero
