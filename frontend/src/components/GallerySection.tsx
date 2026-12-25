import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { HandwritingHighlightBadge } from '@/components/HandwritingHighlightBadge'
import { ScrollReveal } from '@/components/ScrollReveal'
import {
  COLLECTION_ASPECT,
  COLLECTION_CONTOUR_LENGTHS,
  COLLECTION_CONTOURS,
  COLLECTION_FULL_PATH,
  COLLECTION_VIEWBOX,
  QUILL_FEATHER_FILL,
  QUILL_NIB_FILL,
  QUILL_STROKE_LENGTHS,
  QUILL_STROKES,
} from '@/data/collectionHeadingPaths'
import { DEFAULT_GALLERY_PLACEHOLDERS, DEFAULT_SITE_COPY, type SiteCopy } from '@/data/siteCopy'
import type { GalleryItem, GalleryItemPayload } from '@/types'
import { useSectionInView } from '@/lib/useInView'
import { cn } from '@/lib/utils'

const PhotoUploader = lazy(() =>
  import('@/components/PhotoUploader').then(mod => ({ default: mod.PhotoUploader }))
)

interface GallerySectionProps {
  items: GalleryItem[]
  siteCopy?: SiteCopy
  isAdminLoggedIn?: boolean
  onCreateItem?: (payload: GalleryItemPayload) => Promise<GalleryItem>
  onUpdateItem?: (id: string, payload: GalleryItemPayload) => Promise<GalleryItem>
  onDeleteItem?: (id: string) => Promise<void>
}

interface HangSlot {
  dropDesktop: number
  dropMobile: number
  tilt: number
}

// Uniform classic Polaroid 600 dimensions on every frame with a calm, gentle wave of drop heights & tilts
const HANG_SLOTS: readonly HangSlot[] = [
  { dropDesktop: 22, dropMobile: 16, tilt: -1.4 },
  { dropDesktop: 34, dropMobile: 25, tilt: 1.2 },
  { dropDesktop: 26, dropMobile: 19, tilt: -0.9 },
  { dropDesktop: 38, dropMobile: 28, tilt: 1.5 },
  { dropDesktop: 24, dropMobile: 17, tilt: -1.2 },
  { dropDesktop: 32, dropMobile: 23, tilt: 1.0 },
] as const

const APPLE_EASE = [0.22, 1, 0.36, 1] as const

const CollectionHandwritingTitle = memo(function CollectionHandwritingTitle({
  prefersReduced,
}: {
  prefersReduced: boolean
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden
  )
  const [revealed, setRevealed] = useState(prefersReduced)
  const [phase, setPhase] = useState<'hidden' | 'writing' | 'fading'>(() =>
    prefersReduced ? 'writing' : 'hidden'
  )

  useEffect(() => {
    if (prefersReduced) {
      setRevealed(true)
      setPhase('writing')
      return undefined
    }
    const el = hostRef.current
    if (!el) return undefined

    const rect = el.getBoundingClientRect()
    if (rect.top <= window.innerHeight * 0.98 && rect.bottom >= 0) {
      setInView(true)
    }

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return undefined
    }

    const obs = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          setInView(entry.isIntersecting)
        }
      },
      { threshold: 0.1 }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [prefersReduced])

  useEffect(() => {
    if (prefersReduced) return undefined
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [prefersReduced])

  const contourCount = COLLECTION_CONTOURS.length
  const writeDuration = 1.28
  const writeDelay = 0.08
  const eachContour = (writeDuration / contourCount) * 2.4

  // Smooth write -> 5s hold -> gentle ink fade -> rewrite loop (pauses off-screen & when tab hidden)
  useEffect(() => {
    if (prefersReduced) {
      setRevealed(true)
      setPhase('writing')
      return undefined
    }
    if (!inView || !tabVisible) return undefined

    let raf1 = 0
    let raf2 = 0
    let timer = 0

    if (phase === 'hidden') {
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setRevealed(true)
          setPhase('writing')
        })
      })
    } else if (phase === 'writing') {
      // Total write duration including ink flourish & bird quill (~2.05s) + 5000ms hold
      const totalWriteMs = Math.round(
        (writeDelay + writeDuration * 0.86 + QUILL_STROKES.length * 0.078 + 0.34) * 1000
      )
      timer = window.setTimeout(() => {
        setPhase('fading')
      }, totalWriteMs + 5000)
    } else if (phase === 'fading') {
      timer = window.setTimeout(() => {
        setPhase('hidden')
      }, 380)
    }

    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      window.clearTimeout(timer)
    }
  }, [prefersReduced, inView, tabVisible, phase, writeDuration, writeDelay])

  const isWriting = phase === 'writing'
  const isFading = phase === 'fading'
  const drawn = isWriting || isFading

  return (
    <div ref={hostRef} className="mb-7 flex flex-col items-center text-center not-italic sm:mb-9 lg:mb-10">
      <h2 className="font-serif-display flex flex-wrap items-baseline justify-center gap-x-[0.34em] gap-y-2 text-[clamp(30px,6.8vw,54px)] leading-[1.05] font-extrabold tracking-[-0.025em]">
        <span className="text-white not-italic [text-shadow:2px_2.5px_0_#1b1629,0_8px_18px_rgba(24,16,44,0.22)]">
          Polaroid
        </span>

        {/* High-contrast bright paper highlight swipe + live-inked Playfair calligraphy + TAeOH Bird Quill */}
        <span className="relative inline-block pr-[0.18em] pl-[0.22em]">
          <span
            aria-hidden="true"
            className="gallery-highlight-swipe pointer-events-none absolute inset-x-0 top-[0.23em] bottom-[-0.03em] z-0 rounded-[6px]"
            style={{
              transform: revealed ? 'rotate(-1deg) scaleX(1)' : 'rotate(-1deg) scaleX(0)',
              transition: prefersReduced ? 'none' : undefined,
            }}
          />

          <svg
            viewBox={COLLECTION_VIEWBOX}
            role="img"
            aria-label="Collection"
            className="relative z-10 inline-block overflow-visible text-[#171421]"
            style={{
              height: '1.14em',
              width: `calc(1.14em * ${COLLECTION_ASPECT.toFixed(4)})`,
              verticalAlign: '-0.14em',
            }}
          >
            <defs>
              <linearGradient id="taeoh-quill-plume" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="58%" stopColor="#f6f1fc" />
                <stop offset="100%" stopColor="#e5dcf5" />
              </linearGradient>
            </defs>

            <g
              style={{
                opacity: isFading || phase === 'hidden' ? 0 : 1,
                transition: isFading && !prefersReduced ? 'opacity 0.36s ease-out' : 'none',
              }}
            >
              {/* Unified filled silhouette fades in cleanly once contours cross the word (keeps counters crisp) */}
              <path
                d={COLLECTION_FULL_PATH}
                fill="currentColor"
                stroke="none"
                style={{
                  opacity: drawn ? 1 : 0,
                  transition:
                    isWriting && !prefersReduced
                      ? `opacity 0.44s ease-out ${(writeDelay + writeDuration * 0.68).toFixed(3)}s`
                      : 'none',
                }}
              />

              {/* Per-contour progressive left-to-right calligraphy pen strokes */}
              {COLLECTION_CONTOURS.map((d, i) => {
                const len = (COLLECTION_CONTOUR_LENGTHS[i] || 120) + 2
                const start = writeDelay + (i / contourCount) * writeDuration
                return (
                  <path
                    key={`c-${i}`}
                    d={d}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.15}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      strokeDasharray: len,
                      strokeDashoffset: drawn ? 0 : len,
                      transition:
                        isWriting && !prefersReduced
                          ? `stroke-dashoffset ${eachContour.toFixed(3)}s ease-out ${start.toFixed(3)}s`
                          : 'none',
                    }}
                  />
                )
              })}

              {/* Subtle pearl-white to lavender feather body shading (makes upper plume pop cleanly over lavender wall) */}
              <path
                d={QUILL_FEATHER_FILL}
                fill="url(#taeoh-quill-plume)"
                stroke="none"
                style={{
                  opacity: drawn ? 1 : 0,
                  transition:
                    isWriting && !prefersReduced
                      ? `opacity 0.36s ease-out ${(writeDelay + writeDuration * 0.88 + 0.34).toFixed(3)}s`
                      : 'none',
                }}
              />

              {/* Crisp dark ink-dipped calligraphy nib tip */}
              <path
                d={QUILL_NIB_FILL}
                fill="currentColor"
                stroke="none"
                style={{
                  opacity: drawn ? 1 : 0,
                  transition:
                    isWriting && !prefersReduced
                      ? `opacity 0.28s ease-out ${(writeDelay + writeDuration * 0.88 + 0.24).toFixed(3)}s`
                      : 'none',
                }}
              />

              {/* Hand-drawn curling ink tail & Bird Quill feather sketching itself at the end */}
              {QUILL_STROKES.map((d, i) => {
                const len = (QUILL_STROKE_LENGTHS[i] || 60) + 2
                const strokeW = i === 1 ? 2.9 : i === 0 ? 2.55 : i <= 3 ? 2.35 : 1.55
                const start = writeDelay + writeDuration * 0.86 + i * 0.078
                const dur = i <= 3 ? 0.34 : 0.22
                return (
                  <path
                    key={`q-${i}`}
                    d={d}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{
                      strokeDasharray: len,
                      strokeDashoffset: drawn ? 0 : len,
                      transition:
                        isWriting && !prefersReduced
                          ? `stroke-dashoffset ${dur.toFixed(3)}s cubic-bezier(0.22, 1, 0.36, 1) ${start.toFixed(3)}s`
                          : 'none',
                    }}
                  />
                )
              })}
            </g>
          </svg>
        </span>
      </h2>

      <p className="mt-3 text-[12px] font-medium tracking-[0.03em] text-white/90 sm:text-[13px]">
        Tap any Polaroid to inspect
      </p>
    </div>
  )
})

