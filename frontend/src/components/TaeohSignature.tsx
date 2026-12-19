import { memo, useEffect, useMemo, useState } from 'react'
import {
  SIGNATURE_ASPECT,
  SIGNATURE_LENGTHS,
  SIGNATURE_PATHS,
  SIGNATURE_VIEWBOX,
} from '@/data/signaturePaths'

interface TaeohSignatureProps {
  /** Triggers the progressive fountain-pen write-on animation when true. */
  active: boolean
  /** Jumps straight to the finished inked signature when reduced motion is enabled. */
  reduceMotion?: boolean
  /** Total duration (seconds) for the pen to write the entire signature. */
  duration?: number
  /** Delay (seconds) before the pen starts moving. */
  delay?: number
  /** Stroke width in SVG viewBox units (489x233). */
  strokeWidth?: number
  /** Optional seconds to hold after writing completes before softly fading and replaying. */
  loopDelay?: number
  /** Pause scheduled loop replays while off-screen or in a background tab. */
  paused?: boolean
  className?: string
}

const COMBINED_PATH = SIGNATURE_PATHS.join(' ')
const TOTAL_SIGNATURE_LENGTH = SIGNATURE_LENGTHS.reduce((sum, len) => sum + len, 0) || 1

/**
 * Progressive fountain-pen handwriting SVG of TAeOH's signature.
 *
 * Each traced centerline stroke is rendered as its own <path> (so SVG dash patterns
 * never restart mid-signature), weighted by pre-computed arc length (zero mount reflows)
 * for steady natural pen speed with slight overlap between strokes, committed via
 * double-rAF before animating stroke-dashoffset to 0, and finished with a subtle
 * wet-ink settle pass underneath.
 */
export const TaeohSignature = memo(function TaeohSignature({
  active,
  reduceMotion = false,
  duration = 1.45,
  delay = 0.08,
  strokeWidth = 2.9,
  loopDelay,
  paused = false,
  className,
}: TaeohSignatureProps) {
  const [drawn, setDrawn] = useState(() => reduceMotion && active)
  const [fading, setFading] = useState(false)
  const [cycle, setCycle] = useState(0)

  const effectiveDelay = cycle === 0 ? delay : 0.14

  useEffect(() => {
    if (reduceMotion) {
      setFading(false)
      setDrawn(active)
      return undefined
    }
    if (!active) {
      setFading(false)
      setDrawn(false)
      setCycle(0)
      return undefined
    }
    if (fading) return undefined
    // Two frames: first commits full-length dashoffsets with no transition,
    // second enables transitions and glides every stroke to 0.
    let raf2 = 0
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => setDrawn(true))
    })
    return () => {
      window.cancelAnimationFrame(raf1)
      if (raf2) window.cancelAnimationFrame(raf2)
    }
  }, [active, reduceMotion, cycle, fading])

  // Constant-velocity timing: allocate start/duration proportional to cumulative arc length.
  const { schedule, writeEndSec } = useMemo(() => {
    let cursor = 0
    let maxEnd = effectiveDelay + duration * 0.72 + 0.42
    const items = SIGNATURE_PATHS.map((_, i) => {
      const len = SIGNATURE_LENGTHS[i] || 1
      const startFrac = cursor / TOTAL_SIGNATURE_LENGTH
      const lenFrac = len / TOTAL_SIGNATURE_LENGTH
      cursor += len
      const start = effectiveDelay + startFrac * duration * 0.84
      // Slight overlap + minimum 90ms floor so tiny feather notches glide cleanly instead of popping.
      const each = Math.max(0.09, lenFrac * duration * 1.65)
      if (start + each > maxEnd) maxEnd = start + each
      return { len, start, each }
    })
    return { schedule: items, writeEndSec: maxEnd }
  }, [effectiveDelay, duration])

  useEffect(() => {
    if (!loopDelay || loopDelay <= 0 || !active || reduceMotion) {
      return undefined
    }
    if (paused) {
      if (fading) {
        setFading(false)
        setDrawn(true)
      }
      return undefined
    }
    if (!drawn && !fading) return undefined

    let fadeTimer = 0
    let resetTimer = 0
    if (drawn && !fading) {
      fadeTimer = window.setTimeout(() => setFading(true), Math.round((writeEndSec + loopDelay) * 1000))
    } else if (fading) {
      resetTimer = window.setTimeout(() => {
        setDrawn(false)
        setFading(false)
        setCycle(c => c + 1)
      }, 520)
    }
    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(resetTimer)
    }
  }, [loopDelay, active, reduceMotion, paused, drawn, fading, writeEndSec])

  const instant = reduceMotion && active
  const visible = instant || drawn

  return (
    <svg
      viewBox={SIGNATURE_VIEWBOX}
      role="img"
      aria-label="TAeOH signature"
      className={className}
      style={{
        aspectRatio: `${SIGNATURE_ASPECT}`,
        overflow: 'visible',
        contain: 'layout style',
        opacity: fading ? 0 : 1,
        transition: fading ? 'opacity 0.48s ease-out' : 'none',
      }}
    >
      {/* Subtle wet-ink settle pass that deepens the stroke weight as the pen completes */}
      <path
        d={COMBINED_PATH}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth * 1.18}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          opacity: visible ? 0.92 : 0,
          transition:
            !reduceMotion && drawn
              ? `opacity 0.42s ease-out ${(effectiveDelay + duration * 0.72).toFixed(3)}s`
              : 'none',
        }}
      />
      {SIGNATURE_PATHS.map((d, i) => {
        const { len, start, each } = schedule[i]
        return (
          <path
            key={i}
            d={d}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              strokeDasharray: `${len} ${len + 4}`,
              strokeDashoffset: visible ? 0 : len + 4,
              opacity: visible ? 1 : 0,
              transition:
                !reduceMotion && drawn
                  ? `stroke-dashoffset ${each.toFixed(3)}s cubic-bezier(0.25, 0.46, 0.45, 0.94) ${start.toFixed(3)}s, opacity 0.01s linear ${start.toFixed(3)}s`
                  : 'none',
            }}
          />
        )
      })}
    </svg>
  )
})
