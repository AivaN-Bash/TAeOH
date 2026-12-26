import {
  createContext,
  Fragment,
  memo,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent, SVGProps } from 'react'
import {
  animate,
  AnimatePresence,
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
  MonitorIcon,
  MoveIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SmartphoneIcon,
  TabletIcon,
  TypeIcon,
  XIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { TaeohSignature } from '@/components/TaeohSignature'
import {
  DEFAULT_HERO_STAGE_LAYOUT,
  getBangkokTodayKey,
  type HeroResponsiveLayouts,
  type HeroStageLayout,
  type HeroViewport,
} from '@/data/siteCopy'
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

export type TaeohStampVariant = 'live' | 'upcoming' | 'rest'

export interface TaeohLetter {
  eyebrow: string
  greeting: string
  stamp: string
  stampVariant?: TaeohStampVariant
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
  stageLayouts?: HeroResponsiveLayouts
  onSaveHeroModel?: (next: {
    viewport: HeroViewport
    src: string
    layout: HeroStageLayout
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
  onEditSection?: (section: 'hero' | 'intro' | 'letter') => void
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
  drawAt: 0.04,
  drawDuration: 0.34,
  floodAt: 0.04,
  floodDuration: 0.92,
  openAt: 0.92,
  openDuration: 0.46,
  fontTimeout: 0.34,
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
  STAGE_LAYOUTS: HeroResponsiveLayouts
  onSaveHeroModel?: (next: {
    viewport: HeroViewport
    src: string
    layout: HeroStageLayout
  }) => Promise<void>
  DISCS: TaeohShowcaseDisc[]
  DISC_CARD: { href: string; open: string; close: string; folio: string }
  LETTER: TaeohLetter
  MOTION: TaeohMotion
  SPLASH: TaeohSplash
  REDUCED: boolean | undefined
  onSelectSongFilter?: (filter: string) => void
  onNavigate?: (page: 'home' | 'songs' | 'merch') => void
  onOpenAdmin?: () => void
  isAdminLoggedIn?: boolean
  editMode?: boolean
  onEditSection?: (section: 'hero' | 'intro' | 'letter') => void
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

const InstantRevealContext = createContext(false)
const useInstantReveal = () => useContext(InstantRevealContext)

const OnScreenContext = createContext(true)
const useHeroOnScreen = () => useContext(OnScreenContext)

const useMediaQuery = (query: string) => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {}
      }
      const list = window.matchMedia(query)
      if (typeof list.addEventListener === 'function') {
        list.addEventListener('change', onChange)
        return () => list.removeEventListener('change', onChange)
      }
      list.addListener(onChange)
      return () => list.removeListener(onChange)
    },
    [query]
  )

  return useSyncExternalStore(
    subscribe,
    () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false),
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
const PurpleInkFilters = memo((props: SVGProps<SVGSVGElement>) => {
  return (
    <svg width="0" height="0" aria-hidden focusable="false" className="pointer-events-none absolute overflow-hidden" {...props}>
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

      <filter id="ea-ink-outline" x="-30%" y="-30%" width="160%" height="160%">
        <feMorphology in="SourceAlpha" operator="erode" radius="1.8" result="inside" />
        <feComposite in="SourceGraphic" in2="inside" operator="out" />
      </filter>
    </svg>
  )
})

type MaskedWordProps = {
  text: string
  delay: number
  from: 'below' | 'above'
  reverse?: boolean
  staticRender?: boolean
  expressive?: boolean
}

let sharedKerningCtx: CanvasRenderingContext2D | null = null

const measureKerning = (element: HTMLElement, text: string, skipFirstPair = false) => {
  try {
    if (!sharedKerningCtx && typeof document !== 'undefined') {
      sharedKerningCtx = document.createElement('canvas').getContext('2d')
    }
    const context = sharedKerningCtx
    if (!context) return []
    const style = getComputedStyle(element)
    const shown = style.textTransform === 'uppercase' ? text.toUpperCase() : text
    context.font = `${style.fontStyle} ${style.fontWeight} 100px ${style.fontFamily}`
    const width = (value: string) => context.measureText(value).width

    return [...shown].map((letter, index) => {
      if (skipFirstPair && index === 0) return 0
      const next = shown[index + 1]
      if (!next) return 0
      const raw = (width(letter + next) - width(letter) - width(next)) / 100
      return Number.isFinite(raw) ? Math.max(-0.22, Math.min(0.22, raw)) : 0
    })
  } catch {
    // Privacy shields (Brave Strict / Helium / Firefox RFP) may block or restrict Canvas 2D reads
    return []
  }
}

const MaskedWord = memo(({ text, delay, from, reverse = false, staticRender = false, expressive = false }: MaskedWordProps) => {
  const { MOTION } = useHeroCtx()
  const [kerning, setKerning] = useState<number[]>([])
  const wordRef = useRef<HTMLSpanElement>(null)
  const reduceMotion = useReduce()
  const started = useIntroStarted()
  const instantReveal = useInstantReveal()
  const skipEnter = staticRender || instantReveal

  const letters = [...text]
  const offset = from === 'below' ? '125%' : '-125%'

  useLayoutEffect(() => {
    let active = true
    const apply = () => {
      if (!active || !wordRef.current) return
      const next = measureKerning(wordRef.current, text, expressive)
      setKerning(prev =>
        prev.length === next.length && prev.every((v, i) => Math.abs(v - next[i]) < 0.0005)
          ? prev
          : next
      )
    }
    if (typeof document !== 'undefined' && document.fonts) {
      if (document.fonts.status === 'loaded') apply()
      document.fonts.ready.then(apply).catch(() => {})
    } else {
      apply()
    }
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
        if (skipEnter) {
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
          initial={skipEnter ? false : { opacity: 0, scale: 0.25, rotate: -30 }}
          animate={skipEnter || started ? { opacity: 1, scale: 1, rotate: 0 } : undefined}
          transition={skipEnter ? { duration: 0 } : reveal(reduceMotion, delay + letters.length * MOTION.letterStagger + 0.12, 0.55)}
        >
          <svg viewBox="0 0 28 34" className="h-full w-full overflow-visible" fill="none">
            <path d="M12 0 L14.8 9.2 L24 12 L14.8 14.8 L12 24 L9.2 14.8 L0 12 L9.2 9.2 Z" className="ea-word-spark-primary" />
            <path d="M22 22 L23.4 26.6 L28 28 L23.4 29.4 L22 34 L20.6 29.4 L16 28 L20.6 26.6 Z" fill="currentColor" />
          </svg>
        </m.span>
      )}
    </span>
  )
})

type CursorMode = 'dot' | 'link' | 'read'
const TRAIL_SPRING = { stiffness: 420, damping: 34, mass: 0.5 }

const modeFor = (target: EventTarget | null): CursorMode => {
  if (!(target instanceof Element)) return 'dot'
  if (target.closest('a, button')) return 'link'
  return 'dot'
}

const InkCursor = memo(() => {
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
})

let hasSplashPlayed = false

/** Marks the opening cut-in as already passed when navigating into Home from another tab. */
export function markHeroSplashSeen() {
  hasSplashPlayed = true
}

const clearBootingClass = () => {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('ea-booting')
  }
}

const StarMark = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 12 12" aria-hidden className={className} fill="currentColor">
    <path d="M6 0L7.45 4.55L12 6L7.45 7.45L6 12L4.55 7.45L0 6L4.55 4.55Z" />
  </svg>
)

const TORN_TOP_ACCENT =
  'M0 10H1200V24L1162 26L1144 19L1128 30L1096 28L1068 23L1052 35L1038 25L1012 22L964 25L938 18L918 34L902 24L874 27L824 21L796 30L782 20L758 25L712 22L678 33L664 21L642 38L626 25L592 23L546 28L518 18L498 35L482 24L448 26L398 20L366 31L348 22L312 25L268 21L242 36L226 24L192 27L148 20L118 32L98 23L58 26L26 21L0 27Z'
const TORN_TOP_WHITE =
  'M0 6H1200V18L1162 20L1144 13L1128 24L1096 22L1068 17L1052 29L1038 19L1012 16L964 19L938 12L918 28L902 18L874 21L824 15L796 24L782 14L758 19L712 16L678 27L664 15L642 33L626 19L592 17L546 22L518 12L498 29L482 18L448 20L398 14L366 25L348 16L312 19L268 15L242 31L226 18L192 21L148 14L118 26L98 17L58 20L26 15L0 21Z'
const TORN_TOP_INK =
  'M0 0H1200V13L1160 16L1144 9L1126 17L1094 17L1068 12L1052 20L1036 14L1010 12L964 15L938 8L918 19L900 13L872 16L824 11L796 17L782 10L758 14L712 12L678 19L664 10L642 22L624 14L592 13L546 17L518 8L498 20L480 13L448 15L398 10L366 18L348 11L312 14L268 11L242 21L224 13L192 16L148 10L118 18L98 12L58 15L26 11L0 15Z'
const TORN_BOT_ACCENT =
  'M0 30H1200V15L1170 19L1140 8L1118 16L1076 13L1044 20L1016 5L998 15L956 12L912 18L884 9L862 17L818 13L776 19L752 3L734 15L696 12L648 17L614 8L592 16L548 13L504 20L478 4L460 15L422 12L374 18L344 9L322 16L278 13L236 19L208 6L188 15L148 12L104 18L74 8L48 16L18 13L0 17Z'
const TORN_BOT_WHITE =
  'M0 34H1200V21L1170 25L1140 14L1118 22L1076 19L1044 26L1016 11L998 21L956 18L912 24L884 15L862 23L818 19L776 25L752 9L734 21L696 18L648 23L614 14L592 22L548 19L504 26L478 10L460 21L422 18L374 24L344 15L322 22L278 19L236 25L208 12L188 21L148 18L104 24L74 14L48 22L18 19L0 23Z'
const TORN_BOT_INK =
  'M0 40H1200V26L1170 29L1140 21L1118 27L1076 24L1044 30L1016 19L998 26L956 23L912 28L884 22L862 28L818 24L776 29L752 18L734 26L696 23L648 27L614 21L592 27L548 24L504 30L478 19L460 26L422 23L374 28L344 22L322 27L278 24L236 29L208 20L188 26L148 23L104 28L74 21L48 27L18 24L0 28Z'

const InkSplash = ({ onOpen }: { onOpen: () => void }) => {
  const { IMAGES, NAME, NAV_STATUS, SPLASH } = useHeroCtx()
  const [slit, setSlit] = useState(false)
  const [opening, setOpening] = useState(false)
  const [done, setDone] = useState(false)
  const openedRef = useRef(false)
  const doneTimerRef = useRef<number | null>(null)

  const portraitSrc = IMAGES.portrait?.src ?? '/images/vtuber-model-hd.webp'
  const isDefaultPortrait =
    portraitSrc === '/images/vtuber-model-hd.webp' || portraitSrc === '/images/vtuber-model-hd.png'
  const cutinSrc = isDefaultPortrait ? '/images/taeoh-eye-cutin.jpg' : portraitSrc

  const open = useCallback(() => {
    if (openedRef.current) return
    openedRef.current = true
    hasSplashPlayed = true
    clearBootingClass()
    setOpening(true)
    onOpen()
    doneTimerRef.current = window.setTimeout(() => setDone(true), Math.round((SPLASH.openDuration + 0.1) * 1000))
  }, [onOpen, SPLASH.openDuration])

  useEffect(() => {
    let active = true
    let raf1 = 0
    let raf2 = 0
    const sampleFirst = NAME.first.toUpperCase() || 'TAEOH'
    const sampleLast = NAME.last.toUpperCase() || 'VTUBER'
    const fontLoad =
      typeof document !== 'undefined' && typeof document.fonts?.load === 'function'
        ? Promise.allSettled([
            document.fonts.load('900 48px "Cinzel"', sampleFirst),
            document.fonts.load('italic 800 48px "Barlow Condensed"', sampleLast),
          ])
        : Promise.resolve()
    // Warm up the hero headline serif without delaying the cut-in slit.
    if (typeof document !== 'undefined' && typeof document.fonts?.load === 'function') {
      void document.fonts.load('800 36px "Playfair Display"', 'Songs')
      void document.fonts.load('italic 800 36px "Playfair Display"', 'lavender')
    }
    const imgLoad = new Promise<void>(resolve => {
      const img = new Image()
      const finish = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(resolve, resolve)
        } else {
          resolve()
        }
      }
      img.onload = finish
      img.onerror = () => resolve()
      img.src = cutinSrc
      if (img.complete) finish()
    })
    const timeout = new Promise<void>(resolve => window.setTimeout(resolve, SPLASH.fontTimeout * 1000))
    Promise.race([Promise.all([fontLoad, imgLoad]), timeout]).then(() => {
      if (!active) return
      // Double-rAF guarantees the closed blades commit before smoothly snapping into the cut-in slit.
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          if (active) setSlit(true)
        })
      })
    })
    return () => {
      active = false
      window.cancelAnimationFrame(raf1)
      window.cancelAnimationFrame(raf2)
    }
  }, [NAME.first, NAME.last, SPLASH.fontTimeout, cutinSrc])

  useEffect(() => {
    if (!slit) return
    const timer = window.setTimeout(open, SPLASH.openAt * 1000)
    return () => window.clearTimeout(timer)
  }, [slit, open, SPLASH.openAt])

  useEffect(() => {
    window.addEventListener('keydown', open)
    return () => {
      window.removeEventListener('keydown', open)
      clearBootingClass()
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current)
      }
    }
  }, [open])

  if (done) return null

  const firstUpper = NAME.first.toUpperCase()
  const kicker = NAV_STATUS.detail.trim() || 'STARLIGHT ARCHIVE'
  const archiveShort = kicker.replace(/\s+ARCHIVE$/i, '').trim() || 'STARLIGHT'

  return (
    <div
      aria-hidden
      className={cn('ea-splash', slit && 'is-slit', opening && 'is-opening')}
      onPointerDown={open}
    >
      {/* Rotated -6.2deg Persona 5 Royal-inspired TAeOH Starlight cut-in stage */}
      <div className="ea-splash-stage">
        <div className="ea-splash-slit">
          <div className="ea-splash-halftone" />
          <div className="ea-splash-shards" />
          <div className="ea-splash-speedlines ea-splash-speedlines-l" />
          <div className="ea-splash-speedlines ea-splash-speedlines-r" />
          <div className={cn('ea-splash-eye-wrap', !isDefaultPortrait && 'is-custom')}>
            <img
              src={cutinSrc}
              alt=""
              width={isDefaultPortrait ? 1160 : undefined}
              height={isDefaultPortrait ? 320 : undefined}
              decoding="async"
              fetchPriority="high"
              className={cn('ea-splash-eye', isDefaultPortrait ? 'is-default' : 'is-custom')}
            />
            {/* Crisp P5R-style geometric starlight catchlight glint locked right onto TAeOH's right iris */}
            {isDefaultPortrait && (
              <span className="ea-splash-glint">
                <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible" fill="none">
                  <path
                    d="M32 2L35.4 26.8L62 32L35.4 37.2L32 62L28.6 37.2L2 32L28.6 26.8Z"
                    fill="#ffffff"
                  />
                  <circle cx="32" cy="32" r="5" fill="#9be8ff" opacity="0.82" />
                </svg>
              </span>
            )}
          </div>
          <span className="ea-splash-impact-wash" />
          <span className="ea-splash-flash" />
        </div>

        {/* Crisp Starlight slash beam across the blade seam on entry & exit shear */}
        <span className="ea-splash-exit-slash" />

        <div className="ea-splash-blade ea-splash-blade-top">
          <svg viewBox="0 0 1200 40" preserveAspectRatio="none" className="ea-splash-tear ea-splash-tear-top">
            <path d={TORN_TOP_ACCENT} fill="#cbb3f2" opacity="0.72" />
            <path d={TORN_TOP_WHITE} fill="#f5f5f7" />
            <path d={TORN_TOP_INK} fill="#16151a" />
          </svg>
        </div>

        <div className="ea-splash-blade ea-splash-blade-bottom">
          <svg viewBox="0 0 1200 40" preserveAspectRatio="none" className="ea-splash-tear ea-splash-tear-bot">
            <path d={TORN_BOT_ACCENT} fill="#9be8ff" opacity="0.58" />
            <path d={TORN_BOT_WHITE} fill="#f5f5f7" />
            <path d={TORN_BOT_INK} fill="#16151a" />
          </svg>
        </div>
      </div>

      {/* Camera viewfinder corner brackets */}
      <div className="ea-splash-vf">
        <span className="ea-splash-corner ea-splash-corner-tl" />
        <span className="ea-splash-corner ea-splash-corner-tr" />
        <span className="ea-splash-corner ea-splash-corner-bl" />
        <span className="ea-splash-corner ea-splash-corner-br" />
      </div>

      <div className="ea-splash-top">
        <span className="ea-splash-kicker">
          <StarMark className="h-2.5 w-2.5 shrink-0 text-[#cbb3f2]" />
          <span>{kicker}</span>
        </span>
        <span className="ea-splash-cam">
          <span className="hidden sm:inline">AF-S · 50MM</span>
          <span className="ea-splash-iso">ISO 400</span>
        </span>
      </div>

      {/* Parallel -5.5deg title overlay locked mathematically to --ea-slit above & below the torn edges */}
      <div className="ea-splash-overlay-wrap">
        <div className="ea-splash-overlay">
          <div className="ea-splash-meta-top">
            <div className="ea-splash-title-group">
              <div className="ea-splash-mask">
                <m.span
                  className="ea-splash-first"
                  initial={{ opacity: 0, y: '108%', x: -16, skewX: -10 }}
                  animate={
                    slit
                      ? { opacity: 1, y: '0%', x: 0, skewX: 0 }
                      : { opacity: 0, y: '108%', x: -16, skewX: -10 }
                  }
                  transition={
                    slit
                      ? { delay: SPLASH.drawAt, duration: SPLASH.drawDuration, ease: EASE }
                      : { duration: 0 }
                  }
                >
                  {firstUpper}
                </m.span>
              </div>
              <m.span
                className="ea-splash-sparks"
                initial={{ opacity: 0, scale: 0.25, rotate: -28 }}
                animate={
                  slit
                    ? { opacity: 1, scale: 1, rotate: 0 }
                    : { opacity: 0, scale: 0.25, rotate: -28 }
                }
                transition={
                  slit
                    ? { delay: SPLASH.drawAt + 0.14, duration: 0.28, ease: [0.22, 1, 0.36, 1] }
                    : { duration: 0 }
                }
              >
                <svg viewBox="0 0 28 34" className="h-full w-full overflow-visible" fill="none">
                  <path d="M12 0L14.8 9.2L24 12L14.8 14.8L12 24L9.2 14.8L0 12L9.2 9.2Z" fill="#cbb3f2" />
                  <path d="M22 22L23.4 26.6L28 28L23.4 29.4L22 34L20.6 29.4L16 28L20.6 26.6Z" fill="#f5f5f7" />
                </svg>
              </m.span>
            </div>
          </div>

          <div className="ea-splash-meta-bot">
            <m.span
              className="ea-splash-rec"
              initial={{ opacity: 0, x: -14 }}
              animate={slit ? { opacity: 1, x: 0 } : { opacity: 0, x: -14 }}
              transition={
                slit
                  ? { delay: SPLASH.drawAt + 0.1, duration: 0.34, ease: EASE }
                  : { duration: 0 }
              }
            >
              <span className="ea-splash-rec-dot" />
              <span className="hidden sm:inline">{`FRAME 05 · ${archiveShort}`}</span>
              <span className="sm:hidden">FRAME 05</span>
            </m.span>
          </div>
        </div>
      </div>

      <div className="ea-splash-bottom">
        <span className="ea-splash-hint">
          <span className="sm:hidden">Tap to skip</span>
          <span className="hidden sm:inline">Click or press any key</span>
        </span>
        <div className="ea-splash-status">
          <div className="ea-splash-status-copy">
            <span className="ea-splash-status-label">Tune In</span>
            <div className="ea-splash-rail">
              <m.span
                className="ea-splash-rail-fill"
                initial={{ scaleX: 0.14 }}
                animate={{ scaleX: opening ? 1 : slit ? 0.95 : 0.45 }}
                transition={
                  opening
                    ? { duration: 0.14, ease: EASE }
                    : slit
                      ? { duration: SPLASH.openAt, ease: [0.22, 1, 0.36, 1] }
                      : { duration: SPLASH.fontTimeout + 0.1, ease: 'easeOut' }
                }
              />
            </div>
          </div>
          <span className="ea-splash-crest">
            <StarMark className="ea-splash-crest-star" />
          </span>
        </div>
      </div>
    </div>
  )
}

