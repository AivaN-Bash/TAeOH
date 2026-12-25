import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { m } from 'motion/react'
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Minimize2Icon,
  PencilIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react'
import { getGalleryImageStyle } from '@/components/GalleryArtworkStudio'
import { cn } from '@/lib/utils'
import type { GalleryItem } from '@/types'

const MIN_SCALE = 1
const MAX_SCALE = 4
const ZOOM_STEP = 0.65

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

/** Apple-style asymptotic rubber-band resistance past content bounds */
function rubberBand(value: number, min: number, max: number, dim: number): number {
  if (value >= min && value <= max) return value
  const over = value < min ? min - value : value - max
  const c = 0.34 * Math.max(dim, 160)
  const damped = (over * c) / (over + c)
  return value < min ? min - damped : max + damped
}

interface FullscreenArtViewerProps {
  item: GalleryItem
  canStep: boolean
  canAdminManage: boolean
  prefersReduced: boolean
  onStep: (delta: -1 | 1) => void
  onClose: () => void
  onEdit: (item: GalleryItem) => void
}

/**
 * Apple iOS Photos-inspired Full-Screen Artwork Viewer:
 * - True 2-finger focal-point pinch-to-zoom (1x–4x) with rubber-band bounce & seamless 2->1 finger handoff
 * - Smart 1-thumb double-tap / double-click focal zoom (fills tall phone screen in Fit Whole Art mode)
 * - Exact aspect-aware boundary clamping for both "Fit Whole Art" (contain) and "Fill Screen" (cover)
 * - 60/120Hz zero-re-render GPU transform panning with inertia momentum glide
 * - 1-finger horizontal swipe for Next/Prev & vertical pull-down-to-dismiss at 1x zoom
 * - Desktop wheel/trackpad focal zoom, +/-/0 keyboard shortcuts, and tactile Apple [- 100% +] zoom pill
 */
