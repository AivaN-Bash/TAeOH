import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import {
  SCRIPT_GLYPH_BOTTOM,
  SCRIPT_GLYPH_TOP,
  SCRIPT_GLYPHS,
} from '@/data/scriptGlyphPaths'
import { cn } from '@/lib/utils'

interface HandwritingHighlightBadgeProps {
  /** Dynamic phrase written stroke-by-stroke inside the highlight frame (e.g. "14 Tracks", "Polaroids") */
  text: string
  /**
   * 'paper' = crisp bright paper card + obsidian ink (for #a288c7 purple sections: Gallery, Songs)
   * 'obsidian' = deep obsidian ink card + lavender shadow + pure white ink (for #f5f5f7 light sections: Merch, Schedule, Events)
   */
  variant?: 'paper' | 'obsidian'
  /** Hold duration in milliseconds once fully written before gently fading and looping (default 5000ms) */
  holdMs?: number
  className?: string
}

interface PositionedContour {
  d: string
  len: number
  x: number
}

interface PositionedGlyphFill {
  d: string
  x: number
}

const PAD_X = 7
const VIEW_H = SCRIPT_GLYPH_BOTTOM - SCRIPT_GLYPH_TOP // 98 units (y = 24..122, baseline = 100)

export const HandwritingHighlightBadge = memo(function HandwritingHighlightBadge({
  text,
  variant = 'paper',
  holdMs = 5000,
  className,
}: HandwritingHighlightBadgeProps) {
  const prefersReduced = Boolean(useReducedMotion())
  const [isCoarsePointer] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(hover: none) and (pointer: coarse)').matches)
  )
  const hostRef = useRef<HTMLSpanElement>(null)

  const [inView, setInView] = useState(false)
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden
  )
  const [revealed, setRevealed] = useState(prefersReduced)
  const [phase, setPhase] = useState<'hidden' | 'writing' | 'fading'>(() =>
    prefersReduced ? 'writing' : 'hidden'
  )

  // Lay out Caveat 700 glyph paths dynamically for any string (e.g. "14 Tracks", "15 Tracks", "Polaroids")
  const layout = useMemo(() => {
    const trimmed = text.trim()
    if (!trimmed) return null

    let cursorX = 0
    const fills: PositionedGlyphFill[] = []
    const contours: PositionedContour[] = []

    for (const ch of trimmed) {
      const glyph = SCRIPT_GLYPHS[ch]
      if (!glyph) {
        // Unsupported non-Latin glyph — fall back cleanly to ordinary script text
        return null
      }
      if (glyph.c.length > 0) {
        fills.push({ d: glyph.c.join(''), x: cursorX })
        for (let i = 0; i < glyph.c.length; i++) {
          contours.push({
            d: glyph.c[i],
            len: (glyph.l[i] || 60) + 2,
            x: cursorX,
          })
        }
      }
      cursorX += glyph.w
    }

    if (cursorX <= 0 || contours.length === 0) return null
    const viewW = cursorX + PAD_X * 2
    return {
      viewBox: `${-PAD_X} ${SCRIPT_GLYPH_TOP} ${viewW.toFixed(1)} ${VIEW_H}`,
      aspect: viewW / VIEW_H,
      fills,
      contours,
    }
  }, [text])

  // Observe viewport visibility so off-screen badges never burn timers or GPU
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
      { threshold: 0.08 }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [prefersReduced])

  // Pause timers cleanly when browser tab is hidden
  useEffect(() => {
    if (prefersReduced) return undefined
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [prefersReduced])

  // Reset cleanly if the dynamic count/text updates (e.g. admin adds a track or item)
  useEffect(() => {
    if (prefersReduced) return
    setPhase('hidden')
  }, [text, prefersReduced])

  const writeDuration = useMemo(() => {
    const len = text.trim().length
    return Math.min(1.5, Math.max(1.05, len * 0.11))
  }, [text])

  // Smooth write -> 5s hold -> gentle ink fade -> rewrite loop (pauses off-screen & when tab hidden)
  useEffect(() => {
    if (prefersReduced) {
      setRevealed(true)
      setPhase('writing')
      return undefined
    }
    if (!inView || !tabVisible || !layout) return undefined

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
      if (isCoarsePointer) return undefined
      const writeFinishMs = Math.round((0.08 + writeDuration + 0.42) * 1000)
      timer = window.setTimeout(() => {
        setPhase('fading')
      }, writeFinishMs + holdMs)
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
  }, [prefersReduced, isCoarsePointer, inView, tabVisible, layout, phase, writeDuration, holdMs])

  const isWriting = phase === 'writing'
  const isFading = phase === 'fading'
  const isPaper = variant === 'paper'

  return (
    <span
      ref={hostRef}
      className={cn(
        'relative inline-block px-[0.28em] align-baseline select-none',
        className
      )}
    >
      {/* Crisp angled editorial highlight card (stays calm & steady while ink loops smoothly) */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-[0.1em] bottom-[0.02em] z-0 rounded-[6px]',
          isPaper ? 'gallery-badge-paper' : 'gallery-badge-obsidian'
        )}
        style={{
          transform: revealed ? 'rotate(-1.2deg) scaleX(1)' : 'rotate(-1.2deg) scaleX(0)',
          transition: prefersReduced ? 'none' : undefined,
        }}
      />

      {layout ? (
        <svg
          viewBox={layout.viewBox}
          role="img"
          aria-label={text}
          className={cn(
            'relative z-10 inline-block overflow-visible',
            isPaper ? 'text-[#171421]' : 'text-white'
          )}
          style={{
            height: '1.08em',
            width: `calc(1.08em * ${layout.aspect.toFixed(4)})`,
            verticalAlign: '-0.22em',
          }}
        >
          <g
            style={{
              opacity: isFading ? 0 : phase === 'hidden' ? 0 : 1,
              transition:
                isFading && !prefersReduced
                  ? 'opacity 0.36s ease-out'
                  : 'none',
            }}
          >
            {/* Unified per-glyph fill silhouettes fade in once strokes finish (keeps counters like o/e/a crisp) */}
            <g
              style={{
                opacity: isWriting || isFading ? 1 : 0,
                transition:
                  isWriting && !prefersReduced
                    ? `opacity 0.4s ease-out ${(0.08 + writeDuration * 0.66).toFixed(3)}s`
                    : 'none',
              }}
            >
              {layout.fills.map((item, idx) => (
                <path
                  key={`f-${idx}`}
                  d={item.d}
                  transform={item.x ? `translate(${item.x},0)` : undefined}
                  fill="currentColor"
                  stroke="none"
                />
              ))}
            </g>

            {/* Progressive contour-by-contour pen strokes moving left to right */}
            {layout.contours.map((seg, i) => {
              const count = Math.max(1, layout.contours.length)
              const each = Math.min(0.36, (writeDuration / count) * 2.4)
              const start = 0.08 + (i / count) * writeDuration
              const drawn = isWriting || isFading
              return (
                <path
                  key={`s-${i}`}
                  d={seg.d}
                  transform={seg.x ? `translate(${seg.x},0)` : undefined}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    strokeDasharray: seg.len,
                    strokeDashoffset: drawn ? 0 : seg.len,
                    transition:
                      isWriting && !prefersReduced
                        ? `stroke-dashoffset ${each.toFixed(3)}s ease-out ${start.toFixed(3)}s`
                        : 'none',
                  }}
                />
              )
            })}
          </g>
        </svg>
      ) : (
        <span
          className={cn(
            'relative z-10 font-bold',
            isPaper ? 'text-[#171421]' : 'text-white'
          )}
        >
          {text}
        </span>
      )}
    </span>
  )
})