const WRITTEN = {
  hidden: { opacity: 0, y: 14 },
  shown: { opacity: 1, y: 0 },
}

const VtuberIntro = memo(({ compact }: { compact: boolean }) => {
  const { INTRO, MOTION, isAdminLoggedIn, editMode, onEditSection } = useHeroCtx()
  const reduceMotion = useReduce()
  const started = useIntroStarted()
  const instantReveal = useInstantReveal()
  const start = compact ? 0.14 : MOTION.delays.intro
  const [primaryRole, ...secondaryRoles] = INTRO.roles
  const headlineLines = INTRO.headline.filter(line => line.trim().length > 0)
  const trimmedDesc = INTRO.description.trim()
  const bilingualMatch = trimmedDesc.match(/^([\u0E00-\u0E7F][^\n]*?[?？])\s+([A-Za-z].+)$/s)

  return (
    <div className="ea-intro">
      {(isAdminLoggedIn || editMode) && onEditSection && (
        <button
          type="button"
          onClick={() => onEditSection('intro')}
          className="ea-intro-edit-btn mb-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#a288c7] bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#6f5894] not-italic shadow-sm transition hover:bg-[#a288c7] hover:text-white"
        >
          <PencilIcon className="h-3 w-3" />
          Edit Intro
        </button>
      )}
      {INTRO.roles.length > 0 && (
        <m.div
          className="ea-intro-head"
          initial={instantReveal ? false : { opacity: 0, y: 10 }}
          animate={started ? { opacity: 1, y: 0 } : undefined}
          transition={instantReveal ? { duration: 0 } : reveal(reduceMotion, start, compact ? 0.5 : 0.68)}
        >
          <div className="ea-intro-roles">
            {primaryRole && (
              <span className="ea-intro-badge">
                <span className="ea-intro-badge-inner">
                  <StarMark className="ea-intro-badge-star" />
                  <span>{primaryRole}</span>
                </span>
              </span>
            )}
            {secondaryRoles.length > 0 && (
              <span className="ea-intro-roles-rest">
                {secondaryRoles.map((role, index) => (
                  <Fragment key={`${index}-${role}`}>
                    {index > 0 && <span aria-hidden className="ea-intro-role-sep" />}
                    <span>{role}</span>
                  </Fragment>
                ))}
              </span>
            )}
          </div>
          <m.span
            aria-hidden
            className="ea-intro-rule"
            initial={reduceMotion || instantReveal ? false : { scaleX: 0 }}
            animate={started ? { scaleX: 1 } : undefined}
            transition={instantReveal ? { duration: 0 } : reveal(reduceMotion, start + 0.08, compact ? 0.55 : 0.72)}
          />
        </m.div>
      )}

      <p className="ea-intro-headline">
        {headlineLines.map((line, index) => (
          <m.span
            key={`${index}-${line}`}
            className={cn('block', index === 0 ? 'ea-intro-headline-main' : 'ea-intro-headline-accent')}
            initial={instantReveal ? false : WRITTEN.hidden}
            animate={started ? WRITTEN.shown : undefined}
            transition={instantReveal ? { duration: 0 } : reveal(reduceMotion, start + 0.06 + index * 0.07, compact ? 0.6 : 0.8)}
          >
            {line}
          </m.span>
        ))}
      </p>

      <m.p
        className="ea-intro-description"
        initial={instantReveal ? false : { opacity: 0, y: 10 }}
        animate={started ? { opacity: 1, y: 0 } : undefined}
        transition={instantReveal ? { duration: 0 } : reveal(reduceMotion, start + 0.22, compact ? 0.56 : 0.74)}
      >
        {bilingualMatch ? (
          <>
            <span className="ea-intro-desc-lead">{bilingualMatch[1]}</span>
            <span className="ea-intro-desc-sub">{bilingualMatch[2]}</span>
          </>
        ) : (
          INTRO.description
        )}
      </m.p>
    </div>
  )
})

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
          {/* Left fold — soft dusk-lavender concentric rings (blends harmoniously with lavender skies) */}
          <g clipPath={`url(#${leftClip})`}>
            <rect x="0" y="0" width="324" height="200" fill="#dcd1ef" />
            {ringRadii.map(r => (
              <circle key={`l-${r}`} cx="162" cy="112" r={r} stroke="#c2afe2" strokeWidth="12" />
            ))}
          </g>

          {/* Right fold — soft dusk-lavender concentric rings */}
          <g clipPath={`url(#${rightClip})`}>
            <rect x="0" y="0" width="324" height="200" fill="#dcd1ef" />
            {ringRadii.map(r => (
              <circle key={`r-${r}`} cx="162" cy="112" r={r} stroke="#c2afe2" strokeWidth="12" />
            ))}
          </g>

          {/* Bottom fold — luminous sunlit starlight-lilac rings */}
          <g clipPath={`url(#${bottomClip})`}>
            <rect x="0" y="0" width="324" height="200" fill="#ece5f8" />
            {ringRadii.map(r => (
              <circle key={`b-${r}`} cx="162" cy="112" r={r} stroke="#d5c5ef" strokeWidth="12" />
            ))}
            {/* Crisp white inner highlight along bottom-fold crease */}
            <polyline points="0,202 162,99 324,202" stroke="#ffffff" strokeOpacity="0.88" strokeWidth="1.6" />
          </g>

          {/* Delicate plum-lavender editorial crease lines (replaces heavy black stripes) */}
          <polyline points="0,0 162,116 324,0" stroke="#6f5894" strokeOpacity="0.42" strokeWidth="1.75" strokeLinejoin="round" />
          <polyline points="0,200 162,96 324,200" stroke="#6f5894" strokeOpacity="0.48" strokeWidth="1.75" strokeLinejoin="round" />

          {/* Subtle starlight diamond accents balancing opposite folds */}
          <path d="M26 170 L28.5 174.5 L33 177 L28.5 179.5 L26 184 L23.5 179.5 L19 177 L23.5 174.5 Z" fill="#6f5894" fillOpacity="0.62" />
          <path d="M298 68 L299.8 71.2 L303 73 L299.8 74.8 L298 78 L296.2 74.8 L293 73 L296.2 71.2 Z" fill="#ffffff" fillOpacity="0.92" />
        </g>

        {/* Refined plum-ink outer frame on left, bottom, and right (top stays open for sliding card) */}
        <path
          d="M1.25 9 V191 A7.75 7.75 0 0 0 9 198.75 H315 A7.75 7.75 0 0 0 322.75 191 V9"
          stroke="#5c4680"
          strokeOpacity="0.65"
          strokeWidth="2"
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
            {/* Soft twilight-plum drop shadow below flap tip */}
            <polygon points="0,12 324,12 162,123" fill="#4b356e" fillOpacity="0.22" />
            <g clipPath={`url(#${flapClip})`}>
              <rect x="0" y="0" width="324" height="124" fill="#5b4482" />
              {/* Faint ghost rings tying the twilight-violet flap into the lavender pocket below */}
              <circle cx="162" cy="112" r="58" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="12" />
              <circle cx="162" cy="112" r="114" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="12" />
              {/* Crisp white inner calling-card V-trim */}
              <polyline points="14,9 310,9 162,107 14,9" stroke="#ffffff" strokeOpacity="0.88" strokeWidth="1.9" strokeLinejoin="miter" />
              <polyline points="28,15 296,15 162,99 28,15" stroke="#dfd3f5" strokeOpacity="0.5" strokeWidth="1" />
              {/* Tiny centered starlight crest on upper flap */}
              <path d="M162 29 L164.5 34.5 L170 37 L164.5 39.5 L162 45 L159.5 39.5 L154 37 L159.5 34.5 Z" fill="#efe8fb" />
            </g>
            {/* Top outer plum-ink border joining cleanly once folded shut */}
            <path d="M1.25 12 V9 A7.75 7.75 0 0 1 9 1.25 H315 A7.75 7.75 0 0 1 322.75 9 V12 L162 117.5 Z" stroke="#473368" strokeOpacity="0.72" strokeWidth="2" strokeLinejoin="round" />
          </svg>
        </m.span>
      </span>

      {/* Bespoke Persona 5-inspired beveled starlight crest seal (softened twilight palette) */}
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
          {/* Soft twilight-plum drop silhouette */}
          <polygon
            points="45.2,6.8 66.2,22.8 84.2,45.8 66.2,68.8 45.2,84.8 24.2,68.8 6.2,45.8 24.2,22.8"
            fill="#473368"
            fillOpacity="0.32"
          />
          {/* Counter-angled lavender cutout back-crest */}
          <polygon
            points="42,2 64,18.5 82,42 64,65.5 42,82 20,65.5 2,42 20,18.5"
            fill="#b69ce0"
            stroke="#5a4280"
            strokeWidth="2"
            strokeLinejoin="miter"
            transform="rotate(11 42 42) translate(1.5 2)"
          />
          {/* Crisp white die-cut outer sticker collar */}
          <polygon
            points="42,3 63,19 81,42 63,65 42,81 21,65 3,42 21,19"
            fill="#ffffff"
            stroke="#5a4280"
            strokeWidth="2.1"
            strokeLinejoin="miter"
          />
          {/* Deep twilight-violet beveled core */}
          <polygon
            points="42,10.5 59,23.5 73.5,42 59,60.5 42,73.5 25,60.5 10.5,42 25,23.5"
            fill="#32234d"
          />
          {/* Razor-sharp lavender inner hairline frame */}
          <polygon
            points="42,15 55.5,25.5 68.5,42 55.5,58.5 42,69 28.5,58.5 15.5,42 28.5,25.5"
            stroke="#d4c4ef"
            strokeWidth="1.25"
            strokeLinejoin="miter"
          />
          {/* Crown 4-point concave starlight spark */}
          <path
            d="M42 19.2 L43.1 22 L45.9 23.1 L43.1 24.2 L42 27 L40.9 24.2 L38.1 23.1 L40.9 22 Z"
            fill="#dfd3f5"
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