export const FullscreenArtViewer = memo(function FullscreenArtViewer({
  item,
  canStep,
  canAdminManage,
  prefersReduced,
  onStep,
  onClose,
  onEdit,
}: FullscreenArtViewerProps) {
  const backdropRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)

  const [fitOverride, setFitOverride] = useState<'auto' | 'cover' | 'contain'>('auto')
  const [zoomPercent, setZoomPercent] = useState(100)
  const [chromeVisible, setChromeVisible] = useState(true)
  const [showHint, setShowHint] = useState(true)
  const [isDraggingMouse, setIsDraggingMouse] = useState(false)

  // Determine active fit mode (honors user toggle, else item's saved imageFit)
  const effectiveFit: 'cover' | 'contain' =
    fitOverride === 'auto'
      ? item.imageFit === 'contain'
        ? 'contain'
        : 'cover'
      : fitOverride

  // Live mutable transform & physics state (0 React re-renders during 60/120Hz gestures)
  const txRef = useRef({
    scale: 1,
    x: 0,
    y: 0,
    swipeX: 0,
    dismissY: 0,
  })
  const naturalRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 })
  const rafRef = useRef<number | null>(null)
  const tapTimerRef = useRef<number | null>(null)
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null)
  const fitRef = useRef(effectiveFit)
  fitRef.current = effectiveFit
  const canStepRef = useRef(canStep)
  canStepRef.current = canStep
  const onStepRef = useRef(onStep)
  onStepRef.current = onStep
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const prefersReducedRef = useRef(prefersReduced)
  prefersReducedRef.current = prefersReduced

  const cancelAnim = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const getStageSize = useCallback(() => {
    const el = stageRef.current
    if (!el) return { vw: window.innerWidth || 390, vh: window.innerHeight || 844 }
    return {
      vw: el.clientWidth || window.innerWidth || 390,
      vh: el.clientHeight || window.innerHeight || 844,
    }
  }, [])

  /**
   * Exact Apple UIScrollView bounds calculation:
   * In 'contain' (Whole Art), computes the actual rendered image rect inside the viewport
   * so you NEVER pan into dead black bars!
   */
  const getPanBounds = useCallback(
    (scale: number) => {
      const { vw, vh } = getStageSize()
      const { w: nw, h: nh } = naturalRef.current
      if (fitRef.current === 'contain' && nw > 0 && nh > 0) {
        const ratio = Math.min(vw / nw, vh / nh)
        const baseW = nw * ratio
        const baseH = nh * ratio
        return {
          maxX: Math.max(0, (baseW * scale - vw) / 2),
          maxY: Math.max(0, (baseH * scale - vh) / 2),
          baseW,
          baseH,
          vw,
          vh,
        }
      }
      return {
        maxX: Math.max(0, (vw * scale - vw) / 2),
        maxY: Math.max(0, (vh * scale - vh) / 2),
        baseW: vw,
        baseH: vh,
        vw,
        vh,
      }
    },
    [getStageSize]
  )

  const syncZoomBadge = useCallback((scale: number) => {
    const pct = Math.round(scale * 100)
    setZoomPercent(prev => (Math.abs(prev - pct) >= 1 ? pct : prev))
  }, [])

  const applyDomTransform = useCallback(() => {
    const content = contentRef.current
    const backdrop = backdropRef.current
    if (!content) return
    const { scale, x, y, swipeX, dismissY } = txRef.current
    const { vw, vh } = getStageSize()

    const dismissProgress = clamp(Math.abs(dismissY) / Math.max(vh * 0.42, 220), 0, 1)
    const dismissScale = 1 - dismissProgress * 0.16
    const finalScale = scale * dismissScale
    const finalX = x + swipeX
    const finalY = y + dismissY

    content.style.transform = `translate3d(${finalX.toFixed(2)}px, ${finalY.toFixed(2)}px, 0) scale(${finalScale.toFixed(4)})`

    if (Math.abs(swipeX) > 0.5) {
      const swipeFade = 1 - clamp(Math.abs(swipeX) / Math.max(vw * 0.85, 300), 0, 0.45)
      content.style.opacity = swipeFade.toFixed(3)
    } else {
      content.style.opacity = '1'
    }

    if (backdrop) {
      const bgAlpha = 0.96 * (1 - dismissProgress * 0.68)
      backdrop.style.backgroundColor = `rgba(9, 7, 16, ${bgAlpha.toFixed(3)})`
    }
  }, [getStageSize])

  /** Critically-damped Apple Motion spring to target (scale, x, y, swipeX=0, dismissY=0) */
  const springTo = useCallback(
    (targetScale: number, targetX: number, targetY: number, initialVx = 0, initialVy = 0) => {
      cancelAnim()
      const clampedScale = clamp(targetScale, MIN_SCALE, MAX_SCALE)
      const { maxX, maxY } = getPanBounds(clampedScale)
      const tx = clamp(targetX, -maxX, maxX)
      const ty = clamp(targetY, -maxY, maxY)

      if (prefersReducedRef.current) {
        txRef.current = { scale: clampedScale, x: tx, y: ty, swipeX: 0, dismissY: 0 }
        applyDomTransform()
        syncZoomBadge(clampedScale)
        return
      }

      let vScale = 0
      let vx = initialVx
      let vy = initialVy
      let vSwipe = 0
      let vDismiss = 0
      let lastTs = performance.now()
      const stiffness = 310
      const damping = 32

      const step = (now: number) => {
        const dt = Math.min((now - lastTs) / 1000, 0.032)
        lastTs = now
        const cur = txRef.current

        const fScale = (clampedScale - cur.scale) * stiffness - vScale * damping
        const fx = (tx - cur.x) * stiffness - vx * damping
        const fy = (ty - cur.y) * stiffness - vy * damping
        const fSwipe = (0 - cur.swipeX) * stiffness - vSwipe * damping
        const fDismiss = (0 - cur.dismissY) * stiffness - vDismiss * damping

        vScale += fScale * dt
        vx += fx * dt
        vy += fy * dt
        vSwipe += fSwipe * dt
        vDismiss += fDismiss * dt

        cur.scale += vScale * dt
        cur.x += vx * dt
        cur.y += vy * dt
        cur.swipeX += vSwipe * dt
        cur.dismissY += vDismiss * dt

        applyDomTransform()

        const settled =
          Math.abs(clampedScale - cur.scale) < 0.0015 &&
          Math.abs(vScale) < 0.01 &&
          Math.abs(tx - cur.x) < 0.35 &&
          Math.abs(vx) < 2 &&
          Math.abs(ty - cur.y) < 0.35 &&
          Math.abs(vy) < 2 &&
          Math.abs(cur.swipeX) < 0.35 &&
          Math.abs(cur.dismissY) < 0.35

        if (settled) {
          cur.scale = clampedScale
          cur.x = tx
          cur.y = ty
          cur.swipeX = 0
          cur.dismissY = 0
          applyDomTransform()
          syncZoomBadge(clampedScale)
          rafRef.current = null
          return
        }

        rafRef.current = requestAnimationFrame(step)
      }

      syncZoomBadge(clampedScale)
      rafRef.current = requestAnimationFrame(step)
    },
    [applyDomTransform, cancelAnim, getPanBounds, syncZoomBadge]
  )

  /** Smooth inertia glide when flicking zoomed artwork, bouncing smoothly off exact edges */
  const launchPanInertia = useCallback(
    (vxPxPerSec: number, vyPxPerSec: number) => {
      cancelAnim()
      const curScale = clamp(txRef.current.scale, MIN_SCALE, MAX_SCALE)
      const { maxX, maxY } = getPanBounds(curScale)

      if (prefersReducedRef.current) {
        springTo(curScale, txRef.current.x, txRef.current.y)
        return
      }

      let vx = clamp(vxPxPerSec, -2600, 2600)
      let vy = clamp(vyPxPerSec, -2600, 2600)
      let lastTs = performance.now()

      const step = (now: number) => {
        const dt = Math.min((now - lastTs) / 1000, 0.032)
        lastTs = now
        const cur = txRef.current

        // Exponential friction (~Apple UIScrollView decelerationRate normal)
        const decay = Math.pow(0.06, dt)
        vx *= decay
        vy *= decay

        cur.x += vx * dt
        cur.y += vy * dt

        // Soft edge spring pull when gliding past artwork boundary
        if (cur.x < -maxX || cur.x > maxX) {
          const targetX = clamp(cur.x, -maxX, maxX)
          cur.x += (targetX - cur.x) * Math.min(1, dt * 14)
          vx *= Math.pow(0.002, dt)
        }
        if (cur.y < -maxY || cur.y > maxY) {
          const targetY = clamp(cur.y, -maxY, maxY)
          cur.y += (targetY - cur.y) * Math.min(1, dt * 14)
          vy *= Math.pow(0.002, dt)
        }

        applyDomTransform()

        const outOfBounds =
          Math.abs(cur.x - clamp(cur.x, -maxX, maxX)) > 0.5 ||
          Math.abs(cur.y - clamp(cur.y, -maxY, maxY)) > 0.5

        if (Math.hypot(vx, vy) < 18) {
          if (outOfBounds || Math.abs(cur.scale - curScale) > 0.002) {
            springTo(curScale, cur.x, cur.y)
          } else {
            rafRef.current = null
          }
          return
        }

        rafRef.current = requestAnimationFrame(step)
      }

      rafRef.current = requestAnimationFrame(step)
    },
    [applyDomTransform, cancelAnim, getPanBounds, springTo]
  )

  /** Focal zoom around a viewport point (clientX, clientY) */
  const zoomAroundPoint = useCallback(
    (nextScale: number, clientX: number, clientY: number, animate = true) => {
      const el = stageRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const fx = clientX - (rect.left + rect.width / 2)
      const fy = clientY - (rect.top + rect.height / 2)

      const clampedScale = clamp(nextScale, MIN_SCALE, MAX_SCALE)
      const cur = txRef.current
      const s0 = cur.scale || 1
      let nextX = 0
      let nextY = 0
      if (clampedScale > 1.001) {
        nextX = fx - ((fx - cur.x) / s0) * clampedScale
        nextY = fy - ((fy - cur.y) / s0) * clampedScale
      }

      setShowHint(false)
      if (animate) {
        springTo(clampedScale, nextX, nextY)
      } else {
        cancelAnim()
        const { maxX, maxY } = getPanBounds(clampedScale)
        txRef.current = {
          scale: clampedScale,
          x: clamp(nextX, -maxX, maxX),
          y: clamp(nextY, -maxY, maxY),
          swipeX: 0,
          dismissY: 0,
        }
        applyDomTransform()
        syncZoomBadge(clampedScale)
      }
    },
    [applyDomTransform, cancelAnim, getPanBounds, springTo, syncZoomBadge]
  )

  /** Smart double-tap / double-click zoom: fills portrait mobile height in Whole Art mode */
  const triggerSmartDoubleTap = useCallback(
    (clientX: number, clientY: number) => {
      const curScale = txRef.current.scale
      if (curScale > 1.08) {
        springTo(1, 0, 0)
        setChromeVisible(true)
        return
      }
      const { baseW, baseH, vw, vh } = getPanBounds(1)
      let smartTarget = 2.4
      if (fitRef.current === 'contain' && baseW > 0 && baseH > 0) {
        // On portrait phone viewing landscape art, zoom cleanly to fill vertical viewing comfort (~2.4x–3.0x)
        const fillRatio = Math.max(vw / baseW, vh / baseH)
        smartTarget = clamp(Math.max(2.35, fillRatio * 0.85), 2.35, 3.1)
      }
      setChromeVisible(false)
      zoomAroundPoint(smartTarget, clientX, clientY, true)
    },
    [getPanBounds, springTo, zoomAroundPoint]
  )

  const handleStepZoom = useCallback(
    (delta: number) => {
      const { vw, vh } = getStageSize()
      const rect = stageRef.current?.getBoundingClientRect()
      const cx = rect ? rect.left + rect.width / 2 : vw / 2
      const cy = rect ? rect.top + rect.height / 2 : vh / 2
      const next = clamp(Math.round((txRef.current.scale + delta) * 20) / 20, MIN_SCALE, MAX_SCALE)
      if (next <= 1.02) {
        springTo(1, 0, 0)
      } else {
        zoomAroundPoint(next, cx, cy, true)
      }
    },
    [getStageSize, springTo, zoomAroundPoint]
  )

  const handleResetZoom = useCallback(() => {
    setShowHint(false)
    springTo(1, 0, 0)
    setChromeVisible(true)
  }, [springTo])

  // Reset zoom & pan cleanly when switching artworks (keep user's Fit Whole Art / Fill Screen choice sticky)
  useEffect(() => {
    cancelAnim()
    setZoomPercent(100)
    setChromeVisible(true)
    txRef.current = { scale: 1, x: 0, y: 0, swipeX: 0, dismissY: 0 }
    const el = imgRef.current
    if (el && el.complete && el.naturalWidth > 0 && el.naturalHeight > 0) {
      naturalRef.current = { w: el.naturalWidth, h: el.naturalHeight }
    } else {
      naturalRef.current = { w: 0, h: 0 }
    }
    applyDomTransform()
  }, [item.id, cancelAnim, applyDomTransform])

  // Reset zoom smoothly when toggling Fit Whole Art <-> Fill Screen
  const handleToggleFit = useCallback(() => {
    setShowHint(false)
    setFitOverride(effectiveFit === 'cover' ? 'contain' : 'cover')
    springTo(1, 0, 0)
  }, [effectiveFit, springTo])

  // Auto-fade first-open micro-hint after 2.8s
  useEffect(() => {
    const id = window.setTimeout(() => setShowHint(false), 2800)
    return () => window.clearTimeout(id)
  }, [])

  // Keyboard zoom shortcuts (+, -, 0) on desktop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault()
        handleStepZoom(ZOOM_STEP)
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault()
        handleStepZoom(-ZOOM_STEP)
      } else if (e.key === '0') {
        e.preventDefault()
        handleResetZoom()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleStepZoom, handleResetZoom])

  // Re-clamp cleanly on viewport orientation change / window resize
  useEffect(() => {
    const onResize = () => {
      const cur = txRef.current
      if (cur.scale > 1.01) {
        const { maxX, maxY } = getPanBounds(cur.scale)
        cur.x = clamp(cur.x, -maxX, maxX)
        cur.y = clamp(cur.y, -maxY, maxY)
        applyDomTransform()
      }
    }
    window.addEventListener('resize', onResize, { passive: true })
    return () => window.removeEventListener('resize', onResize)
  }, [applyDomTransform, getPanBounds])

  // Cleanup RAF & tap timers on unmount
  useEffect(() => {
    return () => {
      cancelAnim()
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current)
    }
  }, [cancelAnim])

  // Native non-passive Touch + Wheel gesture engine (120Hz silky pinch, double-tap, pan inertia, swipe, pull-to-dismiss)
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined

    let mode: 'none' | 'tap-or-pan' | 'pan' | 'swipe-x' | 'dismiss-y' | 'pinch' = 'none'
    let startX = 0
    let startY = 0
    let originX = 0
    let originY = 0
    let startTime = 0
    let lastMoveX = 0
    let lastMoveY = 0
    let lastMoveTs = 0
    let velX = 0
    let velY = 0

    // Pinch state
    let pinchStartDist = 1
    let pinchStartScale = 1
    let pinchStartX = 0
    let pinchStartY = 0
    let pinchStartMidX = 0
    let pinchStartMidY = 0

    const getTouchDist = (t0: Touch, t1: Touch) =>
      Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY)

    const beginPinch = (t0: Touch, t1: Touch) => {
      cancelAnim()
      setShowHint(false)
      mode = 'pinch'
      pinchStartDist = Math.max(getTouchDist(t0, t1), 10)
      pinchStartScale = txRef.current.scale
      pinchStartX = txRef.current.x
      pinchStartY = txRef.current.y
      pinchStartMidX = (t0.clientX + t1.clientX) / 2
      pinchStartMidY = (t0.clientY + t1.clientY) / 2
      txRef.current.swipeX = 0
      txRef.current.dismissY = 0
    }

    const beginSingleTouch = (t: Touch) => {
      cancelAnim()
      mode = txRef.current.scale > 1.03 ? 'pan' : 'tap-or-pan'
      startX = t.clientX
      startY = t.clientY
      lastMoveX = t.clientX
      lastMoveY = t.clientY
      lastMoveTs = performance.now()
      startTime = lastMoveTs
      originX = txRef.current.x
      originY = txRef.current.y
      velX = 0
      velY = 0
    }

    const onTouchStart = (e: TouchEvent) => {
      // Ignore touches starting on interactive HUD buttons/links
      const target = e.target as HTMLElement | null
      if (target?.closest('button, a')) return

      if (e.touches.length === 2) {
        e.preventDefault()
        if (tapTimerRef.current !== null) {
          window.clearTimeout(tapTimerRef.current)
          tapTimerRef.current = null
        }
        beginPinch(e.touches[0], e.touches[1])
      } else if (e.touches.length === 1) {
        beginSingleTouch(e.touches[0])
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      if (mode === 'none') return

      if (e.touches.length === 2) {
        e.preventDefault()
        if (mode !== 'pinch') {
          beginPinch(e.touches[0], e.touches[1])
          return
        }
        const t0 = e.touches[0]
        const t1 = e.touches[1]
        const dist = Math.max(getTouchDist(t0, t1), 10)
        const midX = (t0.clientX + t1.clientX) / 2
        const midY = (t0.clientY + t1.clientY) / 2

        const rawScale = pinchStartScale * (dist / pinchStartDist)
        // Soft rubber-band resistance below 1x and above 4x
        let nextScale = rawScale
        if (rawScale < MIN_SCALE) {
          nextScale = MIN_SCALE - (MIN_SCALE - rawScale) * 0.32
          nextScale = Math.max(0.76, nextScale)
        } else if (rawScale > MAX_SCALE) {
          nextScale = MAX_SCALE + (rawScale - MAX_SCALE) * 0.25
          nextScale = Math.min(4.8, nextScale)
        }

        const rect = stage.getBoundingClientRect()
        const fx0 = pinchStartMidX - (rect.left + rect.width / 2)
        const fy0 = pinchStartMidY - (rect.top + rect.height / 2)
        const dmx = midX - pinchStartMidX
        const dmy = midY - pinchStartMidY

        const focalX = fx0 - ((fx0 - pinchStartX) / pinchStartScale) * nextScale + dmx
        const focalY = fy0 - ((fy0 - pinchStartY) / pinchStartScale) * nextScale + dmy
        const { maxX, maxY, vw, vh } = getPanBounds(Math.max(MIN_SCALE, nextScale))

        txRef.current.scale = nextScale
        txRef.current.x = rubberBand(focalX, -maxX, maxX, vw)
        txRef.current.y = rubberBand(focalY, -maxY, maxY, vh)
        applyDomTransform()
        syncZoomBadge(clamp(nextScale, MIN_SCALE, MAX_SCALE))
        if (nextScale > 1.12) setChromeVisible(false)
        return
      }

      if (e.touches.length === 1) {
        const t = e.touches[0]
        const dx = t.clientX - startX
        const dy = t.clientY - startY
        const now = performance.now()
        const dtMs = Math.max(now - lastMoveTs, 4)

        if (mode === 'tap-or-pan') {
          if (Math.hypot(dx, dy) < 9) return
          setShowHint(false)
          if (Math.abs(dx) > Math.abs(dy) && canStepRef.current) {
            mode = 'swipe-x'
          } else if (dy > 0) {
            mode = 'dismiss-y'
          } else {
            // Upward swipe at 1x has no action; still prevent native rubber-band scroll
            mode = 'dismiss-y'
          }
        }

        e.preventDefault()

        const instVx = ((t.clientX - lastMoveX) / dtMs) * 1000
        const instVy = ((t.clientY - lastMoveY) / dtMs) * 1000
        velX = velX * 0.4 + instVx * 0.6
        velY = velY * 0.4 + instVy * 0.6
        lastMoveX = t.clientX
        lastMoveY = t.clientY
        lastMoveTs = now

        if (mode === 'pan') {
          const { maxX, maxY, vw, vh } = getPanBounds(txRef.current.scale)
          txRef.current.x = rubberBand(originX + dx, -maxX, maxX, vw)
          txRef.current.y = rubberBand(originY + dy, -maxY, maxY, vh)
          applyDomTransform()
        } else if (mode === 'swipe-x') {
          txRef.current.swipeX = dx
          applyDomTransform()
        } else if (mode === 'dismiss-y') {
          txRef.current.dismissY = dy > 0 ? dy : dy * 0.25
          applyDomTransform()
        }
      }
    }

    const onTouchEnd = (e: TouchEvent) => {
      if (mode === 'none') return

      // Seamless 2-finger -> 1-finger handoff (no jump!)
      if (mode === 'pinch' && e.touches.length === 1) {
        if (txRef.current.scale > 1.03) {
          beginSingleTouch(e.touches[0])
          mode = 'pan'
          return
        }
        mode = 'none'
        springTo(1, 0, 0)
        setChromeVisible(true)
        return
      }

      if (e.touches.length > 0) return

      const finishedMode = mode
      mode = 'none'
      const cur = txRef.current
      const elapsed = performance.now() - startTime
      const totalDist = Math.hypot(lastMoveX - startX, lastMoveY - startY)

      if (finishedMode === 'pinch') {
        const targetScale = cur.scale < 1.06 ? 1 : clamp(cur.scale, MIN_SCALE, MAX_SCALE)
        if (targetScale === 1) {
          springTo(1, 0, 0)
          setChromeVisible(true)
        } else {
          springTo(targetScale, cur.x, cur.y)
        }
        return
      }

      if (finishedMode === 'tap-or-pan' && totalDist < 12 && elapsed < 290) {
        const now = performance.now()
        const prevTap = lastTapRef.current
        if (
          prevTap &&
          now - prevTap.time < 280 &&
          Math.hypot(startX - prevTap.x, startY - prevTap.y) < 34
        ) {
          lastTapRef.current = null
          if (tapTimerRef.current !== null) {
            window.clearTimeout(tapTimerRef.current)
            tapTimerRef.current = null
          }
          triggerSmartDoubleTap(startX, startY)
        } else {
          lastTapRef.current = { time: now, x: startX, y: startY }
          if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current)
          tapTimerRef.current = window.setTimeout(() => {
            tapTimerRef.current = null
            setChromeVisible(v => !v)
          }, 260)
        }
        return
      }

      if (finishedMode === 'pan') {
        if (totalDist < 10 && elapsed < 260) {
          // Tap while zoomed in -> check for double-tap-to-reset, else toggle HUD
          const now = performance.now()
          const prevTap = lastTapRef.current
          if (
            prevTap &&
            now - prevTap.time < 280 &&
            Math.hypot(startX - prevTap.x, startY - prevTap.y) < 34
          ) {
            lastTapRef.current = null
            if (tapTimerRef.current !== null) {
              window.clearTimeout(tapTimerRef.current)
              tapTimerRef.current = null
            }
            triggerSmartDoubleTap(startX, startY)
          } else {
            lastTapRef.current = { time: now, x: startX, y: startY }
            if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current)
            tapTimerRef.current = window.setTimeout(() => {
              tapTimerRef.current = null
              setChromeVisible(v => !v)
            }, 260)
          }
          return
        }

        const stale = performance.now() - lastMoveTs > 90
        if (!stale && Math.hypot(velX, velY) > 120) {
          launchPanInertia(velX, velY)
        } else {
          springTo(cur.scale, cur.x, cur.y)
        }
        return
      }

      if (finishedMode === 'swipe-x') {
        const swipeThreshold = 62
        const fastFlick = Math.abs(velX) > 420 && Math.abs(cur.swipeX) > 22
        if (canStepRef.current && (Math.abs(cur.swipeX) > swipeThreshold || fastFlick)) {
          onStepRef.current(cur.swipeX < 0 ? 1 : -1)
        } else {
          springTo(1, 0, 0)
        }
        return
      }

      if (finishedMode === 'dismiss-y') {
        const fastPullDown = velY > 460 && cur.dismissY > 36
        if (cur.dismissY > 96 || fastPullDown) {
          onCloseRef.current()
        } else {
          springTo(1, 0, 0)
        }
      }
    }

    // Desktop trackpad pinch + mouse wheel focal zoom
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const factor = e.ctrlKey ? Math.exp(-e.deltaY * 0.01) : Math.exp(-e.deltaY * 0.0022)
      const next = clamp(txRef.current.scale * factor, MIN_SCALE, MAX_SCALE)
      if (next <= 1.02 && factor < 1) {
        springTo(1, 0, 0)
        setChromeVisible(true)
      } else {
        zoomAroundPoint(next, e.clientX, e.clientY, false)
      }
    }

    // Prevent iOS Safari proprietary pinch viewport bounce while pinching inside fullscreen stage
    const preventSafariGesture = (e: Event) => {
      e.preventDefault()
    }

    stage.addEventListener('touchstart', onTouchStart, { passive: false })
    stage.addEventListener('touchmove', onTouchMove, { passive: false })
    stage.addEventListener('touchend', onTouchEnd, { passive: true })
    stage.addEventListener('touchcancel', onTouchEnd, { passive: true })
    stage.addEventListener('wheel', onWheel, { passive: false })
    stage.addEventListener('gesturestart', preventSafariGesture, { passive: false })
    stage.addEventListener('gesturechange', preventSafariGesture, { passive: false })

    return () => {
      stage.removeEventListener('touchstart', onTouchStart)
      stage.removeEventListener('touchmove', onTouchMove)
      stage.removeEventListener('touchend', onTouchEnd)
      stage.removeEventListener('touchcancel', onTouchEnd)
      stage.removeEventListener('wheel', onWheel)
      stage.removeEventListener('gesturestart', preventSafariGesture)
      stage.removeEventListener('gesturechange', preventSafariGesture)
    }
  }, [
    applyDomTransform,
    cancelAnim,
    getPanBounds,
    launchPanInertia,
    springTo,
    syncZoomBadge,
    triggerSmartDoubleTap,
    zoomAroundPoint,
  ])

  // Desktop mouse drag-to-pan when zoomed in
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a')) return
    if (txRef.current.scale <= 1.03) return

    e.preventDefault()
    cancelAnim()
    setIsDraggingMouse(true)

    const startX = e.clientX
    const startY = e.clientY
    const originX = txRef.current.x
    const originY = txRef.current.y
    let lastX = startX
    let lastY = startY
    let lastTs = performance.now()
    let vx = 0
    let vy = 0

    const onMove = (ev: MouseEvent) => {
      const now = performance.now()
      const dtMs = Math.max(now - lastTs, 4)
      vx = vx * 0.4 + (((ev.clientX - lastX) / dtMs) * 1000) * 0.6
      vy = vy * 0.4 + (((ev.clientY - lastY) / dtMs) * 1000) * 0.6
      lastX = ev.clientX
      lastY = ev.clientY
      lastTs = now

      const { maxX, maxY, vw, vh } = getPanBounds(txRef.current.scale)
      txRef.current.x = rubberBand(originX + (ev.clientX - startX), -maxX, maxX, vw)
      txRef.current.y = rubberBand(originY + (ev.clientY - startY), -maxY, maxY, vh)
      applyDomTransform()
    }

    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      setIsDraggingMouse(false)
      if (performance.now() - lastTs < 90 && Math.hypot(vx, vy) > 140) {
        launchPanInertia(vx, vy)
      } else {
        springTo(txRef.current.scale, txRef.current.x, txRef.current.y)
      }
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a')) return
    triggerSmartDoubleTap(e.clientX, e.clientY)
  }

  const isZoomed = zoomPercent > 103
  const hudVisible = chromeVisible

  return (
    <m.div
      ref={backdropRef}
      key="gallery-fullscreen"
      role="dialog"
      aria-modal="true"
      aria-label={`Full screen view: ${item.title}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.2 }}
      style={{ backgroundColor: 'rgba(9, 7, 16, 0.96)' }}
      className="fixed inset-0 z-[110] flex items-center justify-center backdrop-blur-md select-none"
    >
      {/* Interactive Full-Viewport Touch & Mouse Stage */}
      <div
        ref={stageRef}
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        className={cn(
          'relative h-full w-full overflow-hidden touch-none',
          isZoomed ? (isDraggingMouse ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        )}
      >
        {/* GPU-Driven Artwork Layer (0 React re-renders during pinch/pan) */}
        <div
          ref={contentRef}
          style={{ willChange: 'transform' }}
          className="h-full w-full origin-center"
        >
          <m.div
            key={`fs-${item.id}`}
            initial={prefersReduced ? false : { opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: prefersReduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="h-full w-full"
          >
            <img
              ref={imgRef}
              src={item.imageUrl}
              alt={`${item.title} by ${item.artist}`}
              onLoad={e => {
                const el = e.currentTarget
                if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                  naturalRef.current = { w: el.naturalWidth, h: el.naturalHeight }
                }
              }}
              style={getGalleryImageStyle({ ...item, imageFit: effectiveFit })}
              className="pointer-events-none h-full w-full select-none"
              draggable={false}
            />
          </m.div>
        </div>

        {/* First-Open Micro Gesture Hint (auto-fades cleanly) */}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none fixed top-[max(68px,calc(env(safe-area-inset-top)+54px))] left-1/2 z-20 -translate-x-1/2 transition-opacity duration-500',
            showHint && hudVisible ? 'opacity-100' : 'opacity-0'
          )}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#12101a]/78 px-3.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-white/90 shadow-lg backdrop-blur-md">
            <span className="sm:hidden">Pinch or double-tap to zoom · Pull down to close</span>
            <span className="hidden sm:inline">Scroll or double-click to zoom · Drag to pan</span>
          </span>
        </div>

        {/* Top-Left Live Zoom Indicator Pill (always accessible when zoomed to 1-tap reset!) */}
        {isZoomed && (
          <div className="absolute top-[max(14px,env(safe-area-inset-top))] left-[max(14px,env(safe-area-inset-left))] z-30">
            <button
              type="button"
              onClick={handleResetZoom}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-white/22 bg-[#12101a]/82 px-3.5 text-[11.5px] font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-[#a288c7] active:scale-95"
            >
              <span className="tabular-nums">{zoomPercent}%</span>
              <span className="text-white/55">·</span>
              <span>Reset</span>
            </button>
          </div>
        )}

        {/* Top-Right Full-Screen Controls */}
        <div
          className={cn(
            'absolute top-[max(14px,env(safe-area-inset-top))] right-[max(14px,env(safe-area-inset-right))] z-30 flex items-center gap-2 transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]',
            hudVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-2 opacity-0'
          )}
        >
          <button
            type="button"
            onClick={handleToggleFit}
            className="inline-flex h-10 cursor-pointer items-center rounded-full border border-white/18 bg-[#12101a]/82 px-3.5 text-[11.5px] font-bold tracking-[0.04em] text-white shadow-lg backdrop-blur-md transition hover:bg-[#a288c7] active:scale-95"
          >
            {effectiveFit === 'cover' ? 'Fit Whole Art' : 'Fill Screen'}
          </button>
          {canAdminManage && (
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-white/18 bg-[#12101a]/82 px-3.5 text-[11.5px] font-bold tracking-[0.04em] text-white shadow-lg backdrop-blur-md transition hover:bg-[#a288c7] active:scale-95"
            >
              <PencilIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Adjust</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit full screen"
            title="Exit full screen"
            className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-white/18 bg-[#12101a]/82 text-white shadow-lg backdrop-blur-md transition hover:bg-[#a288c7] active:scale-95"
          >
            <Minimize2Icon className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Prev / Next Navigation (tucks away cleanly while zoomed in so art stays unobstructed) */}
        {canStep && (
          <>
            <button
              type="button"
              onClick={() => onStep(-1)}
              aria-label="Previous fan art"
              className={cn(
                'absolute top-1/2 left-[max(14px,env(safe-area-inset-left))] z-30 grid h-11 w-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/18 bg-[#12101a]/80 text-white shadow-lg backdrop-blur-md transition-all duration-250 hover:bg-[#a288c7] active:scale-95',
                hudVisible && !isZoomed ? 'opacity-100' : 'pointer-events-none opacity-0'
              )}
            >
              <ChevronLeftIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onStep(1)}
              aria-label="Next fan art"
              className={cn(
                'absolute top-1/2 right-[max(14px,env(safe-area-inset-right))] z-30 grid h-11 w-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/18 bg-[#12101a]/80 text-white shadow-lg backdrop-blur-md transition-all duration-250 hover:bg-[#a288c7] active:scale-95',
                hudVisible && !isZoomed ? 'opacity-100' : 'pointer-events-none opacity-0'
              )}
            >
              <ChevronRightIcon className="h-5 w-5" />
            </button>
          </>
        )}

        {/* Bottom Caption + Effortless One-Thumb Apple Zoom Pill [- 100% +] */}
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#090710]/90 via-[#090710]/50 to-transparent px-4 pt-14 pb-[max(16px,env(safe-area-inset-bottom))] transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-8',
            hudVisible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
          )}
        >
          <div className="pointer-events-auto mx-auto flex max-w-[1040px] flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[17px] leading-tight font-bold text-white sm:text-[22px]">
                {item.title}
              </h3>
              <p className="mt-1 flex items-baseline gap-1.5">
                <span className="gallery-artby-label shrink-0 text-[9.5px] text-white/75">
                  Art by
                </span>
                <span
                  aria-hidden="true"
                  className="h-1 w-1 shrink-0 -translate-y-[2px] rotate-45 bg-[#c4b1e1]"
                />
                <span className="gallery-artist-name--dark truncate text-[16px] sm:text-[17px]">
                  {item.artist}
                </span>
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Effortless Tactile Zoom Pill (works 1-thumb on mobile & click on PC) */}
              <div className="inline-flex h-10 items-center rounded-full border border-white/18 bg-[#12101a]/82 p-1 text-white shadow-lg backdrop-blur-md">
                <button
                  type="button"
                  disabled={zoomPercent <= 100}
                  onClick={() => handleStepZoom(-ZOOM_STEP)}
                  aria-label="Zoom out"
                  title="Zoom out (-)"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 active:scale-90 disabled:cursor-default disabled:opacity-35"
                >
                  <ZoomOutIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="Reset zoom (0)"
                  className="min-w-[46px] cursor-pointer px-1.5 text-center text-[11.5px] font-bold text-white/95 tabular-nums transition hover:text-[#d7b4ff]"
                >
                  {zoomPercent}%
                </button>
                <button
                  type="button"
                  disabled={zoomPercent >= MAX_SCALE * 100}
                  onClick={() => handleStepZoom(ZOOM_STEP)}
                  aria-label="Zoom in"
                  title="Zoom in (+)"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 active:scale-90 disabled:cursor-default disabled:opacity-35"
                >
                  <ZoomInIcon className="h-4 w-4" />
                </button>
              </div>

              {item.artistUrl && (
                <a
                  href={item.artistUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-1 rounded-full border border-white/25 bg-white/12 px-3.5 text-[11.5px] font-bold text-white backdrop-blur-md transition hover:bg-[#a288c7]"
                >
                  <span>Artist Link</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </m.div>
  )
})
