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
import { ScrollReveal } from '@/components/ScrollReveal'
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
  widthClass: string
  aspectClass: string
  dropDesktop: number
  dropMobile: number
  tilt: number
}

// Rhythmic 6-frame hanging pattern: varied authentic Polaroid formats (Square 600, Instax Wide, Instax Mini)
// suspended at staggered cord lengths & organic tilts from the top studio wire.
const HANG_SLOTS: readonly HangSlot[] = [
  { widthClass: 'w-[188px] sm:w-[228px] lg:w-[244px]', aspectClass: 'aspect-square', dropDesktop: 26, dropMobile: 20, tilt: -1.6 },
  { widthClass: 'w-[220px] sm:w-[268px] lg:w-[288px]', aspectClass: 'aspect-[4/3]', dropDesktop: 48, dropMobile: 34, tilt: 1.9 },
  { widthClass: 'w-[172px] sm:w-[206px] lg:w-[222px]', aspectClass: 'aspect-[4/5]', dropDesktop: 22, dropMobile: 18, tilt: -1.2 },
  { widthClass: 'w-[190px] sm:w-[232px] lg:w-[248px]', aspectClass: 'aspect-square', dropDesktop: 52, dropMobile: 38, tilt: 1.4 },
  { widthClass: 'w-[216px] sm:w-[262px] lg:w-[282px]', aspectClass: 'aspect-[4/3]', dropDesktop: 32, dropMobile: 24, tilt: -2.0 },
  { widthClass: 'w-[174px] sm:w-[210px] lg:w-[226px]', aspectClass: 'aspect-[4/5]', dropDesktop: 42, dropMobile: 30, tilt: 1.5 },
] as const

