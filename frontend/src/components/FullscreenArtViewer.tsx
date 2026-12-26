import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, m } from 'motion/react'
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Maximize2Icon,
  Minimize2Icon,
  PencilIcon,
  ScanIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react'
import { getGalleryFraming } from '@/components/GalleryArtworkStudio'
import { cn, safeExternalHref } from '@/lib/utils'
import type { GalleryItem } from '@/types'

const MIN_SCALE = 1
const BASE_MAX_SCALE = 4
const ZOOM_STEP = 0.65
const APPLE_EASE = [0.22, 1, 0.36, 1] as const

const SLIDE_VARIANTS = {
  enter: (dir: number) =>
    dir === 0
      ? { opacity: 0, scale: 0.92, y: 12, x: 0 }
      : { opacity: 0, scale: 0.96, y: 0, x: dir * 52 },
  center: { opacity: 1, scale: 1, y: 0, x: 0 },
  exit: (dir: number) =>
    dir === 0
      ? { opacity: 0, scale: 0.95, y: 8, x: 0 }
      : { opacity: 0, scale: 0.96, y: 0, x: -dir * 42 },
}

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
 * Apple Motion Full-Screen Artwork Viewer:
 * - Always opens on full uncropped "Whole Art" (100% visible on PC, tablet & mobile)
 *   backed by a subtle artwork-tinted ambient blur aura.
 * - Silky 120fps spring scale-morph between "Whole Art" (1x) and edge-to-edge "Fill Screen"
 *   (computed mathematically from naturalWidth/naturalHeight — zero harsh object-fit snapping!).
 * - True 2-finger focal pinch-to-zoom, 1-thumb smart double-tap zoom, aspect-aware inertia panning,
 *   1-finger swipe browse, pull-down-to-dismiss, and tactile [- 100% +] zoom pill.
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
  const auraRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)
  const mouseDragCleanupRef = useRef<(() => void) | null>(null)

  // Always start on Whole Art so the entire illustration is visible first on mobile & PC
  const [viewMode, setViewMode] = useState<'whole' | 'fill'>('whole')
  const [zoomPercent, setZoomPercent] = useState(100)
  const [maxScaleState, setMaxScaleState] = useState(BASE_MAX_SCALE)
  const [chromeVisible, setChromeVisible] = useState(true)
  const [showHint, setShowHint] = useState(true)
  const [isDraggingMouse, setIsDraggingMouse] = useState(false)
  const [slideDir, setSlideDir] = useState<1 | -1 | 0>(0)

  // Mutable 60/120Hz gesture & spring state (0 React re-renders during live pinch/pan)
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

  const itemRef = useRef(item)
  itemRef.current = item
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
   * Computes exact Whole-Art (contain) rect, exact Fill-Screen (cover) scale multiplier,
   * and dynamic max zoom ceiling for the current artwork & viewport.
   */
  const getMetrics = useCallback(() => {
    const { vw, vh } = getStageSize()
    let { w: nw, h: nh } = naturalRef.current
    const el = imgRef.current
    if ((nw <= 0 || nh <= 0) && el && el.naturalWidth > 0 && el.naturalHeight > 0) {
      nw = el.naturalWidth
      nh = el.naturalHeight
      naturalRef.current = { w: nw, h: nh }
    }
    if (nw > 0 && nh > 0) {
      const containRatio = Math.min(vw / nw, vh / nh)
      const coverRatio = Math.max(vw / nw, vh / nh)
      const baseW = nw * containRatio
      const baseH = nh * containRatio
      const fillScale = clamp(coverRatio / containRatio, 1, 6.2)
      const maxScale = Math.max(BASE_MAX_SCALE, Math.min(7.5, Math.ceil(fillScale * 1.75 * 10) / 10))
      return { vw, vh, baseW, baseH, fillScale, maxScale }
    }
    return { vw, vh, baseW: vw, baseH: vh, fillScale: 1, maxScale: BASE_MAX_SCALE }
  }, [getStageSize])

  const getPanBounds = useCallback(
    (scale: number) => {
      const mInfo = getMetrics()
      return {
        ...mInfo,
        maxX: Math.max(0, (mInfo.baseW * scale - mInfo.vw) / 2),
        maxY: Math.max(0, (mInfo.baseH * scale - mInfo.vh) / 2),
      }
    },
    [getMetrics]
  )

  const syncUiFromScale = useCallback(
    (scale: number) => {
      const { fillScale, maxScale } = getMetrics()
      const pct = Math.round(scale * 100)
      setZoomPercent(prev => (Math.abs(prev - pct) >= 1 ? pct : prev))
      setMaxScaleState(prev => (Math.abs(prev - maxScale) >= 0.05 ? maxScale : prev))
      const effectiveFill = fillScale > 1.03 ? fillScale : 1.12
      const fillThreshold = Math.min(effectiveFill * 0.9, 1 + (effectiveFill - 1) * 0.65)
      setViewMode(scale >= Math.max(1.05, fillThreshold) ? 'fill' : 'whole')
    },
    [getMetrics]
  )

  const applyDomTransform = useCallback(() => {
    const content = contentRef.current
    const backdrop = backdropRef.current
    const aura = auraRef.current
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
      const bgAlpha = 0.96 * (1 - dismissProgress * 0.72)
      backdrop.style.backgroundColor = `rgba(9, 7, 16, ${bgAlpha.toFixed(3)})`
    }
    if (aura) {
      // Gently crossfade ambient blur out as artwork fills the viewport or pulls to dismiss
      const fillFade = clamp(1 - (scale - 1) * 0.65, 0, 1)
      aura.style.opacity = (0.38 * fillFade * (1 - dismissProgress)).toFixed(3)
    }
  }, [getStageSize])

  /** Critically-damped Apple Motion spring to target (scale, x, y, swipeX=0, dismissY=0) */
  const springTo = useCallback(
    (targetScale: number, targetX: number, targetY: number, initialVx = 0, initialVy = 0) => {
      cancelAnim()
      const { maxScale } = getMetrics()
      const clampedScale = clamp(targetScale, MIN_SCALE, maxScale)
      const { maxX, maxY } = getPanBounds(clampedScale)
      const tx = clamp(targetX, -maxX, maxX)
      const ty = clamp(targetY, -maxY, maxY)

      if (prefersReducedRef.current) {
        txRef.current = { scale: clampedScale, x: tx, y: ty, swipeX: 0, dismissY: 0 }
        applyDomTransform()
        syncUiFromScale(clampedScale)
        return
      }

      let vScale = 0
      let vx = initialVx
      let vy = initialVy
      let vSwipe = 0
      let vDismiss = 0
      let lastTs = performance.now()
      // Silky Apple Motion spring response (crisp, zero overshoot wobble)
      const stiffness = 290
      const damping = 31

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
          syncUiFromScale(clampedScale)
          rafRef.current = null
          return
        }

        rafRef.current = requestAnimationFrame(step)
      }

      syncUiFromScale(clampedScale)
      rafRef.current = requestAnimationFrame(step)
    },
    [applyDomTransform, cancelAnim, getMetrics, getPanBounds, syncUiFromScale]
  )

  /** Smooth inertia momentum glide after flicking zoomed artwork, cushioned cleanly at exact edges */
  const launchPanInertia = useCallback(
    (vxPxPerSec: number, vyPxPerSec: number) => {
      cancelAnim()
      const { maxScale } = getMetrics()
      const curScale = clamp(txRef.current.scale, MIN_SCALE, maxScale)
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

        const decay = Math.pow(0.06, dt)
        vx *= decay
        vy *= decay

        cur.x += vx * dt
        cur.y += vy * dt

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
    [applyDomTransform, cancelAnim, getMetrics, getPanBounds, springTo]
  )

  /** Focal zoom around a viewport point (clientX, clientY) */
  const zoomAroundPoint = useCallback(
    (nextScale: number, clientX: number, clientY: number, animate = true) => {
      const el = stageRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const fx = clientX - (rect.left + rect.width / 2)
      const fy = clientY - (rect.top + rect.height / 2)

      const { maxScale } = getMetrics()
      const clampedScale = clamp(nextScale, MIN_SCALE, maxScale)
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
        syncUiFromScale(clampedScale)
      }
    },
    [applyDomTransform, cancelAnim, getMetrics, getPanBounds, springTo, syncUiFromScale]
  )

  /**
   * Apple Motion mode morph:
   * - 'whole' -> springs cleanly back to 1.0x centered Whole Art
   * - 'fill'  -> springs cleanly to exact edge-to-edge fillScale framed on saved focusX/focusY
   */
  const morphToMode = useCallback(
    (targetMode: 'whole' | 'fill') => {
      setShowHint(false)
      setViewMode(targetMode)
      if (targetMode === 'whole') {
        springTo(1, 0, 0)
        return
      }
      const { fillScale } = getMetrics()
      // If artwork already matches screen ratio almost 1:1, give a subtle tactile 1.12x immersive fill
      const targetScale = fillScale > 1.03 ? fillScale : 1.12
      const { maxX, maxY } = getPanBounds(targetScale)
      const { focusX, focusY } = getGalleryFraming(itemRef.current)
      const targetX = ((50 - focusX) / 50) * maxX
      const targetY = ((50 - focusY) / 50) * maxY
      springTo(targetScale, targetX, targetY)
    },
    [getMetrics, getPanBounds, springTo]
  )

  /** Smart 1-thumb double-tap / double-click zoom */
  const triggerSmartDoubleTap = useCallback(
    (clientX: number, clientY: number) => {
      const curScale = txRef.current.scale
      if (curScale > 1.08) {
        setViewMode('whole')
        springTo(1, 0, 0)
        setChromeVisible(true)
        return
      }
      const { fillScale, maxScale } = getMetrics()
      // Zoom smoothly to either Fill Screen or a comfortable ~2.5x inspection zoom
      const smartTarget = clamp(Math.max(2.4, Math.min(fillScale, 3.4)), 2.2, maxScale)
      setChromeVisible(false)
      zoomAroundPoint(smartTarget, clientX, clientY, true)
    },
    [getMetrics, springTo, zoomAroundPoint]
  )

  const handleStepZoom = useCallback(
    (delta: number) => {
      const { vw, vh, maxScale } = getMetrics()
      const rect = stageRef.current?.getBoundingClientRect()
      const cx = rect ? rect.left + rect.width / 2 : vw / 2
      const cy = rect ? rect.top + rect.height / 2 : vh / 2
      const next = clamp(Math.round((txRef.current.scale + delta) * 20) / 20, MIN_SCALE, maxScale)
      if (next <= 1.02) {
        setViewMode('whole')
        springTo(1, 0, 0)
      } else {
        zoomAroundPoint(next, cx, cy, true)
      }
    },
    [getMetrics, springTo, zoomAroundPoint]
  )

  const handleResetZoom = useCallback(() => {
    setShowHint(false)
    setViewMode('whole')
    springTo(1, 0, 0)
    setChromeVisible(true)
  }, [springTo])

  const handleDirectionalStep = useCallback(
    (delta: -1 | 1) => {
      setSlideDir(delta)
      onStep(delta)
    },
    [onStep]
  )

  // Reset cleanly to Whole Art whenever switching artworks
  useEffect(() => {
    cancelAnim()
    setViewMode('whole')
    setZoomPercent(100)
    setChromeVisible(true)
    txRef.current = { scale: 1, x: 0, y: 0, swipeX: 0, dismissY: 0 }
    const el = imgRef.current
    if (el && el.complete && el.naturalWidth > 0 && el.naturalHeight > 0) {
      naturalRef.current = { w: el.naturalWidth, h: el.naturalHeight }
      setMaxScaleState(getMetrics().maxScale)
    } else {
      naturalRef.current = { w: 0, h: 0 }
    }
    applyDomTransform()
  }, [item.id, cancelAnim, applyDomTransform, getMetrics])

  // Auto-fade first-open micro-hint after 2.8s
  useEffect(() => {
    const id = window.setTimeout(() => setShowHint(false), 2800)
    return () => window.clearTimeout(id)
  }, [])

  // Keyboard zoom & directional slide shortcuts (+, -, 0, F to toggle Whole/Fill, ArrowLeft/ArrowRight)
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
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault()
        morphToMode(viewMode === 'whole' ? 'fill' : 'whole')
      } else if (e.key === 'ArrowRight') {
        setSlideDir(1)
      } else if (e.key === 'ArrowLeft') {
        setSlideDir(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleStepZoom, handleResetZoom, morphToMode, viewMode])

  // Re-clamp cleanly on viewport orientation change / window resize
  useEffect(() => {
    const onResize = () => {
      const { maxScale } = getMetrics()
      setMaxScaleState(maxScale)
      const cur = txRef.current
      if (cur.scale > 1.01) {
        const clampedS = clamp(cur.scale, MIN_SCALE, maxScale)
        const { maxX, maxY } = getPanBounds(clampedS)
        cur.scale = clampedS
        cur.x = clamp(cur.x, -maxX, maxX)
        cur.y = clamp(cur.y, -maxY, maxY)
        applyDomTransform()
      }
    }
    window.addEventListener('resize', onResize, { passive: true })
    return () => window.removeEventListener('resize', onResize)
  }, [applyDomTransform, getMetrics, getPanBounds])

  // Cleanup RAF, tap timers & active mouse-drag listeners on unmount
  useEffect(() => {
    return () => {
      cancelAnim()
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current)
      mouseDragCleanupRef.current?.()
      mouseDragCleanupRef.current = null
    }
  }, [cancelAnim])

  // Modal focus management: focus dialog on open, trap Tab/Shift+Tab inside viewer, restore opener focus on unmount
  useEffect(() => {
    const prevFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const container = backdropRef.current
    container?.focus({ preventScroll: true })

    const FOCUSABLE_SELECTOR =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const dialog = backdropRef.current
      if (!dialog) return

      const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        el => {
          if (el.getClientRects().length === 0) return false
          const style = window.getComputedStyle(el)
          return style.visibility !== 'hidden' && style.pointerEvents !== 'none'
        }
      )

      if (focusables.length === 0) {
        e.preventDefault()
        dialog.focus({ preventScroll: true })
        return
      }

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null

      if (!active || !dialog.contains(active)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
        return
      }

      if (e.shiftKey) {
        if (active === first || active === dialog) {
          e.preventDefault()
          last.focus()
        }
      } else if (active === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true })
      }
    }
  }, [])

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

        const { maxScale } = getMetrics()
        const rawScale = pinchStartScale * (dist / pinchStartDist)
        let nextScale = rawScale
        if (rawScale < MIN_SCALE) {
          nextScale = Math.max(0.76, MIN_SCALE - (MIN_SCALE - rawScale) * 0.32)
        } else if (rawScale > maxScale) {
          nextScale = Math.min(maxScale + 1.2, maxScale + (rawScale - maxScale) * 0.25)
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
        syncUiFromScale(clamp(nextScale, MIN_SCALE, maxScale))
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
          } else {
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

      // Seamless 2-finger -> 1-finger handoff
      if (mode === 'pinch' && e.touches.length === 1) {
        if (txRef.current.scale > 1.03) {
          beginSingleTouch(e.touches[0])
          mode = 'pan'
          return
        }
        mode = 'none'
        setViewMode('whole')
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
      const { maxScale } = getMetrics()

      if (finishedMode === 'pinch') {
        const targetScale = cur.scale < 1.06 ? 1 : clamp(cur.scale, MIN_SCALE, maxScale)
        if (targetScale === 1) {
          setViewMode('whole')
          springTo(1, 0, 0)
          setChromeVisible(true)
        } else {
          springTo(targetScale, cur.x, cur.y)
        }
        return
      }

      if ((finishedMode === 'tap-or-pan' || finishedMode === 'pan') && totalDist < 12 && elapsed < 285) {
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
          const delta: -1 | 1 = cur.swipeX < 0 ? 1 : -1
          setSlideDir(delta)
          onStepRef.current(delta)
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

    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const { maxScale } = getMetrics()
      const factor = e.ctrlKey ? Math.exp(-e.deltaY * 0.01) : Math.exp(-e.deltaY * 0.0022)
      const next = clamp(txRef.current.scale * factor, MIN_SCALE, maxScale)
      if (next <= 1.02 && factor < 1) {
        setViewMode('whole')
        springTo(1, 0, 0)
        setChromeVisible(true)
      } else {
        zoomAroundPoint(next, e.clientX, e.clientY, false)
      }
    }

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
    getMetrics,
    getPanBounds,
    launchPanInertia,
    springTo,
    syncUiFromScale,
    triggerSmartDoubleTap,
    zoomAroundPoint,
  ])

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a')) return
    if (txRef.current.scale <= 1.03) return

    e.preventDefault()
    mouseDragCleanupRef.current?.()
    mouseDragCleanupRef.current = null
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

    const cleanup = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      if (mouseDragCleanupRef.current === cleanup) {
        mouseDragCleanupRef.current = null
      }
    }

    const onUp = () => {
      cleanup()
      setIsDraggingMouse(false)
      if (performance.now() - lastTs < 90 && Math.hypot(vx, vy) > 140) {
        launchPanInertia(vx, vy)
      } else {
        springTo(txRef.current.scale, txRef.current.x, txRef.current.y)
      }
    }

    mouseDragCleanupRef.current = cleanup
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
  const maxPct = Math.round(maxScaleState * 100)

  return (
    <m.div
      ref={backdropRef}
      key="gallery-fullscreen"
      role="dialog"
      aria-modal="true"
      aria-label={`Full screen view: ${item.title}`}
      tabIndex={-1}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.24, ease: APPLE_EASE }}
      style={{ backgroundColor: 'rgba(9, 7, 16, 0.96)' }}
      className="fixed inset-0 z-[110] flex items-center justify-center overflow-hidden outline-none select-none"
    >
      {/* Eye-Dropping Apple Music / Photos Artwork-Tinted Ambient Aura behind Whole Art */}
      {!prefersReduced && (
        <div
          ref={auraRef}
          aria-hidden="true"
          style={{ opacity: 0.38, willChange: 'opacity' }}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <AnimatePresence mode="sync" initial>
            <m.img
              key={`aura-${item.id}`}
              src={item.imageUrl}
              alt=""
              initial={{ opacity: 0, scale: 1.08 }}
              animate={{ opacity: 1, scale: 1.15 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: APPLE_EASE }}
              className="transform-gpu absolute inset-0 h-full w-full object-cover blur-[36px] saturate-150 sm:blur-[52px]"
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(9,7,16,0.32)_0%,rgba(9,7,16,0.82)_100%)]" />
        </div>
      )}

      {/* Interactive Full-Viewport Touch & Mouse Stage */}
      <div
        ref={stageRef}
        data-allow-pinch="true"
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        className={cn(
          'relative h-full w-full overflow-hidden touch-none',
          isZoomed ? (isDraggingMouse ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        )}
      >
        {/* GPU-Driven Artwork Layer (always object-contain; Fill Screen smoothly morphs via exact spring scale!) */}
        <div
          ref={contentRef}
          style={{ willChange: 'transform' }}
          className="relative h-full w-full origin-center"
        >
          <AnimatePresence mode="sync" custom={slideDir}>
            <m.div
              key={`fs-${item.id}`}
              custom={slideDir}
              variants={SLIDE_VARIANTS}
              initial={prefersReduced ? false : 'enter'}
              animate="center"
              exit={prefersReduced ? undefined : 'exit'}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : slideDir === 0
                    ? { type: 'spring', stiffness: 320, damping: 32, mass: 0.85 }
                    : { duration: 0.34, ease: APPLE_EASE }
              }
              className="absolute inset-0 h-full w-full"
            >
              <img
                ref={el => {
                  if (el && itemRef.current.id === item.id) imgRef.current = el
                }}
                src={item.imageUrl}
                alt={`${item.title} by ${item.artist}`}
                onLoad={e => {
                  const el = e.currentTarget
                  if (itemRef.current.id === item.id && el.naturalWidth > 0 && el.naturalHeight > 0) {
                    naturalRef.current = { w: el.naturalWidth, h: el.naturalHeight }
                    setMaxScaleState(getMetrics().maxScale)
                  }
                }}
                className="pointer-events-none h-full w-full object-contain object-center select-none"
                draggable={false}
              />
            </m.div>
          </AnimatePresence>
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
            <span className="hidden sm:inline">Scroll or double-click to zoom · Press F for Fill Screen</span>
          </span>
        </div>

        {/* Top Bar: Apple Sliding Liquid-Glass [ Whole Art | Fill Screen ] Toggle + Adjust + Exit */}
        <div
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-[max(14px,env(safe-area-inset-left))] pt-[max(14px,env(safe-area-inset-top))] pr-[max(14px,env(safe-area-inset-right))] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            hudVisible ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
          )}
        >
          {/* Animated Apple Liquid-Glass Segmented Pill */}
          <div
            role="group"
            aria-label="Artwork display mode"
            className={cn(
              'relative inline-flex h-10 items-center rounded-full border border-white/20 bg-[#12101a]/78 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_14px_34px_-10px_rgba(0,0,0,0.65)] backdrop-blur-xl',
              hudVisible ? 'pointer-events-auto' : 'pointer-events-none'
            )}
          >
            {(
              [
                { id: 'whole', label: 'Whole Art', Icon: ScanIcon },
                { id: 'fill', label: 'Fill Screen', Icon: Maximize2Icon },
              ] as const
            ).map(opt => {
              const active = viewMode === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => morphToMode(opt.id)}
                  className={cn(
                    'relative z-10 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-bold tracking-[0.02em] transition-colors duration-200 sm:px-3',
                    active ? 'text-[#12101a]' : 'text-white/80 hover:text-white'
                  )}
                >
                  {active && (
                    <m.span
                      layoutId="fs-viewmode-pill"
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 460, damping: 34, mass: 0.8 }
                      }
                      className="absolute inset-0 -z-10 rounded-full bg-white shadow-[0_2px_10px_rgba(255,255,255,0.34)]"
                    />
                  )}
                  <opt.Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{opt.label}</span>
                </button>
              )
            })}
          </div>

          {/* Right Action Cluster */}
          <div
            className={cn(
              'flex items-center gap-2',
              hudVisible ? 'pointer-events-auto' : 'pointer-events-none'
            )}
          >
            {canAdminManage && (
              <button
                type="button"
                onClick={() => onEdit(item)}
                aria-label="Adjust framing"
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/18 bg-[#12101a]/78 text-[11.5px] font-bold tracking-[0.04em] text-white shadow-lg backdrop-blur-xl transition hover:bg-[#a288c7] active:scale-95 sm:w-auto sm:px-3.5"
              >
                <PencilIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Adjust</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Exit full screen"
              title="Exit full screen (Esc)"
              className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-white/18 bg-[#12101a]/78 text-white shadow-lg backdrop-blur-xl transition hover:bg-[#a288c7] active:scale-95"
            >
              <Minimize2Icon className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Floating Minimal Reset Chip when Zoomed & HUD Tucked Away (never traps mobile user!) */}
        {isZoomed && !hudVisible && (
          <div className="absolute top-[max(14px,env(safe-area-inset-top))] left-[max(14px,env(safe-area-inset-left))] z-30">
            <button
              type="button"
              onClick={handleResetZoom}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/22 bg-[#12101a]/82 px-3.5 text-[11.5px] font-bold text-white shadow-lg backdrop-blur-xl transition hover:bg-[#a288c7] active:scale-95"
            >
              <span className="tabular-nums">{zoomPercent}%</span>
              <span className="text-white/55">·</span>
              <span>Whole Art</span>
            </button>
          </div>
        )}

        {/* Prev / Next Navigation (tucks away cleanly while zoomed in) */}
        {canStep && (
          <>
            <button
              type="button"
              onClick={() => handleDirectionalStep(-1)}
              aria-label="Previous fan art"
              className={cn(
                'absolute top-1/2 left-[max(14px,env(safe-area-inset-left))] z-30 grid h-11 w-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/18 bg-[#12101a]/78 text-white shadow-lg backdrop-blur-xl transition-all duration-250 hover:bg-[#a288c7] active:scale-95',
                hudVisible && !isZoomed ? 'opacity-100' : 'pointer-events-none opacity-0'
              )}
            >
              <ChevronLeftIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => handleDirectionalStep(1)}
              aria-label="Next fan art"
              className={cn(
                'absolute top-1/2 right-[max(14px,env(safe-area-inset-right))] z-30 grid h-11 w-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/18 bg-[#12101a]/78 text-white shadow-lg backdrop-blur-xl transition-all duration-250 hover:bg-[#a288c7] active:scale-95',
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
            'pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#090710]/92 via-[#090710]/52 to-transparent px-4 pt-14 pb-[max(16px,env(safe-area-inset-bottom))] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-8',
            hudVisible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
          )}
        >
          <div
            className={cn(
              'mx-auto flex max-w-[1040px] flex-wrap items-end justify-between gap-3',
              hudVisible ? 'pointer-events-auto' : 'pointer-events-none'
            )}
          >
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
              {/* Effortless Tactile Apple Zoom Pill */}
              <div className="inline-flex h-10 items-center rounded-full border border-white/18 bg-[#12101a]/78 p-1 text-white shadow-lg backdrop-blur-xl">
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
                  title="Reset to Whole Art (0)"
                  className="min-w-[46px] cursor-pointer px-1.5 text-center text-[11.5px] font-bold text-white/95 tabular-nums transition hover:text-[#d7b4ff]"
                >
                  {zoomPercent}%
                </button>
                <button
                  type="button"
                  disabled={zoomPercent >= maxPct}
                  onClick={() => handleStepZoom(ZOOM_STEP)}
                  aria-label="Zoom in"
                  title="Zoom in (+)"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 active:scale-90 disabled:cursor-default disabled:opacity-35"
                >
                  <ZoomInIcon className="h-4 w-4" />
                </button>
              </div>

              {safeExternalHref(item.artistUrl) && (
                <a
                  href={safeExternalHref(item.artistUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-1 rounded-full border border-white/25 bg-white/12 px-3.5 text-[11.5px] font-bold text-white backdrop-blur-xl transition hover:bg-[#a288c7]"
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