interface PolaroidWireMarqueeProps {
  items: GalleryItem[]
  paused: boolean
  prefersReduced: boolean
  onSelect: (id: string) => void
}

const PolaroidWireMarquee = memo(function PolaroidWireMarquee({
  items,
  paused,
  prefersReduced,
  onSelect,
}: PolaroidWireMarqueeProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const firstCopyRef = useRef<HTMLDivElement>(null)

  const offsetRef = useRef(0)
  const velRef = useRef(0)
  const halfWidthRef = useRef(0)
  const hoveringRef = useRef(false)
  const keyboardFocusedRef = useRef(false)
  const draggingRef = useRef(false)
  const suppressClickUntilRef = useRef(0)
  const cleanupDragRef = useRef<(() => void) | null>(null)
  const [isDraggingUi, setIsDraggingUi] = useState(false)

  useEffect(() => () => cleanupDragRef.current?.(), [])

  // Always repeat exact whole cycles with even total length so alternating White/Black editions
  // never collide and no artwork ever sits beside itself at the wrap seam
  const cycleItems = useMemo(() => {
    if (items.length === 0) return []
    let repeats = Math.max(1, Math.ceil(6 / items.length))
    if ((items.length * repeats) % 2 === 1) repeats += 1
    const out: GalleryItem[] = []
    for (let r = 0; r < repeats; r++) {
      for (const item of items) out.push(item)
    }
    return out
  }, [items])

  const applyTransform = useCallback(() => {
    const track = trackRef.current
    if (!track) return
    const w = halfWidthRef.current
    if (w > 0) {
      offsetRef.current = ((offsetRef.current % w) + w) % w
    }
    track.style.transform = `translate3d(${-offsetRef.current.toFixed(2)}px, 0, 0)`
  }, [])

  // Measure exact sub-pixel width of one full cycle so wrapping is 100% seamless at any screen size
  useEffect(() => {
    const el = firstCopyRef.current
    if (!el) return undefined

    const measure = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0) {
        halfWidthRef.current = rect.width
        applyTransform()
      }
    }

    measure()
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure)
      ro.observe(el)
    }
    window.addEventListener('resize', measure, { passive: true })
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [cycleItems, applyTransform])

  // Silky 60/120Hz GPU compositor loop with smooth hover deceleration & flick inertia (0 React renders/frame)
  useEffect(() => {
    if (paused || cycleItems.length === 0) return undefined

    let rafId = 0
    let lastTs = performance.now()
    let tabHidden = document.hidden

    const onVisChange = () => {
      tabHidden = document.hidden
      if (!tabHidden) lastTs = performance.now()
    }
    document.addEventListener('visibilitychange', onVisChange)

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick)
      if (tabHidden) return

      const dt = Math.min(Math.max((now - lastTs) / 1000, 0), 0.05)
      lastTs = now

      if (!draggingRef.current) {
        const isSmall = window.innerWidth < 640
        const cruiseSpeed = prefersReduced ? 0 : isSmall ? 28 : 36
        const targetVel = hoveringRef.current || keyboardFocusedRef.current ? 0 : cruiseSpeed

        const isCoasting = Math.abs(velRef.current - targetVel) > 95
        const damping = 1 - Math.exp(-(isCoasting ? 4.4 : 7.5) * dt)
        velRef.current += (targetVel - velRef.current) * damping

        // Snap microscopic residual velocity cleanly to 0 when stopped
        if (targetVel === 0 && Math.abs(velRef.current) < 0.25) {
          velRef.current = 0
        }

        if (velRef.current !== 0) {
          offsetRef.current += velRef.current * dt
          applyTransform()
        }
      }
    }

    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      document.removeEventListener('visibilitychange', onVisChange)
    }
  }, [paused, prefersReduced, cycleItems.length, applyTransform])

  // Native touch swipe/flick with strict axis locking so vertical page scroll stays 100% native on iOS/Android
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined

    let active = false
    let axis: 'none' | 'x' | 'y' = 'none'
    let startX = 0
    let startY = 0
    let lastX = 0
    let lastTime = 0
    let flingVel = 0

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      active = true
      axis = 'none'
      startX = t.clientX
      startY = t.clientY
      lastX = t.clientX
      lastTime = performance.now()
      flingVel = 0
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 1) return
      const t = e.touches[0]
      const totalDx = t.clientX - startX
      const totalDy = t.clientY - startY

      if (axis === 'none') {
        if (Math.abs(totalDx) > 7 && Math.abs(totalDx) > Math.abs(totalDy) * 1.15) {
          axis = 'x'
          draggingRef.current = true
        } else if (Math.abs(totalDy) > 7 && Math.abs(totalDy) >= Math.abs(totalDx)) {
          axis = 'y'
          return
        } else {
          return
        }
      }

      if (axis === 'y') return

      e.preventDefault()
      const now = performance.now()
      const dt = Math.max((now - lastTime) / 1000, 0.004)
      const dx = t.clientX - lastX
      lastX = t.clientX
      lastTime = now

      offsetRef.current -= dx
      applyTransform()

      const instantVel = Math.max(-1400, Math.min(1400, -dx / dt))
      flingVel = flingVel * 0.45 + instantVel * 0.55
    }

    const endTouch = () => {
      if (!active) return
      active = false
      if (axis === 'x') {
        draggingRef.current = false
        velRef.current = flingVel
        suppressClickUntilRef.current = performance.now() + 260
      }
      axis = 'none'
    }

    stage.addEventListener('touchstart', onTouchStart, { passive: true })
    stage.addEventListener('touchmove', onTouchMove, { passive: false })
    stage.addEventListener('touchend', endTouch, { passive: true })
    stage.addEventListener('touchcancel', endTouch, { passive: true })

    return () => {
      stage.removeEventListener('touchstart', onTouchStart)
      stage.removeEventListener('touchmove', onTouchMove)
      stage.removeEventListener('touchend', endTouch)
      stage.removeEventListener('touchcancel', endTouch)
    }
  }, [applyTransform])

  // Desktop mouse drag-to-scrub (leaves clicks < 6px instant and crisp)
  const handleMousePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return

    const startX = e.clientX
    let lastX = e.clientX
    let lastTime = performance.now()
    let moved = false
    let flingVel = 0

    const onMove = (ev: PointerEvent) => {
      const totalDx = ev.clientX - startX
      if (!moved) {
        if (Math.abs(totalDx) < 6) return
        moved = true
        draggingRef.current = true
        setIsDraggingUi(true)
      }
      const now = performance.now()
      const dt = Math.max((now - lastTime) / 1000, 0.004)
      const dx = ev.clientX - lastX
      lastX = ev.clientX
      lastTime = now

      offsetRef.current -= dx
      applyTransform()

      const instantVel = Math.max(-1400, Math.min(1400, -dx / dt))
      flingVel = flingVel * 0.45 + instantVel * 0.55
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      cleanupDragRef.current = null
      if (moved) {
        draggingRef.current = false
        setIsDraggingUi(false)
        velRef.current = flingVel
        suppressClickUntilRef.current = performance.now() + 220
      }
    }

    cleanupDragRef.current?.()
    cleanupDragRef.current = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      draggingRef.current = false
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const handleCardClick = (id: string) => {
    if (performance.now() < suppressClickUntilRef.current) return
    onSelect(id)
  }

  if (cycleItems.length === 0) return null

  return (
    <div
      ref={stageRef}
      onPointerEnter={e => {
        if (e.pointerType === 'mouse') hoveringRef.current = true
      }}
      onPointerLeave={e => {
        if (e.pointerType === 'mouse') hoveringRef.current = false
      }}
      onFocusCapture={e => {
        try {
          if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) {
            keyboardFocusedRef.current = true
          }
        } catch {
          // Ignore unsupported selector engines
        }
      }}
      onBlurCapture={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          keyboardFocusedRef.current = false
        }
      }}
      onPointerDown={handleMousePointerDown}
      className={cn(
        'gallery-exhibition-wall gallery-wire-stage relative w-full overflow-hidden pt-[28px] pb-11 sm:pt-[36px] sm:pb-14',
        isDraggingUi ? 'cursor-grabbing' : 'cursor-grab'
      )}
    >
      {/* Top Twilight Starlight Prism light frame + hovering ambient glow (zero-blur GPU-composited) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-30 w-full overflow-hidden"
      >
        <div className="h-[1px] w-full bg-[#2b1e47]/65" />
        <div className="animate-prism gallery-prism-ribbon h-[4px] w-[200%] sm:h-[4.5px]" />
        <div
          className="pointer-events-none absolute top-[5px] left-1/2 h-11 w-full max-w-[1040px] -translate-x-1/2 opacity-85"
          style={{
            background:
              'radial-gradient(ellipse 56% 100% at 50% 0%, rgba(90, 66, 138, 0.26) 0%, rgba(141, 152, 222, 0.18) 42%, rgba(226, 184, 232, 0.1) 68%, transparent 88%)',
          }}
        />
      </div>

      {/* Bottom Twilight Starlight Prism light frame (reverse glide) + upward hovering glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 w-full overflow-hidden"
      >
        <div
          className="pointer-events-none absolute bottom-[5px] left-1/2 h-11 w-full max-w-[1040px] -translate-x-1/2 opacity-80"
          style={{
            background:
              'radial-gradient(ellipse 56% 100% at 50% 100%, rgba(90, 66, 138, 0.24) 0%, rgba(226, 184, 232, 0.18) 42%, rgba(141, 152, 222, 0.1) 68%, transparent 88%)',
          }}
        />
        <div className="animate-prism-reverse gallery-prism-ribbon h-[4px] w-[200%] sm:h-[4.5px]" />
        <div className="h-[1px] w-full bg-[#2b1e47]/65" />
      </div>

      {/* Taut full-width matte-charcoal studio gallery wire */}
      <div
        aria-hidden="true"
        className="gallery-wire-rail pointer-events-none absolute inset-x-0 top-[32px] z-[1] h-[2.5px] sm:top-[40px]"
      />

      {/* Soft sunlit lavender-pearl edge fades melting Polaroids smoothly into the gallery wall */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-20 w-7 bg-gradient-to-r from-[#f4f0fa] via-[#f4f0fa]/82 to-transparent sm:w-16 lg:w-28"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-20 w-7 bg-gradient-to-l from-[#f4f0fa] via-[#f4f0fa]/82 to-transparent sm:w-16 lg:w-28"
      />

      {/* 3 identical cycles guarantee zero blank right edges even on 2560px–3440px ultrawide screens */}
      <div ref={trackRef} className="gallery-wire-track relative z-[2] flex w-max items-start">
        {[0, 1, 2].map(loopCopy => (
          <div
            key={loopCopy}
            ref={loopCopy === 0 ? firstCopyRef : undefined}
            aria-hidden={loopCopy > 0 ? true : undefined}
            className="flex shrink-0 items-start gap-5 pr-5 sm:gap-8 sm:pr-8 lg:gap-10 lg:pr-10"
          >
            {cycleItems.map((item, idx) => {
              // Avoid two identical drop heights meeting at the seam when cycle length is 6k + 1
              const slotIdx =
                idx === cycleItems.length - 1 && idx % HANG_SLOTS.length === 0
                  ? 3
                  : idx % HANG_SLOTS.length
              const slot = HANG_SLOTS[slotIdx]
              const isBlackEdition = idx % 2 === 1

              return (
                <button
                  key={`${loopCopy}-${item.id}-${idx}`}
                  type="button"
                  tabIndex={loopCopy > 0 ? -1 : 0}
                  onClick={() => handleCardClick(item.id)}
                  onDragStart={e => e.preventDefault()}
                  className="gallery-hang-item group relative flex w-[184px] shrink-0 cursor-pointer flex-col items-center text-center not-italic focus-visible:outline-none sm:w-[224px] lg:w-[242px]"
                >
                  {/* Matte-black anodized studio rail slider hugging the wire */}
                  <span aria-hidden="true" className="relative z-10 flex flex-col items-center">
                    <span className="gallery-clip-slider block h-[11px] w-[7px] rounded-[2.5px]" />
                    <span className="-mt-[1px] block h-[5px] w-[5px] rounded-full border border-[#3a334c] bg-[#f4f0fa] shadow-xs" />
                  </span>

                  {/* Pivoting Pendulum Assembly: Steel V-wire + Darkroom Clip + Uniform Polaroid stay geometrically locked */}
                  <span
                    className="gallery-hang-pendulum flex w-full flex-col items-center"
                    style={{
                      ['--polaroid-tilt' as string]: `${slot.tilt}deg`,
                      ['--wire-drop' as string]: `${slot.dropDesktop}px`,
                      ['--wire-drop-mobile' as string]: `${slot.dropMobile}px`,
                    }}
                  >
                    {/* Crisp braided graphite-silver steel V-wire clearly readable against the sunlit gallery wall */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="gallery-hang-wire -mt-[1px] w-[92px] overflow-visible sm:w-[106px]"
                    >
                      <line
                        x1="50"
                        y1="0"
                        x2="32"
                        y2="100"
                        stroke="rgba(255,255,255,0.72)"
                        strokeWidth="2.1"
                        vectorEffect="non-scaling-stroke"
                      />
                      <line
                        x1="50"
                        y1="0"
                        x2="68"
                        y2="100"
                        stroke="rgba(255,255,255,0.72)"
                        strokeWidth="2.1"
                        vectorEffect="non-scaling-stroke"
                      />
                      <line
                        x1="50"
                        y1="0"
                        x2="32"
                        y2="100"
                        stroke="rgba(46,38,66,0.56)"
                        strokeWidth="1.15"
                        vectorEffect="non-scaling-stroke"
                      />
                      <line
                        x1="50"
                        y1="0"
                        x2="68"
                        y2="100"
                        stroke="rgba(46,38,66,0.56)"
                        strokeWidth="1.15"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>

                    {/* Matte-Black & Silver Darkroom Spring Clip gripping the Polaroid top edge */}
                    <span
                      aria-hidden="true"
                      className="relative z-10 -mt-[2px] -mb-[8px] flex flex-col items-center"
                    >
                      <span className="gallery-clip-bar block h-[4.5px] w-[40px] rounded-full sm:w-[46px]" />
                      <span className="gallery-clip-jaw -mt-[1px] flex h-[10px] w-[22px] items-center justify-center rounded-b-[3px] sm:w-[26px]">
                        <span className="block h-[1px] w-[10px] rounded-full bg-white/45" />
                      </span>
                    </span>

                    {/* Uniform Polaroid 600 Cardstock — Alternating Classic Pearl-White & Black-Frame Edition */}
                    <span
                      className={cn(
                        'gallery-hang-card flex w-full flex-col rounded-[5px] p-2.5 pb-4 group-focus-visible:ring-2 group-focus-visible:ring-[#8d72b5] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#f4f0fa] sm:p-3.5 sm:pb-5',
                        isBlackEdition ? 'gallery-hang-card--black' : 'gallery-hang-card--white'
                      )}
                    >
                      {/* Photographic Film-Gate Inner Bezel */}
                      <span
                        className={cn(
                          'block w-full rounded-[3px] p-[1.5px]',
                          isBlackEdition ? 'bg-white/14' : 'bg-[#1c1926]'
                        )}
                      >
                        <span className="gallery-polaroid-photo relative block aspect-square w-full overflow-hidden rounded-[1.5px] bg-[#14121b]">
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            loading={loopCopy === 0 ? 'eager' : 'lazy'}
                            decoding="async"
                            draggable={false}
                            className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.045]"
                          />
                          {/* Realistic angled Polaroid photographic emulsion sheen */}
                          <span
                            aria-hidden="true"
                            className="gallery-polaroid-glare pointer-events-none absolute inset-0 opacity-70"
                          />
                        </span>
                      </span>

                      {/* Clean, Symmetrical Centered Polaroid Chin (Title + Artist only — zero clutter numbers) */}
                      <span className="mt-2.5 flex flex-col items-center px-1 text-center sm:mt-3.5">
                        <span
                          className={cn(
                            'block w-full truncate text-[12.5px] leading-snug font-semibold tracking-[-0.015em] sm:text-[14px]',
                            isBlackEdition ? 'text-[#f6f4fb]' : 'text-[#1b1824]'
                          )}
                        >
                          {item.title}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 block w-full truncate text-[11px] font-medium tracking-[-0.005em] sm:mt-1 sm:text-[11.5px]',
                            isBlackEdition ? 'text-[#c9b7e6]' : 'text-[#6c5f85]'
                          )}
                        >
                          {item.artist}
                        </span>
                      </span>
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
})

export const GallerySection = memo(function GallerySection({
  items,
  siteCopy = DEFAULT_SITE_COPY,
  isAdminLoggedIn = false,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
}: GallerySectionProps) {
  const { ref: sectionRef, inView } = useSectionInView<HTMLElement>()
  const prefersReduced = useReducedMotion()

  const isUsingPlaceholders = items.length === 0
  const displayItems = useMemo(
    () => (isUsingPlaceholders ? DEFAULT_GALLERY_PLACEHOLDERS : items),
    [isUsingPlaceholders, items]
  )

  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Admin editor sheet state
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftArtist, setDraftArtist] = useState('')
  const [draftArtistUrl, setDraftArtistUrl] = useState('')
  const [draftDescription, setDraftDescription] = useState('')
  const [draftImageUrl, setDraftImageUrl] = useState('/images/Body.jpg')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [previewMode, setPreviewMode] = useState<'carousel' | 'collection'>('carousel')
  const [previewTone, setPreviewTone] = useState<'white' | 'black'>('white')
  const [previewSlot, setPreviewSlot] = useState<'wide' | 'compact'>('wide')

  const selectedIndex = useMemo(
    () => (selectedId ? displayItems.findIndex(i => i.id === selectedId) : -1),
    [displayItems, selectedId]
  )
  const selectedItem = selectedIndex >= 0 ? displayItems[selectedIndex] : null

  const stepSelected = useCallback(
    (delta: -1 | 1) => {
      if (displayItems.length <= 1 || selectedIndex < 0) return
      const nextIdx = (selectedIndex + delta + displayItems.length) % displayItems.length
      setSelectedId(displayItems[nextIdx].id)
    },
    [displayItems, selectedIndex]
  )

  // Keyboard navigation for Spotlight Lightbox & Admin Sheet
  useEffect(() => {
    if (!selectedItem && !editorOpen) return undefined
    const onKeyDown = (e: KeyboardEvent) => {
      if (editorOpen) {
        if (e.key === 'Escape' && !saving) setEditorOpen(false)
        return
      }
      if (e.key === 'Escape') setSelectedId(null)
      else if (e.key === 'ArrowRight') stepSelected(1)
      else if (e.key === 'ArrowLeft') stepSelected(-1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedItem, editorOpen, saving, stepSelected])

  // Lock body scroll cleanly while Lightbox or Admin Sheet is open
  useEffect(() => {
    if (!selectedItem && !editorOpen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [selectedItem, editorOpen])

  const openAddSheet = () => {
    setEditingItem(null)
    setDraftTitle('')
    setDraftArtist('')
    setDraftArtistUrl('')
    setDraftDescription('')
    setDraftImageUrl('/images/Body.jpg')
    setFormError(null)
    setConfirmDelete(false)
    setEditorOpen(true)
  }

  const openEditSheet = (item: GalleryItem) => {
    setSelectedId(null)
    setEditingItem(item)
    setDraftTitle(item.title)
    setDraftArtist(item.artist)
    setDraftArtistUrl(item.artistUrl || '')
    setDraftDescription(item.description || '')
    setDraftImageUrl(item.imageUrl)
    setFormError(null)
    setConfirmDelete(false)
    setEditorOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    const title = draftTitle.trim()
    const artist = draftArtist.trim()
    const artistUrl = draftArtistUrl.trim()
    const description = draftDescription.trim()
    const imageUrl = draftImageUrl.trim()

    if (!title) {
      setFormError('Please enter a title for this fan art.')
      return
    }
    if (!artist) {
      setFormError('Please enter who drew this fan art (artist name or @handle).')
      return
    }
    if (!imageUrl) {
      setFormError('Please upload a photo or paste an image URL.')
      return
    }
    if (artistUrl && !/^https?:\/\/\S+$/.test(artistUrl)) {
      setFormError('Artist link must start with https:// or http:// (or leave blank).')
      return
    }

    setSaving(true)
    setFormError(null)
    try {
      const payload: GalleryItemPayload = {
        title,
        artist,
        artistUrl,
        description,
        imageUrl,
      }
      if (editingItem && onUpdateItem) {
        await onUpdateItem(editingItem.id, payload)
      } else if (onCreateItem) {
        await onCreateItem(payload)
      }
      setEditorOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save artwork. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!editingItem || !onDeleteItem || saving) return
    setSaving(true)
    setFormError(null)
    try {
      await onDeleteItem(editingItem.id)
      setEditorOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not delete artwork.')
    } finally {
      setSaving(false)
    }
  }

  const canAdminManage = Boolean(isAdminLoggedIn && onCreateItem)
  const marqueePaused = Boolean(selectedItem || editorOpen || !inView)
  const isRealSavedItem = Boolean(editingItem && /^\d+$/.test(editingItem.id))

  return (
    <section
      ref={sectionRef}
      id="gallery"
      data-offscreen={inView ? undefined : 'true'}
      className="min-h-[calc(100svh-56px)] overflow-x-clip bg-[#a288c7] pt-10 pb-14 text-white sm:pt-12 sm:pb-18 lg:pt-14 lg:pb-20"
    >
      {/* 1. Editorial Header (symmetrically balanced above the prism-framed Polaroid wall) */}
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        <div className="mb-7 flex flex-col gap-4 sm:mb-9 lg:mb-10 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4 sm:gap-y-1">
              <h1 className="font-impact text-[clamp(44px,7vw,92px)] leading-[0.9] tracking-[0.01em] text-white uppercase [text-shadow:0.06em_0.06em_0_#1d1d1f,0_10px_22px_rgba(29,29,31,0.28)]">
                {siteCopy.galleryPageTitle}
              </h1>
              <span className="font-script inline-flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[23px] leading-tight font-bold text-white select-none sm:text-[clamp(25px,3.2vw,33px)]">
                <span>Starlight</span>
                <HandwritingHighlightBadge text="Polaroids" variant="paper" />
              </span>
            </div>
            {isUsingPlaceholders && canAdminManage && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3.5 py-1 text-[11.5px] font-semibold text-white not-italic">
                <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Showing placeholder Polaroids — tap Add Fan Art to publish your real gallery</span>
              </p>
            )}
          </div>

          <div className="flex flex-col items-start gap-3 md:items-end">
            <p className="max-w-md text-sm leading-relaxed text-white/90 md:text-right">
              {siteCopy.galleryPageSubtitle}
            </p>
            {canAdminManage && (
              <button
                type="button"
                onClick={openAddSheet}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-xs font-bold tracking-[0.1em] text-[#1d1d1f] uppercase not-italic shadow-[3.5px_3.5px_0px_#1d1d1f] transition hover:-translate-y-0.5 hover:bg-[#1d1d1f] hover:text-white active:translate-y-0 active:scale-[0.98]"
              >
                <PlusIcon className="h-4 w-4 text-[#a288c7]" />
                <span>Add Fan Art</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Hanging Polaroid Sunlit Gallery Wall (prism-framed + 60/120Hz GPU glide + touch swipe) */}
      {displayItems.length > 0 && (
        <div className="mb-10 w-full sm:mb-12 lg:mb-14">
          <PolaroidWireMarquee
            items={displayItems}
            paused={marqueePaused}
            prefersReduced={Boolean(prefersReduced)}
            onSelect={setSelectedId}
          />
        </div>
      )}

      {/* 3. Polaroid Collection — Live-Written Calligraphic Heading + Bird Quill + Alternating Bento Grid */}
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        <CollectionHandwritingTitle prefersReduced={Boolean(prefersReduced)} />

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
          {displayItems.map((item, idx) => {
            const total = displayItems.length
            const isOddLast = idx === total - 1 && total % 2 === 1
            const isWideSlot = !isOddLast && (idx % 4 === 0 || idx % 4 === 3)
            const spanClass = isOddLast
              ? 'md:col-span-3'
              : isWideSlot
                ? 'md:col-span-2'
                : 'md:col-span-1'

            return (
              <ScrollReveal
                key={item.id}
                delay={Math.min((idx % 2) * 70, 140)}
                scale
                disabled={idx < 2}
                className={cn('flex flex-col', spanClass)}
              >
                <article
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(item.id)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setSelectedId(item.id)
                    }
                  }}
                  className="group relative flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-[22px] border-2 border-[#1d1d1f] bg-white p-3 pb-4 text-left not-italic shadow-[6px_6px_0px_#1d1d1f] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:shadow-[10px_10px_0px_#1d1d1f] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none active:scale-[0.99] md:h-[360px] lg:h-[405px]"
                >
                  {/* Polaroid Photo Window: Uniform 4:3 on mobile, equal row height (wide 2-col / square 1-col) on md+ */}
                  <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-[14px] border border-[#1d1d1f]/10 bg-[#16151a] md:aspect-auto md:min-h-0 md:flex-1 md:shrink">
                    <img
                      src={item.imageUrl}
                      alt={`${item.title} by ${item.artist}`}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.045]"
                    />
                    {/* Subtle LayoutGrid-style reveal hint on hover */}
                    <div className="pointer-events-none absolute inset-0 flex items-end justify-between bg-gradient-to-t from-[#12101a]/75 via-[#12101a]/15 to-transparent p-3.5 opacity-0 transition-opacity duration-250 group-hover:opacity-100">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold tracking-[0.06em] text-[#1d1d1f] uppercase shadow-sm">
                        <SparklesIcon className="h-3 w-3 text-[#a288c7]" />
                        <span>Inspect Polaroid</span>
                      </span>
                    </div>

                    {/* Admin 1-Tap Edit Pill */}
                    {canAdminManage && (
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation()
                          openEditSheet(item)
                        }}
                        className="absolute top-2.5 right-2.5 z-10 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#1d1d1f]/15 bg-white/95 px-3 text-[11px] font-bold tracking-[0.05em] text-[#6f5894] uppercase shadow-md transition hover:bg-[#1d1d1f] hover:text-white active:scale-95"
                      >
                        <PencilIcon className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>

                  {/* Polaroid Chin: Uniform fixed height across wide & compact tiles so row baselines stay pixel-aligned */}
                  <div className="mt-3.5 flex shrink-0 flex-col px-1">
                    <h3 className="truncate text-[16px] leading-snug font-bold tracking-[-0.015em] text-[#1d1d1f]">
                      {item.title}
                    </h3>

                    <p className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6f5894]">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a288c7]" aria-hidden="true" />
                      <span className="truncate">Art by {item.artist}</span>
                    </p>

                    <p className="mt-1.5 line-clamp-2 min-h-[2.6em] text-[13px] leading-relaxed text-[#5c5c64] md:line-clamp-1 md:min-h-[1.5em]">
                      {item.description || 'Fan art shared in the TAeOH Starlight Polaroid collection.'}
                    </p>
                  </div>
                </article>
              </ScrollReveal>
            )
          })}
        </div>
      </div>

      {/* 4. Uniform Spotlight Polaroid Lightbox (Locked Identical Size Across All Artworks, Zero Numbers) */}
      <AnimatePresence>
        {selectedItem && (
          <m.div
            key="gallery-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedItem.title} by ${selectedItem.artist}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.22 }}
            onClick={() => setSelectedId(null)}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0d0b14]/78 p-3 backdrop-blur-sm sm:p-6"
          >
            <m.div
              key="gallery-lightbox-card"
              initial={prefersReduced ? false : { opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: prefersReduced ? 0 : 0.28, ease: APPLE_EASE }}
              onClick={e => e.stopPropagation()}
              className="relative flex h-[min(86svh,620px)] w-full max-w-[760px] flex-col overflow-hidden rounded-[26px] border-2 border-[#1d1d1f] bg-white p-3.5 pb-4 text-left not-italic shadow-[8px_8px_0px_#a288c7,0_32px_80px_-20px_rgba(0,0,0,0.55)] sm:h-[min(86svh,680px)] sm:p-5"
            >
              {/* Fixed-Size Uncropped Artwork Stage (never jumps or resizes when switching items) */}
              <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-[18px] bg-[#16151a]">
                <m.img
                  key={selectedItem.id}
                  src={selectedItem.imageUrl}
                  alt={`${selectedItem.title} by ${selectedItem.artist}`}
                  initial={prefersReduced ? false : { opacity: 0, scale: 0.985 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: prefersReduced ? 0 : 0.22, ease: APPLE_EASE }}
                  className="h-full w-full object-contain"
                />

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close artwork preview"
                  className="absolute top-3 right-3 z-20 grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-white/15 bg-[#16151a]/85 text-white shadow-lg transition hover:bg-[#a288c7] active:scale-95"
                >
                  <XIcon className="h-4 w-4" />
                </button>

                {/* Prev / Next Polaroid Navigation (locked to identical coordinates on every slide) */}
                {displayItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepSelected(-1)}
                      aria-label="Previous fan art"
                      className="absolute top-1/2 left-3 z-20 grid h-9 w-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/15 bg-[#16151a]/80 text-white shadow-lg transition hover:bg-[#a288c7] active:scale-95 sm:h-10 sm:w-10"
                    >
                      <ChevronLeftIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSelected(1)}
                      aria-label="Next fan art"
                      className="absolute top-1/2 right-3 z-20 grid h-9 w-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/15 bg-[#16151a]/80 text-white shadow-lg transition hover:bg-[#a288c7] active:scale-95 sm:h-10 sm:w-10"
                    >
                      <ChevronRightIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Consistent-Height Polaroid Caption Panel (zero index numbers) */}
              <m.div
                key={`cap-${selectedItem.id}`}
                initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReduced ? 0 : 0.24, ease: APPLE_EASE }}
                className="mt-4 h-[138px] shrink-0 overflow-y-auto px-1 pb-1 sm:h-[148px]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[19px] leading-tight font-bold tracking-[-0.02em] text-[#1d1d1f] sm:text-[22px]">
                      {selectedItem.title}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2eef8] px-3 py-1 text-[12px] font-bold text-[#6f5894]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#a288c7]" aria-hidden="true" />
                        <span>Illustrated by {selectedItem.artist}</span>
                      </span>
                      {selectedItem.artistUrl && (
                        <a
                          href={selectedItem.artistUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[#1d1d1f]/15 bg-white px-3 py-1 text-[11.5px] font-bold text-[#1d1d1f] transition hover:border-[#a288c7] hover:text-[#6f5894]"
                        >
                          <span>Artist Link</span>
                          <ArrowUpRightIcon className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  {canAdminManage && (
                    <button
                      type="button"
                      onClick={() => openEditSheet(selectedItem)}
                      className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 text-[11px] font-bold tracking-[0.06em] text-white uppercase transition hover:bg-[#a288c7]"
                    >
                      <PencilIcon className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                {selectedItem.description && (
                  <p className="mt-2.5 whitespace-pre-line text-[13.5px] leading-relaxed text-[#4b4b52] sm:text-[14px]">
                    {selectedItem.description}
                  </p>
                )}
              </m.div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* 5. Effortless Apple-Style Admin Fan Art Studio with Live Carousel & Collection Previews */}
      <AnimatePresence>
        {editorOpen && canAdminManage && (
          <m.div
            key="gallery-admin-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={editingItem ? 'Edit Fan Art' : 'Add Fan Art'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.2 }}
            onClick={() => !saving && setEditorOpen(false)}
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          >
            <m.div
              initial={prefersReduced ? false : { opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: 20, scale: 0.97 }}
              transition={{ duration: prefersReduced ? 0 : 0.26, ease: APPLE_EASE }}
              onClick={e => e.stopPropagation()}
              className="relative flex max-h-[94svh] w-full max-w-[620px] flex-col overflow-hidden rounded-t-[28px] bg-white text-[#1d1d1f] not-italic shadow-[0_32px_90px_-20px_rgba(0,0,0,0.45)] sm:max-h-[90vh] sm:rounded-[28px] lg:max-w-[980px]"
            >
              {/* Top Studio Header */}
              <div className="flex shrink-0 items-center justify-between border-b border-[#1d1d1f]/10 px-5 py-3.5 sm:px-6 sm:py-4">
                <div>
                  <p className="text-[10.5px] font-bold tracking-[0.14em] text-[#6f5894] uppercase">
                    Fan Art Studio
                  </p>
                  <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#1d1d1f] sm:text-[19px]">
                    {editingItem
                      ? isRealSavedItem
                        ? 'Edit Fan Art Polaroid'
                        : 'Publish Fan Art Polaroid'
                      : 'Add New Fan Art'}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditorOpen(false)}
                  aria-label="Close editor"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#1d1d1f] hover:text-white disabled:opacity-40"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>

              {/* Studio Body: Side-by-Side Live Preview + Form on Desktop, Stacked Live Preview + Form on Phone/Tablet */}
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain lg:flex-row lg:overflow-hidden">
                {/* LIVE PREVIEW PANEL (Carousel Polaroid + Static Collection Card) */}
                <div className="flex shrink-0 flex-col border-b border-[#1d1d1f]/10 bg-[#f6f4fa] p-4 sm:p-5 lg:w-[400px] lg:border-r lg:border-b-0">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold tracking-[0.12em] text-[#6f5894] uppercase">
                      Live Preview
                    </span>
                    {/* Primary Segmented Control: Carousel vs Static Collection */}
                    <div className="inline-flex rounded-full bg-white p-0.5 shadow-xs ring-1 ring-[#1d1d1f]/10">
                      <button
                        type="button"
                        onClick={() => setPreviewMode('carousel')}
                        className={cn(
                          'cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition',
                          previewMode === 'carousel'
                            ? 'bg-[#1d1d1f] text-white shadow-xs'
                            : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                        )}
                      >
                        Carousel
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode('collection')}
                        className={cn(
                          'cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition',
                          previewMode === 'collection'
                            ? 'bg-[#1d1d1f] text-white shadow-xs'
                            : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                        )}
                      >
                        Collection
                      </button>
                    </div>
                  </div>

                  {/* Preview Canvas */}
                  {previewMode === 'carousel' ? (
                    <div className="gallery-exhibition-wall relative flex min-h-[290px] flex-1 flex-col items-center justify-start overflow-hidden rounded-[20px] border border-[#1d1d1f]/12 pt-[22px] pb-7 sm:min-h-[320px]">
                      {/* Wire Rail */}
                      <div
                        aria-hidden="true"
                        className="gallery-wire-rail pointer-events-none absolute inset-x-0 top-[26px] z-[1] h-[2.5px]"
                      />
                      {/* Hanging Polaroid 600 Preview */}
                      <div className="relative z-[2] flex w-[184px] flex-col items-center sm:w-[206px]">
                        <span aria-hidden="true" className="relative z-10 flex flex-col items-center">
                          <span className="gallery-clip-slider block h-[10px] w-[7px] rounded-[2.5px]" />
                          <span className="-mt-[1px] block h-[5px] w-[5px] rounded-full border border-[#3a334c] bg-[#f4f0fa]" />
                        </span>
                        <span
                          className="flex w-full flex-col items-center"
                          style={{ transform: 'rotate(-1.2deg)', transformOrigin: '50% 0%' }}
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            className="-mt-[1px] h-[20px] w-[86px] overflow-visible"
                          >
                            <line
                              x1="50"
                              y1="0"
                              x2="32"
                              y2="100"
                              stroke="rgba(46,38,66,0.56)"
                              strokeWidth="1.2"
                              vectorEffect="non-scaling-stroke"
                            />
                            <line
                              x1="50"
                              y1="0"
                              x2="68"
                              y2="100"
                              stroke="rgba(46,38,66,0.56)"
                              strokeWidth="1.2"
                              vectorEffect="non-scaling-stroke"
                            />
                          </svg>
                          <span
                            aria-hidden="true"
                            className="relative z-10 -mt-[2px] -mb-[7px] flex flex-col items-center"
                          >
                            <span className="gallery-clip-bar block h-[4px] w-[38px] rounded-full" />
                            <span className="gallery-clip-jaw -mt-[1px] flex h-[9px] w-[20px] items-center justify-center rounded-b-[3px]">
                              <span className="block h-[1px] w-[9px] rounded-full bg-white/45" />
                            </span>
                          </span>
                          <span
                            className={cn(
                              'gallery-hang-card flex w-full flex-col rounded-[5px] p-2.5 pb-3.5',
                              previewTone === 'black'
                                ? 'gallery-hang-card--black'
                                : 'gallery-hang-card--white'
                            )}
                          >
                            <span
                              className={cn(
                                'block w-full rounded-[3px] p-[1.5px]',
                                previewTone === 'black' ? 'bg-white/14' : 'bg-[#1c1926]'
                              )}
                            >
                              <span className="gallery-polaroid-photo relative block aspect-square w-full overflow-hidden rounded-[1.5px] bg-[#14121b]">
                                {draftImageUrl.trim() ? (
                                  <img
                                    src={draftImageUrl}
                                    alt="Carousel preview"
                                    className="absolute inset-0 h-full w-full object-cover object-top"
                                  />
                                ) : (
                                  <span className="grid h-full w-full place-items-center text-[11px] font-medium text-white/50">
                                    No image yet
                                  </span>
                                )}
                                <span
                                  aria-hidden="true"
                                  className="gallery-polaroid-glare pointer-events-none absolute inset-0 opacity-70"
                                />
                              </span>
                            </span>
                            <span className="mt-2.5 flex flex-col items-center px-1 text-center">
                              <span
                                className={cn(
                                  'block w-full truncate text-[12.5px] leading-snug font-semibold tracking-[-0.015em]',
                                  previewTone === 'black' ? 'text-[#f6f4fb]' : 'text-[#1b1824]'
                                )}
                              >
                                {draftTitle.trim() || 'Artwork Title'}
                              </span>
                              <span
                                className={cn(
                                  'mt-0.5 block w-full truncate text-[11px] font-medium',
                                  previewTone === 'black' ? 'text-[#c9b7e6]' : 'text-[#6c5f85]'
                                )}
                              >
                                {draftArtist.trim() || '@artist_handle'}
                              </span>
                            </span>
                          </span>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="relative flex min-h-[290px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[#a288c7] p-4 sm:min-h-[320px] sm:p-5">
                      <div
                        className={cn(
                          'flex w-full flex-col overflow-hidden rounded-[20px] border-2 border-[#1d1d1f] bg-white p-2.5 pb-3.5 text-left shadow-[5px_5px_0px_#1d1d1f]',
                          previewSlot === 'compact' ? 'max-w-[238px]' : 'max-w-[340px]'
                        )}
                      >
                        <div
                          className={cn(
                            'relative w-full shrink-0 overflow-hidden rounded-[12px] border border-[#1d1d1f]/10 bg-[#16151a]',
                            previewSlot === 'compact' ? 'aspect-[4/3]' : 'aspect-[16/9]'
                          )}
                        >
                          {draftImageUrl.trim() ? (
                            <img
                              src={draftImageUrl}
                              alt="Collection preview"
                              className="absolute inset-0 h-full w-full object-cover object-top"
                            />
                          ) : (
                            <div className="grid h-full w-full place-items-center text-[11px] font-medium text-white/50">
                              No image yet
                            </div>
                          )}
                        </div>
                        <div className="mt-3 flex flex-col px-0.5">
                          <p className="truncate text-[14.5px] leading-snug font-bold tracking-[-0.015em] text-[#1d1d1f]">
                            {draftTitle.trim() || 'Artwork Title'}
                          </p>
                          <p className="mt-0.5 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#6f5894]">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a288c7]" aria-hidden="true" />
                            <span className="truncate">Art by {draftArtist.trim() || '@artist_handle'}</span>
                          </p>
                          <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#5c5c64]">
                            {draftDescription.trim() ||
                              'Fan art shared in the TAeOH Starlight Polaroid collection.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Secondary Preview Variant Toggle (White/Black Polaroid OR Wide/Compact Bento Tile) */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#6e6e73]">
                      {previewMode === 'carousel'
                        ? 'Square 1:1 hanging preview'
                        : 'Static grid card preview'}
                    </span>
                    {previewMode === 'carousel' ? (
                      <div className="inline-flex rounded-full bg-white p-0.5 ring-1 ring-[#1d1d1f]/10">
                        <button
                          type="button"
                          onClick={() => setPreviewTone('white')}
                          className={cn(
                            'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                            previewTone === 'white'
                              ? 'bg-[#a288c7] text-white'
                              : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                          )}
                        >
                          White
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTone('black')}
                          className={cn(
                            'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                            previewTone === 'black'
                              ? 'bg-[#1d1d1f] text-white'
                              : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                          )}
                        >
                          Black
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex rounded-full bg-white p-0.5 ring-1 ring-[#1d1d1f]/10">
                        <button
                          type="button"
                          onClick={() => setPreviewSlot('wide')}
                          className={cn(
                            'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                            previewSlot === 'wide'
                              ? 'bg-[#a288c7] text-white'
                              : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                          )}
                        >
                          Wide
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewSlot('compact')}
                          className={cn(
                            'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                            previewSlot === 'compact'
                              ? 'bg-[#a288c7] text-white'
                              : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                          )}
                        >
                          Compact
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* EDIT FORM COLUMN (Effortless 1-2 Flow) */}
                <form
                  id="gallery-admin-form"
                  onSubmit={handleSave}
                  className="min-h-0 flex-1 space-y-4 px-5 py-4 sm:px-6 sm:py-5 lg:overflow-y-auto lg:overscroll-contain"
                >
                  {editingItem && !isRealSavedItem && (
                    <div className="flex items-center gap-2 rounded-xl bg-[#f3eef9] px-3.5 py-2.5 text-[12px] font-semibold text-[#5f448a]">
                      <SparklesIcon className="h-4 w-4 shrink-0 text-[#a288c7]" />
                      <span>Saving publishes this as a real fan art and replaces the placeholder set.</span>
                    </div>
                  )}

                  {formError && (
                    <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-red-600">
                      {formError}
                    </div>
                  )}

                  <Suspense
                    fallback={
                      <div className="flex h-40 items-center justify-center rounded-2xl border border-[#d2d2d7] bg-[#f5f5f7] text-xs font-medium text-[#6e6e73]">
                        Loading photo uploader…
                      </div>
                    }
                  >
                    <PhotoUploader
                      label="1. Upload & Crop Artwork"
                      value={draftImageUrl}
                      onChange={setDraftImageUrl}
                      aspect="16/10"
                    />
                  </Suspense>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                      Or Paste Image URL
                    </label>
                    <input
                      type="text"
                      value={draftImageUrl}
                      onChange={e => setDraftImageUrl(e.target.value)}
                      placeholder="https://... or /images/Body.jpg"
                      className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                        2. Artwork Title <span className="text-[#a288c7]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={draftTitle}
                        onChange={e => setDraftTitle(e.target.value)}
                        placeholder="e.g. Under Lavender Skies"
                        className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                        Drawn By (Artist) <span className="text-[#a288c7]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        value={draftArtist}
                        onChange={e => setDraftArtist(e.target.value)}
                        placeholder="e.g. @artist_handle"
                        className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                      Artist Link <span className="font-normal text-[#6e6e73]">(Optional — X, IG, Pixiv)</span>
                    </label>
                    <input
                      type="url"
                      maxLength={1000}
                      value={draftArtistUrl}
                      onChange={e => setDraftArtistUrl(e.target.value)}
                      placeholder="https://x.com/artist_handle"
                      className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                      Description / Story About This Fan Art
                    </label>
                    <textarea
                      rows={3}
                      maxLength={1500}
                      value={draftDescription}
                      onChange={e => setDraftDescription(e.target.value)}
                      placeholder="Share a note about the fan art, special occasion, or message for the artist..."
                      className="w-full resize-y rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                  </div>
                </form>
              </div>

              {/* Sticky Bottom Action Bar (Always 1-Tap Accessible on PC, Tablet, and Mobile) */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#1d1d1f]/10 bg-white px-5 py-3.5 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-6">
                {isRealSavedItem && onDeleteItem ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleDelete()}
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 text-[12px] font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                      >
                        <Trash2Icon className="h-3.5 w-3.5" />
                        <span>Confirm Delete</span>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setConfirmDelete(false)}
                        className="h-10 cursor-pointer rounded-full px-3 text-[12px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 text-[12px] font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                    >
                      <Trash2Icon className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )
                ) : (
                  <span className="hidden text-[11.5px] font-medium text-[#8e8e93] sm:inline">
                    Changes update the preview live
                  </span>
                )}

                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setEditorOpen(false)}
                    className="h-10 cursor-pointer rounded-full border border-[#d2d2d7] bg-white px-4 text-[12.5px] font-semibold text-[#1d1d1f] transition hover:bg-[#f5f5f7] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="gallery-admin-form"
                    disabled={saving}
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-6 text-[12.5px] font-bold text-white shadow-[3px_3px_0px_#a288c7] transition hover:bg-[#a288c7] disabled:opacity-50"
                  >
                    <span>{saving ? 'Saving…' : editingItem ? 'Save Changes' : 'Publish Artwork'}</span>
                  </button>
                </div>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  )
})