const APPLE_EASE = [0.22, 1, 0.36, 1] as const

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

  // Always repeat exact whole cycles so no artwork ever sits beside itself at the wrap seam
  const cycleItems = useMemo(() => {
    if (items.length === 0) return []
    const repeats = Math.max(1, Math.ceil(6 / items.length))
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
        'gallery-wire-stage relative w-full overflow-hidden pt-[10px] pb-8 sm:pb-10',
        isDraggingUi ? 'cursor-grabbing' : 'cursor-grab'
      )}
    >
      {/* Continuous full-width horizontal studio gallery rail */}
      <div
        aria-hidden="true"
        className="gallery-wire-rail pointer-events-none absolute inset-x-0 top-[14px] z-[1] h-[8px]"
      />

      {/* Soft #a288c7 edge fades melting both rail and Polaroids cleanly into the purple backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-20 w-8 bg-gradient-to-r from-[#a288c7] via-[#a288c7]/75 to-transparent sm:w-16 lg:w-28"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-20 w-8 bg-gradient-to-l from-[#a288c7] via-[#a288c7]/75 to-transparent sm:w-16 lg:w-28"
      />

      {/* 3 identical cycles guarantee zero blank right edges even on 2560px–3440px ultrawide screens */}
      <div ref={trackRef} className="gallery-wire-track relative z-[2] flex w-max items-start">
        {[0, 1, 2].map(loopCopy => (
          <div
            key={loopCopy}
            ref={loopCopy === 0 ? firstCopyRef : undefined}
            aria-hidden={loopCopy > 0 ? true : undefined}
            className="flex shrink-0 items-start gap-6 pr-6 sm:gap-9 sm:pr-9 lg:gap-11 lg:pr-11"
          >
            {cycleItems.map((item, idx) => {
              // Avoid two identical drop heights meeting at the seam when cycle length is 6k + 1
              const slotIdx =
                idx === cycleItems.length - 1 && idx % HANG_SLOTS.length === 0
                  ? 3
                  : idx % HANG_SLOTS.length
              const slot = HANG_SLOTS[slotIdx]
              const displayNumber = (idx % items.length) + 1

              return (
                <button
                  key={`${loopCopy}-${item.id}-${idx}`}
                  type="button"
                  tabIndex={loopCopy > 0 ? -1 : 0}
                  onClick={() => handleCardClick(item.id)}
                  onDragStart={e => e.preventDefault()}
                  className={cn(
                    'gallery-hang-item group relative flex shrink-0 cursor-pointer flex-col items-center text-left not-italic focus-visible:outline-none',
                    slot.widthClass
                  )}
                >
                  {/* Rail Hook Clasp anchored directly onto the horizontal bar */}
                  <span aria-hidden="true" className="relative z-10 flex flex-col items-center">
                    <span className="gallery-brass-hook block h-[16px] w-[9px] rounded-[3px] border border-[#1d1d1f]/85" />
                    <span className="-mt-[2px] block h-[7px] w-[7px] rounded-full border-[1.5px] border-[#efd489] bg-[#1d1d1f]/55 shadow-sm" />
                  </span>

                  {/* Pivoting Pendulum Assembly: V-wire + Brass Clamp + Polaroid Card stay geometrically locked */}
                  <span
                    className="gallery-hang-pendulum flex w-full flex-col items-center"
                    style={{
                      ['--polaroid-tilt' as string]: `${slot.tilt}deg`,
                      ['--wire-drop' as string]: `${slot.dropDesktop}px`,
                      ['--wire-drop-mobile' as string]: `${slot.dropMobile}px`,
                    }}
                  >
                    {/* Crisp twin V-hanging wire */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 120 100"
                      preserveAspectRatio="none"
                      className="gallery-hang-wire -mt-[2px] w-[112px] overflow-visible sm:w-[132px]"
                    >
                      <line
                        x1="60"
                        y1="0"
                        x2="28"
                        y2="100"
                        stroke="rgba(29,29,31,0.34)"
                        strokeWidth="2.4"
                        vectorEffect="non-scaling-stroke"
                      />
                      <line
                        x1="60"
                        y1="0"
                        x2="92"
                        y2="100"
                        stroke="rgba(29,29,31,0.34)"
                        strokeWidth="2.4"
                        vectorEffect="non-scaling-stroke"
                      />
                      <line
                        x1="60"
                        y1="0"
                        x2="28"
                        y2="100"
                        stroke="rgba(255,255,255,0.88)"
                        strokeWidth="1.35"
                        vectorEffect="non-scaling-stroke"
                      />
                      <line
                        x1="60"
                        y1="0"
                        x2="92"
                        y2="100"
                        stroke="rgba(255,255,255,0.88)"
                        strokeWidth="1.35"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>

                    {/* Studio Brass Polaroid Clamp Bar */}
                    <span
                      aria-hidden="true"
                      className="relative z-10 -mt-[3px] -mb-[5px] flex flex-col items-center"
                    >
                      <span className="gallery-brass-bar block h-[7px] w-[68px] rounded-full border border-[#1d1d1f]/85 sm:w-[78px]" />
                      <span className="flex w-[42px] justify-between sm:w-[48px]">
                        <span className="block h-[4px] w-[4px] rounded-b-[1px] bg-[#1d1d1f]/85" />
                        <span className="block h-[4px] w-[4px] rounded-b-[1px] bg-[#1d1d1f]/85" />
                      </span>
                    </span>

                    {/* Authentic Polaroid Print Frame */}
                    <span className="gallery-hang-card flex w-full flex-col overflow-hidden rounded-[7px] border-[1.5px] border-[#1d1d1f] bg-[#fdfcff] p-2.5 pb-3.5 group-focus-visible:ring-2 group-focus-visible:ring-white group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#a288c7] sm:p-3 sm:pb-4">
                      <span
                        className={cn(
                          'relative block w-full overflow-hidden rounded-[2px] border border-[#1d1d1f]/14 bg-[#16151a]',
                          slot.aspectClass
                        )}
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          loading={loopCopy === 0 ? 'eager' : 'lazy'}
                          decoding="async"
                          draggable={false}
                          className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.045]"
                        />
                        {/* Subtle Polaroid glossy paper film sheen */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/14 via-transparent to-black/10 opacity-75"
                        />
                      </span>

                      {/* Classic Polaroid Chin Caption */}
                      <span className="mt-2.5 block px-0.5 sm:mt-3">
                        <span className="block truncate text-[12.5px] leading-snug font-bold tracking-[-0.015em] text-[#1d1d1f] sm:text-[13.5px]">
                          {item.title}
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold text-[#6f5894] sm:text-[11.5px]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a288c7]"
                            />
                            <span className="truncate">by {item.artist}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[9.5px] font-semibold text-[#8e8e93] tabular-nums sm:text-[10px]">
                            #{String(displayNumber).padStart(2, '0')}
                          </span>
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
      className="min-h-[calc(100svh-56px)] overflow-x-clip bg-[#a288c7] py-14 text-white sm:py-20"
    >
      {/* 1. Editorial Header (above the fold — enters crisply with page glide, no delayed double-fade) */}
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        <div className="mb-7 flex flex-col gap-5 border-b border-white/25 pb-7 sm:mb-9 sm:pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4 sm:gap-y-1">
              <h1 className="font-impact text-[clamp(44px,7vw,92px)] leading-[0.9] tracking-[0.01em] text-white uppercase [text-shadow:0.06em_0.06em_0_#1d1d1f,0_10px_22px_rgba(29,29,31,0.28)]">
                {siteCopy.galleryPageTitle}
              </h1>
              <span className="font-script inline-block rotate-0 pr-1 text-[23px] leading-tight font-bold text-white select-none sm:-rotate-3 sm:text-[clamp(25px,3.6vw,35px)]">
                Starlight Polaroids · {displayItems.length} {displayItems.length === 1 ? 'Piece' : 'Pieces'}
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

      {/* 2. Hanging Polaroid Studio Wire Marquee (smooth 60/120Hz glide + touch swipe/drag) */}
      {displayItems.length > 0 && (
        <div className="mb-6 w-full sm:mb-8">
          <PolaroidWireMarquee
            items={displayItems}
            paused={marqueePaused}
            prefersReduced={Boolean(prefersReduced)}
            onSelect={setSelectedId}
          />
        </div>
      )}

      {/* 3. Polaroid Collection — Alternating 2:1 / 1:2 Bento Layout on Tablet/PC, Uniform Stack on Mobile */}
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        <ScrollReveal className="mb-6 flex items-center justify-between gap-3 not-italic">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="h-3.5 w-1 -skew-x-12 rounded-[1px] bg-[#1d1d1f]" />
            <h2 className="text-[12px] font-extrabold tracking-[0.16em] text-white uppercase">
              Polaroid Collection
            </h2>
            <span className="inline-flex -skew-x-6 items-center justify-center rounded-md bg-[#1d1d1f] px-2.5 py-1 text-[11px] leading-none font-bold text-white tabular-nums shadow-[3px_3px_0px_rgba(255,255,255,0.8)]">
              {displayItems.length} {displayItems.length === 1 ? 'PIECE' : 'PIECES'}
            </span>
          </div>
          <span className="text-[11.5px] font-medium text-white/80">
            {isUsingPlaceholders ? 'Placeholder set' : 'Community showcase'}
          </span>
        </ScrollReveal>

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
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 flex-1 truncate text-[16px] leading-snug font-bold tracking-[-0.015em] text-[#1d1d1f]">
                        {item.title}
                      </h3>
                      <span className="mt-0.5 shrink-0 font-mono text-[10.5px] font-semibold text-[#8e8e93] tabular-nums">
                        #{String(idx + 1).padStart(2, '0')}
                      </span>
                    </div>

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

      {/* 4. LayoutGrid-Studied Spotlight Polaroid Lightbox (Fixed Overlay, Works at Any Scroll Position) */}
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
              key={selectedItem.id}
              initial={prefersReduced ? false : { opacity: 0, scale: 0.93, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: prefersReduced ? 0 : 0.3, ease: APPLE_EASE }}
              onClick={e => e.stopPropagation()}
              className="relative flex max-h-[92svh] w-full max-w-[780px] flex-col overflow-hidden rounded-[26px] border-2 border-[#1d1d1f] bg-white p-3.5 pb-4 text-left not-italic shadow-[8px_8px_0px_#a288c7,0_32px_80px_-20px_rgba(0,0,0,0.55)] sm:p-5"
            >
              {/* Full Uncropped Artwork Stage */}
              <div className="relative flex min-h-[220px] w-full items-center justify-center overflow-hidden rounded-[18px] bg-[#16151a]">
                <img
                  src={selectedItem.imageUrl}
                  alt={`${selectedItem.title} by ${selectedItem.artist}`}
                  className="max-h-[52svh] w-full object-contain sm:max-h-[58svh]"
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

                {/* Prev / Next Polaroid Navigation */}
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

              {/* Sliding SelectedCard-Style Polaroid Caption Panel */}
              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReduced ? 0 : 0.28, delay: prefersReduced ? 0 : 0.06, ease: APPLE_EASE }}
                className="mt-4 overflow-y-auto px-1 pb-1"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[20px] leading-tight font-bold tracking-[-0.02em] text-[#1d1d1f] sm:text-[23px]">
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

                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#f5f5f7] px-2.5 py-1 font-mono text-[11px] font-bold text-[#6e6e73] tabular-nums">
                      {String(selectedIndex + 1).padStart(2, '0')} / {String(displayItems.length).padStart(2, '0')}
                    </span>
                    {canAdminManage && (
                      <button
                        type="button"
                        onClick={() => openEditSheet(selectedItem)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 text-[11px] font-bold tracking-[0.06em] text-white uppercase transition hover:bg-[#a288c7]"
                      >
                        <PencilIcon className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedItem.description && (
                  <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-[#4b4b52]">
                    {selectedItem.description}
                  </p>
                )}
              </m.div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* 5. Effortless Admin Fan Art Add / Edit / Delete Sheet */}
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
              className="relative flex max-h-[92svh] w-full max-w-[580px] flex-col overflow-hidden rounded-t-[28px] bg-white text-[#1d1d1f] not-italic shadow-[0_32px_90px_-20px_rgba(0,0,0,0.45)] sm:max-h-[90vh] sm:rounded-[28px]"
            >
              <div className="flex items-center justify-between border-b border-[#1d1d1f]/10 px-5 py-4 sm:px-6">
                <div>
                  <p className="text-[10.5px] font-bold tracking-[0.14em] text-[#6f5894] uppercase">
                    Fan Art Studio
                  </p>
                  <h3 className="text-[18px] font-bold tracking-[-0.02em] text-[#1d1d1f]">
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

              <form
                onSubmit={handleSave}
                className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-6"
              >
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
                    label="Fan Art Image (Upload & Crop)"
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
                      Artwork Title <span className="text-[#a288c7]">*</span>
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

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1d1d1f]/10 pt-4">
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
                    <span />
                  )}

                  <div className="flex items-center gap-2">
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
                      disabled={saving}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-6 text-[12.5px] font-bold text-white shadow-[3px_3px_0px_#a288c7] transition hover:bg-[#a288c7] disabled:opacity-50"
                    >
                      <span>{saving ? 'Saving…' : editingItem ? 'Save Changes' : 'Publish Artwork'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  )
})
