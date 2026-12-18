import { useEffect, useMemo, useRef, useState } from 'react'
import { SIGNATURE_ASPECT, SIGNATURE_PATHS, SIGNATURE_VIEWBOX } from '@/data/signaturePaths'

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
  className?: string
}

const COMBINED_PATH = SIGNATURE_PATHS.join(' ')

/**
 * Progressive fountain-pen handwriting SVG of TAeOH's signature.
 *
 * Each traced centerline stroke is rendered as its own <path> (so SVG dash patterns
 * never restart mid-signature), weighted by actual arc length for steady natural pen
 * speed with slight overlap between strokes, committed via double-rAF before animating
 * stroke-dashoffset to 0, and finished with a subtle wet-ink settle pass underneath.
 */
export function TaeohSignature({
  active,
  reduceMotion = false,
  duration = 1.45,
  delay = 0.08,
  strokeWidth = 2.9,
  className,
}: TaeohSignatureProps) {
  const pathRefs = useRef<(SVGPathElement | null)[]>([])
  const [lengths, setLengths] = useState<number[]>([])
  const [drawn, setDrawn] = useState(() => reduceMotion && active)

  useEffect(() => {
    const measured = SIGNATURE_PATHS.map((_, i) => {
      const el = pathRefs.current[i]
      return el ? el.getTotalLength() : 0
    })
    setLengths(measured)
  }, [])

  useEffect(() => {
    if (reduceMotion) {
      setDrawn(active)
      return undefined
    }
    if (!active || lengths.length === 0) {
      setDrawn(false)
      return undefined
    }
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
  }, [active, lengths.length, reduceMotion])

  // Constant-velocity timing: allocate start/duration proportional to cumulative arc length.
  const schedule = useMemo(() => {
    const total = lengths.reduce((sum, len) => sum + len, 0) || 1
    let cursor = 0
    return SIGNATURE_PATHS.map((_, i) => {
      const len = lengths[i] || 0
      const startFrac = cursor / total
      const lenFrac = len / total
      cursor += len
      const start = delay + startFrac * duration * 0.84
      // Slight overlap + minimum 90ms floor so tiny feather notches glide cleanly instead of popping.
      const each = Math.max(0.09, lenFrac * duration * 1.65)
      return { len: len || 1, start, each }
    })
  }, [lengths, delay, duration])

  const instant = reduceMotion && active
  const visible = instant || drawn

  return (
    <svg
      viewBox={SIGNATURE_VIEWBOX}
      role="img"
      aria-label="TAeOH signature"
      className={className}
      style={{ aspectRatio: `${SIGNATURE_ASPECT}`, overflow: 'visible' }}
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
              ? `opacity 0.42s ease-out ${(delay + duration * 0.72).toFixed(3)}s`
              : 'none',
        }}
      />
      {SIGNATURE_PATHS.map((d, i) => {
        const { len, start, each } = schedule[i]
        return (
          <path
            key={i}
            ref={el => {
              pathRefs.current[i] = el
            }}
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
}
