import { createContext, Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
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
import { TaeohSignature } from '@/components/TaeohSignature'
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
  sealingDate?: string
  postmarkDate?: string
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
  letter: { perCharacter: 0.065, pauseAfterPunctuation: 0.32, beforeSeal: 2.2, press: 0.8, sealHold: 4.5 },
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

      <filter id="ea-ink-outline" x="-12%" y="-18%" width="124%" height="136%">
        <feMorphology in="SourceAlpha" operator="erode" radius="1.8" result="inside" />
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
  staticRender?: boolean
  expressive?: boolean
}

const measureKerning = (element: HTMLElement, text: string, skipFirstPair = false) => {
  const context = document.createElement('canvas').getContext('2d')
  if (!context) return []
  const style = getComputedStyle(element)
  const shown = style.textTransform === 'uppercase' ? text.toUpperCase() : text
  context.font = `${style.fontStyle} ${style.fontWeight} 100px ${style.fontFamily}`
  const width = (value: string) => context.measureText(value).width

  return [...shown].map((letter, index) => {
    if (skipFirstPair && index === 0) return 0
    const next = shown[index + 1]
    return next ? (width(letter + next) - width(letter) - width(next)) / 100 : 0
  })
}

const MaskedWord = ({ text, delay, from, reverse = false, staticRender = false, expressive = false }: MaskedWordProps) => {
  const { MOTION } = useHeroCtx()
  const [kerning, setKerning] = useState<number[]>([])
  const wordRef = useRef<HTMLSpanElement>(null)
  const reduceMotion = useReduce()
  const started = useIntroStarted()

  const letters = [...text]
  const offset = from === 'below' ? '125%' : '-125%'

  useLayoutEffect(() => {
    let active = true
    const apply = () => {
      if (active && wordRef.current) setKerning(measureKerning(wordRef.current, text, expressive))
    }
    if (document.fonts.status === 'loaded') apply()
    document.fonts.ready.then(apply)
    return () => {
      active = false
    }
  }, [text, expressive])

  const glyphClassFor = (letter: string, index: number) => {
    if (!expressive) return undefined
    if (index === 0) return cn('ea-glyph ea-glyph-accent', /^[VTWY]$/i.test(letter) && 'ea-glyph-tuck')
    return `ea-glyph ea-glyph-step-${(index - 1) % 5}`
  }

  return (
    <span ref={wordRef} aria-hidden className={cn('inline-block whitespace-nowrap', expressive && 'ea-word-expressive')}>
      {letters.map((letter, index) => {
        const order = reverse ? letters.length - 1 - index : index
        const kernStyle = kerning[index] ? { marginRight: `${kerning[index]}em` } : undefined
        const gClass = glyphClassFor(letter, index)
        if (staticRender) {
          return (
            <span key={`${letter}-${index}`} className="inline-block" style={kernStyle}>
              <span className={cn('inline-block', gClass)}>{letter}</span>
            </span>
          )
        }
        return (
          <span key={`${letter}-${index}`} className="ea-letter-mask inline-block" style={kernStyle}>
            <m.span
              className="inline-block"
              initial={{ transform: `translateY(${offset})` }}
              animate={started ? { transform: 'translateY(0%)' } : undefined}
              transition={reveal(reduceMotion, delay + order * MOTION.letterStagger, 1.05)}
            >
              <span className={cn('inline-block', gClass)}>{letter}</span>
            </m.span>
          </span>
        )
      })}
      {expressive && (
        <m.span
          aria-hidden
          className="ea-word-sparks"
          initial={staticRender ? false : { opacity: 0, scale: 0.25, rotate: -30 }}
          animate={staticRender || started ? { opacity: 1, scale: 1, rotate: 0 } : undefined}
          transition={staticRender ? { duration: 0 } : reveal(reduceMotion, delay + letters.length * MOTION.letterStagger + 0.12, 0.55)}
        >
          <svg viewBox="0 0 28 34" className="h-full w-full overflow-visible" fill="none">
            <path d="M12 0 L14.8 9.2 L24 12 L14.8 14.8 L12 24 L9.2 14.8 L0 12 L9.2 9.2 Z" className="ea-word-spark-primary" />
            <path d="M22 22 L23.4 26.6 L28 28 L23.4 29.4 L22 34 L20.6 29.4 L16 28 L20.6 26.6 Z" fill="currentColor" />
          </svg>
        </m.span>
      )}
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
  const [pressed, setPressed] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const modeRef = useRef<CursorMode>('dot')

  const x = useMotionValue(-100)
  const y = useMotionValue(-100)
  const visible = useMotionValue(0)
  const trailX = useSpring(x, TRAIL_SPRING)
  const trailY = useSpring(y, TRAIL_SPRING)

  const { MOTION } = useHeroCtx()
  const { dot, ring, readLabel } = MOTION.cursor

  useEffect(() => {
    const hero = rootRef.current?.parentElement
    if (!hero) return

    let cachedRect: DOMRect | null = null
    const refreshRect = () => {
      cachedRect = hero.getBoundingClientRect()
    }
    const clearRect = () => {
      cachedRect = null
    }

    const handleMove = (event: PointerEvent) => {
      const rect = cachedRect ?? (cachedRect = hero.getBoundingClientRect())
      const next = modeFor(event.target)
      x.set(event.clientX - rect.left)
      y.set(event.clientY - rect.top)
      visible.set(1)
      if (next !== modeRef.current) {
        modeRef.current = next
        setMode(next)
      }
    }

    const handleDown = () => {
      if (modeRef.current === 'read') setPressed(true)
    }

    const handleUp = () => {
      setPressed(prev => (prev ? false : prev))
    }

    const handleLeave = () => {
      visible.set(0)
      cachedRect = null
      setPressed(prev => (prev ? false : prev))
    }

    hero.addEventListener('pointerenter', refreshRect, { passive: true })
    hero.addEventListener('pointermove', handleMove, { passive: true })
    hero.addEventListener('pointerdown', handleDown, { passive: true })
    hero.addEventListener('pointerup', handleUp, { passive: true })
    hero.addEventListener('pointercancel', handleUp, { passive: true })
    hero.addEventListener('pointerleave', handleLeave)
    window.addEventListener('scroll', clearRect, { passive: true })
    window.addEventListener('resize', clearRect, { passive: true })
    return () => {
      hero.removeEventListener('pointerenter', refreshRect)
      hero.removeEventListener('pointermove', handleMove)
      hero.removeEventListener('pointerdown', handleDown)
      hero.removeEventListener('pointerup', handleUp)
      hero.removeEventListener('pointercancel', handleUp)
      hero.removeEventListener('pointerleave', handleLeave)
      window.removeEventListener('scroll', clearRect)
      window.removeEventListener('resize', clearRect)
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
        <div className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2">
          <m.div
            className="inline-flex h-[34px] items-center gap-1.5 rounded-full bg-[#18171c] pr-2.5 pl-3.5 text-[11px] leading-none font-bold tracking-[0.11em] whitespace-nowrap text-white uppercase ring-1 ring-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_12px_28px_-6px_rgba(16,14,22,0.55),0_3px_10px_rgba(16,14,22,0.3)]"
            initial={false}
            animate={
              mode === 'read'
                ? { scale: pressed ? 0.9 : 1, opacity: 1 }
                : { scale: 0.72, opacity: 0 }
            }
            transition={{ duration: pressed ? 0.09 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <span>{readLabel}</span>
            <svg
              viewBox="0 0 16 16"
              className={cn(
                'h-3.5 w-3.5 shrink-0 text-[#cbb3f2] transition-transform duration-150',
                pressed && 'translate-x-0.5'
              )}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3.5 8h9" />
              <path d="M8.5 4l4 4-4 4" />
            </svg>
          </m.div>
        </div>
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
        <svg viewBox="0 0 1280 460" className="ea-splash-name">
          <defs>
            <clipPath id={wipeId}>
              <m.rect
                x={-80}
                y={-60}
                width={1440}
                height={580}
                style={{ originX: 0 }}
                initial={{ scaleX: 0 }}
                animate={tracing ? { scaleX: 1 } : undefined}
                transition={{ delay: SPLASH.drawAt, duration: SPLASH.drawDuration, ease: EASE }}
              />
            </clipPath>
            <clipPath id={clipId}>
              <m.circle
                cx={0}
                cy={235}
                r={FLOOD.fromRadius}
                initial={{ x: -260, scale: 1 }}
                animate={tracing ? { x: 640, scale: (FLOOD.toRadius * 1.2) / FLOOD.fromRadius } : undefined}
                transition={{ delay: SPLASH.floodAt, duration: SPLASH.floodDuration, ease: SWEEP_EASE }}
              />
            </clipPath>
          </defs>

          {(() => {
            const lastUpper = NAME.last.toUpperCase()
            const lead = lastUpper.slice(0, 1)
            const rest = lastUpper.slice(1)
            const tuck = /^[VTWY]$/.test(lead) ? '-0.06em' : undefined
            const renderLines = () => (
              <>
                <text x={640} y={210} fontSize={196} letterSpacing="0.045em" fill="var(--color-ea-accent)" className="ea-splash-first">
                  {NAME.first.toUpperCase()}
                </text>
                <text x={640} y={386} fontSize={164} letterSpacing="0.03em" fill="var(--color-ea-page)" className="ea-splash-last">
                  <tspan className="ea-splash-first" fill="var(--color-ea-accent)" letterSpacing={tuck}>
                    {lead}
                  </tspan>
                  {rest}
                </text>
              </>
            )
            return (
              <>
                <g clipPath={`url(#${wipeId})`} filter="url(#ea-ink-outline)" textAnchor="middle">
                  {renderLines()}
                </g>
                <g clipPath={`url(#${clipId})`} textAnchor="middle">
                  {renderLines()}
                </g>
              </>
            )
          })()}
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

const Envelope = ({ date }: { date: string }) => {
  const { LETTER } = useHeroCtx()
  const reduceMotion = useReduce()
  const uid = useId().replace(/:/g, '')
  const pocketClip = `ea-pocket-${uid}`
  const leftClip = `ea-left-${uid}`
  const rightClip = `ea-right-${uid}`
  const bottomClip = `ea-bottom-${uid}`
  const flapClip = `ea-flap-${uid}`
  const timing = (delay: number, duration: number) =>
    reduceMotion ? { duration: 0 } : { delay, duration, ease: EASE }

  const ringRadii = [30, 58, 86, 114, 142, 170, 198]

  return (
    <span aria-hidden className="ea-envelope">
      {/* Inner dark calling-card sleeve backing (visible through open V before flap closes) */}
      <span className="ea-envelope-cavity" />

      {/* Sliding note card gliding cleanly into the open sleeve */}
      <m.span
        className="ea-envelope-letter"
        initial={{ transform: 'translateY(-78%)' }}
        animate={{ transform: 'translateY(8%)' }}
        transition={timing(0.2, 1.0)}
      >
        <span className="ea-envelope-letter-bar" />
      </m.span>

      {/* Crisp single-SVG front pocket with P5-adapted concentric TAeOH lavender/ink rings */}
      <svg
        viewBox="0 0 324 200"
        className="ea-envelope-pocket"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={pocketClip}>
            <rect x="0" y="0" width="324" height="200" rx="9" />
          </clipPath>
          <clipPath id={leftClip}>
            <polygon points="0,0 162,116 0,200" />
          </clipPath>
          <clipPath id={rightClip}>
            <polygon points="324,0 162,116 324,200" />
          </clipPath>
          <clipPath id={bottomClip}>
            <polygon points="0,200 162,96 324,200" />
          </clipPath>
        </defs>

        <g clipPath={`url(#${pocketClip})`}>
          {/* Left fold — shaded concentric rings */}
          <g clipPath={`url(#${leftClip})`}>
            <rect x="0" y="0" width="324" height="200" fill="#16151a" />
            {ringRadii.map(r => (
              <circle key={`l-${r}`} cx="162" cy="112" r={r} stroke="#8f73ba" strokeWidth="14" />
            ))}
          </g>

          {/* Right fold — shaded concentric rings */}
          <g clipPath={`url(#${rightClip})`}>
            <rect x="0" y="0" width="324" height="200" fill="#16151a" />
            {ringRadii.map(r => (
              <circle key={`r-${r}`} cx="162" cy="112" r={r} stroke="#8f73ba" strokeWidth="14" />
            ))}
          </g>

          {/* Bottom fold — brighter lit concentric rings */}
          <g clipPath={`url(#${bottomClip})`}>
            <rect x="0" y="0" width="324" height="200" fill="#16151a" />
            {ringRadii.map(r => (
              <circle key={`b-${r}`} cx="162" cy="112" r={r} stroke="#b69be0" strokeWidth="14" />
            ))}
            {/* Crisp white inner highlight along bottom-fold crease */}
            <polyline points="0,202 162,99 324,202" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.5" />
          </g>

          {/* Razor-sharp graphic crease lines */}
          <polyline points="0,0 162,116 324,0" stroke="#16151a" strokeWidth="3.5" strokeLinejoin="round" />
          <polyline points="0,200 162,96 324,200" stroke="#16151a" strokeWidth="3.5" strokeLinejoin="round" />

          {/* Subtle starlight diamond accents balancing opposite folds */}
          <path d="M26 170 L28.5 174.5 L33 177 L28.5 179.5 L26 184 L23.5 179.5 L19 177 L23.5 174.5 Z" fill="#ffffff" fillOpacity="0.92" />
          <path d="M298 68 L299.8 71.2 L303 73 L299.8 74.8 L298 78 L296.2 74.8 L293 73 L296.2 71.2 Z" fill="#ffffff" fillOpacity="0.82" />
        </g>

        {/* Crisp outer ink frame on left, bottom, and right (top stays open for sliding card) */}
        <path
          d="M1.25 9 V191 A7.75 7.75 0 0 0 9 198.75 H315 A7.75 7.75 0 0 0 322.75 191 V9"
          stroke="#16151a"
          strokeWidth="2.5"
        />
      </svg>

      {/* Isolated 3D perspective stage so Safari/Firefox never z-fight the folding top flap */}
      <span className="ea-envelope-flap-stage">
        <m.span
          className="ea-envelope-flap"
          initial={{ transform: 'rotateX(176deg)', opacity: 0 }}
          animate={{ transform: 'rotateX(0deg)', opacity: 1 }}
          transition={timing(1.18, 0.9)}
        >
          <svg
            viewBox="0 0 324 124"
            className="ea-envelope-flap-svg"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <clipPath id={flapClip}>
                <path d="M0 9 A9 9 0 0 1 9 0 H315 A9 9 0 0 1 324 9 V12 L162 118 L0 12 Z" />
              </clipPath>
            </defs>
            {/* Flat vector drop shadow below the flap tip (zero filter: drop-shadow lag) */}
            <polygon points="0,12 324,12 162,123" fill="#0d0b12" fillOpacity="0.58" />
            <g clipPath={`url(#${flapClip})`}>
              <rect x="0" y="0" width="324" height="124" fill="#16151a" />
              {/* Faint ghost rings tying the obsidian flap into the bullseye below */}
              <circle cx="162" cy="112" r="58" stroke="#cbb3f2" strokeOpacity="0.12" strokeWidth="14" />
              <circle cx="162" cy="112" r="114" stroke="#cbb3f2" strokeOpacity="0.1" strokeWidth="14" />
              {/* Crisp white inner calling-card V-trim */}
              <polyline points="14,9 310,9 162,107 14,9" stroke="#ffffff" strokeWidth="2.2" strokeLinejoin="miter" />
              <polyline points="28,15 296,15 162,99 28,15" stroke="#cbb3f2" strokeOpacity="0.45" strokeWidth="1" />
              {/* Tiny centered starlight crest on upper flap */}
              <path d="M162 29 L164.5 34.5 L170 37 L164.5 39.5 L162 45 L159.5 39.5 L154 37 L159.5 34.5 Z" fill="#cbb3f2" />
            </g>
            {/* Top outer ink border joining cleanly once folded shut */}
            <path d="M1.25 12 V9 A7.75 7.75 0 0 1 9 1.25 H315 A7.75 7.75 0 0 1 322.75 9 V12 L162 117.5 Z" stroke="#16151a" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
        </m.span>
      </span>

      {/* Bespoke Persona 5-inspired beveled starlight crest seal */}
      <m.span
        className="ea-wax-seal"
        initial={{ transform: 'scale(2.15) rotate(-18deg)', opacity: 0 }}
        animate={{ transform: 'scale(1) rotate(-3deg)', opacity: 1 }}
        transition={timing(2.15, 0.48)}
      >
        <svg
          viewBox="-10 -10 104 104"
          className="ea-wax-seal-svg"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Hard ink drop silhouette */}
          <polygon
            points="45.2,6.8 66.2,22.8 84.2,45.8 66.2,68.8 45.2,84.8 24.2,68.8 6.2,45.8 24.2,22.8"
            fill="#16151a"
          />
          {/* Counter-angled lavender cutout back-crest (P5R layered paper tension) */}
          <polygon
            points="42,2 64,18.5 82,42 64,65.5 42,82 20,65.5 2,42 20,18.5"
            fill="#a288c7"
            stroke="#16151a"
            strokeWidth="2.4"
            strokeLinejoin="miter"
            transform="rotate(11 42 42) translate(1.5 2)"
          />
          {/* Crisp white die-cut outer sticker collar */}
          <polygon
            points="42,3 63,19 81,42 63,65 42,81 21,65 3,42 21,19"
            fill="#ffffff"
            stroke="#16151a"
            strokeWidth="2.6"
            strokeLinejoin="miter"
          />
          {/* Solid obsidian beveled core */}
          <polygon
            points="42,10.5 59,23.5 73.5,42 59,60.5 42,73.5 25,60.5 10.5,42 25,23.5"
            fill="#16151a"
          />
          {/* Razor-sharp lavender inner hairline frame */}
          <polygon
            points="42,15 55.5,25.5 68.5,42 55.5,58.5 42,69 28.5,58.5 15.5,42 28.5,25.5"
            stroke="#cbb3f2"
            strokeWidth="1.25"
            strokeLinejoin="miter"
          />
          {/* Crown 4-point concave starlight spark */}
          <path
            d="M42 19.2 L43.1 22 L45.9 23.1 L43.1 24.2 L42 27 L40.9 24.2 L38.1 23.1 L40.9 22 Z"
            fill="#cbb3f2"
          />
          {LETTER.seal.trim().toUpperCase() === 'T' ? (
            <>
              {/* Offset lavender depth echo */}
              <g transform="translate(2.5 2.2)" fill="#a288c7">
                <polygon points="25,36.5 29.2,30 56.5,30 52.3,36.5" />
                <polygon points="38.2,35 45.8,35 42.4,57.8 38.6,63 35.8,57.8" />
              </g>
              {/* Bespoke blade-slanted TAeOH 'T' monogram */}
              <g fill="#ffffff">
                <polygon points="25,36.5 29.2,30 56.5,30 52.3,36.5" />
                <polygon points="38.2,35 45.8,35 42.4,57.8 38.6,63 35.8,57.8" />
              </g>
              {/* Tiny diagonal lavender glint notch on the crossbar edge */}
              <polygon points="25,36.5 29.2,30 33.2,30 29,36.5" fill="#cbb3f2" />
            </>
          ) : (
            <text
              x="42"
              y="52"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="28"
              fontWeight="800"
              fontFamily="var(--font-ea-display)"
            >
              {LETTER.seal}
            </text>
          )}
        </svg>
      </m.span>

      {/* Slanted high-contrast calling-card date ribbon (text stays un-skewed for crispness) */}
      <m.span
        className="ea-postmark"
        initial={{ transform: 'scale(1.55) rotate(-16deg)', opacity: 0 }}
        animate={{ transform: 'scale(1) rotate(-5.5deg)', opacity: 1 }}
        transition={timing(2.6, 0.46)}
      >
        <span className="ea-postmark-inner">
          <span className="ea-postmark-brand">{LETTER.postmark}</span>
          <span className="ea-postmark-date">{date}</span>
        </span>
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
          className="ea-edit-note-btn absolute z-20 inline-flex items-center gap-1.5 rounded-full border border-[#a288c7] bg-white/95 px-2.5 py-1 text-[10.5px] font-semibold text-[#6f5894] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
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
              <div className="ea-letter-head">
                <p className="ea-letter-eyebrow">{LETTER.eyebrow}</p>
                <span className={cn('ea-letter-stamp', finished && 'is-ready', stage === 'pressing' && 'is-pressed')}>
                  <span className="ea-letter-stamp-text">{LETTER.stamp}</span>
                </span>
              </div>
              <p className="ea-letter-greeting">{LETTER.greeting}</p>
              <p className="ea-letter-field ea-letter-read">
                {shown}
                {stage === 'typing' && !reduceMotion && <span className="ea-letter-caret" />}
              </p>
              <div className={cn('ea-letter-footer', finished && 'is-signed')}>
                {!((isAdminLoggedIn || editMode) && onEditSection) && (
                  <div className="ea-letter-dots" aria-hidden>
                    {LETTER.messages.map((_, i) => (
                      <span key={i} className={cn('ea-letter-dot', i === index && 'is-active')} />
                    ))}
                  </div>
                )}
                <div className="ea-letter-signoff">
                  <span className="ea-letter-signoff-label">With starlight,</span>
                  <TaeohSignature
                    active={finished}
                    reduceMotion={Boolean(reduceMotion)}
                    duration={1.4}
                    delay={0.1}
                    strokeWidth={3.2}
                    className="ea-letter-sig-svg"
                  />
                  <span className="ea-letter-sig-rule" aria-hidden />
                </div>
              </div>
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
              {(() => {
                const sealDate = LETTER.sealingDate !== undefined ? LETTER.sealingDate : tomorrowLabel()
                const markDate = LETTER.postmarkDate ?? (sealDate || 'REST WELL')
                return (
                  <>
                    <p className="ea-letter-eyebrow ea-seal-eyebrow">
                      <span>{LETTER.sealing}</span>
                      {sealDate && (
                        <>
                          <span className="ea-seal-dot" aria-hidden>·</span>
                          <span className="ea-seal-date">{sealDate}</span>
                        </>
                      )}
                    </p>
                    <Envelope date={markDate} />
                  </>
                )
              })()}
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
          {/* Soft ambient lavender glow behind center Polaroid (pure radial gradient, zero blur pass) */}
          <span
            className="pointer-events-none absolute h-[88%] w-[68%] rounded-full"
            style={{
              background: 'radial-gradient(closest-side, rgba(162, 136, 199, 0.2), rgba(162, 136, 199, 0))',
            }}
          />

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

const SSR_RAYS = Array.from({ length: 24 }, (_, i) => {
  const rad = (i * 15 * Math.PI) / 180
  const major = i % 2 === 0
  const r0 = major ? 54 : 74
  const r1 = major ? 196 : 148
  return {
    x1: (200 + Math.cos(rad) * r0).toFixed(1),
    y1: (200 + Math.sin(rad) * r0).toFixed(1),
    x2: (200 + Math.cos(rad) * r1).toFixed(1),
    y2: (200 + Math.sin(rad) * r1).toFixed(1),
  }
})

const extrudeShadow = (stepEm: number, steps: number, color: string) =>
  Array.from({ length: steps }, (_, i) => {
    const d = `${Number(((i + 1) * stepEm).toFixed(4))}em`
    return `${d} ${d} 0 ${color}`
  }).join(', ')

const DEPTH_SPRING = { stiffness: 50, damping: 18, mass: 0.9 }
const SPOT_SPRING = { stiffness: 380, damping: 36, mass: 0.6 }

const HeroStage = () => {
  const {
    DISCS,
    IMAGES,
    INTRO,
    LETTER: letter,
    MOTION,
    NAME,
    NAV_STATUS,
    REDUCED,
    isAdminLoggedIn,
    onSaveHeroModel,
  } = useHeroCtx()
  const [opened, setOpened] = useState(false)
  const [spotReady, setSpotReady] = useState(false)
  const [spotVisible, setSpotVisible] = useState(false)
  const [onScreen, setOnScreen] = useState(true)
  const canvasRectRef = useRef<DOMRect | null>(null)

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
  const coordScale = composition ? 1 : isTabletUp ? 0.75 : 0.55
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
  const depthActive = finePointer && !reduceMotion && !modelEditing && onScreen
  const spotActive = depthActive && composition && spotReady && spotVisible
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
    const clearCanvasRect = () => {
      canvasRectRef.current = null
    }
    document.addEventListener('visibilitychange', update)
    window.addEventListener('scroll', clearCanvasRect, { passive: true })
    window.addEventListener('resize', clearCanvasRect, { passive: true })
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('scroll', clearCanvasRect)
      window.removeEventListener('resize', clearCanvasRect)
    }
  }, [])

  const handleSplashOpen = useCallback(() => setOpened(true), [])

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!depthActive) return
    pointerX.set((event.clientX / window.innerWidth) * 2 - 1)
    pointerY.set((event.clientY / window.innerHeight) * 2 - 1)

    if (!(composition && spotReady) || !canvasRef.current) return
    const rect = canvasRectRef.current ?? (canvasRectRef.current = canvasRef.current.getBoundingClientRect())
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top

    if (!spotOpenRef.current) {
      spotOpenRef.current = true
      setSpotVisible(true)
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
    canvasRectRef.current = null
    spotOpenRef.current = false
    animate(spotRadius, 0, { duration: 0.45, ease: EASE }).then(() => {
      if (!spotOpenRef.current) setSpotVisible(false)
    })
  }

  const rawCardDuration = DISCS[0]?.topics.find(t => /^\d{1,2}:\d{2}$/.test(t.trim()))?.trim()
  const cardDuration = rawCardDuration ? (rawCardDuration.length === 4 ? `0${rawCardDuration}` : rawCardDuration) : '03:06'
  const cardRolePrimary = (INTRO.roles[1] ?? 'VOCALIST').trim()
  const cardRoleSecondary = (INTRO.roles[2] ?? 'ARCHIVE').trim()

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
            <div className="ea-figure" data-layer={activeLayer}>
              {/* Mobile/tablet collectible SSR archive chrome & celestial geometry (hidden on desktop) */}
              <div aria-hidden className="ea-ssr-topbar">
                <span className="ea-ssr-dots">
                  <span style={{ background: '#cbb3f2' }} />
                  <span style={{ background: '#f2b6dc' }} />
                  <span style={{ background: '#9da8e8' }} />
                </span>
                <span className="ea-ssr-title truncate">{NAV_STATUS.detail}</span>
                <span className="ea-ssr-badge">SSR·05</span>
              </div>

              <div aria-hidden className="ea-ssr-bg">
                <svg viewBox="0 0 400 400" className="ea-ssr-compass" fill="none">
                  <g stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1.2">
                    {SSR_RAYS.map((r, i) => (
                      <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} />
                    ))}
                  </g>
                  <circle cx="200" cy="200" r="88" stroke="#ffffff" strokeOpacity="0.52" strokeWidth="1.4" />
                  <circle cx="200" cy="200" r="106" stroke="#eed698" strokeOpacity="0.65" strokeWidth="1.3" />
                  <circle cx="200" cy="200" r="144" stroke="#ffffff" strokeOpacity="0.44" strokeWidth="1.15" strokeDasharray="3.5 6" />
                </svg>
                <div className="ea-ssr-inner">
                  <svg viewBox="0 0 12 12" className="ea-ssr-spark ea-ssr-spark-tl" fill="#ffffff">
                    <path d="M6 0 L7.4 4.6 L12 6 L7.4 7.4 L6 12 L4.6 7.4 L0 6 L4.6 4.6 Z" />
                  </svg>
                  <svg viewBox="0 0 12 12" className="ea-ssr-spark ea-ssr-spark-tr" fill="#f0d89a">
                    <path d="M6 0 L7.4 4.6 L12 6 L7.4 7.4 L6 12 L4.6 7.4 L0 6 L4.6 4.6 Z" />
                  </svg>
                  <svg viewBox="0 0 12 12" className="ea-ssr-spark ea-ssr-spark-mr" fill="#ffffff">
                    <path d="M6 0 L7.4 4.6 L12 6 L7.4 7.4 L6 12 L4.6 7.4 L0 6 L4.6 4.6 Z" />
                  </svg>
                  <span className="ea-ssr-diamond ea-ssr-diamond-l" />
                  <span className="ea-ssr-diamond ea-ssr-diamond-r" />
                  <span className="ea-ssr-square ea-ssr-square-l" />
                  <span className="ea-ssr-square ea-ssr-square-r" />
                  <span className="ea-ssr-vert ea-ssr-vert-l">{`${cardRolePrimary} // テオ`}</span>
                  <span className="ea-ssr-vert ea-ssr-vert-r">{`${cardRoleSecondary} // TAeOH`}</span>
                </div>
              </div>
              <div
                className={cn('ea-layer ea-layer-name', spotActive && 'ea-layer-base')}
                style={activeLayer === 'back' ? { zIndex: 3 } : undefined}
              >
                <h1
                  className="ea-name uppercase"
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
                      <MaskedWord text={NAME.last} delay={delays.last} from="above" reverse expressive />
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
                  <div className="ea-name uppercase">
                    <m.span className="ea-name-first ea-ink-first" style={{ x: firstX, y: firstY }}>
                      <span
                        className="inline-block origin-center"
                        style={{
                          transform: `translate3d(${activeW1X * coordScale}px, ${activeW1Y * coordScale}px, 0) scale(${activeW1Z})`,
                        }}
                      >
                        <MaskedWord text={NAME.first} delay={0} from="below" staticRender />
                      </span>
                    </m.span>
                    <m.span className="ea-name-last ea-ink-last" style={{ x: lastX, y: lastY }}>
                      <span
                        className="inline-block origin-center"
                        style={{
                          transform: `translate3d(${activeW2X * coordScale}px, ${activeW2Y * coordScale}px, 0) scale(${activeW2Z})`,
                        }}
                      >
                        <MaskedWord text={NAME.last} delay={0} from="above" staticRender expressive />
                      </span>
                    </m.span>
                  </div>
                </div>
              )}

              <div
                className={cn('ea-layer ea-layer-portrait', spotActive && 'ea-layer-base')}
                style={activeLayer === 'back' ? { zIndex: 1 } : undefined}
              >
                {IMAGES.portrait && (
                  <div
                    className="ea-portrait-wrap pointer-events-none absolute inset-0"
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

              {/* Seamless dark bottom fade + metadata + slim audio-player dock (mobile/tablet only) */}
              <div aria-hidden className="ea-ssr-scrim">
                <div className="ea-ssr-meta">
                  <span className="ea-ssr-meta-text">
                    <span>テオ · 03.06</span>
                    <span className="ea-ssr-meta-role">{` · ${cardRolePrimary}`}</span>
                  </span>
                  <span className="ea-ssr-meta-rule" />
                </div>
              </div>

              <div aria-hidden className="ea-ssr-botbar">
                <span className="ea-ssr-swatches">
                  <span style={{ background: '#cbb3f2' }} />
                  <span style={{ background: '#f2b6dc' }} />
                  <span style={{ background: '#9da8e8' }} />
                </span>
                <span className="ea-ssr-time">00:00</span>
                <span className="ea-ssr-track">
                  <span className="ea-ssr-track-fill">
                    <svg viewBox="0 0 12 12" className="ea-ssr-playhead" fill="#ffffff">
                      <path d="M6 0 L7.4 4.6 L12 6 L7.4 7.4 L6 12 L4.6 7.4 L0 6 L4.6 4.6 Z" />
                    </svg>
                  </span>
                </span>
                <span className="ea-ssr-time">{cardDuration}</span>
                <span className="ea-ssr-code">TA·05</span>
              </div>

              {/* Direct On-Stage Admin Trigger & Interactive Drag/Zoom Gizmo */}
              {isAdminLoggedIn && IMAGES.portrait && onSaveHeroModel && !modelEditing && (
                <div className="ea-admin-stage-btn pointer-events-auto absolute z-30 flex items-center gap-2">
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
  --font-ea-hero-first: 'Cinzel', 'Kanit', Georgia, serif;
  --font-ea-hero-last: 'Barlow Condensed', 'Anton', 'Kanit', ui-sans-serif, sans-serif;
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

.ea-stage { padding-block: 12px 44px; }
.ea-canvas {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas: 'figure' 'intro' 'book' 'pad' 'socials';
  row-gap: 22px;
}
.ea-figure {
  grid-area: figure;
  position: relative;
  isolation: isolate;
  container-type: inline-size;
  aspect-ratio: 100 / 134;
  margin-right: 5px;
  margin-bottom: 5px;
  overflow: hidden;
  border-radius: 22px;
  border: 2px solid #16151a;
  background:
    linear-gradient(126deg, transparent 0%, rgba(255, 255, 255, 0.16) 26%, rgba(157, 168, 232, 0.12) 35%, transparent 56%, rgba(242, 182, 220, 0.12) 74%, transparent 100%),
    radial-gradient(ellipse 56% 36% at 50% 42%, rgba(250, 247, 255, 0.68) 0%, rgba(250, 247, 255, 0) 74%),
    radial-gradient(rgba(255, 255, 255, 0.16) 1px, transparent 1px) 0 0 / 14px 14px,
    linear-gradient(180deg, #cec0eb 0%, #b6a0dc 34%, #987dc6 72%, #765aa6 100%);
  box-shadow: 5px 5px 0px #a288c7, 0 18px 34px -16px rgba(22, 21, 26, 0.28);
}
.ea-layer { display: contents; }
.ea-portrait-wrap { z-index: 3; }
.ea-figure[data-layer='back'] .ea-portrait-wrap { z-index: 2; }
.ea-figure[data-layer='back'] .ea-name-first { z-index: 4; }
.ea-admin-stage-btn { bottom: calc(11cqw + 46px); left: 12px; }

.ea-ssr-topbar {
  position: absolute;
  inset: 0 0 auto 0;
  height: 8.4cqw;
  z-index: 7;
  display: flex;
  align-items: center;
  gap: 2.2cqw;
  padding-inline: 3.8cqw;
  background: #16151a;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  pointer-events: none;
}
.ea-ssr-dots { display: inline-flex; align-items: center; gap: 1.3cqw; flex-shrink: 0; }
.ea-ssr-dots > span { width: 1.75cqw; height: 1.75cqw; min-width: 5px; min-height: 5px; border-radius: 999px; }
.ea-ssr-title {
  margin-right: auto;
  color: rgba(236, 231, 248, 0.9);
  font-family: var(--font-ea-mono);
  font-size: clamp(7.5px, 2.25cqw, 10px);
  font-weight: 500;
  letter-spacing: 0.13em;
  text-transform: uppercase;
}
.ea-ssr-badge {
  flex-shrink: 0;
  padding: 0.45cqw 2cqw;
  border-radius: 999px;
  border: 1px solid rgba(203, 179, 242, 0.72);
  color: #cbb3f2;
  font-family: var(--font-ea-mono);
  font-size: clamp(7px, 2cqw, 9px);
  font-weight: 500;
  letter-spacing: 0.08em;
  line-height: 1.25;
}
.ea-ssr-bg {
  position: absolute;
  inset: 8.4cqw 0 11cqw 0;
  z-index: 1;
  overflow: hidden;
  pointer-events: none;
}
.ea-ssr-compass {
  position: absolute;
  top: 44%;
  left: 50%;
  width: 112%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
}
.ea-ssr-inner {
  position: absolute;
  inset: 2.6cqw;
  border-radius: 13px;
  border: 1.25px solid rgba(255, 255, 255, 0.62);
}
.ea-ssr-spark { position: absolute; width: 3.1cqw; height: 3.1cqw; min-width: 9px; min-height: 9px; }
.ea-ssr-spark-tl { top: 2cqw; left: 2cqw; opacity: 0.92; }
.ea-ssr-spark-tr { top: 2cqw; right: 2cqw; opacity: 0.92; }
.ea-ssr-spark-mr { top: 53%; right: 6cqw; width: 3.2cqw; height: 3.2cqw; opacity: 0.85; }
.ea-ssr-diamond {
  position: absolute;
  transform: rotate(45deg);
  border: 1px solid rgba(255, 255, 255, 0.82);
}
.ea-ssr-diamond-l { top: 41%; left: 6.6cqw; width: 2.2cqw; height: 2.2cqw; background: rgba(240, 216, 154, 0.72); }
.ea-ssr-diamond-r { top: 64%; right: 8cqw; width: 1.8cqw; height: 1.8cqw; background: rgba(157, 168, 232, 0.72); }
.ea-ssr-square { position: absolute; border: 1px solid rgba(255, 255, 255, 0.56); }
.ea-ssr-square-l { top: 55%; left: 5.8cqw; width: 3.2cqw; height: 3.2cqw; }
.ea-ssr-square-r { top: 37%; right: 6.4cqw; width: 3.6cqw; height: 3.6cqw; }
.ea-ssr-vert {
  position: absolute;
  top: 28%;
  color: rgba(255, 255, 255, 0.58);
  font-family: var(--font-ea-mono);
  font-size: clamp(6.5px, 1.85cqw, 8.5px);
  letter-spacing: 0.16em;
  text-transform: uppercase;
  writing-mode: vertical-rl;
  white-space: nowrap;
}
.ea-ssr-vert-l { left: 1.9cqw; }
.ea-ssr-vert-r { right: 1.9cqw; }
.ea-ssr-scrim {
  position: absolute;
  inset: auto 0 11cqw 0;
  height: 36cqw;
  z-index: 5;
  display: flex;
  align-items: flex-end;
  padding: 0 5.2cqw 3.8cqw;
  background: linear-gradient(
    to bottom,
    rgba(22, 21, 26, 0) 0%,
    rgba(22, 21, 26, 0.08) 26%,
    rgba(22, 21, 26, 0.36) 54%,
    rgba(22, 21, 26, 0.78) 82%,
    rgba(22, 21, 26, 0.96) 100%
  );
  pointer-events: none;
}
.ea-ssr-meta { display: flex; flex-direction: column; gap: 1.4cqw; }
.ea-ssr-meta-text {
  color: rgba(218, 200, 246, 0.94);
  font-family: var(--font-ea-mono);
  font-size: clamp(8.5px, 2.55cqw, 11px);
  font-weight: 500;
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ea-ssr-meta-role { display: none; text-transform: uppercase; }
.ea-ssr-meta-rule { display: block; width: 21cqw; height: 1px; background: rgba(203, 179, 242, 0.52); }
.ea-ssr-botbar {
  position: absolute;
  inset: auto 0 0 0;
  height: 11cqw;
  z-index: 7;
  display: flex;
  align-items: center;
  gap: 2cqw;
  padding-inline: 3.8cqw;
  background: #16151a;
  pointer-events: none;
}
.ea-ssr-botbar::before {
  content: '';
  position: absolute;
  inset: 0 3.6cqw auto;
  height: 1px;
  background: rgba(255, 255, 255, 0.22);
}
.ea-ssr-swatches { display: inline-flex; align-items: center; gap: 0.7cqw; flex-shrink: 0; }
.ea-ssr-swatches > span { width: 1.9cqw; height: 1cqw; min-width: 5px; min-height: 3px; border-radius: 1px; }
.ea-ssr-time {
  flex-shrink: 0;
  color: rgba(242, 238, 250, 0.88);
  font-family: var(--font-ea-mono);
  font-size: clamp(7.5px, 2.15cqw, 9.5px);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
}
.ea-ssr-track {
  position: relative;
  flex: 1;
  min-width: 0;
  height: 2px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.24);
}
.ea-ssr-track-fill {
  position: relative;
  display: block;
  width: 68%;
  height: 100%;
  border-radius: 999px;
  background: #cbb3f2;
}
.ea-ssr-playhead {
  position: absolute;
  top: 50%;
  right: 0;
  width: 3cqw;
  height: 3cqw;
  min-width: 9px;
  min-height: 9px;
  transform: translate(50%, -50%);
}
.ea-ssr-code {
  flex-shrink: 0;
  color: #cbb3f2;
  font-family: var(--font-ea-mono);
  font-size: clamp(7.5px, 2.15cqw, 9.5px);
  letter-spacing: 0.08em;
}
@container (max-width: 295px) {
  .ea-ssr-swatches, .ea-ssr-code, .ea-ssr-vert { display: none; }
}

.ea-ink-first, .ea-ink-last { color: var(--color-ea-accent); filter: url(#ea-ink-outline); text-shadow: none !important; }
.ea-ink-last { color: var(--color-ea-ink); }
.ea-ink-last .ea-glyph-accent { color: var(--color-ea-accent); text-shadow: none !important; }
.ea-ink-portrait { filter: url(#ea-ink-duotone); }

.ea-name { position: static; margin: 0; line-height: 0.9; --ea-mask-top: -0.14em; --ea-mask-bottom: -0.14em; }
.ea-letter-mask { clip-path: inset(var(--ea-mask-top) -0.35em var(--ea-mask-bottom) -0.35em); }

.ea-name-first {
  position: absolute;
  top: clamp(10.5cqw, calc(14cqw - 10px), 14.5cqw);
  left: 0;
  right: 0;
  z-index: 2;
  text-align: center;
  white-space: nowrap;
  color: #ffffff;
  font-family: var(--font-ea-hero-first);
  font-weight: 900;
  font-style: normal;
  font-size: 20.5cqw;
  line-height: 0.92;
  letter-spacing: 0.035em;
  text-shadow: ${extrudeShadow(0.0025, 12, '#16151a')};
}
.ea-name-last {
  position: absolute;
  bottom: 13.8cqw;
  right: 4.2cqw;
  z-index: 6;
  display: flex;
  align-items: center;
  white-space: nowrap;
  color: #ffffff;
  font-family: var(--font-ea-hero-last);
  font-weight: 800;
  font-style: italic;
  font-size: 15.8cqw;
  line-height: 0.88;
  letter-spacing: 0.03em;
  padding-right: 0.24em;
  text-shadow: ${extrudeShadow(0.003, 12, '#7b5ea8')};
}
.ea-word-expressive { position: relative; }
.ea-glyph { transform-origin: 50% 60%; }
.ea-glyph-accent {
  font-family: var(--font-ea-hero-first);
  font-weight: 900;
  font-style: normal;
  font-size: 1.02em;
  color: #cbb3f2;
  text-shadow: ${extrudeShadow(0.0025, 12, '#3d2a5e')};
  transform: translateY(-0.02em) rotate(-3.2deg);
}
.ea-glyph-tuck { margin-right: -0.09em; }
.ea-glyph-step-0 { transform: translateY(0.02em) rotate(1.1deg) scale(0.98); }
.ea-glyph-step-1 { transform: translateY(-0.02em) rotate(-1.2deg) scale(1.02); }
.ea-glyph-step-2 { transform: translateY(0.024em) rotate(1.5deg) scale(0.99); }
.ea-glyph-step-3 { transform: translateY(-0.018em) rotate(-1.3deg) scale(1.01); }
.ea-glyph-step-4 { transform: translateY(0.01em) rotate(2deg) scale(1.04); }
.ea-word-sparks {
  position: absolute;
  top: -0.02em;
  right: -0.24em;
  width: 0.22em;
  height: 0.27em;
  pointer-events: none;
}
.ea-word-spark-primary { fill: #cbb3f2; }
.ea-splash-first { font-family: var(--font-ea-hero-first); font-weight: 900; font-style: normal; }
.ea-splash-last { font-family: var(--font-ea-hero-last); font-weight: 800; font-style: italic; }

.ea-portrait {
  position: absolute;
  z-index: 3;
  bottom: -10cqw;
  left: 0;
  right: 0;
  margin-inline: auto;
  height: 118cqw;
  width: auto;
  max-width: none;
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
    row-gap: 28px;
  }
  .ea-figure {
    aspect-ratio: 100 / 60;
    margin-right: 6px;
    margin-bottom: 6px;
    border-radius: 24px;
    box-shadow: 6px 6px 0px #a288c7, 0 20px 38px -18px rgba(22, 21, 26, 0.28);
    background:
      linear-gradient(126deg, transparent 0%, rgba(255, 255, 255, 0.16) 26%, rgba(157, 168, 232, 0.12) 35%, transparent 56%, rgba(242, 182, 220, 0.12) 74%, transparent 100%),
      radial-gradient(ellipse 38% 60% at 31% 48%, rgba(250, 247, 255, 0.68) 0%, rgba(250, 247, 255, 0) 74%),
      radial-gradient(rgba(255, 255, 255, 0.15) 1px, transparent 1px) 0 0 / 16px 16px,
      linear-gradient(180deg, #cec0eb 0%, #b6a0dc 34%, #987dc6 72%, #765aa6 100%);
  }
  .ea-admin-stage-btn { bottom: calc(6.2cqw + 10px); left: 12px; }
  .ea-ssr-topbar { height: 5.2cqw; gap: 1.4cqw; padding-inline: 2.2cqw; }
  .ea-ssr-dots { gap: 0.75cqw; }
  .ea-ssr-dots > span { width: 1.05cqw; height: 1.05cqw; }
  .ea-ssr-title { font-size: clamp(9px, 1.35cqw, 11.5px); }
  .ea-ssr-badge { padding: 0.25cqw 1.2cqw; font-size: clamp(8px, 1.15cqw, 10px); }
  .ea-ssr-bg { inset: 5.2cqw 0 6.2cqw 0; }
  .ea-ssr-compass { top: 49%; left: 31%; width: 64%; }
  .ea-ssr-inner { inset: 1.5cqw; border-radius: 14px; }
  .ea-ssr-spark { width: 1.8cqw; height: 1.8cqw; }
  .ea-ssr-spark-tl { top: 1.2cqw; left: 1.2cqw; }
  .ea-ssr-spark-tr { top: 1.2cqw; right: 1.2cqw; }
  .ea-ssr-spark-mr { top: 52%; right: 2.4cqw; width: 1.9cqw; height: 1.9cqw; }
  .ea-ssr-diamond-l { top: 45%; left: 2.4cqw; width: 1.3cqw; height: 1.3cqw; }
  .ea-ssr-diamond-r { display: none; }
  .ea-ssr-square-l { display: none; }
  .ea-ssr-square-r { top: 28%; right: 3.4cqw; width: 2.2cqw; height: 2.2cqw; }
  .ea-ssr-vert { display: none; }
  .ea-ssr-scrim {
    inset: auto 0 6.2cqw 0;
    height: 18cqw;
    justify-content: flex-end;
    align-items: flex-start;
    padding: 0 5cqw 0;
    background: linear-gradient(
      to bottom,
      rgba(22, 21, 26, 0) 0%,
      rgba(22, 21, 26, 0.28) 52%,
      rgba(22, 21, 26, 0.88) 100%
    );
  }
  .ea-ssr-meta { align-items: flex-end; transform: translateY(-1.8cqw); gap: 0.9cqw; }
  .ea-ssr-meta-text { font-size: clamp(9.5px, 1.4cqw, 12px); color: rgba(242, 236, 252, 0.95); }
  .ea-ssr-meta-role { display: inline; }
  .ea-ssr-meta-rule { width: 28cqw; background: rgba(255, 255, 255, 0.62); }
  .ea-ssr-botbar { height: 6.2cqw; gap: 1.3cqw; padding-inline: 2.2cqw; }
  .ea-ssr-botbar::before { inset: 0 2.2cqw auto; }
  .ea-ssr-swatches { gap: 0.45cqw; }
  .ea-ssr-swatches > span { width: 1.2cqw; height: 0.65cqw; }
  .ea-ssr-time, .ea-ssr-code { font-size: clamp(8.5px, 1.25cqw, 10.5px); }
  .ea-ssr-playhead { width: 1.75cqw; height: 1.75cqw; }
  .ea-name-first {
    top: clamp(5cqw, calc(8.2cqw - 14px), 8.8cqw);
    left: 4.5cqw;
    right: auto;
    text-align: left;
    font-size: 14.8cqw;
    letter-spacing: 0.045em;
  }
  .ea-name-last {
    bottom: 11.2cqw;
    right: 4.8cqw;
    font-size: 11.4cqw;
    text-shadow: ${extrudeShadow(0.003, 12, '#5a4280')};
  }
  .ea-glyph-accent {
    color: #dcd0f6;
    text-shadow: ${extrudeShadow(0.0025, 12, '#2d1f47')};
  }
  .ea-portrait {
    bottom: -9.5cqw;
    left: 6.5cqw;
    right: auto;
    margin-inline: 0;
    height: 54cqw;
  }
}

.ea-pad { grid-area: pad; position: relative; }
.ea-edit-note-btn { left: 18px; bottom: 14px; }
.ea-pad-inner { display: flex; flex-direction: column; height: 100%; min-height: 360px; }
.ea-letter-sheet, .ea-letter-envelope-view { position: relative; display: flex; flex: 1; flex-direction: column; }
.ea-letter-sheet {
  padding: 20px 22px 20px;
  border-radius: 10px;
  background: #ffffff;
  border: 2px solid #16151a;
  box-shadow: 6px 6px 0px #16151a, 0 18px 36px -18px rgba(29, 29, 31, 0.22);
}
.ea-letter-head {
  position: relative;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1.5px solid rgba(22, 21, 26, 0.14);
}
.ea-letter-head::after {
  content: ''; position: absolute; left: 0; bottom: -1.5px; width: 40px; height: 2px;
  background: #a288c7;
}
.ea-letter-eyebrow { min-width: 0; color: #5a4280; font-size: 10.5px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; }
.ea-letter-stamp {
  position: relative; flex-shrink: 0; margin-right: 4px; isolation: isolate;
  display: inline-flex; align-items: center; justify-content: center;
  max-width: 100px; padding: 5px 11px;
  color: #16151a; opacity: 0.78;
  transform: rotate(-2deg);
  pointer-events: none; user-select: none;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), color 0.2s ease, opacity 0.24s ease;
}
.ea-letter-stamp::before,
.ea-letter-stamp::after {
  content: ''; position: absolute; inset: 0; border-radius: 3px; pointer-events: none;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease, opacity 0.24s ease;
}
.ea-letter-stamp::before {
  z-index: -2; background: #a288c7; border: 1.5px solid #16151a;
  opacity: 0.75;
  transform: translate(3px, 3px) skewX(-10deg) rotate(1.5deg);
}
.ea-letter-stamp::after {
  z-index: -1;
  background: #ffffff;
  border: 2px solid #16151a;
  transform: skewX(-10deg);
}
.ea-letter-stamp-text {
  position: relative; z-index: 1; display: block; padding-left: 0.1em;
  font-size: 9.5px; font-weight: 800; line-height: 1.12;
  text-align: center; letter-spacing: 0.1em; text-transform: uppercase;
  white-space: pre-line;
}
.ea-letter-stamp.is-ready {
  opacity: 1; color: #ffffff; padding-left: 14px; transform: rotate(-2.5deg);
}
.ea-letter-stamp.is-ready::before {
  opacity: 1; background: #a288c7;
  transform: translate(3.5px, 3.5px) skewX(-10deg) rotate(1.8deg);
}
.ea-letter-stamp.is-ready::after {
  background: #16151a linear-gradient(90deg, #cbb3f2 0, #cbb3f2 3.5px, #16151a 3.5px, #16151a 100%);
  background-clip: padding-box;
  border: 1.5px solid #ffffff;
  box-shadow: 0 0 0 1.5px #16151a;
}
.ea-letter-stamp.is-pressed {
  opacity: 1; color: #ffffff; padding-left: 14px; transform: translate(3px, 3px) rotate(0deg) scale(0.92);
}
.ea-letter-stamp.is-pressed::before {
  opacity: 1; background: #cbb3f2;
  transform: translate(0.5px, 0.5px) skewX(-10deg) rotate(0deg);
}
.ea-letter-stamp.is-pressed::after {
  background: #16151a linear-gradient(90deg, #ffffff 0, #ffffff 3.5px, #16151a 3.5px, #16151a 100%);
  background-clip: padding-box;
  border: 1.5px solid #cbb3f2;
  box-shadow: 0 0 0 1.5px #16151a;
}
.ea-letter-greeting { display: block; margin-top: 16px; color: #16151a; font-family: var(--font-ea-mono); font-size: 16px; font-weight: 700; }
.ea-letter-field { flex: 1; width: 100%; min-height: 68px; margin-top: 8px; color: #1d1d1f; font-family: var(--font-ea-mono); font-size: 15px; line-height: 1.65; }
.ea-letter-read { white-space: pre-wrap; }
.ea-letter-caret { display: inline-block; width: 0.55em; height: 1.1em; margin-left: 2px; background: var(--color-ea-accent); vertical-align: -0.2em; animation: ea-caret 1s steps(2, jump-none) infinite; }
@keyframes ea-caret { 50% { opacity: 0; } }
.ea-letter-footer {
  margin-top: auto; padding-top: 10px;
  display: flex; align-items: flex-end; justify-content: space-between; gap: 12px;
}
.ea-letter-dots {
  display: inline-flex; align-items: center; gap: 5px; padding-bottom: 5px; flex-shrink: 0;
}
.ea-letter-dot {
  display: block; width: 12px; height: 3px; border-radius: 1px;
  background: #d8cce9; transform: skewX(-16deg);
  transition: width 0.3s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.25s ease;
}
.ea-letter-dot.is-active { width: 22px; background: #16151a; }
.ea-letter-signoff {
  margin-left: auto;
  display: flex; flex-direction: column; align-items: flex-end;
  width: clamp(160px, 60%, 225px); max-width: 78%;
}
.ea-letter-signoff-label {
  color: #5a4280; font-family: var(--font-serif-editorial); font-style: italic;
  font-size: 14px; line-height: 1; letter-spacing: 0.01em;
  opacity: 0; transform: translateY(3px);
  transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}
.ea-letter-sig-svg {
  display: block; width: 100%; height: auto;
  margin: 6px 0 4px; color: #1f172e;
  pointer-events: none; user-select: none;
}
.ea-letter-sig-rule {
  display: block; width: 100%; min-width: 120px; height: 1.5px;
  background: linear-gradient(90deg, #16151a 0 74%, #a288c7 74% 100%);
  transform-origin: left center; transform: scaleX(0); opacity: 0;
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.15s, opacity 0.2s ease 0.15s;
}
.ea-letter-footer.is-signed .ea-letter-signoff-label { opacity: 0.92; transform: translateY(0); }
.ea-letter-footer.is-signed .ea-letter-sig-rule { transform: scaleX(1); opacity: 0.85; }

.ea-letter-envelope-view { align-items: center; justify-content: center; gap: 14px; padding-bottom: 14px; text-align: center; }
.ea-letter-envelope-view .ea-letter-eyebrow { padding-right: 0; }
.ea-seal-eyebrow {
  display: inline-flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 6px;
  color: #1d1d1f; font-weight: 700; letter-spacing: 0.16em;
}
.ea-seal-dot { color: #a288c7; font-weight: 900; }
.ea-seal-date { color: #5a4280; font-weight: 800; }
.ea-envelope {
  position: relative; display: block; width: min(90%, 306px); aspect-ratio: 324 / 200;
  border-radius: 9px; background: #121017;
  transform: rotate(-1.8deg);
  box-shadow: 6px 6px 0px #a288c7, 0 20px 36px -18px rgba(29, 29, 31, 0.36);
  container-type: inline-size;
}
.ea-envelope > span, .ea-envelope > svg { position: absolute; }
.ea-envelope-cavity {
  inset: 0; z-index: 1; border-radius: 9px; overflow: hidden;
  background: repeating-linear-gradient(-38deg, #16151a 0 6px, #241c33 6px 12px);
}
.ea-envelope-letter {
  inset: 6% 7% auto; z-index: 2; height: 84%; border-radius: 5px; overflow: hidden;
  border: 2px solid #16151a;
  background:
    repeating-linear-gradient(to bottom, transparent 0 8.5cqw, rgba(29, 29, 31, 0.24) 8.5cqw 9.4cqw) 12% 38% / 68% 42% no-repeat,
    #ffffff;
  box-shadow: 0 4px 10px rgba(16, 14, 22, 0.26);
}
.ea-envelope-letter-bar {
  position: absolute; inset: 0 0 auto; height: 14%;
  background: linear-gradient(90deg, #16151a 0 72%, #a288c7 72% 100%);
}
.ea-envelope-pocket {
  inset: 0; z-index: 3; width: 100%; height: 100%; display: block;
  border-radius: 9px; pointer-events: none;
}
.ea-envelope-flap-stage {
  inset: 0 0 auto; z-index: 4; width: 100%; aspect-ratio: 324 / 124;
  perspective: 900px; pointer-events: none;
}
.ea-envelope-flap {
  position: absolute; inset: 0; display: block; transform-origin: top center;
}
.ea-envelope-flap-svg { width: 100%; height: 100%; display: block; }
.ea-wax-seal {
  top: 58%; left: 50%; z-index: 5; display: block;
  width: 26cqw; aspect-ratio: 1; margin: -13cqw 0 0 -13cqw;
  pointer-events: none;
}
.ea-wax-seal-svg { width: 100%; height: 100%; display: block; }
.ea-postmark {
  right: 4%; bottom: 8%; z-index: 6; isolation: isolate;
  padding: 1.8cqw 3.8cqw 1.8cqw 4.4cqw;
}
.ea-postmark::before {
  content: ''; position: absolute; inset: 0; z-index: -1; border-radius: 1.4cqw;
  background: #16151a linear-gradient(90deg, #cbb3f2 0, #cbb3f2 1.2cqw, #16151a 1.2cqw, #16151a 100%);
  background-clip: padding-box;
  border: 0.7cqw solid #ffffff;
  box-shadow: 1.1cqw 1.2cqw 0px #16151a;
  transform: skewX(-8deg);
}
.ea-postmark-inner {
  position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center;
  line-height: 1.12; white-space: nowrap;
}
.ea-postmark-brand {
  color: #d8c6f7; font-size: max(9px, 3cqw); font-weight: 700; letter-spacing: 0.14em;
  padding-left: 0.14em; text-transform: uppercase;
}
.ea-postmark-date {
  color: #ffffff; font-size: max(11px, 4.2cqw); font-weight: 800; letter-spacing: 0.05em;
  padding-left: 0.05em; text-transform: uppercase; font-variant-numeric: tabular-nums;
}

@media (min-width: 1024px) and (min-aspect-ratio: 5/4) {
  .ea-hero { display: grid; grid-template-rows: 1fr; }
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
    --ea-shoulder-r: calc(var(--ea-portrait-left) + var(--ea-portrait-h) * 0.695);
    --ea-right-open: calc(100cqw - var(--ea-shoulder-r) - 36 * var(--ea-u));
    position: absolute; inset: 0; display: block; container-type: size;
  }
  .ea-figure { display: contents; margin: 0; aspect-ratio: auto; border: 0; border-radius: 0; background: none; box-shadow: none; overflow: visible; isolation: auto; }
  .ea-ssr-topbar, .ea-ssr-bg, .ea-ssr-scrim, .ea-ssr-botbar { display: none; }
  .ea-admin-stage-btn { bottom: 16px; left: max(248px, calc(100cqw - 1030 * var(--ea-u))); }
  .ea-portrait-wrap, .ea-figure[data-layer='back'] .ea-portrait-wrap { z-index: auto; }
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
  .ea-name { position: static; display: block; line-height: 1; padding-top: 0; }
  .ea-name-first, .ea-name-last { position: absolute; z-index: auto; white-space: nowrap; }
  .ea-figure[data-layer='back'] .ea-name-first { z-index: auto; }
  .ea-name-first {
    top: calc(var(--ea-top) - 0.06em); left: 0.01em; right: auto; bottom: auto; margin: 0;
    text-align: left; color: var(--color-ea-accent);
    font-size: calc(224 * var(--ea-u)); line-height: 1; letter-spacing: 0.048em;
  }
  .ea-name-last {
    top: calc(var(--ea-last-top) + 14 * var(--ea-u));
    bottom: auto;
    right: calc(10 * var(--ea-u));
    left: auto;
    height: calc(148 * var(--ea-u));
    display: flex;
    align-items: center;
    margin: 0;
    padding-right: 0.24em;
    color: var(--color-ea-ink);
    font-size: clamp(44px, min(152 * var(--ea-u), var(--ea-right-open) / 3.28), 182px);
    line-height: 0.92;
    letter-spacing: 0.03em;
    text-shadow: ${extrudeShadow(0.003, 12, '#a288c7')};
  }
  .ea-glyph-accent {
    color: var(--color-ea-accent);
    text-shadow: ${extrudeShadow(0.0025, 12, '#16151a')};
  }
  .ea-word-spark-primary { fill: #a288c7; }
  .ea-ink-first, .ea-ink-last, .ea-ink-last .ea-glyph-accent { text-shadow: none !important; }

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
  .ea-edit-note-btn { left: calc(max(120 * var(--ea-u), 150 * var(--ea-u)) + 24 * var(--ea-u)); bottom: calc(20 * var(--ea-u)); }
  .ea-letter-sheet { padding: calc(20 * var(--ea-u)) calc(28 * var(--ea-u)) calc(22 * var(--ea-u)); border-radius: 8px 8px 0 0; }
  .ea-letter-eyebrow { font-size: max(10px, 11 * var(--ea-u)); }
  .ea-letter-stamp { padding: 5.5px 12px; }
  .ea-letter-stamp-text { font-size: max(9.5px, 10.5 * var(--ea-u)); }
  .ea-letter-greeting { margin-top: calc(16 * var(--ea-u)); font-size: max(14px, 16.5 * var(--ea-u)); }
  .ea-letter-field { min-height: 0; font-size: max(13.5px, 15.5 * var(--ea-u)); }
  .ea-letter-signoff { width: clamp(175px, 24cqh, 255px); max-width: 68%; }
  .ea-letter-signoff-label { font-size: max(13px, 15 * var(--ea-u)); }
  .ea-letter-sig-svg { margin: 8px 0 4px; }
  .ea-envelope { width: min(94%, 304 * var(--ea-u)); }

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
  .ea-letter-stamp, .ea-letter-stamp::before, .ea-letter-stamp::after,
  .ea-letter-dot, .ea-letter-signoff-label, .ea-letter-sig-rule { transition: none; }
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