const StarlightLetter = memo(() => {
  const { LETTER, MOTION, isAdminLoggedIn, editMode, onEditSection } = useHeroCtx()
  const [index, setIndex] = useState(0)
  const [typed, setTyped] = useState(0)
  const [stage, setStage] = useState<Stage>('typing')
  const [scrollPaused, setScrollPaused] = useState(false)
  const waitedRef = useRef({ step: '', ms: 0 })
  const scrollResumeTimerRef = useRef<number | null>(null)

  const reduceMotion = useReduce()
  const started = useIntroStarted()
  const instantReveal = useInstantReveal()
  const onScreen = useHeroOnScreen()

  const timing = MOTION.letter
  const message = LETTER.messages[index]
  const shown = reduceMotion ? message : message.slice(0, typed)
  const finished = shown.length === message.length
  const swap = reduceMotion ? { duration: 0 } : { duration: 0.75, ease: EASE }

  useEffect(() => {
    if (!onScreen || reduceMotion) {
      setScrollPaused(false)
      return
    }
    const handleScroll = () => {
      setScrollPaused(prev => (prev ? prev : true))
      if (scrollResumeTimerRef.current !== null) {
        window.clearTimeout(scrollResumeTimerRef.current)
      }
      scrollResumeTimerRef.current = window.setTimeout(() => {
        scrollResumeTimerRef.current = null
        setScrollPaused(false)
      }, 180)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      if (scrollResumeTimerRef.current !== null) {
        window.clearTimeout(scrollResumeTimerRef.current)
        scrollResumeTimerRef.current = null
      }
      setScrollPaused(false)
    }
  }, [onScreen, reduceMotion])

  useEffect(() => {
    if (!started || reduceMotion || !onScreen || scrollPaused) return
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
  }, [started, reduceMotion, onScreen, scrollPaused, index, stage, typed, message, timing, LETTER.messages.length])

  return (
    <m.section
      aria-label={LETTER.eyebrow}
      className="ea-pad"
      initial={instantReveal ? false : { opacity: 0, y: 18 }}
      animate={started ? { opacity: 1, y: 0 } : undefined}
      transition={instantReveal ? { duration: 0 } : reveal(reduceMotion, MOTION.delays.pad, 0.85)}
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
                {(() => {
                  const variant = LETTER.stampVariant ?? 'live'
                  const lines = LETTER.stamp.split('\n').filter(Boolean)
                  return (
                    <span
                      className={cn(
                        'ea-letter-stamp',
                        `is-${variant}`,
                        finished && 'is-ready',
                        stage === 'pressing' && 'is-pressed'
                      )}
                    >
                      {variant === 'upcoming' && finished && stage !== 'pressing' && (
                        <span aria-hidden className="ea-letter-stamp-sheen" />
                      )}
                      <span className="ea-letter-stamp-text">
                        {lines.length > 1 ? (
                          <>
                            <span className="ea-letter-stamp-top">
                              {variant === 'live' && finished && <span aria-hidden className="ea-letter-live-dot" />}
                              {variant !== 'live' && <StarMark className="ea-letter-stamp-star" />}
                              <span>{lines[0]}</span>
                            </span>
                            <span className="ea-letter-stamp-main">{lines.slice(1).join(' ')}</span>
                          </>
                        ) : (
                          LETTER.stamp
                        )}
                      </span>
                    </span>
                  )
                })()}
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
})

const TURN_SPRING = { stiffness: 180, damping: 22, mass: 0.7 }

/**
 * Interactive Polaroid Instant-Photo Deck for TAeOH (📸).
 * Shows the active track as a rounded Polaroid print with peeking neighbor prints on the left & right,
 * subtle 3D pointer tilt, and a crisp camera-shutter flash when clicking to advance to the next photo.
 */
const FeaturedDiscShowcase = memo(() => {
  const { DISC_CARD, DISCS, MOTION } = useHeroCtx()
  const [index, setIndex] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [flashing, setFlashing] = useState(false)

  const shownRef = useRef<{ index: number; ms: number } | null>(null)
  const flashTimerRef = useRef<number | null>(null)
  const cardRectRef = useRef<DOMRect | null>(null)

  const reduceMotion = useReduce()
  const started = useIntroStarted()
  const instantReveal = useInstantReveal()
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
    const clearCardRect = () => {
      cardRectRef.current = null
    }
    window.addEventListener('scroll', clearCardRect, { passive: true })
    window.addEventListener('resize', clearCardRect, { passive: true })
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current)
      window.removeEventListener('scroll', clearCardRect)
      window.removeEventListener('resize', clearCardRect)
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
  }, [safeIndex])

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

  const jumpToDisc = (targetIdx: number) => {
    if (total <= 1) return
    if (!reduceMotion) {
      setFlashing(true)
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current)
      flashTimerRef.current = window.setTimeout(() => setFlashing(false), 160)
    }
    setIndex(((targetIdx % total) + total) % total)
  }

  const handleStageEnter = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (turnActive) {
      cardRectRef.current = event.currentTarget.getBoundingClientRect()
    }
  }

  const handleStageMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!turnActive) return
    const rect = cardRectRef.current ?? (cardRectRef.current = event.currentTarget.getBoundingClientRect())
    pointerX.set(((event.clientX - rect.left) / rect.width) * 2 - 1)
    pointerY.set(((event.clientY - rect.top) / rect.height) * 2 - 1)
  }

  const handleStageLeave = () => {
    cardRectRef.current = null
    pointerX.set(0)
    pointerY.set(0)
  }

  const handleFigureEnter = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse') {
      setHovered(true)
    }
  }

  const handleFigureLeave = () => {
    setHovered(false)
    handleStageLeave()
  }

  const handleFigureFocus = () => {
    setHovered(true)
  }

  const handleFigureBlur = (event: React.FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setHovered(false)
    }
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

  const artistText = disc.topics[0] ?? ''
  const rawDuration = disc.topics[1] ?? ''
  const formattedDuration = /^\d:\d{2}$/.test(rawDuration) ? `0${rawDuration}` : rawDuration
  const scrubberStatic = Boolean(reduceMotion) || total <= 1
  const scrubberPaused = hovered || !started || !onScreen
  const eqPaused = scrubberPaused || scrubberStatic

  return (
    <figure
      className="ea-book"
      onPointerEnter={handleFigureEnter}
      onPointerLeave={handleFigureLeave}
      onFocus={handleFigureFocus}
      onBlur={handleFigureBlur}
    >
      <m.div
        className="ea-book-frame relative block w-full overflow-hidden !bg-transparent"
        initial={instantReveal ? false : { opacity: 0, y: 16 }}
        animate={started ? { opacity: 1, y: 0 } : undefined}
        transition={instantReveal ? { duration: 0 } : reveal(reduceMotion, delays.book, 0.85)}
        onPointerEnter={handleStageEnter}
        onPointerMove={handleStageMove}
        onPointerLeave={handleStageLeave}
      >
        {/* Static edge-fade overlays avoid flattening 3D Polaroid transforms into an offscreen mask every frame */}
        <span className="relative flex h-full w-full items-center justify-center overflow-hidden [perspective:900px]">
          {/* Subtle grounded contact shadow under center Polaroid (zero color blob) */}
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-[5%] h-[18%] w-[56%] rounded-full"
            style={{
              background: 'radial-gradient(closest-side, rgba(29, 29, 31, 0.14), rgba(29, 29, 31, 0))',
            }}
          />

          {DISCS.map((item, idx) => {
            const offset = getOffset(idx)
            const isCenter = offset === 0
            const isVisible = Math.abs(offset) <= 1
            const itemTitle = item.title.replace(/〖歌ってみた〗/g, '').trim()

            return (
              <m.button
                key={`${item.title}-${idx}`}
                type="button"
                tabIndex={isVisible ? 0 : -1}
                aria-label={
                  isCenter
                    ? `Next polaroid snapshot (${itemTitle})`
                    : `View polaroid ${itemTitle}`
                }
                onClick={() => (isCenter ? handleClick() : jumpToDisc(idx))}
                initial={false}
                animate={{
                  x: `${offset * (hovered ? 74 : 70)}%`,
                  y: isCenter ? (hovered ? -2 : 0) : 8,
                  scale: isCenter ? (hovered ? 1.015 : 1) : 0.84,
                  rotate: isCenter ? -0.5 : offset * (hovered ? 8.5 : 7),
                  opacity: isCenter ? 1 : isVisible ? 0.78 : 0,
                  zIndex: isCenter ? 20 : isVisible ? 10 : 0,
                }}
                whileTap={reduceMotion ? undefined : { scale: isCenter ? 0.98 : 0.82 }}
                transition={slideSpring}
                style={isCenter ? { rotateX, rotateY } : undefined}
                className={cn(
                  'absolute flex h-[89cqh] w-[79.1cqh] transform-gpu cursor-pointer flex-col overflow-hidden rounded-[14px] border border-[#1d1d1f]/[0.14] bg-white p-[6px] pb-0 text-left shadow-[0_2px_6px_rgba(29,29,31,0.08),0_16px_32px_-12px_rgba(29,29,31,0.3)] [backface-visibility:hidden] [-webkit-backface-visibility:hidden] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none',
                  !isVisible && 'pointer-events-none'
                )}
              >
                <span className="relative min-h-0 w-full flex-1 overflow-hidden rounded-[9px] bg-[#1d1d1f] ring-1 ring-inset ring-black/[0.08]">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={isCenter ? item.title : ''}
                      loading={isCenter ? 'eager' : 'lazy'}
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="block h-full w-full bg-gradient-to-br from-[#a288c7] to-[#1d1d1f]" />
                  )}
                </span>
                <span className="flex h-[clamp(28px,16cqh,36px)] w-full min-w-0 shrink-0 items-center justify-center overflow-hidden px-2.5">
                  <span className="block w-full min-w-0 truncate text-center text-[clamp(12px,6.6cqh,14px)] leading-[1.25] font-bold tracking-[-0.02em] text-[#1d1d1f] not-italic">
                    {itemTitle}
                  </span>
                </span>
              </m.button>
            )
          })}

          {/* Subtle Polaroid Camera Flash Pulse on Click */}
          <m.span
            aria-hidden
            animate={{ opacity: flashing ? 0.5 : 0 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-none absolute inset-0 z-[24] bg-white"
          />

          {/* Narrow #f5f5f7 horizontal edge fades for peeking Polaroids */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-0 z-[25] w-[8%] bg-gradient-to-r from-[#f5f5f7] to-transparent"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 z-[25] w-[8%] bg-gradient-to-l from-[#f5f5f7] to-transparent"
          />
        </span>
      </m.div>

      <figcaption className="ea-book-caption mt-2.5 flex flex-col items-center gap-[7px] text-center">
        {/* Row 1: Centered Editorial Release Eyebrow + Artist */}
        <div className="flex w-full min-w-0 flex-col items-center gap-0.5 px-1">
          <div className="flex items-center justify-center gap-1.5">
            <span
              aria-hidden
              className={cn(
                'inline-flex h-2 shrink-0 items-end gap-[2px]',
                eqPaused && 'ea-eq-paused'
              )}
            >
              <span className="taeoh-eq-bar h-full w-[2px] rounded-full bg-[#7d5fb2]" />
              <span className="taeoh-eq-bar taeoh-eq-bar--2 h-full w-[2px] rounded-full bg-[#7d5fb2]" />
              <span className="taeoh-eq-bar taeoh-eq-bar--3 h-full w-[2px] rounded-full bg-[#7d5fb2]" />
            </span>
            <m.span
              key={`lbl-${safeIndex}`}
              className="ea-book-label truncate font-mono text-[9.5px] leading-none font-bold tracking-[0.14em] text-[#6e6e73] uppercase not-italic"
              initial={{ opacity: 0, transform: 'translateY(3px)' }}
              animate={{ opacity: 1, transform: 'translateY(0px)' }}
            >
              {disc.label}
            </m.span>
          </div>

          {artistText && (
            <m.span
              key={`art-${safeIndex}`}
              className="ea-book-topics block max-w-full truncate text-[13.5px] leading-[1.25] font-bold tracking-[-0.015em] text-[#1d1d1f] not-italic"
              initial={{ opacity: 0, transform: 'translateY(3px)' }}
              animate={{ opacity: 1, transform: 'translateY(0px)' }}
            >
              {artistText}
            </m.span>
          )}
        </div>

        {/* Row 2: Flush Centered Starlight Audio Scrubber */}
        <m.div
          className="ea-book-scrubber flex w-full max-w-[310px] items-center gap-2 select-none"
          aria-hidden
          initial={{ opacity: 0, y: 4 }}
          animate={started ? { opacity: 1, y: 0 } : undefined}
          transition={reveal(reduceMotion, delays.book + 0.62, 0.6)}
        >
          <span className="ea-scrubber-time text-[#6e6e73]">00:00</span>

          <span
            key={safeIndex}
            className={cn(
              'ea-scrubber-track',
              scrubberStatic && 'is-static',
              scrubberPaused && 'is-paused'
            )}
            style={{ '--ea-cycle-dur': `${MOTION.bookCycle}s` } as CSSProperties}
          >
            <span className="ea-scrubber-fill-clip">
              <span className="ea-scrubber-fill" />
            </span>
            <span className="ea-scrubber-head-rail">
              <svg viewBox="0 0 14 14" className="ea-scrubber-star" fill="none">
                <path
                  d="M7 0.4 L8.65 5.35 L13.6 7 L8.65 8.65 L7 13.6 L5.35 8.65 L0.4 7 L5.35 5.35 Z"
                  fill="#6f5894"
                />
                <path
                  d="M7 4.2 L7.75 6.25 L9.8 7 L7.75 7.75 L7 9.8 L6.25 7.75 L4.2 7 L6.25 6.25 Z"
                  fill="#ffffff"
                />
              </svg>
            </span>
          </span>

          {formattedDuration && (
            <span className="ea-scrubber-time font-semibold text-[#1d1d1f]">
              {formattedDuration}
            </span>
          )}
        </m.div>

        {/* Row 3: Symmetrical Apple Music / Spotify Centered Transport (Prev · Play · Next) */}
        <m.div
          className="ea-book-transport flex items-center justify-center gap-3.5"
          initial={{ opacity: 0, y: 4 }}
          animate={started ? { opacity: 1, y: 0 } : undefined}
          transition={reveal(reduceMotion, delays.book + 0.68, 0.55)}
        >
          {total > 1 && (
            <button
              type="button"
              onClick={() => jumpToDisc(safeIndex - 1)}
              aria-label="Previous release"
              title="Previous release"
              className="ea-book-step"
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
                <path d="M3.25 3.5a.75.75 0 0 1 .75.75v3.1L10.7 3.6a.9.9 0 0 1 1.35.78v7.24a.9.9 0 0 1-1.35.78L4 8.65v3.1a.75.75 0 0 1-1.5 0v-7.5a.75.75 0 0 1 .75-.75Z" />
              </svg>
            </button>
          )}

          <a
            href={listenHref}
            target={disc.youtubeId ? '_blank' : undefined}
            rel={disc.youtubeId ? 'noreferrer' : undefined}
            title={`Play ${disc.title} on YouTube`}
            aria-label={`Play ${disc.title} on YouTube`}
            className="ea-book-listen relative after:absolute after:-inset-1.5"
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="ea-book-listen-play"
              fill="currentColor"
            >
              <path d="M4.8 4.1 Q4.8 2.85 5.88 3.48 L12.62 7.38 Q13.7 8 12.62 8.62 L5.88 12.52 Q4.8 13.15 4.8 11.9 Z" />
            </svg>
          </a>

          {total > 1 && (
            <button
              type="button"
              onClick={handleClick}
              aria-label="Next release"
              title="Next release"
              className="ea-book-step"
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
                <path d="M12.75 3.5a.75.75 0 0 0-.75.75v3.1L5.3 3.6a.9.9 0 0 0-1.35.78v7.24a.9.9 0 0 0 1.35.78L12 8.65v3.1a.75.75 0 0 0 1.5 0v-7.5a.75.75 0 0 0-.75-.75Z" />
              </svg>
            </button>
          )}
        </m.div>
      </figcaption>
    </figure>
  )
})

const extrudeShadow = (stepEm: number, steps: number, color: string) =>
  Array.from({ length: steps }, (_, i) => {
    const d = `${Number(((i + 1) * stepEm).toFixed(4))}em`
    return `${d} ${d} 0 ${color}`
  }).join(', ')

const DEPTH_SPRING = { stiffness: 50, damping: 18, mass: 0.9 }
const SPOT_SPRING = { stiffness: 380, damping: 36, mass: 0.6 }

const HeroStage = memo(() => {
  const {
    DISCS,
    IMAGES,
    INTRO,
    LETTER: letter,
    MOTION,
    NAME,
    NAV_STATUS,
    REDUCED,
    STAGE_LAYOUTS,
    isAdminLoggedIn,
    onEditSection,
    onSaveHeroModel,
  } = useHeroCtx()
  const [shouldPlaySplash] = useState(() => !hasSplashPlayed)
  const [opened, setOpened] = useState(() => hasSplashPlayed)
  const [spotReady, setSpotReady] = useState(false)
  const [spotVisible, setSpotVisible] = useState(false)
  const [onScreen, setOnScreen] = useState(true)
  const canvasRectRef = useRef<DOMRect | null>(null)

  // Direct on-stage Font Size & X / Y / Z Stage Studio state (Model + TAeOH + VTUBER)
  type StageBoxId = 'model' | 'word1' | 'word2'
  type StageEditMode = 'off' | 'font' | 'stage'
  const [stageMode, setStageMode] = useState<StageEditMode>('off')
  const isEditingStage = stageMode !== 'off'
  const isMoveMode = stageMode === 'stage'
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
  const currentViewport: HeroViewport = composition ? 'desktop' : isTabletUp ? 'tablet' : 'mobile'
  const savedViewportLayout = STAGE_LAYOUTS[currentViewport]
  const editingViewportRef = useRef<HeroViewport>(currentViewport)
  const viewportMeta =
    currentViewport === 'desktop'
      ? { label: 'PC', detail: 'PC only · Tablet & Mobile unchanged', Icon: MonitorIcon }
      : currentViewport === 'tablet'
        ? { label: 'iPad / Tablet', detail: 'Tablet only · PC & Mobile unchanged', Icon: TabletIcon }
        : { label: 'Mobile', detail: 'Mobile only · PC & Tablet unchanged', Icon: SmartphoneIcon }
  const mediaReduced = useMediaQuery(MEDIA.reducedMotion)
  const prefersReduced = REDUCED ?? mediaReduced

  // Exit active stage edit cleanly if viewport crosses a responsive breakpoint (e.g. iPad rotation / window resize)
  useEffect(() => {
    if (isEditingStage && editingViewportRef.current !== currentViewport) {
      setStageMode('off')
    }
  }, [isEditingStage, currentViewport])

  const activePortraitSrc = isEditingStage ? draftSrc : IMAGES.portrait?.src ?? '/images/vtuber-model-hd.webp'
  const activeX = isEditingStage ? draftX : savedViewportLayout.imageOffsetX
  const activeY = isEditingStage ? draftY : savedViewportLayout.imageOffsetY
  const activeZ = isEditingStage ? draftZ : savedViewportLayout.imageScale
  const activeLayer = isEditingStage ? draftLayer : savedViewportLayout.imageLayer

  const activeW1X = isEditingStage ? draftW1X : savedViewportLayout.word1OffsetX
  const activeW1Y = isEditingStage ? draftW1Y : savedViewportLayout.word1OffsetY
  const activeW1Z = isEditingStage ? draftW1Z : savedViewportLayout.word1Scale

  const activeW2X = isEditingStage ? draftW2X : savedViewportLayout.word2OffsetX
  const activeW2Y = isEditingStage ? draftW2Y : savedViewportLayout.word2OffsetY
  const activeW2Z = isEditingStage ? draftW2Z : savedViewportLayout.word2Scale

  const curBoxX = selectedBox === 'word1' ? draftW1X : selectedBox === 'word2' ? draftW2X : draftX
  const curBoxY = selectedBox === 'word1' ? draftW1Y : selectedBox === 'word2' ? draftW2Y : draftY
  const curBoxZ = selectedBox === 'word1' ? draftW1Z : selectedBox === 'word2' ? draftW2Z : draftZ
  const curZMin = selectedBox === 'model' ? 0.35 : 0.5
  const curZMax = selectedBox === 'model' ? 3 : 1.8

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

  const startStageEditing = (mode: 'font' | 'stage') => {
    if (!IMAGES.portrait) return
    editingViewportRef.current = currentViewport
    setDraftSrc(IMAGES.portrait.src)
    setDraftX(savedViewportLayout.imageOffsetX)
    setDraftY(savedViewportLayout.imageOffsetY)
    setDraftZ(savedViewportLayout.imageScale)
    setDraftLayer(savedViewportLayout.imageLayer)
    setDraftW1X(savedViewportLayout.word1OffsetX)
    setDraftW1Y(savedViewportLayout.word1OffsetY)
    setDraftW1Z(savedViewportLayout.word1Scale)
    setDraftW2X(savedViewportLayout.word2OffsetX)
    setDraftW2Y(savedViewportLayout.word2OffsetY)
    setDraftW2Z(savedViewportLayout.word2Scale)
    setSelectedBox(mode === 'font' ? 'word1' : 'model')
    setModelToast(null)
    setStageMode(mode)
  }

  // Mouse wheel zoom/size on whichever box is currently selected in Stage Move mode
  useEffect(() => {
    if (!isMoveMode) return
    const el = dragOverlayRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = e.deltaY < 0 ? 0.04 : -0.04
      setCurBoxZ(prev => Math.round(Math.min(curZMax, Math.max(curZMin, prev + delta)) * 100) / 100)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [isMoveMode, curZMin, curZMax, setCurBoxZ])

  // Keyboard arrow nudge (X/Y), +/- size, and Esc to exit
  useEffect(() => {
    if (!isEditingStage) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStageMode('off')
        return
      }
      if (!isMoveMode || (e.target as HTMLElement)?.tagName === 'INPUT') return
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
        setCurBoxZ(v => Math.round(Math.min(curZMax, v + 0.05) * 100) / 100)
      } else if (e.key === '-') {
        e.preventDefault()
        setCurBoxZ(v => Math.round(Math.max(curZMin, v - 0.05) * 100) / 100)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isEditingStage, isMoveMode, curZMin, curZMax, setCurBoxX, setCurBoxY, setCurBoxZ])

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
      const targetVp = editingViewportRef.current
      await onSaveHeroModel({
        viewport: targetVp,
        src: draftSrc,
        layout: {
          imageScale: draftZ,
          imageOffsetX: draftX,
          imageOffsetY: draftY,
          imageLayer: draftLayer,
          word1Scale: draftW1Z,
          word1OffsetX: draftW1X,
          word1OffsetY: draftW1Y,
          word2Scale: draftW2Z,
          word2OffsetX: draftW2X,
          word2OffsetY: draftW2Y,
        },
      })
      const vpName = targetVp === 'desktop' ? 'PC' : targetVp === 'tablet' ? 'Tablet' : 'Mobile'
      const savedLabel = stageMode === 'font' ? `${vpName} font size saved!` : `${vpName} stage saved!`
      setStageMode('off')
      setModelToast(savedLabel)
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
  const depthActive = finePointer && !reduceMotion && !isEditingStage && onScreen
  const spotActive = depthActive && composition && spotReady && spotVisible
  const started = opened || prefersReduced
  const cursorActive = finePointer && composition && !prefersReduced && !isEditingStage

  const spotStyle = useMemo(
    () =>
      ({
        '--ea-spot-x': spotXVar,
        '--ea-spot-y': spotYVar,
        '--ea-spot-r': spotRadiusVar,
      }) as MotionStyle,
    [spotXVar, spotYVar, spotRadiusVar]
  )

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
    let observer: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting
        update()
      })
      observer.observe(section)
    }
    const clearCanvasRect = () => {
      canvasRectRef.current = null
    }
    const onPageShow = () => {
      clearCanvasRect()
      update()
    }
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('scroll', clearCanvasRect, { passive: true })
    window.addEventListener('resize', clearCanvasRect, { passive: true })
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('scroll', clearCanvasRect)
      window.removeEventListener('resize', clearCanvasRect)
    }
  }, [])

  const handleSplashOpen = useCallback(() => setOpened(true), [])

  useEffect(() => {
    if (prefersReduced || opened) {
      hasSplashPlayed = true
      clearBootingClass()
    }
  }, [prefersReduced, opened])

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

  const [todayKey, setTodayKey] = useState(() => getBangkokTodayKey())

  useEffect(() => {
    if (composition) return
    let timer = 0
    const syncAndSchedule = () => {
      const next = getBangkokTodayKey()
      setTodayKey(prev => (prev === next ? prev : next))
      // Asia/Bangkok is fixed UTC+7 (no DST); wake once at 00:00:01 BKK.
      const bkkOffsetMs = 7 * 60 * 60 * 1000
      const msIntoDay = (Date.now() + bkkOffsetMs) % 86_400_000
      timer = window.setTimeout(syncAndSchedule, 86_400_000 - msIntoDay + 1000)
    }
    const onVisibility = () => {
      if (!document.hidden) {
        window.clearTimeout(timer)
        syncAndSchedule()
      }
    }
    syncAndSchedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [composition])

  const cardRolePrimary = (INTRO.roles[1] ?? 'VOCALIST').trim()
  const chekiLabel = NAV_STATUS.detail.replace(/\s+ARCHIVE$/i, '').trim() || 'STARLIGHT'
  const chekiDate = todayKey.replace(/-/g, '.')

  const firstWordDelay = composition ? delays.first : 0.02
  const lastWordDelay = composition ? delays.last : 0.1

  return (
    <>
      {!prefersReduced && shouldPlaySplash && <InkSplash onOpen={handleSplashOpen} />}
      <section
        ref={sectionRef}
        id="top"
        data-offscreen={onScreen ? undefined : 'true'}
        aria-label={`${NAME.first} ${NAME.last}`}
        className={cn('ea-hero bg-ea-page text-ea-ink font-ea-sans relative', cursorActive && 'ea-has-cursor')}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
      >
        {composition && <PurpleInkFilters />}
        {cursorActive && <InkCursor />}

      <InstantRevealContext.Provider value={!shouldPlaySplash}>
      <IntroContext.Provider value={started}>
        <div className="ea-wrap ea-stage">
          <div ref={canvasRef} className="ea-canvas">
            <m.div className="ea-figure" data-layer={activeLayer} style={spotActive ? spotStyle : undefined}>
              {/* Mobile/tablet signed Polaroid black-frame cheki & studio viewfinder (not mounted on desktop) */}
              {!composition && (
                <div aria-hidden className="ea-cheki-bg">
                  {/* Live2D-inspired breathing twilight aurora & gentle photocard light sweep (GPU transform/opacity only) */}
                  <span className="ea-cheki-aura" />
                  <span className="ea-cheki-sheen" />
                  <span className="ea-cheki-stars">
                    <svg viewBox="0 0 14 14" className="ea-cheki-mote ea-cheki-mote-1" fill="none">
                      <path d="M7 0.5 L8.4 5.6 L13.5 7 L8.4 8.4 L7 13.5 L5.6 8.4 L0.5 7 L5.6 5.6 Z" fill="#ffffff" />
                    </svg>
                    <svg viewBox="0 0 14 14" className="ea-cheki-mote ea-cheki-mote-2" fill="none">
                      <path d="M7 0.5 L8.4 5.6 L13.5 7 L8.4 8.4 L7 13.5 L5.6 8.4 L0.5 7 L5.6 5.6 Z" fill="#f7e9ff" />
                    </svg>
                    <svg viewBox="0 0 14 14" className="ea-cheki-mote ea-cheki-mote-3" fill="none">
                      <path d="M7 0.5 L8.4 5.6 L13.5 7 L8.4 8.4 L7 13.5 L5.6 8.4 L0.5 7 L5.6 5.6 Z" fill="#ffffff" />
                    </svg>
                    <svg viewBox="0 0 14 14" className="ea-cheki-mote ea-cheki-mote-4" fill="none">
                      <path d="M7 0.5 L8.4 5.6 L13.5 7 L8.4 8.4 L7 13.5 L5.6 8.4 L0.5 7 L5.6 5.6 Z" fill="#fce8f4" />
                    </svg>
                    <span className="ea-cheki-mote ea-cheki-orb ea-cheki-orb-1" />
                    <span className="ea-cheki-mote ea-cheki-orb ea-cheki-orb-2" />
                  </span>
                  <svg viewBox="0 0 240 240" className="ea-cheki-focus" fill="none">
                    <path d="M38 56 A104 104 0 0 0 38 184" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1.15" />
                    <path d="M202 56 A104 104 0 0 1 202 184" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1.15" />
                    <line x1="10" y1="120" x2="20" y2="120" stroke="#ffffff" strokeOpacity="0.36" strokeWidth="1.15" />
                    <line x1="220" y1="120" x2="230" y2="120" stroke="#ffffff" strokeOpacity="0.36" strokeWidth="1.15" />
                  </svg>
                  <div className="ea-cheki-vf">
                    <span className="ea-cheki-corner ea-cheki-corner-tl" />
                    <span className="ea-cheki-corner ea-cheki-corner-tr" />
                    <span className="ea-cheki-corner ea-cheki-corner-bl" />
                    <span className="ea-cheki-corner ea-cheki-corner-br" />
                    <span className="ea-cheki-tick ea-cheki-tick-l" />
                    <span className="ea-cheki-tick ea-cheki-tick-r" />
                    <div className="ea-cheki-vf-top">
                      <span>AF-S · 50MM F1.4</span>
                      <span className="ea-cheki-iso">ISO 400</span>
                    </div>
                  </div>
                </div>
              )}
              <div
                className={cn('ea-layer ea-layer-name', spotActive && 'ea-layer-base')}
                style={activeLayer === 'back' ? { zIndex: 3 } : undefined}
              >
                <h1
                  className="ea-name uppercase"
                  style={
                    {
                      ...(activeLayer === 'back' ? { zIndex: 3 } : null),
                      '--ea-w1-scale': activeW1Z,
                      '--ea-w2-scale': activeW2Z,
                    } as CSSProperties
                  }
                >
                  <span className="sr-only">{`${NAME.first} ${NAME.last}`}</span>
                  <m.span
                    className="ea-name-first text-ea-accent"
                    style={{ x: isEditingStage ? 0 : firstX, y: isEditingStage ? 0 : firstY }}
                  >
                    <span
                      ref={word1BoxRef}
                      className={cn(
                        'relative inline-block',
                        isMoveMode &&
                          (selectedBox === 'word1'
                            ? 'rounded-xl bg-[#a288c7]/[0.08] ring-2 ring-[#a288c7]'
                            : 'rounded-xl ring-1 ring-dashed ring-[#6f5894]/45'),
                        stageMode === 'font' && 'rounded-xl ring-1 ring-dashed ring-[#a288c7]/65'
                      )}
                      style={{
                        transform: `translate3d(${activeW1X}px, ${activeW1Y}px, 0)`,
                      }}
                    >
                      {isEditingStage && (
                        <span className="pointer-events-none absolute -top-5 left-1 rounded-md bg-[#6f5894] px-1.5 py-0.5 font-sans text-[9.5px] leading-none font-bold tracking-[0.06em] whitespace-nowrap text-white not-italic tabular-nums">
                          {NAME.first} · {Math.round(activeW1Z * 100)}%
                        </span>
                      )}
                      <MaskedWord text={NAME.first} delay={firstWordDelay} from="below" />
                    </span>
                  </m.span>
                  <m.span
                    className="ea-name-last text-ea-ink"
                    style={{ x: isEditingStage ? 0 : lastX, y: isEditingStage ? 0 : lastY }}
                  >
                    <span
                      ref={word2BoxRef}
                      className={cn(
                        'relative inline-block',
                        isMoveMode &&
                          (selectedBox === 'word2'
                            ? 'rounded-xl bg-[#a288c7]/[0.08] ring-2 ring-[#a288c7]'
                            : 'rounded-xl ring-1 ring-dashed ring-[#6f5894]/45'),
                        stageMode === 'font' && 'rounded-xl ring-1 ring-dashed ring-[#a288c7]/65'
                      )}
                      style={{
                        transform: `translate3d(${activeW2X}px, ${activeW2Y}px, 0)`,
                      }}
                    >
                      {isEditingStage && (
                        <span className="pointer-events-none absolute -top-5 right-1 rounded-md bg-[#1d1d1f] px-1.5 py-0.5 font-sans text-[9.5px] leading-none font-bold tracking-[0.06em] whitespace-nowrap text-white not-italic tabular-nums">
                          {NAME.last} · {Math.round(activeW2Z * 100)}%
                        </span>
                      )}
                      <MaskedWord text={NAME.last} delay={lastWordDelay} from="above" reverse expressive />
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
                  <div
                    className="ea-name uppercase"
                    style={
                      {
                        '--ea-w1-scale': activeW1Z,
                        '--ea-w2-scale': activeW2Z,
                      } as CSSProperties
                    }
                  >
                    <m.span className="ea-name-first ea-ink-first" style={{ x: firstX, y: firstY }}>
                      <span
                        className="ea-ink-word inline-block"
                        style={{
                          transform: `translate3d(${activeW1X}px, ${activeW1Y}px, 0)`,
                        }}
                      >
                        <MaskedWord text={NAME.first} delay={0} from="below" staticRender />
                      </span>
                    </m.span>
                    <m.span className="ea-name-last ea-ink-last" style={{ x: lastX, y: lastY }}>
                      <span
                        className="ea-ink-word inline-block"
                        style={{
                          transform: `translate3d(${activeW2X}px, ${activeW2Y}px, 0)`,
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
                      transform: `translate3d(${activeX}px, ${activeY}px, 0) scale(${activeZ})`,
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
                        isMoveMode &&
                          (selectedBox === 'model'
                            ? 'rounded-xl ring-2 ring-[#a288c7]'
                            : 'rounded-xl ring-1 ring-dashed ring-[#6f5894]/45')
                      )}
                      style={{ x: isEditingStage ? 0 : portraitX }}
                      initial={
                        !shouldPlaySplash
                          ? false
                          : composition
                            ? { clipPath: 'inset(100% 0% 0% 0%)', scale: 1.06 }
                            : { opacity: 0, y: 18, scale: 1.03 }
                      }
                      animate={
                        started
                          ? composition
                            ? { opacity: 1, y: 0, clipPath: 'inset(0% 0% 0% 0%)', scale: 1 }
                            : { opacity: 1, y: 0, scale: 1 }
                          : undefined
                      }
                      transition={
                        !shouldPlaySplash
                          ? { duration: 0 }
                          : reveal(reduceMotion, composition ? delays.portrait : 0.08, composition ? 1.3 : 0.72)
                      }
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
                    className="ea-portrait-wrap pointer-events-none absolute inset-0"
                    style={{
                      transform: `translate3d(${activeX}px, ${activeY}px, 0) scale(${activeZ})`,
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
                      style={{ x: isEditingStage ? 0 : portraitX }}
                    />
                  </div>
                </div>
              )}

              {/* Soft lower photo fade, recessed Polaroid frame mat, and signed bottom chin (mobile/tablet only) */}
              {!composition && (
                <>
                  <div aria-hidden className="ea-cheki-scrim">
                    <div className="ea-cheki-date">
                      <span className="ea-cheki-date-line">
                        <span>{chekiDate}</span>
                        <span className="ea-cheki-date-role">{` · ${cardRolePrimary}`}</span>
                      </span>
                      <span className="ea-cheki-date-rule" />
                    </div>
                  </div>
                  <div aria-hidden className="ea-cheki-mask">
                    <div className="ea-cheki-frame" />
                  </div>
                  <div aria-hidden className="ea-cheki-chin">
                    <div className="ea-cheki-imprint">
                      <span className="ea-cheki-imprint-name">
                        <span>TAeOH</span>
                        <span className="ea-cheki-imprint-jp">テオ</span>
                      </span>
                      <span className="ea-cheki-imprint-meta">
                        {`FRAME 05 · ${chekiLabel}`}
                        <span className="ea-cheki-imprint-wide"> ARCHIVE</span>
                      </span>
                    </div>
                    <TaeohSignature
                      active={started}
                      reduceMotion={Boolean(reduceMotion)}
                      duration={1.35}
                      delay={0.42}
                      loopDelay={7}
                      paused={!onScreen}
                      strokeWidth={3.8}
                      className="ea-cheki-sig"
                    />
                  </div>
                </>
              )}

              {/* Seamless On-Stage Admin Triggers: Dedicated Hero Stage Page + Quick Font Size + Drag */}
              {isAdminLoggedIn && IMAGES.portrait && onSaveHeroModel && !isEditingStage && (
                <div className="ea-admin-stage-btn pointer-events-auto absolute z-30 flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center overflow-hidden rounded-full border border-[#1d1d1f]/20 bg-white/95 p-1 shadow-[3px_3px_0px_#1d1d1f]">
                    {onEditSection && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditSection('hero')}
                          className="group inline-flex h-7.5 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[10.5px] font-bold tracking-[0.04em] text-[#1d1d1f] uppercase not-italic transition hover:bg-[#1d1d1f] hover:text-white sm:h-8 sm:gap-1.5 sm:px-3"
                        >
                          <PencilIcon className="h-3.5 w-3.5 text-[#6f5894] transition-colors group-hover:text-white" />
                          <span className="sm:hidden">Edit</span>
                          <span className="hidden sm:inline">Edit Stage</span>
                        </button>
                        <span aria-hidden className="h-4 w-px bg-[#1d1d1f]/15" />
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => startStageEditing('font')}
                      className="group inline-flex h-7.5 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[10.5px] font-bold tracking-[0.04em] text-[#1d1d1f] uppercase not-italic transition hover:bg-[#a288c7] hover:text-white sm:h-8 sm:gap-1.5 sm:px-3"
                    >
                      <TypeIcon className="h-3.5 w-3.5 text-[#6f5894] transition-colors group-hover:text-white" />
                      <span className="sm:hidden">Size</span>
                      <span className="hidden sm:inline">Font Size</span>
                    </button>
                    <span aria-hidden className="h-4 w-px bg-[#1d1d1f]/15" />
                    <button
                      type="button"
                      onClick={() => startStageEditing('stage')}
                      className="inline-flex h-7.5 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[10.5px] font-bold tracking-[0.04em] text-[#6f5894] uppercase not-italic transition hover:bg-[#1d1d1f] hover:text-white sm:h-8 sm:gap-1.5 sm:px-3"
                    >
                      <MoveIcon className="h-3.5 w-3.5" />
                      <span>Move</span>
                    </button>
                  </div>
                  {modelToast && (
                    <span className="rounded-full bg-[#1d1d1f]/90 px-3 py-1 text-[11px] font-semibold text-white not-italic shadow-md">
                      {modelToast}
                    </span>
                  )}
                </div>
              )}

              {isMoveMode && (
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

                  {/* Full-stage interactive click-to-select, drag & wheel-size surface */}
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
                      const dx = Math.round(e.clientX - dragStartRef.current.px)
                      const dy = Math.round(e.clientY - dragStartRef.current.py)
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
                    <span className="pointer-events-none absolute top-3 left-1/2 max-w-[calc(100%-16px)] -translate-x-1/2 truncate rounded-full bg-[#1d1d1f]/95 px-3.5 py-1 text-[11px] font-semibold text-white not-italic shadow-md">
                      {viewportMeta.label} only · Drag {selectedBox === 'model' ? 'Model' : selectedBox === 'word1' ? NAME.first : NAME.last}
                    </span>
                  </div>
                </>
              )}
            </m.div>

            <div className="ea-intro-col">
              <VtuberIntro compact={!composition} />
            </div>
            <OnScreenContext.Provider value={onScreen}>
              {letter.messages.length > 0 && <StarlightLetter />}
              {DISCS.length > 0 && <FeaturedDiscShowcase />}
            </OnScreenContext.Provider>
          </div>
        </div>
      </IntroContext.Provider>
      </InstantRevealContext.Provider>
      </section>

      {/* Viewport-fixed floating inspector dock so mobile Polaroid overflow never clips controls */}
      <AnimatePresence>
        {stageMode === 'font' && (
          <m.div
            key="ea-font-dock"
            role="dialog"
            aria-label="Hero Font Size Controls"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="fixed right-3 bottom-[max(14px,env(safe-area-inset-bottom))] left-3 z-[70] mx-auto w-auto max-w-[540px] rounded-2xl border-2 border-[#1d1d1f] bg-white p-3.5 text-[#1d1d1f] shadow-[5px_5px_0px_#a288c7,0_24px_48px_-14px_rgba(29,29,31,0.36)] sm:bottom-5 sm:p-4"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-xl bg-[#f2eef8] text-[#6f5894]">
                  <viewportMeta.Icon className="h-4 w-4" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-[12.5px] leading-tight font-bold text-[#1d1d1f]">Hero Font Size</p>
                    <span className="rounded-full bg-[#f2eef8] px-2 py-0.5 text-[10px] leading-none font-bold text-[#6f5894]">
                      {viewportMeta.label}
                    </span>
                  </div>
                  <p className="text-[10.5px] leading-tight text-[#6e6e73]">{viewportMeta.detail}</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStageMode('stage')}
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#d2d2d7] bg-[#f5f5f7] px-3 text-[11.5px] font-semibold text-[#1d1d1f] transition hover:border-[#a288c7] hover:bg-[#f2eef8] hover:text-[#6f5894]"
                >
                  <MoveIcon className="h-3.5 w-3.5 text-[#6f5894]" />
                  <span>Move</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftW1Z(1)
                    setDraftW2Z(1)
                  }}
                  disabled={Math.abs(draftW1Z - 1) < 0.005 && Math.abs(draftW2Z - 1) < 0.005}
                  title="Reset both font sizes to 100%"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-[#d2d2d7] bg-white text-[#6e6e73] transition hover:text-[#1d1d1f] disabled:cursor-default disabled:opacity-40"
                >
                  <RotateCcwIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setStageMode('off')}
                  title="Cancel"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-xl border border-[#d2d2d7] bg-white text-[#6e6e73] transition hover:text-[#1d1d1f]"
                >
                  <XIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={modelSaving}
                  onClick={() => void handleSaveStageModel()}
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl bg-[#a288c7] px-4 text-[12px] font-bold text-white shadow-sm transition hover:bg-[#8d72b5] disabled:opacity-50"
                >
                  <CheckIcon className="h-4 w-4" />
                  <span>{modelSaving ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {(
                [
                  { id: 'word1', label: NAME.first, value: draftW1Z, set: setDraftW1Z },
                  { id: 'word2', label: NAME.last, value: draftW2Z, set: setDraftW2Z },
                ] as const
              ).map(row => {
                const pct = Math.round(row.value * 100)
                const isDefault = pct === 100
                return (
                  <div
                    key={row.id}
                    className="rounded-xl border border-[#1d1d1f]/10 bg-[#f7f6fa] px-3 py-2.5"
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[11.5px] font-bold tracking-[0.04em] text-[#1d1d1f] uppercase">
                        {row.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => row.set(1)}
                        disabled={isDefault}
                        title={isDefault ? 'Default size (100%)' : 'Click to reset to 100%'}
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums transition',
                          isDefault
                            ? 'bg-white text-[#6e6e73]'
                            : 'cursor-pointer bg-[#a288c7] text-white hover:bg-[#8d72b5]'
                        )}
                      >
                        {pct}%
                      </button>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        aria-label={`Decrease ${row.label} font size`}
                        onClick={() =>
                          row.set(v => Math.round(Math.max(0.5, v - 0.05) * 100) / 100)
                        }
                        className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] transition hover:border-[#a288c7] hover:bg-[#f2eef8] active:scale-95"
                      >
                        <MinusIcon className="h-4 w-4" />
                      </button>
                      <input
                        type="range"
                        min={0.5}
                        max={1.8}
                        step={0.02}
                        value={row.value}
                        onChange={e => row.set(parseFloat(e.target.value))}
                        aria-label={`${row.label} font size`}
                        className="apple-slider min-w-0 flex-1"
                      />
                      <button
                        type="button"
                        aria-label={`Increase ${row.label} font size`}
                        onClick={() =>
                          row.set(v => Math.round(Math.min(1.8, v + 0.05) * 100) / 100)
                        }
                        className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl border border-[#d2d2d7] bg-white text-[#1d1d1f] transition hover:border-[#a288c7] hover:bg-[#f2eef8] active:scale-95"
                      >
                        <PlusIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </m.div>
        )}

        {isMoveMode && (
          <m.div
            key="ea-stage-dock"
            role="dialog"
            aria-label="Hero Stage Layout Controls"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="fixed right-3 bottom-[max(14px,env(safe-area-inset-bottom))] left-3 z-[70] mx-auto w-auto max-w-[780px] rounded-2xl border-2 border-[#1d1d1f] bg-white p-2.5 text-[#1d1d1f] shadow-[5px_5px_0px_#a288c7,0_24px_48px_-14px_rgba(29,29,31,0.36)] sm:bottom-5 sm:p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex h-7 items-center gap-1 rounded-xl bg-[#f2eef8] px-2 text-[10.5px] font-bold text-[#6f5894]">
                  <viewportMeta.Icon className="h-3.5 w-3.5" />
                  <span>{viewportMeta.label}</span>
                </span>
                {/* 3 Clean Selectable Targets: Model | TAeOH | VTUBER */}
                <div className="inline-flex rounded-xl border border-[#1d1d1f]/12 bg-[#f5f5f7] p-0.5">
                  {(
                    [
                      { id: 'model', label: 'Model' },
                      { id: 'word1', label: NAME.first },
                      { id: 'word2', label: NAME.last },
                    ] as const
                  ).map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedBox(item.id)}
                      className={cn(
                        'h-7 cursor-pointer rounded-lg px-2.5 text-[11px] font-bold not-italic transition',
                        selectedBox === item.id
                          ? 'bg-[#1d1d1f] text-white shadow-xs'
                          : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live X & Y numeric inputs + Size slider for selected target */}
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

                <div className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d2d2d7] bg-[#f5f5f7] px-2.5 text-[11px] font-bold not-italic">
                  <span className="text-[#6f5894]">{selectedBox === 'model' ? 'Zoom' : 'Size'}</span>
                  <button
                    type="button"
                    aria-label="Decrease size"
                    onClick={() =>
                      setCurBoxZ(v => Math.round(Math.max(curZMin, v - 0.05) * 100) / 100)
                    }
                    className="grid h-6.5 w-6.5 cursor-pointer place-items-center rounded-lg bg-white text-[#1d1d1f] hover:bg-[#f2eef8] active:scale-95"
                  >
                    <MinusIcon className="h-3.5 w-3.5" />
                  </button>
                  <input
                    type="range"
                    min={curZMin}
                    max={curZMax}
                    step={0.02}
                    value={curBoxZ}
                    onChange={e => setCurBoxZ(parseFloat(e.target.value))}
                    aria-label="Size scale"
                    className="apple-slider w-20 sm:w-24"
                  />
                  <button
                    type="button"
                    aria-label="Increase size"
                    onClick={() =>
                      setCurBoxZ(v => Math.round(Math.min(curZMax, v + 0.05) * 100) / 100)
                    }
                    className="grid h-6.5 w-6.5 cursor-pointer place-items-center rounded-lg bg-white text-[#1d1d1f] hover:bg-[#f2eef8] active:scale-95"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurBoxZ(1)}
                    title="Click to reset size to 100%"
                    className="w-10 cursor-pointer text-right text-[11px] text-[#6e6e73] tabular-nums hover:text-[#6f5894]"
                  >
                    {Math.round(curBoxZ * 100)}%
                  </button>
                </div>

                {selectedBox === 'model' && (
                  <button
                    type="button"
                    onClick={() => setDraftLayer(l => (l === 'front' ? 'back' : 'front'))}
                    title="Toggle Z-depth layer (In Front of Text vs Behind Text)"
                    className={cn(
                      'inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border px-2 text-[11px] font-bold not-italic transition',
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

              {/* Font Quick Switch / Upload PNG / Reset / Cancel / Save Actions */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStageMode('font')}
                  title="Switch to Font Size view"
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[#d2d2d7] bg-[#f5f5f7] px-2 text-[11px] font-semibold text-[#1d1d1f] not-italic transition hover:border-[#a288c7] hover:bg-[#f2eef8] hover:text-[#6f5894]"
                >
                  <TypeIcon className="h-3.5 w-3.5 text-[#6f5894]" />
                  <span className="hidden sm:inline">Fonts</span>
                </button>

                {selectedBox === 'model' && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Upload transparent PNG / WebP"
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl border border-[#d2d2d7] bg-white px-2.5 text-[11px] font-semibold text-[#1d1d1f] not-italic transition hover:border-[#a288c7] hover:text-[#6f5894]"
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
                  title={`Reset ${selectedBox === 'model' ? 'Model' : selectedBox === 'word1' ? NAME.first : NAME.last}`}
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-[#d2d2d7] bg-white text-[#6e6e73] transition hover:text-[#1d1d1f]"
                >
                  <RotateCcwIcon className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setStageMode('off')}
                  title="Cancel"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-xl border border-[#d2d2d7] bg-white text-[#6e6e73] transition hover:text-[#1d1d1f]"
                >
                  <XIcon className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={modelSaving}
                  onClick={() => void handleSaveStageModel()}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-xl bg-[#a288c7] px-3.5 text-[11.5px] font-bold text-white not-italic shadow-sm transition hover:bg-[#8d72b5] disabled:opacity-50"
                >
                  <CheckIcon className="h-3.5 w-3.5" />
                  <span>{modelSaving ? 'Saving...' : 'Save'}</span>
                </button>
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  )
})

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
  --font-ea-serif: 'Playfair Display', 'Kanit', Georgia, serif;
  --font-ea-body: 'Kanit', ui-sans-serif, system-ui, sans-serif;
  --font-ea-sans: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Kanit', 'Helvetica Neue', sans-serif;
  --font-ea-mono: 'IBM Plex Mono', 'Kanit', ui-monospace, monospace;
}

.bg-ea-page { background-color: var(--color-ea-page); }
.bg-ea-ink { background-color: var(--color-ea-ink); }
.bg-ea-accent { background-color: var(--color-ea-accent); }
.text-ea-page { color: var(--color-ea-page); }
.text-ea-page\\/70 { color: rgba(245, 245, 247, 0.7); color: color-mix(in oklab, var(--color-ea-page) 70%, transparent); }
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
  min-height: calc(100vh - var(--ea-nav-h));
  min-height: calc(100svh - var(--ea-nav-h));
  overflow: hidden;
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
  grid-template-areas: 'figure' 'intro' 'book' 'pad';
  row-gap: 24px;
}
.ea-figure {
  grid-area: figure;
  position: relative;
  isolation: isolate;
  container-type: inline-size;
  aspect-ratio: 100 / 136;
  margin-right: 5px;
  margin-bottom: 5px;
  overflow: hidden;
  overflow: clip;
  border-radius: 20px;
  border: 2px solid #16151a;
  background: #16151a;
  transform: translateZ(0);
  box-shadow: 5px 5px 0px #a288c7, 0 20px 38px -18px rgba(22, 21, 26, 0.34);
}
.ea-layer { display: contents; }
.ea-portrait-wrap { z-index: 3; }
.ea-figure[data-layer='back'] .ea-portrait-wrap { z-index: 2; }
.ea-figure[data-layer='back'] .ea-name-first { z-index: 4; }
.ea-admin-stage-btn { bottom: 41.5cqw; left: 5cqw; }

.ea-cheki-bg {
  position: absolute;
  inset: 3.1cqw 3.1cqw 18.5cqw 3.1cqw;
  z-index: 1;
  overflow: hidden;
  overflow: clip;
  contain: layout paint style;
  transform: translateZ(0);
  border-radius: 10px;
  background:
    url('/images/film-grain.png') 0 0 / 96px 96px repeat,
    linear-gradient(124deg, transparent 14%, rgba(255, 255, 255, 0.1) 27%, transparent 40%),
    radial-gradient(ellipse 68% 48% at 48% 36%, rgba(248, 244, 255, 0.48) 0%, transparent 72%),
    radial-gradient(ellipse 52% 32% at 6% 4%, rgba(248, 224, 186, 0.24) 0%, transparent 72%),
    radial-gradient(ellipse 52% 44% at 92% 84%, rgba(138, 162, 232, 0.22) 0%, transparent 70%),
    radial-gradient(ellipse 108% 108% at 50% 48%, transparent 48%, rgba(22, 16, 36, 0.38) 100%),
    linear-gradient(184deg, #ccbbea 0%, #b49edb 36%, #9479c4 72%, #7055a0 100%);
  pointer-events: none;
}
.ea-cheki-aura {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.ea-cheki-aura::before,
.ea-cheki-aura::after {
  content: '';
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
  will-change: transform, opacity;
}
.ea-cheki-aura::before {
  top: -18%;
  left: -14%;
  width: 82%;
  height: 62%;
  background: radial-gradient(ellipse at center, rgba(255, 248, 255, 0.42) 0%, rgba(246, 214, 240, 0.18) 44%, transparent 72%);
  animation: ea-cheki-aura-a 13s ease-in-out infinite alternate;
}
.ea-cheki-aura::after {
  right: -18%;
  bottom: -14%;
  width: 86%;
  height: 68%;
  background: radial-gradient(ellipse at center, rgba(164, 190, 255, 0.34) 0%, rgba(203, 179, 242, 0.18) 46%, transparent 74%);
  animation: ea-cheki-aura-b 16s ease-in-out infinite alternate;
}
.ea-cheki-sheen {
  position: absolute;
  inset: -10% -35%;
  background: linear-gradient(
    112deg,
    transparent 38%,
    rgba(255, 255, 255, 0.15) 49%,
    rgba(232, 218, 255, 0.12) 53%,
    transparent 64%
  );
  transform: translate3d(-65%, 0, 0);
  will-change: transform, opacity;
  animation: ea-cheki-sheen-sweep 11.5s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}
.ea-cheki-stars {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.ea-cheki-mote {
  position: absolute;
  display: block;
  will-change: transform, opacity;
}
.ea-cheki-mote-1 {
  top: 23%; left: 11%; width: 11px; height: 11px;
  animation: ea-cheki-twinkle 7.6s ease-in-out infinite;
}
.ea-cheki-mote-2 {
  top: 19%; right: 10%; width: 9px; height: 9px;
  animation: ea-cheki-twinkle 9.2s ease-in-out -3.1s infinite;
}
.ea-cheki-mote-3 {
  top: 52%; left: 8%; width: 8px; height: 8px;
  animation: ea-cheki-twinkle 10.4s ease-in-out -5.4s infinite;
}
.ea-cheki-mote-4 {
  top: 47%; right: 9%; width: 10px; height: 10px;
  animation: ea-cheki-twinkle 8.4s ease-in-out -1.8s infinite;
}
.ea-cheki-orb {
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.72) 0%, rgba(226, 212, 255, 0.25) 48%, transparent 72%);
}
.ea-cheki-orb-1 {
  top: 66%; left: 14%; width: 22px; height: 22px;
  animation: ea-cheki-drift 12s ease-in-out -2.4s infinite;
}
.ea-cheki-orb-2 {
  top: 34%; right: 15%; width: 18px; height: 18px;
  animation: ea-cheki-drift 14s ease-in-out -7.2s infinite;
}
.ea-cheki-focus {
  position: absolute;
  top: 46%;
  left: 50%;
  width: 68%;
  aspect-ratio: 1;
  transform: translate3d(-50%, -50%, 0);
  will-change: transform;
  animation: ea-cheki-ring-breathe 16s ease-in-out infinite alternate;
}
@keyframes ea-cheki-aura-a {
  0% { transform: translate3d(-4%, -2%, 0) scale(0.96); opacity: 0.72; }
  100% { transform: translate3d(12%, 8%, 0) scale(1.08); opacity: 1; }
}
@keyframes ea-cheki-aura-b {
  0% { transform: translate3d(4%, 3%, 0) scale(1.04); opacity: 0.75; }
  100% { transform: translate3d(-12%, -8%, 0) scale(0.94); opacity: 1; }
}
@keyframes ea-cheki-sheen-sweep {
  0%, 16% { transform: translate3d(-65%, 0, 0); opacity: 0; }
  26% { opacity: 0.9; }
  46% { transform: translate3d(65%, 0, 0); opacity: 0; }
  100% { transform: translate3d(65%, 0, 0); opacity: 0; }
}
@keyframes ea-cheki-twinkle {
  0% { transform: translate3d(0, 8px, 0) scale(0.55) rotate(-18deg); opacity: 0.18; }
  45% { transform: translate3d(3px, -6px, 0) scale(1.08) rotate(12deg); opacity: 0.92; }
  100% { transform: translate3d(-2px, -16px, 0) scale(0.5) rotate(36deg); opacity: 0.15; }
}
@keyframes ea-cheki-drift {
  0% { transform: translate3d(0, 10px, 0) scale(0.82); opacity: 0.22; }
  50% { transform: translate3d(6px, -8px, 0) scale(1.12); opacity: 0.62; }
  100% { transform: translate3d(-4px, -22px, 0) scale(0.8); opacity: 0.18; }
}
@keyframes ea-cheki-ring-breathe {
  0% { transform: translate3d(-50%, -50%, 0) rotate(-5deg) scale(0.985); }
  100% { transform: translate3d(-50%, -50%, 0) rotate(5deg) scale(1.018); }
}
@media (max-width: 767px), (hover: none) and (pointer: coarse) {
  .ea-cheki-aura::before,
  .ea-cheki-aura::after,
  .ea-cheki-sheen,
  .ea-cheki-mote,
  .ea-cheki-orb,
  .ea-cheki-focus {
    animation: none !important;
    will-change: auto !important;
  }
}
.ea-cheki-vf {
  position: absolute;
  inset: 2.8cqw;
}
.ea-cheki-corner {
  position: absolute;
  width: 3.6cqw;
  height: 3.6cqw;
  min-width: 10px;
  min-height: 10px;
  border-color: rgba(255, 255, 255, 0.58);
  border-style: solid;
  border-width: 0;
}
.ea-cheki-corner-tl { top: 0; left: 0; border-top-width: 1.25px; border-left-width: 1.25px; }
.ea-cheki-corner-tr { top: 0; right: 0; border-top-width: 1.25px; border-right-width: 1.25px; }
.ea-cheki-corner-bl { bottom: 0; left: 0; border-bottom-width: 1.25px; border-left-width: 1.25px; }
.ea-cheki-corner-br { bottom: 0; right: 0; border-bottom-width: 1.25px; border-right-width: 1.25px; }
.ea-cheki-tick {
  position: absolute;
  top: 50%;
  width: 1.8cqw;
  min-width: 5px;
  height: 1px;
  background: rgba(255, 255, 255, 0.3);
  transform: translateY(-50%);
}
.ea-cheki-tick-l { left: 0; }
.ea-cheki-tick-r { right: 0; }
.ea-cheki-vf-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.8cqw 2.6cqw 0;
  color: rgba(255, 255, 255, 0.84);
  font-family: var(--font-ea-mono);
  font-size: clamp(7px, 2cqw, 9px);
  font-weight: 500;
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ea-cheki-iso { color: rgba(240, 216, 154, 0.94); }
.ea-cheki-scrim {
  position: absolute;
  inset: auto 3.1cqw 18.5cqw 3.1cqw;
  height: 31cqw;
  z-index: 5;
  display: flex;
  align-items: flex-end;
  padding: 0 5.6cqw 4.8cqw;
  background: linear-gradient(
    to bottom,
    rgba(22, 21, 26, 0) 0%,
    rgba(22, 21, 26, 0.08) 28%,
    rgba(22, 21, 26, 0.38) 58%,
    rgba(22, 21, 26, 0.78) 86%,
    rgba(22, 21, 26, 0.94) 100%
  );
  pointer-events: none;
}
.ea-cheki-date {
  display: flex;
  align-items: center;
  color: rgba(240, 216, 154, 0.9);
  font-family: var(--font-ea-mono);
  font-size: clamp(7.5px, 2.1cqw, 9.5px);
  font-weight: 500;
  letter-spacing: 0.08em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  text-shadow: 0 1px 4px rgba(10, 8, 16, 0.78);
}
.ea-cheki-date-role, .ea-cheki-date-rule { display: none; text-transform: uppercase; }
.ea-cheki-mask {
  position: absolute;
  inset: 0;
  z-index: 7;
  border-radius: 18px;
  border-style: solid;
  border-color: #16151a;
  border-width: 3.1cqw 3.1cqw 18.5cqw 3.1cqw;
  overflow: hidden;
  -webkit-clip-path: inset(0 round 18px);
  clip-path: inset(0 round 18px);
  pointer-events: none;
}
.ea-cheki-frame {
  position: absolute;
  inset: 0;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.36), 0 0 0 14px #16151a;
  pointer-events: none;
}
.ea-cheki-chin {
  position: absolute;
  inset: auto 0 0 0;
  height: 18.5cqw;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3cqw;
  padding-inline: 3.4cqw;
  pointer-events: none;
}
.ea-cheki-sig {
  display: block;
  width: 32cqw;
  height: auto;
  color: #f5f2fa;
  flex-shrink: 0;
}
.ea-cheki-imprint {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.55cqw;
  min-width: 0;
  border-left: 2px solid #a288c7;
  padding: 0.3cqw 0 0.3cqw 2.4cqw;
  text-align: left;
  line-height: 1.15;
}
.ea-cheki-imprint-name {
  display: inline-flex;
  align-items: baseline;
  gap: 1.2cqw;
  color: #ffffff;
  font-family: 'Kanit', 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif;
  font-size: clamp(11.5px, 3.4cqw, 15px);
  font-weight: 600;
  font-style: normal;
  letter-spacing: 0.04em;
  white-space: nowrap;
}
.ea-cheki-imprint-jp {
  color: #cbb3f2;
  font-size: 0.84em;
  font-weight: 500;
  letter-spacing: 0.06em;
}
.ea-cheki-imprint-meta {
  color: rgba(255, 255, 255, 0.58);
  font-family: var(--font-ea-mono);
  font-size: clamp(7.5px, 2cqw, 9.5px);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  white-space: nowrap;
}
.ea-cheki-imprint-wide { display: none; }

.ea-ink-first, .ea-ink-last { color: var(--color-ea-accent); text-shadow: none !important; }
.ea-ink-last { color: var(--color-ea-ink); }
.ea-ink-word { filter: url(#ea-ink-outline); }
.ea-ink-last .ea-glyph-accent { color: var(--color-ea-accent); text-shadow: none !important; }
.ea-ink-portrait { filter: url(#ea-ink-duotone); }

.ea-name { position: static; margin: 0; line-height: 0.9; --ea-mask-top: -0.14em; --ea-mask-bottom: -0.14em; }
.ea-letter-mask { -webkit-clip-path: inset(var(--ea-mask-top) -0.35em var(--ea-mask-bottom) -0.35em); clip-path: inset(var(--ea-mask-top) -0.35em var(--ea-mask-bottom) -0.35em); }

.ea-name-first {
  position: absolute;
  top: clamp(9cqw, calc(12.2cqw - 10px), 12.6cqw);
  left: 0;
  right: 0;
  z-index: 2;
  text-align: center;
  white-space: nowrap;
  color: #ffffff;
  font-family: var(--font-ea-hero-first);
  font-weight: 900;
  font-style: normal;
  font-size: calc(19.6cqw * var(--ea-w1-scale, 1));
  line-height: 0.92;
  letter-spacing: 0.035em;
  text-shadow: ${extrudeShadow(0.006, 5, '#16151a')};
}
.ea-name-last {
  position: absolute;
  bottom: 22.8cqw;
  right: 7.8cqw;
  z-index: 6;
  display: flex;
  align-items: center;
  white-space: nowrap;
  color: #ffffff;
  font-family: var(--font-ea-hero-last);
  font-weight: 800;
  font-style: italic;
  font-size: calc(14.6cqw * var(--ea-w2-scale, 1));
  line-height: 0.88;
  letter-spacing: 0.03em;
  padding-right: 0.24em;
  text-shadow: ${extrudeShadow(0.0072, 5, '#7b5ea8')};
}
.ea-word-expressive { position: relative; }
.ea-glyph { transform-origin: 50% 60%; }
.ea-glyph-accent {
  font-family: var(--font-ea-hero-first);
  font-weight: 900;
  font-style: normal;
  font-size: 1.02em;
  color: #cbb3f2;
  text-shadow: ${extrudeShadow(0.006, 5, '#3d2a5e')};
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

.ea-portrait {
  position: absolute;
  z-index: 3;
  bottom: 1cqw;
  left: 0;
  right: 0;
  margin-inline: auto;
  height: 112cqw;
  width: auto;
  max-width: none;
  object-fit: contain;
  object-position: bottom center;
}

.ea-intro-col {
  grid-area: intro;
  container-type: inline-size;
  contain: layout style;
  min-width: 0;
  padding: 4px 2px 4px;
}
.ea-intro-edit-btn { font-family: var(--font-ea-body); font-style: normal; }
.ea-intro-head {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 11px;
  margin-bottom: clamp(16px, 4.8cqw, 22px);
}
.ea-intro-rule {
  display: block;
  width: 100%;
  height: 1.5px;
  transform-origin: left center;
  background: linear-gradient(
    90deg,
    #16151a 0%,
    #16151a 11%,
    #a288c7 11%,
    #a288c7 26%,
    rgba(22, 21, 26, 0.14) 26%,
    rgba(22, 21, 26, 0.05) 82%,
    transparent 100%
  );
  pointer-events: none;
}
.ea-intro-roles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  min-width: 0;
  font-style: normal;
  text-transform: uppercase;
}
.ea-intro-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  padding: 5px 11px 5px 12px;
  border-radius: 4px;
  background: linear-gradient(90deg, #cbb3f2 0 3.5px, #16151a 3.5px 100%);
  color: #ffffff;
  box-shadow: 2.5px 2.5px 0 #a288c7;
  transform: skewX(-10deg);
  transition:
    transform 220ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ea-intro-badge-inner {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transform: skewX(10deg);
  font-family: var(--font-ea-body);
  font-size: clamp(10px, 2.9cqw, 11px);
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: 0.14em;
  white-space: nowrap;
}
.ea-intro-badge-star {
  width: 9px;
  height: 9px;
  flex-shrink: 0;
  color: #cbb3f2;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ea-intro-roles-rest {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 9px;
  color: #3f2f5e;
  font-family: var(--font-ea-body);
  font-size: clamp(10.5px, 3cqw, 11.5px);
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.13em;
}
.ea-intro-role-sep {
  display: inline-block;
  width: 4px;
  height: 4px;
  background: #a288c7;
  transform: rotate(45deg);
  flex-shrink: 0;
}
@media (hover: hover) {
  .ea-intro-head:hover .ea-intro-badge {
    transform: translate(-0.5px, -0.5px) skewX(-10deg);
    box-shadow: 3.5px 3.5px 0 #a288c7;
  }
  .ea-intro-head:hover .ea-intro-badge-star {
    transform: rotate(45deg);
  }
}
.ea-intro-headline {
  margin: 0;
  font-family: var(--font-ea-serif);
  font-size: clamp(30px, 11.2cqw, 46px);
  font-weight: 800;
  font-style: normal;
  line-height: 1.04;
  letter-spacing: -0.02em;
}
.ea-intro-headline-main { color: #16151a; font-style: normal; }
.ea-intro-headline-accent {
  color: #5f448a;
  font-style: italic;
  font-size: 1.03em;
  line-height: 1.06;
  padding-right: 0.1em;
}
.ea-intro-description {
  margin: clamp(16px, 4.8cqw, 22px) 0 0;
  color: #3d3a46;
  font-family: var(--font-ea-body);
  font-size: 15px;
  font-weight: 400;
  font-style: normal;
  line-height: 1.54;
  text-wrap: pretty;
}
.ea-intro-desc-lead {
  display: block;
  margin-bottom: 7px;
  color: #16151a;
  font-weight: 500;
  font-size: 16.5px;
  line-height: 1.46;
  text-wrap: balance;
}
.ea-intro-desc-sub {
  display: block;
  color: #3d3a46;
  font-weight: 400;
}

.ea-book { grid-area: book; contain: layout style; }
.ea-book-frame { position: relative; aspect-ratio: 324 / 207; border-radius: 12px; background: var(--color-ea-paper); container-type: size; }
.ea-book-caption { margin-top: 12px; }

@media (min-width: 640px) {
  .ea-canvas {
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
    grid-template-areas: 'figure figure' 'intro book' 'pad pad';
    align-items: center;
    column-gap: 36px;
    row-gap: 30px;
  }
  .ea-intro-headline { font-size: clamp(31px, 11.2cqw, 44px); }
  .ea-figure {
    aspect-ratio: 100 / 64;
    margin-right: 6px;
    margin-bottom: 6px;
    border-radius: 22px;
    box-shadow: 6px 6px 0px #a288c7, 0 22px 42px -20px rgba(22, 21, 26, 0.34);
  }
  .ea-admin-stage-btn { bottom: 12.6cqw; left: 3.4cqw; }
  .ea-cheki-bg { inset: 2cqw 2cqw 11cqw 2cqw; border-radius: 12px; }
  .ea-cheki-mask { border-radius: 20px; border-width: 2cqw 2cqw 11cqw 2cqw; -webkit-clip-path: inset(0 round 20px); clip-path: inset(0 round 20px); }
  .ea-cheki-frame { border-radius: 12px; }
  .ea-cheki-bg {
    background:
      url('/images/film-grain.png') 0 0 / 96px 96px repeat,
      linear-gradient(124deg, transparent 14%, rgba(255, 255, 255, 0.1) 26%, transparent 38%),
      radial-gradient(ellipse 40% 62% at 31% 42%, rgba(248, 244, 255, 0.48) 0%, transparent 72%),
      radial-gradient(ellipse 36% 42% at 4% 6%, rgba(248, 224, 186, 0.22) 0%, transparent 72%),
      radial-gradient(ellipse 44% 58% at 92% 84%, rgba(138, 162, 232, 0.22) 0%, transparent 70%),
      radial-gradient(ellipse 106% 114% at 46% 48%, transparent 48%, rgba(22, 16, 36, 0.38) 100%),
      linear-gradient(184deg, #ccbbea 0%, #b49edb 36%, #9479c4 72%, #7055a0 100%);
  }
  .ea-cheki-focus { top: 48%; left: 31%; width: 32%; }
  .ea-cheki-vf { inset: 2cqw; }
  .ea-cheki-corner { width: 2cqw; height: 2cqw; }
  .ea-cheki-vf-top { padding: 0.9cqw 1.3cqw 0; font-size: clamp(8.5px, 1.25cqw, 10.5px); }
  .ea-cheki-scrim {
    inset: auto 2cqw 11cqw 2cqw;
    height: 17cqw;
    justify-content: flex-end;
    align-items: flex-start;
    padding: 0 5.4cqw;
    background: linear-gradient(
      to bottom,
      rgba(22, 21, 26, 0) 0%,
      rgba(22, 21, 26, 0.28) 52%,
      rgba(22, 21, 26, 0.88) 100%
    );
  }
  .ea-cheki-date {
    flex-direction: column;
    align-items: flex-end;
    gap: 0.7cqw;
    transform: translateY(-1.8cqw);
    font-size: clamp(9px, 1.3cqw, 11px);
  }
  .ea-cheki-date-role { display: inline; color: rgba(242, 236, 252, 0.9); }
  .ea-cheki-date-rule { display: block; width: 29cqw; height: 1px; background: rgba(255, 255, 255, 0.5); }
  .ea-cheki-chin { height: 11cqw; padding-inline: 2.3cqw; }
  .ea-cheki-sig { width: 19cqw; }
  .ea-cheki-imprint { gap: 0.3cqw; padding: 0.15cqw 0 0.15cqw 1.3cqw; }
  .ea-cheki-imprint-name { font-size: clamp(12.5px, 1.85cqw, 16px); gap: 0.65cqw; }
  .ea-cheki-imprint-meta { font-size: clamp(8.5px, 1.15cqw, 10px); }
  .ea-cheki-imprint-wide { display: inline; }
  .ea-name-first {
    top: clamp(4.2cqw, calc(7.2cqw - 14px), 7.8cqw);
    left: 5.2cqw;
    right: auto;
    text-align: left;
    font-size: calc(14.5cqw * var(--ea-w1-scale, 1));
    letter-spacing: 0.045em;
  }
  .ea-name-last {
    bottom: 14.8cqw;
    right: 5.4cqw;
    font-size: calc(11cqw * var(--ea-w2-scale, 1));
    text-shadow: ${extrudeShadow(0.006, 6, '#5a4280')};
  }
  .ea-glyph-accent {
    color: #dcd0f6;
    text-shadow: ${extrudeShadow(0.005, 6, '#2d1f47')};
  }
  .ea-portrait {
    bottom: -2.5cqw;
    left: 6.5cqw;
    right: auto;
    margin-inline: 0;
    height: 54cqw;
  }
}

.ea-pad { grid-area: pad; position: relative; contain: layout style; }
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
  max-width: 126px; padding: 5px 11px;
  color: #16151a; opacity: 0.78;
  transform: rotate(-2deg);
  pointer-events: none; user-select: none;
  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), color 0.2s ease, opacity 0.24s ease, padding-left 0.22s ease;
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
  position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; gap: 1px;
  padding-left: 0.08em;
  font-size: 9.5px; font-weight: 800; line-height: 1.1;
  text-align: center; letter-spacing: 0.1em; text-transform: uppercase;
  white-space: nowrap;
}
.ea-letter-stamp-top {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
}
.ea-letter-stamp-main { display: block; }
.ea-letter-stamp-star { width: 7.5px; height: 7.5px; flex-shrink: 0; color: #8d72b5; }

/* Live today: bold dark Persona calling-card stamp + pulsing broadcast dot */
.ea-letter-live-dot {
  position: relative; width: 5.5px; height: 5.5px; flex-shrink: 0;
  border-radius: 50%; background: #ff4d6d;
}
.ea-letter-live-dot::after {
  content: ''; position: absolute; inset: 0; border-radius: 50%;
  background: #ff4d6d;
  animation: ea-breathe 1.8s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}
.ea-letter-stamp.is-live.is-ready {
  opacity: 1; color: #ffffff; padding-left: 14px; transform: rotate(-2.5deg);
}
.ea-letter-stamp.is-live.is-ready::before {
  opacity: 1; background: #a288c7;
  transform: translate(3.5px, 3.5px) skewX(-10deg) rotate(1.8deg);
}
.ea-letter-stamp.is-live.is-ready::after {
  background: #16151a linear-gradient(90deg, #cbb3f2 0, #cbb3f2 3.5px, #16151a 3.5px, #16151a 100%);
  background-clip: padding-box;
  border: 1.5px solid #ffffff;
  box-shadow: 0 0 0 1.5px #16151a, 0 6px 16px -4px rgba(162, 136, 199, 0.55);
}
.ea-letter-stamp.is-live.is-pressed {
  opacity: 1; color: #ffffff; padding-left: 14px; transform: translate(3px, 3px) rotate(0deg) scale(0.92);
}
.ea-letter-stamp.is-live.is-pressed::before {
  opacity: 1; background: #cbb3f2;
  transform: translate(0.5px, 0.5px) skewX(-10deg) rotate(0deg);
}
.ea-letter-stamp.is-live.is-pressed::after {
  background: #16151a linear-gradient(90deg, #ffffff 0, #ffffff 3.5px, #16151a 3.5px, #16151a 100%);
  background-clip: padding-box;
  border: 1.5px solid #cbb3f2;
  box-shadow: 0 0 0 1.5px #16151a;
}

/* Upcoming stream (no live today): soft starlight lavender-periwinkle save-the-date ticket + gentle sheen */
@keyframes ea-stamp-sheen {
  0%, 58% { transform: translate3d(-150%, 0, 0) skewX(-18deg); }
  100% { transform: translate3d(260%, 0, 0) skewX(-18deg); }
}
.ea-letter-stamp-sheen {
  position: absolute; inset: 1.5px; z-index: 1; border-radius: 2px;
  overflow: hidden; transform: skewX(-10deg); pointer-events: none;
}
.ea-letter-stamp-sheen::before {
  content: ''; position: absolute; top: -20%; left: 0; width: 46%; height: 140%;
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.72), transparent);
  transform: translate3d(-150%, 0, 0) skewX(-18deg);
  animation: ea-stamp-sheen 4.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  will-change: transform;
}
.ea-letter-stamp.is-upcoming {
  color: #5a4280; transform: rotate(1deg);
}
.ea-letter-stamp.is-upcoming::before {
  background: #d8cce9; border: 1.25px solid rgba(111, 88, 148, 0.35);
  opacity: 0.7; transform: translate(2.5px, 2.5px) skewX(-10deg) rotate(-1deg);
}
.ea-letter-stamp.is-upcoming::after {
  background: #faf7fe; border: 1.5px dashed rgba(111, 88, 148, 0.55);
}
.ea-letter-stamp.is-upcoming .ea-letter-stamp-text {
  font-family: var(--font-ea-mono); font-style: normal; font-weight: 600; gap: 1.5px;
}
.ea-letter-stamp.is-upcoming .ea-letter-stamp-top {
  font-size: 7.5px; letter-spacing: 0.14em; color: #6f5894;
}
.ea-letter-stamp.is-upcoming .ea-letter-stamp-main {
  font-size: 10.5px; letter-spacing: 0.1em; color: #261b3d; font-variant-numeric: tabular-nums;
}
.ea-letter-stamp.is-upcoming.is-ready {
  opacity: 1; padding-left: 14px; transform: rotate(1.2deg);
}
.ea-letter-stamp.is-upcoming.is-ready::before {
  opacity: 1; background: linear-gradient(135deg, #c4b1e1, #9da8e8);
  border-color: rgba(90, 66, 128, 0.45);
  transform: translate(3px, 3px) skewX(-10deg) rotate(-1.2deg);
}
.ea-letter-stamp.is-upcoming.is-ready::after {
  background:
    linear-gradient(180deg, #9da8e8 0%, #8d72b5 100%) 0 0 / 3.5px 100% no-repeat,
    linear-gradient(135deg, #f6f2fc 0%, #eae3f7 100%);
  background-clip: padding-box;
  border: 1.5px solid #6f5894;
  box-shadow: 0 4px 12px -4px rgba(111, 88, 148, 0.34);
}
.ea-letter-stamp.is-upcoming.is-pressed {
  opacity: 1; padding-left: 14px; transform: translate(2.5px, 2.5px) rotate(0deg) scale(0.94);
}
.ea-letter-stamp.is-upcoming.is-pressed::before {
  transform: translate(0.5px, 0.5px) skewX(-10deg);
}
.ea-letter-stamp.is-upcoming.is-pressed::after {
  background: linear-gradient(90deg, #6f5894 0 3.5px, #e5daf5 3.5px 100%);
  background-clip: padding-box;
  border-color: #5a4280;
}

/* No upcoming stream scheduled: calm warm champagne-mist rest note */
@keyframes ea-stamp-rest-glow {
  0%, 100% { opacity: 0.86; }
  50% { opacity: 1; }
}
.ea-letter-stamp.is-rest {
  color: #6b562d; transform: rotate(0.8deg);
}
.ea-letter-stamp.is-rest .ea-letter-stamp-star { color: #c4a052; }
.ea-letter-stamp.is-rest::before {
  background: #efe4cc; border: 1.25px solid rgba(168, 134, 62, 0.35);
  opacity: 0.75; transform: translate(2px, 2px) skewX(-10deg);
}
.ea-letter-stamp.is-rest::after {
  background: #fcf9f2; border: 1.5px solid rgba(168, 134, 62, 0.55);
}
.ea-letter-stamp.is-rest .ea-letter-stamp-text {
  font-family: var(--font-ea-mono); font-style: normal; font-weight: 600; gap: 1.5px;
}
.ea-letter-stamp.is-rest .ea-letter-stamp-top { font-size: 7.5px; letter-spacing: 0.14em; color: #8c7036; }
.ea-letter-stamp.is-rest .ea-letter-stamp-main { font-size: 10px; letter-spacing: 0.12em; color: #54421f; }
.ea-letter-stamp.is-rest.is-ready {
  opacity: 1; padding-left: 14px; animation: ea-stamp-rest-glow 3.8s ease-in-out infinite;
}
.ea-letter-stamp.is-rest.is-ready::after {
  background: linear-gradient(90deg, #d8b566 0 3.5px, #faf4e6 3.5px 100%);
  background-clip: padding-box;
  border-color: #b89548;
  box-shadow: 0 4px 12px -5px rgba(184, 149, 72, 0.32);
}
.ea-letter-stamp.is-rest.is-pressed {
  opacity: 1; padding-left: 14px; transform: translate(2px, 2px) rotate(0deg) scale(0.95);
  animation: none;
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
  margin: 12px 0 4px; color: #1f172e;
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
  border-radius: 9px; background: #dfd4f2;
  transform: rotate(-1.5deg);
  box-shadow: 4.5px 4.5px 0px #cbb3f2, 0 18px 34px -18px rgba(94, 73, 133, 0.24);
  container-type: inline-size;
}
.ea-envelope > span, .ea-envelope > svg { position: absolute; }
.ea-envelope-cavity {
  inset: 0; z-index: 1; border-radius: 9px; overflow: hidden;
  background: repeating-linear-gradient(-38deg, #d6c8ed 0 6px, #e6dcf5 6px 12px);
}
.ea-envelope-letter {
  inset: 6% 7% auto; z-index: 2; height: 84%; border-radius: 5px; overflow: hidden;
  border: 1.75px solid rgba(90, 66, 128, 0.55);
  background:
    repeating-linear-gradient(to bottom, transparent 0 8.5cqw, rgba(90, 66, 128, 0.18) 8.5cqw 9.4cqw) 12% 38% / 68% 42% no-repeat,
    #ffffff;
  box-shadow: 0 4px 10px rgba(71, 51, 104, 0.14);
}
.ea-envelope-letter-bar {
  position: absolute; inset: 0 0 auto; height: 14%;
  background: linear-gradient(90deg, #5b4482 0 72%, #cbb3f2 72% 100%);
}
.ea-envelope-pocket {
  inset: 0; z-index: 3; width: 100%; height: 100%; display: block;
  border-radius: 9px; pointer-events: none;
}
.ea-envelope-flap-stage {
  inset: 0 0 auto; z-index: 4; width: 100%; aspect-ratio: 324 / 124;
  -webkit-perspective: 900px; perspective: 900px; pointer-events: none;
}
.ea-envelope-flap {
  position: absolute; inset: 0; display: block; transform-origin: top center;
  -webkit-backface-visibility: hidden; backface-visibility: hidden;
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
  background: #32234d linear-gradient(90deg, #d4c4ef 0, #d4c4ef 1.2cqw, #32234d 1.2cqw, #32234d 100%);
  background-clip: padding-box;
  border: 0.7cqw solid #ffffff;
  box-shadow: 1cqw 1.1cqw 0px rgba(71, 51, 104, 0.36);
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
    --ea-cloak-l: calc(var(--ea-portrait-left) + var(--ea-portrait-h) * 0.155);
    --ea-left-open: clamp(282px, calc(var(--ea-cloak-l) - 34 * var(--ea-u)), 364px);
    position: absolute; inset: 0; display: block; container-type: size;
  }
  .ea-figure { display: contents; margin: 0; aspect-ratio: auto; border: 0; border-radius: 0; background: none; box-shadow: none; overflow: visible; isolation: auto; }
  .ea-cheki-bg, .ea-cheki-scrim, .ea-cheki-mask, .ea-cheki-frame, .ea-cheki-chin { display: none; }
  .ea-admin-stage-btn { bottom: 16px; left: max(248px, calc(100cqw - 1030 * var(--ea-u))); }
  .ea-portrait-wrap, .ea-figure[data-layer='back'] .ea-portrait-wrap { z-index: auto; }
  .ea-layer {
    --ea-bleed-x: 120px;
    --ea-bleed-y: 64px;
    position: absolute;
    inset: calc(-1 * var(--ea-bleed-y)) calc(-1 * var(--ea-bleed-x));
    display: block;
    pointer-events: none;
  }
  .ea-layer-name { z-index: 0; }
  .ea-layer-portrait { z-index: 2; }
  .ea-layer-portrait > .ea-portrait-wrap { inset: var(--ea-bleed-y) var(--ea-bleed-x); }
  .ea-layer-base {
    --ea-spot: radial-gradient(circle var(--ea-spot-r, 0px) at calc(var(--ea-spot-x, 0px) + var(--ea-bleed-x, 0px)) calc(var(--ea-spot-y, 0px) + var(--ea-bleed-y, 0px)), transparent calc(var(--ea-spot-r, 0px) - 1px), #000 calc(var(--ea-spot-r, 0px) + 1px));
    -webkit-mask-image: var(--ea-spot); mask-image: var(--ea-spot);
    -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
    -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
  }
  .ea-layer-ink {
    --ea-spot: radial-gradient(circle var(--ea-spot-r, 0px) at calc(var(--ea-spot-x, 0px) + var(--ea-bleed-x, 0px)) calc(var(--ea-spot-y, 0px) + var(--ea-bleed-y, 0px)), #000 calc(var(--ea-spot-r, 0px) + 1px), transparent calc(var(--ea-spot-r, 0px) + 2px));
    -webkit-mask-image: var(--ea-spot); mask-image: var(--ea-spot);
    -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
    -webkit-mask-size: 100% 100%; mask-size: 100% 100%;
  }
  .ea-name { position: absolute; inset: var(--ea-bleed-y) var(--ea-bleed-x); display: block; line-height: 1; padding-top: 0; }
  .ea-name-first, .ea-name-last { position: absolute; z-index: auto; white-space: nowrap; will-change: transform; }
  .ea-figure[data-layer='back'] .ea-name-first { z-index: auto; }
  .ea-name-first {
    top: calc(var(--ea-top) - 0.06em); left: 0.01em; right: auto; bottom: auto; margin: 0;
    text-align: left; color: var(--color-ea-accent);
    font-size: calc(224 * var(--ea-u) * var(--ea-w1-scale, 1)); line-height: 1; letter-spacing: 0.048em;
    text-shadow: ${extrudeShadow(0.0043, 7, '#16151a')};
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
    font-size: calc(clamp(44px, min(152 * var(--ea-u), var(--ea-right-open) / 3.28), 182px) * var(--ea-w2-scale, 1));
    line-height: 0.92;
    letter-spacing: 0.03em;
    text-shadow: ${extrudeShadow(0.00514, 7, '#a288c7')};
  }
  .ea-glyph-accent {
    color: var(--color-ea-accent);
    text-shadow: ${extrudeShadow(0.0043, 7, '#16151a')};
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
  .ea-letter-stamp { max-width: 140px; padding: 5.5px 12px; }
  .ea-letter-stamp.is-ready, .ea-letter-stamp.is-pressed { padding-left: 15px; }
  .ea-letter-stamp-text { font-size: max(9.5px, 10.5 * var(--ea-u)); }
  .ea-letter-stamp.is-upcoming .ea-letter-stamp-top,
  .ea-letter-stamp.is-rest .ea-letter-stamp-top { font-size: max(7.5px, 8 * var(--ea-u)); }
  .ea-letter-stamp.is-upcoming .ea-letter-stamp-main { font-size: max(10.5px, 11.5 * var(--ea-u)); }
  .ea-letter-stamp.is-rest .ea-letter-stamp-main { font-size: max(10px, 11 * var(--ea-u)); }
  .ea-letter-greeting { margin-top: calc(16 * var(--ea-u)); font-size: max(14px, 16.5 * var(--ea-u)); }
  .ea-letter-field { min-height: 0; font-size: max(13.5px, 15.5 * var(--ea-u)); }
  .ea-letter-signoff { width: clamp(175px, 24cqh, 255px); max-width: 68%; }
  .ea-letter-signoff-label { font-size: max(13px, 15 * var(--ea-u)); }
  .ea-letter-sig-svg { margin: clamp(12px, 2.1cqh, 17px) 0 4px; }
  .ea-envelope { width: min(94%, 304 * var(--ea-u)); }

  .ea-portrait { z-index: 2; top: calc(100% - var(--ea-portrait-h)); bottom: auto; left: var(--ea-portrait-left); right: auto; margin-inline: 0; height: var(--ea-portrait-h); max-width: none; }

  .ea-intro-col {
    position: absolute;
    z-index: 3;
    top: calc(var(--ea-top) + max(220 * var(--ea-u), 206 * var(--ea-u) + 16px));
    bottom: calc(36 * var(--ea-u));
    left: 0;
    width: var(--ea-left-open);
    padding: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    container-type: inline-size;
  }
  .ea-intro-head { gap: 11px; margin-bottom: calc(18 * var(--ea-u)); }
  .ea-intro-headline { font-size: clamp(32px, 11.6cqw, 46px); line-height: 1.03; }
  .ea-intro-description { margin-top: calc(18 * var(--ea-u)); font-size: clamp(14.5px, 4.6cqw, 16px); line-height: 1.54; }
  .ea-intro-desc-lead { font-size: clamp(16px, 5cqw, 17.5px); margin-bottom: 7px; }

  .ea-book {
    position: absolute;
    z-index: 1;
    top: calc(var(--ea-top) - 10 * var(--ea-u));
    right: 0;
    width: clamp(296px, calc(376 * var(--ea-u)), calc(100cqw - 820 * var(--ea-u)));
  }
  .ea-book-frame { border-radius: calc(14 * var(--ea-u)); height: calc(154 * var(--ea-u)); aspect-ratio: auto; }
  .ea-book-caption { gap: calc(6 * var(--ea-u)); margin-top: calc(7 * var(--ea-u)); }
  .ea-book-label { font-size: max(9.5px, 10 * var(--ea-u)); }
  .ea-book-topics { font-size: max(12.5px, 13.5 * var(--ea-u)); }
  .ea-scrubber-time { font-size: max(10.5px, 11 * var(--ea-u)); }
}

.ea-book-step {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  color: rgba(29, 29, 31, 0.68);
  background: transparent;
  cursor: pointer;
  touch-action: manipulation;
  transition:
    transform 160ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
    color 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ea-book-step:hover {
  background: rgba(162, 136, 199, 0.16);
  color: #5a4280;
}
.ea-book-step:active {
  transform: scale(0.9);
}
.ea-book-step:focus-visible {
  outline: 2px solid #a288c7;
  outline-offset: 2px;
}

.ea-eq-paused .taeoh-eq-bar {
  animation-play-state: paused !important;
}

.ea-link { position: relative; }
.ea-book-listen {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: #1d1d1f;
  color: #ffffff;
  box-shadow: 0 1px 2px rgba(29, 29, 31, 0.16);
  touch-action: manipulation;
  transition:
    transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 200ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.ea-book-listen-play {
  display: block;
  width: 18px;
  height: 18px;
}
.ea-book-listen:hover {
  background: #5a4280;
  box-shadow: 0 0 0 3px rgba(162, 136, 199, 0.28), 0 4px 12px -4px rgba(90, 66, 128, 0.45);
}
.ea-book-listen:active {
  transform: scale(0.92);
  transition-duration: 90ms;
}
.ea-book-listen:focus-visible {
  outline: 2px solid #a288c7;
  outline-offset: 2px;
}
.ea-scrubber-time {
  flex-shrink: 0;
  font-family: var(--font-ea-mono);
  font-size: 11px;
  line-height: 1;
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.ea-scrubber-track {
  position: relative;
  flex: 1;
  min-width: 52px;
  height: 3px;
  margin-inline: 6px;
  border-radius: 999px;
  background: rgba(29, 29, 31, 0.12);
}
.ea-scrubber-fill-clip {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: 999px;
}
.ea-scrubber-fill {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 999px;
  background: #7d5fb2;
  transform-origin: left center;
  transform: scaleX(0);
  will-change: transform;
  animation: ea-scrub-fill var(--ea-cycle-dur, 3.6s) linear forwards;
}
.ea-scrubber-head-rail {
  position: absolute;
  inset-block: 0;
  left: 0;
  width: 100%;
  pointer-events: none;
  transform: translate3d(-100%, 0, 0);
  will-change: transform;
  animation: ea-scrub-head var(--ea-cycle-dur, 3.6s) linear forwards;
}
.ea-scrubber-star {
  position: absolute;
  right: 0;
  top: 50%;
  width: 13px;
  height: 13px;
  transform: translate(50%, -50%);
}
.ea-scrubber-track.is-paused .ea-scrubber-fill,
.ea-scrubber-track.is-paused .ea-scrubber-head-rail {
  animation-play-state: paused;
}
.ea-scrubber-track.is-static .ea-scrubber-fill {
  animation: none;
  transform: scaleX(0.58);
}
.ea-scrubber-track.is-static .ea-scrubber-head-rail {
  animation: none;
  transform: translate3d(-42%, 0, 0);
}
@keyframes ea-scrub-fill {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
@keyframes ea-scrub-head {
  from { transform: translate3d(-100%, 0, 0); }
  to { transform: translate3d(0%, 0, 0); }
}
@media (min-width: 1024px) and (min-aspect-ratio: 5/4) {
  .ea-book-listen {
    width: clamp(28px, 31 * var(--ea-u, 1px), 33px);
    height: clamp(28px, 31 * var(--ea-u, 1px), 33px);
  }
  .ea-book-listen-play {
    width: clamp(16px, 17.5 * var(--ea-u, 1px), 19px);
    height: clamp(16px, 17.5 * var(--ea-u, 1px), 19px);
  }
}
@media (hover: hover) {
  .ea-link::after {
    content: ''; position: absolute; inset-inline: 0; bottom: calc(50% - 0.95em); height: 1px;
    background: currentColor; transform: scaleX(0); transform-origin: right;
    transition: transform 0.45s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .ea-link:hover::after { transform: scaleX(1); transform-origin: left; }
  .ea-book-listen:hover {
    background: #a288c7;
    transform: scale(1.08);
    box-shadow: 0 5px 14px -3px rgba(162, 136, 199, 0.6);
  }
  .ea-book-listen:active {
    transform: scale(0.93);
  }
}

@keyframes ea-crest-spin {
  to { transform: rotate(360deg); }
}
@keyframes ea-splash-flash-sweep {
  0% { transform: translate3d(-44%, -50%, 0) scaleX(0.24) scaleY(2.4); opacity: 0; }
  16% { opacity: 0.98; }
  58% { transform: translate3d(8%, -50%, 0) scaleX(1.22) scaleY(0.55); opacity: 0.72; }
  100% { transform: translate3d(42%, -50%, 0) scaleX(1.32) scaleY(0.18); opacity: 0; }
}
@keyframes ea-splash-impact-pulse {
  0% { opacity: 0.88; }
  28% { opacity: 0.34; }
  100% { opacity: 0; }
}
@keyframes ea-splash-eye-slam {
  0% { transform: translate3d(68px, 0, 0) scale(1.2); }
  19% { transform: translate3d(-6px, 0, 0) scale(1.015); }
  30% { transform: translate3d(0px, 0, 0) scale(1.03); }
  100% { transform: translate3d(-4px, 0, 0) scale(1.072); }
}
@keyframes ea-splash-eye-slam-wide {
  0% { transform: translate3d(118px, 0, 0) scale(1.22); }
  19% { transform: translate3d(-8px, 0, 0) scale(1.012); }
  30% { transform: translate3d(0px, 0, 0) scale(1.028); }
  100% { transform: translate3d(-5px, 0, 0) scale(1.074); }
}
@keyframes ea-splash-glint-pop {
  0% { transform: translate3d(-50%, -50%, 0) scale(0.1) rotate(-42deg); opacity: 0; }
  24% { transform: translate3d(-50%, -50%, 0) scale(1.16) rotate(0deg); opacity: 0.98; }
  52% { transform: translate3d(-50%, -50%, 0) scale(0.82) rotate(16deg); opacity: 0.74; }
  100% { transform: translate3d(-50%, -50%, 0) scale(0.4) rotate(36deg); opacity: 0; }
}
@keyframes ea-splash-lines-drift-l {
  0% { transform: translate3d(28px, 0, 0); opacity: 0; }
  14% { opacity: 1; }
  100% { transform: translate3d(-34px, 0, 0); opacity: 0.9; }
}
@keyframes ea-splash-lines-drift-r {
  0% { transform: translate3d(-28px, 0, 0); opacity: 0; }
  14% { opacity: 1; }
  100% { transform: translate3d(34px, 0, 0); opacity: 0.9; }
}
@keyframes ea-splash-shards-pop {
  0% { transform: translate3d(40px, 0, 0) scaleX(0.75); opacity: 0; }
  26% { transform: translate3d(0, 0, 0) scaleX(1); opacity: 1; }
  100% { transform: translate3d(-10px, 0, 0) scaleX(1.03); opacity: 0.92; }
}
@keyframes ea-splash-exit-slash-wipe {
  0% { transform: translate3d(-52%, -50%, 0) scaleX(0.3) scaleY(2.2); opacity: 0; }
  28% { opacity: 1; }
  100% { transform: translate3d(52%, -50%, 0) scaleX(1.35) scaleY(0.25); opacity: 0; }
}

.ea-splash {
  --ea-slit: clamp(134px, min(26vh, 40vw), 204px);
  --ea-slit: clamp(134px, min(26svh, 40vw), 204px);
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  flex-direction: column;
  background: transparent;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
  touch-action: none;
  overscroll-behavior: none;
  user-select: none;
  -webkit-user-select: none;
  cursor: pointer;
  overflow: hidden;
  contain: layout style paint;
}
.ea-splash.is-opening { pointer-events: none; }
@media (max-height: 480px) {
  .ea-splash { --ea-slit: clamp(94px, 28vh, 138px); --ea-slit: clamp(94px, 28svh, 138px); }
}
@media (min-width: 640px) and (min-height: 481px) {
  .ea-splash { --ea-slit: clamp(164px, 25vh, 228px); --ea-slit: clamp(164px, 25svh, 228px); }
}
@media (min-width: 900px) and (min-height: 481px) {
  .ea-splash { --ea-slit: clamp(172px, min(30vh, 22.5vw), 280px); --ea-slit: clamp(172px, min(30svh, 22.5vw), 280px); }
}

.ea-splash-stage {
  position: absolute;
  z-index: 1;
  inset: -40% -30%;
  transform: rotate(-6.2deg) translateZ(0);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
  pointer-events: none;
}
.ea-splash-slit {
  position: absolute;
  z-index: 1;
  left: 0;
  right: 0;
  top: 50%;
  height: calc(var(--ea-slit) * 1.18 + 64px);
  margin-top: calc((var(--ea-slit) * 1.18 + 64px) / -2);
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(ellipse 68% 130% at 50% 50%, #8666b9 0%, #6846a3 60%, #372261 100%);
  overflow: hidden;
  opacity: 0;
  transform: translate3d(0, 0, 0);
  will-change: opacity, transform;
}
.ea-splash.is-slit .ea-splash-slit {
  opacity: 1;
  transition: opacity 0.08s ease-out;
}
.ea-splash-halftone {
  position: absolute;
  z-index: 1;
  inset: 0;
  pointer-events: none;
  opacity: 0.42;
  background-image:
    radial-gradient(rgba(18, 16, 26, 0.46) 1.35px, transparent 1.55px),
    radial-gradient(rgba(255, 255, 255, 0.22) 1px, transparent 1.25px);
  background-size: 9px 9px, 14px 14px;
  background-position: 0 0, 4px 5px;
  mask-image: linear-gradient(90deg, #000 0%, rgba(0, 0, 0, 0.45) 26%, transparent 43%, transparent 57%, rgba(0, 0, 0, 0.45) 74%, #000 100%);
  -webkit-mask-image: linear-gradient(90deg, #000 0%, rgba(0, 0, 0, 0.45) 26%, transparent 43%, transparent 57%, rgba(0, 0, 0, 0.45) 74%, #000 100%);
}
.ea-splash-shards {
  position: absolute;
  z-index: 1;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  background:
    linear-gradient(108deg, transparent 0 11%, rgba(18, 16, 26, 0.48) 11% 14.5%, transparent 14.5% 15.8%, rgba(155, 232, 255, 0.34) 15.8% 16.9%, transparent 16.9% 83.2%, rgba(255, 255, 255, 0.26) 83.2% 84.4%, transparent 84.4% 85.8%, rgba(18, 16, 26, 0.52) 85.8% 90%, transparent 90% 100%);
  will-change: transform, opacity;
}
.ea-splash.is-slit .ea-splash-shards {
  animation: ea-splash-shards-pop 0.96s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ea-splash-speedlines {
  position: absolute;
  z-index: 1;
  top: 0;
  bottom: 0;
  width: 44%;
  pointer-events: none;
  will-change: transform, opacity;
}
.ea-splash-speedlines-l {
  left: -28px;
  background:
    linear-gradient(90deg, rgba(134, 102, 185, 0) 0%, rgba(134, 102, 185, 0.94) 94%, #8666b9 100%),
    repeating-linear-gradient(
      to bottom,
      transparent 0 12px,
      rgba(255, 255, 255, 0.24) 12px 14.5px,
      transparent 14.5px 29px,
      rgba(155, 232, 255, 0.32) 29px 30.8px,
      transparent 30.8px 46px,
      rgba(18, 16, 26, 0.22) 46px 49px
    );
}
.ea-splash-speedlines-r {
  right: -28px;
  background:
    linear-gradient(270deg, rgba(134, 102, 185, 0) 0%, rgba(134, 102, 185, 0.94) 94%, #8666b9 100%),
    repeating-linear-gradient(
      to bottom,
      transparent 0 12px,
      rgba(255, 255, 255, 0.24) 12px 14.5px,
      transparent 14.5px 29px,
      rgba(155, 232, 255, 0.32) 29px 30.8px,
      transparent 30.8px 46px,
      rgba(18, 16, 26, 0.22) 46px 49px
    );
}
.ea-splash.is-slit .ea-splash-speedlines-l {
  animation: ea-splash-lines-drift-l 1.1s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ea-splash.is-slit .ea-splash-speedlines-r {
  animation: ea-splash-lines-drift-r 1.1s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ea-splash-impact-wash {
  position: absolute;
  z-index: 3;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  background: linear-gradient(
    90deg,
    rgba(229, 212, 255, 0.55) 0%,
    rgba(255, 255, 255, 0.72) 50%,
    rgba(176, 236, 255, 0.55) 100%
  );
  will-change: opacity;
}
.ea-splash.is-slit .ea-splash-impact-wash {
  animation: ea-splash-impact-pulse 0.24s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ea-splash-flash {
  position: absolute;
  z-index: 4;
  left: 0;
  right: 0;
  top: 50%;
  height: 14px;
  pointer-events: none;
  opacity: 0;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(155, 232, 255, 0.72) 18%,
    rgba(255, 255, 255, 0.98) 50%,
    rgba(219, 198, 255, 0.72) 82%,
    transparent 100%
  );
  transform: translate3d(-44%, -50%, 0) scaleX(0.24);
  will-change: transform, opacity;
}
.ea-splash.is-slit .ea-splash-flash {
  animation: ea-splash-flash-sweep 0.34s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ea-splash-exit-slash {
  position: absolute;
  z-index: 5;
  left: 0;
  right: 0;
  top: 50%;
  height: 10px;
  pointer-events: none;
  opacity: 0;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(155, 232, 255, 0.85) 24%,
    #ffffff 50%,
    rgba(203, 179, 242, 0.85) 76%,
    transparent 100%
  );
  will-change: transform, opacity;
}
.ea-splash.is-opening .ea-splash-exit-slash {
  animation: ea-splash-exit-slash-wipe 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ea-splash-eye-wrap {
  position: relative;
  z-index: 2;
  height: calc(var(--ea-slit) * 1.1);
  aspect-ratio: 1160 / 320;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transform: translate3d(68px, 0, 0) scale(1.2);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
  will-change: transform;
}
.ea-splash-eye-wrap.is-custom {
  width: 100vw;
  height: 100%;
  aspect-ratio: auto;
}
.ea-splash.is-slit .ea-splash-eye-wrap {
  animation: ea-splash-eye-slam 1.05s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.ea-splash-eye {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  filter: contrast(1.06) saturate(1.08);
}
.ea-splash-eye.is-default {
  mask-image: linear-gradient(90deg, transparent 0%, #000 14%, #000 86%, transparent 100%);
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, #000 14%, #000 86%, transparent 100%);
}
.ea-splash-eye.is-custom {
  object-position: 50% 21%;
}
.ea-splash-glint {
  position: absolute;
  z-index: 3;
  top: 53.5%;
  left: 61.8%;
  width: clamp(26px, 4.4vw, 48px);
  height: clamp(26px, 4.4vw, 48px);
  pointer-events: none;
  opacity: 0;
  will-change: transform, opacity;
}
.ea-splash.is-slit .ea-splash-glint {
  animation: ea-splash-glint-pop 0.52s cubic-bezier(0.16, 1, 0.3, 1) 0.14s forwards;
}

.ea-splash-blade {
  position: absolute;
  z-index: 2;
  left: 0;
  right: 0;
  height: 50.4%;
  background: #16151a;
  transform: translate3d(0, 0, 0);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
  will-change: transform;
}
.ea-splash-blade-top { top: 0; transform-origin: 50% 100%; }
.ea-splash-blade-bottom { bottom: 0; transform-origin: 50% 0%; }
.ea-splash-tear {
  position: absolute;
  left: 0;
  width: 100%;
  height: clamp(22px, 3.4vh, 38px);
  height: clamp(22px, 3.4svh, 38px);
  display: block;
  opacity: 0;
  transition: opacity 0.1s ease-out;
  pointer-events: none;
}
.ea-splash-tear-top { top: calc(100% - 2px); }
.ea-splash-tear-bot { bottom: calc(100% - 2px); }
.ea-splash.is-slit .ea-splash-tear { opacity: 1; }
/* Asymmetric P5R flared wedge rip: tight left edge flaring wider to the right */
.ea-splash.is-slit .ea-splash-blade-top {
  transform: translate3d(0, calc(var(--ea-slit) * -0.54), 0) rotate(-1.15deg);
  transition: transform 0.26s cubic-bezier(0.12, 0.96, 0.24, 1);
}
.ea-splash.is-slit .ea-splash-blade-bottom {
  transform: translate3d(0, calc(var(--ea-slit) * 0.54), 0) rotate(1.15deg);
  transition: transform 0.26s cubic-bezier(0.12, 0.96, 0.24, 1);
}

.ea-splash-vf {
  position: absolute;
  z-index: 2;
  inset:
    calc(env(safe-area-inset-top, 0px) + 12px)
    calc(env(safe-area-inset-right, 0px) + 14px)
    calc(env(safe-area-inset-bottom, 0px) + 12px)
    calc(env(safe-area-inset-left, 0px) + 14px);
  pointer-events: none;
  transition: opacity 0.2s cubic-bezier(0.32, 0, 0.67, 0), transform 0.24s cubic-bezier(0.32, 0, 0.67, 0);
  will-change: opacity, transform;
}
.ea-splash-corner {
  position: absolute;
  width: 15px;
  height: 15px;
  border-color: rgba(255, 255, 255, 0.26);
  border-style: solid;
  border-width: 0;
}
.ea-splash-corner-tl { top: 0; left: 0; border-top-width: 1.25px; border-left-width: 1.25px; }
.ea-splash-corner-tr { top: 0; right: 0; border-top-width: 1.25px; border-right-width: 1.25px; }
.ea-splash-corner-bl { bottom: 0; left: 0; border-bottom-width: 1.25px; border-left-width: 1.25px; }
.ea-splash-corner-br { bottom: 0; right: 0; border-bottom-width: 1.25px; border-right-width: 1.25px; }

.ea-splash-top {
  position: relative;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 20px 22px 0;
  pointer-events: none;
  transition: opacity 0.18s cubic-bezier(0.32, 0, 0.67, 0), transform 0.22s cubic-bezier(0.32, 0, 0.67, 0);
  will-change: opacity, transform;
}
.ea-splash-kicker {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: rgba(203, 179, 242, 0.94);
  font-family: var(--font-ea-mono);
  font-size: 10px;
  font-weight: 600;
  font-style: normal;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  white-space: nowrap;
}
.ea-splash-cam {
  display: inline-flex;
  align-items: center;
  gap: 14px;
  color: rgba(245, 245, 247, 0.62);
  font-family: var(--font-ea-mono);
  font-size: 10px;
  font-weight: 600;
  font-style: normal;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  white-space: nowrap;
}
.ea-splash-iso { color: #f0d89a; }

.ea-splash-overlay-wrap {
  position: absolute;
  z-index: 3;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  transition: opacity 0.2s cubic-bezier(0.32, 0, 0.67, 0), transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: opacity, transform;
}
.ea-splash-overlay {
  position: relative;
  width: min(84vw, 356px);
  height: 100%;
  transform: rotate(-6.2deg) translateZ(0);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}
.ea-splash-meta-top {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(50% + var(--ea-slit) * 0.5 + clamp(18px, 2.8vh, 28px));
  bottom: calc(50% + var(--ea-slit) * 0.5 + clamp(18px, 2.8svh, 28px));
  display: flex;
  justify-content: center;
}
.ea-splash-title-group {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
}
.ea-splash-mask {
  overflow: hidden;
  padding: 12px 16px 16px;
  margin: -12px -16px -12px;
}
.ea-splash-first {
  display: block;
  color: #f5f5f7;
  font-family: var(--font-ea-hero-first);
  font-weight: 900;
  font-style: normal;
  font-size: clamp(40px, min(14vw, 13.5vh), 108px);
  font-size: clamp(40px, min(14vw, 13.5svh), 108px);
  line-height: 0.92;
  letter-spacing: 0.055em;
  padding-left: 0.055em;
  white-space: nowrap;
  text-shadow: 2px 2px 0 #16151a, 5px 5px 0 #a288c7;
  will-change: transform, opacity;
}
.ea-splash-sparks {
  position: absolute;
  top: clamp(-14px, -2vw, -6px);
  right: clamp(-28px, -4.2vw, -16px);
  width: clamp(20px, 4vw, 36px);
  height: clamp(24px, 4.8vw, 44px);
  pointer-events: none;
  will-change: transform, opacity;
}
.ea-splash-meta-bot {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(50% + var(--ea-slit) * 0.5 + clamp(18px, 2.8vh, 28px));
  top: calc(50% + var(--ea-slit) * 0.5 + clamp(18px, 2.8svh, 28px));
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 12px;
}
.ea-splash-rec {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: rgba(245, 245, 247, 0.84);
  font-family: var(--font-ea-body);
  font-size: clamp(10px, min(2.9vw, 1.9vh), 13px);
  font-size: clamp(10px, min(2.9vw, 1.9svh), 13px);
  font-weight: 500;
  font-style: normal;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  white-space: nowrap;
  will-change: transform, opacity;
}
.ea-splash-rec-dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #cbb3f2;
}

.ea-splash-bottom {
  position: relative;
  z-index: 4;
  margin-top: auto;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  padding: 0 22px 22px;
  pointer-events: none;
  transition: opacity 0.18s cubic-bezier(0.32, 0, 0.67, 0), transform 0.22s cubic-bezier(0.32, 0, 0.67, 0);
  will-change: opacity, transform;
}
.ea-splash-hint {
  color: rgba(245, 245, 247, 0.56);
  font-family: var(--font-ea-mono);
  font-size: 10px;
  font-weight: 600;
  font-style: normal;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  padding-bottom: 5px;
}
.ea-splash-status {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}
.ea-splash-status-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}
.ea-splash-status-label {
  color: #f5f5f7;
  font-family: var(--font-ea-mono);
  font-size: 10px;
  font-weight: 600;
  font-style: normal;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  line-height: 1;
}
.ea-splash-rail {
  width: clamp(72px, 20vw, 108px);
  height: 3px;
  background: rgba(255, 255, 255, 0.16);
  transform: skewX(-16deg);
  overflow: hidden;
}
.ea-splash-rail-fill {
  display: block;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, #a288c7 0%, #e1d0ff 100%);
  transform-origin: left center;
  will-change: transform;
}
.ea-splash-crest {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 1.5px solid rgba(245, 245, 247, 0.55);
}
.ea-splash-crest-star {
  width: 18px;
  height: 18px;
  color: #cbb3f2;
  animation: ea-crest-spin 1.8s linear infinite;
  will-change: transform;
}

@media (min-width: 640px) {
  .ea-splash-vf {
    inset:
      max(26px, calc(env(safe-area-inset-top, 0px) + 14px))
      max(28px, calc(env(safe-area-inset-right, 0px) + 16px))
      max(26px, calc(env(safe-area-inset-bottom, 0px) + 14px))
      max(28px, calc(env(safe-area-inset-left, 0px) + 16px));
  }
  .ea-splash-corner { width: 18px; height: 18px; }
  .ea-splash-top { padding: 38px 46px 0; }
  .ea-splash-bottom { padding: 0 46px 38px; }
  .ea-splash-overlay { width: min(84vw, 680px); }
  .ea-splash-kicker, .ea-splash-cam, .ea-splash-hint, .ea-splash-status-label { font-size: 10.5px; }
  .ea-splash-crest { width: 32px; height: 32px; }
  .ea-splash-crest-star { width: 20px; height: 20px; }
}
@media (min-width: 900px) {
  .ea-splash-overlay { width: min(88vw, 1280px); }
  .ea-splash-meta-top { justify-content: flex-start; }
  .ea-splash-eye-wrap { transform: translate3d(118px, 0, 0) scale(1.22); }
  .ea-splash.is-slit .ea-splash-eye-wrap {
    animation: ea-splash-eye-slam-wide 1.05s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
}

/* Exit state: kinetic P5R blade shear slices the eye strip away while the blades whip open */
.ea-splash.is-opening .ea-splash-vf {
  opacity: 0;
  transform: scale(1.02);
}
.ea-splash.is-opening .ea-splash-top {
  opacity: 0;
  transform: translate3d(0, -10px, 0);
}
.ea-splash.is-opening .ea-splash-bottom {
  opacity: 0;
  transform: translate3d(0, 10px, 0);
}
.ea-splash.is-opening .ea-splash-slit {
  opacity: 0;
  transform: translate3d(-14%, 0, 0) scaleX(1.08) scaleY(0.14);
  transition:
    opacity 0.2s cubic-bezier(0.4, 0, 1, 1) 0.02s,
    transform 0.26s cubic-bezier(0.7, 0, 0.2, 1);
}
.ea-splash.is-opening .ea-splash-overlay-wrap {
  opacity: 0;
  transform: translate3d(-16px, 0, 0) scale(1.04);
  transition: opacity 0.18s ease-in, transform 0.24s cubic-bezier(0.4, 0, 1, 1);
}
.ea-splash.is-opening .ea-splash-tear { opacity: 1; }
.ea-splash.is-opening .ea-splash-blade-top {
  transform: translate3d(0, -128%, 0) rotate(-0.4deg);
  transition: transform 0.44s cubic-bezier(0.7, 0, 0.18, 1) 0.02s;
}
.ea-splash.is-opening .ea-splash-blade-bottom {
  transform: translate3d(0, 128%, 0) rotate(0.4deg);
  transition: transform 0.44s cubic-bezier(0.7, 0, 0.18, 1) 0.02s;
}
@media (prefers-reduced-motion: reduce) {
  .ea-splash { display: none; }
  .ea-splash-crest-star,
  .ea-splash-flash,
  .ea-splash-exit-slash,
  .ea-splash-impact-wash,
  .ea-splash-glint,
  .ea-splash-shards,
  .ea-splash-eye-wrap,
  .ea-splash-speedlines-l,
  .ea-splash-speedlines-r { animation: none; }
}
.ea-has-cursor, .ea-has-cursor * { cursor: none; }

@keyframes ea-breathe {
  0% { opacity: 0.55; transform: scale(1); }
  70%, 100% { opacity: 0; transform: scale(3); }
}
@media (prefers-reduced-motion: reduce) {
  .ea-nav-status-dot::after, .ea-letter-caret,
  .ea-letter-live-dot::after, .ea-letter-stamp-sheen::before,
  .ea-letter-stamp.is-rest.is-ready,
  .ea-cheki-aura::before, .ea-cheki-aura::after,
  .ea-cheki-sheen, .ea-cheki-mote, .ea-cheki-focus { animation: none; }
  .ea-letter-stamp, .ea-letter-stamp::before, .ea-letter-stamp::after,
  .ea-letter-dot, .ea-letter-signoff-label, .ea-letter-sig-rule,
  .ea-intro-badge, .ea-intro-badge-star { transition: none; }
}
`

const DEFAULT_NAV_STATUS = { label: 'ON AIR', detail: 'STARLIGHT ARCHIVE' }
const DEFAULT_DISC_CARD = { href: '#songs', open: 'Open', close: 'Close and show next release', folio: '01' }
const EMPTY_DISCS: TaeohShowcaseDisc[] = []

const HERO_STYLE_ID = 'taeoh-hero-styles'

function ensureHeroStylesInjected() {
  if (typeof document === 'undefined') return
  if (document.getElementById(HERO_STYLE_ID)) return
  const styleEl = document.createElement('style')
  styleEl.id = HERO_STYLE_ID
  styleEl.textContent = HERO_CSS
  document.head.appendChild(styleEl)
}

/**
 * Injects HERO_CSS once permanently into <head> so navigating between Home, Songs, Merch,
 * and Gallery never unmounts or re-parses ~2,000 lines of hero CSS mid-transition.
 */
const HeroStyles = memo(function HeroStyles() {
  useLayoutEffect(() => {
    ensureHeroStylesInjected()
  }, [])
  return null
})

export const TaeohHero = memo(function TaeohHero({
  brand,
  navCta,
  navStatus = DEFAULT_NAV_STATUS,
  name,
  intro,
  portrait,
  stageLayouts,
  discs = EMPTY_DISCS,
  discCard = DEFAULT_DISC_CARD,
  letter,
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
  const resolvedStageLayouts = useMemo<HeroResponsiveLayouts>(() => {
    if (stageLayouts) return stageLayouts
    return {
      desktop: {
        imageScale: portrait?.scale ?? 1,
        imageOffsetX: portrait?.offsetX ?? 0,
        imageOffsetY: portrait?.offsetY ?? 0,
        imageLayer: portrait?.layer ?? 'front',
        word1Scale: name.word1Scale ?? 1,
        word1OffsetX: name.word1OffsetX ?? 0,
        word1OffsetY: name.word1OffsetY ?? 0,
        word2Scale: name.word2Scale ?? 1,
        word2OffsetX: name.word2OffsetX ?? 0,
        word2OffsetY: name.word2OffsetY ?? 0,
      },
      tablet: { ...DEFAULT_HERO_STAGE_LAYOUT },
      mobile: { ...DEFAULT_HERO_STAGE_LAYOUT },
    }
  }, [stageLayouts, portrait, name])

  const value = useMemo<HeroContextValue>(
    () => ({
      BRAND: brand,
      NAV_CTA: navCta,
      NAV_STATUS: navStatus,
      NAME: name,
      INTRO: intro,
      IMAGES: { portrait },
      STAGE_LAYOUTS: resolvedStageLayouts,
      DISCS: discs,
      DISC_CARD: discCard,
      LETTER: letter ?? EMPTY_LETTER,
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
    }),
    [
      brand,
      navCta,
      navStatus,
      name,
      intro,
      portrait,
      resolvedStageLayouts,
      discs,
      discCard,
      letter,
      reducedMotion,
      onSelectSongFilter,
      onNavigate,
      onOpenAdmin,
      isAdminLoggedIn,
      editMode,
      onEditSection,
      onSaveHeroModel,
    ]
  )

  return (
    <HeroContext.Provider value={value}>
      <HeroStyles />
      <div data-slot="taeoh-hero" className={cn('bg-ea-page w-full', className)}>
        <HeroStage />
      </div>
    </HeroContext.Provider>
  )
})

export default TaeohHero
