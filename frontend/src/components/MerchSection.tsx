import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import {
  ArchiveIcon,
  ArrowDownUpIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BellIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  ExternalLinkIcon,
  LayoutGridIcon,
  Link2Icon,
  PackageCheckIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  ShoppingBagIcon,
  TagIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react'
import { APPLE_SPRING_SNAPPY, AppleShowcaseStage } from '@/components/AppleMotion'
import { HandwritingHighlightBadge } from '@/components/HandwritingHighlightBadge'
import { ScrollReveal } from '@/components/ScrollReveal'
import { StarlightButton } from '@/components/ui/starlight-button'
import {
  DEFAULT_MERCH_CATEGORIES,
  DEFAULT_SITE_COPY,
  OUT_OF_DATE_MERCH_CATEGORY,
  resolveMerchCategories,
  resolveMerchCategory,
  resolveMerchStatuses,
  type SiteCopy,
} from '@/data/siteCopy'
import type { MerchCategory, MerchItem, MerchStatus } from '@/types'
import { cn, safeExternalHref } from '@/lib/utils'
import { useSectionInView } from '@/lib/useInView'

export const MERCH_CATEGORIES: readonly string[] = DEFAULT_MERCH_CATEGORIES
export { resolveMerchCategories, resolveMerchCategory, resolveMerchStatuses }

/** Smooth, theme-matched Post Box button beside Buy · Google Form explaining shipping exclusion */
function ShippingPostBoxButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const prefersReduced = useReducedMotion()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <m.button
        type="button"
        aria-expanded={open}
        aria-label="Shipping fee notice — price does not include shipping"
        onClick={() => setOpen(v => !v)}
        whileHover={prefersReduced ? undefined : { y: -1.5 }}
        whileTap={prefersReduced ? undefined : { scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 460, damping: 24 }}
        className={cn(
          'group/post inline-flex h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border-2 border-[#1d1d1f] px-3 text-[11px] font-bold tracking-[0.07em] uppercase not-italic transition-colors sm:w-auto sm:gap-2 sm:px-4.5 sm:text-xs sm:tracking-[0.09em]',
          open
            ? 'bg-[#a288c7] text-white shadow-[2px_2px_0px_#1d1d1f]'
            : 'bg-white text-[#1d1d1f] shadow-[3px_3px_0px_#a288c7] hover:bg-[#f2eef8]'
        )}
      >
        <m.span
          animate={
            open && !prefersReduced
              ? { rotate: [0, -12, 10, -4, 0], y: [0, -2, 0] }
              : { rotate: 0, y: 0 }
          }
          transition={{ duration: 0.45 }}
          className={cn(
            'inline-flex shrink-0 transition-transform duration-200 group-hover/post:-rotate-6 group-hover/post:scale-110',
            open ? 'text-white' : 'text-[#6f5894]'
          )}
        >
          <PackageIcon className="h-4 w-4" />
        </m.span>
        <span className="whitespace-nowrap">Not Incl. Shipping</span>
      </m.button>

      <AnimatePresence>
        {open && (
          <m.div
            role="dialog"
            aria-label="Shipping fee information"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.94 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 440, damping: 28 }}
            className="absolute right-0 bottom-full z-30 mb-3 w-[min(264px,calc(100vw-72px))] origin-bottom-right rounded-2xl border-2 border-[#1d1d1f] bg-white p-3.5 text-left not-italic shadow-[4px_4px_0px_#a288c7,0_16px_32px_-12px_rgba(29,29,31,0.28)]"
          >
            <div className="flex items-start gap-2.5">
              <m.div
                animate={prefersReduced ? undefined : { y: [0, -2.5, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#f2eef8] text-[#6f5894]"
              >
                <PackageIcon className="h-4 w-4" />
              </m.div>
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-bold tracking-[-0.01em] text-[#1d1d1f]">
                  Shipping not included
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#6e6e73]">
                  Calculated in the Google Form by region (TH &amp; Worldwide).
                </p>
              </div>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function parsePriceNumber(price: string): number {
  const cleaned = price.replace(/,/g, '')
  const match = cleaned.match(/(\d+(?:\.\d+)?)/)
  return match ? parseFloat(match[1]) : Number.MAX_SAFE_INTEGER
}

type StatusFilter = 'ALL' | MerchItem['status']
type MerchSortId = 'newest' | 'price-asc' | 'price-desc' | 'name-asc'

const STATUS_TABS: readonly {
  id: StatusFilter
  label: string
  icon: typeof LayoutGridIcon
}[] = [
  { id: 'ALL', label: 'All Drops', icon: LayoutGridIcon },
  { id: 'AVAILABLE', label: 'In Stock', icon: PackageCheckIcon },
  { id: 'PRE_ORDER', label: 'Pre-Order', icon: ClockIcon },
  { id: 'LIMITED', label: 'Limited', icon: TagIcon },
  { id: 'COMING_SOON', label: 'Coming Soon', icon: BellIcon },
  { id: 'SOLD_OUT', label: 'Sold Out', icon: ArchiveIcon },
] as const

const SORT_OPTIONS: readonly { id: MerchSortId; label: string; shortLabel: string }[] = [
  { id: 'newest', label: 'Newest Added', shortLabel: 'Newest' },
  { id: 'price-asc', label: 'Price: Low → High', shortLabel: 'Price ↑' },
  { id: 'price-desc', label: 'Price: High → Low', shortLabel: 'Price ↓' },
  { id: 'name-asc', label: 'Name: A → Z', shortLabel: 'A → Z' },
] as const

interface MerchSectionProps {
  items: MerchItem[]
  mode?: 'home' | 'page'
  totalCount?: number
  onViewAll?: () => void
  siteCopy?: SiteCopy
  merchCategories?: string[]
  onSaveMerchCategories?: (nextCategories: string[], deletedCategory?: string) => Promise<number>
  onSaveMerchSubtitle?: (nextSubtitle: string) => Promise<void>
  isAdminLoggedIn?: boolean
  onManageMerch?: () => void
  onAddMerch?: () => void
  onEditMerchItem?: (itemId: number) => void
  editMode?: boolean
  onEditSection?: () => void
  dataSource?: 'api' | 'local'
}

const STATUS_BADGE: Record<MerchItem['status'], string> = {
  AVAILABLE: 'In Stock',
  PRE_ORDER: 'Pre-Order Open',
  LIMITED: 'Limited Edition',
  COMING_SOON: 'Notify / Waitlist',
  SOLD_OUT: 'Sold Out',
}

const STATUS_VISUAL: Record<
  MerchItem['status'],
  {
    stamp: string
    centered: boolean
    imgClass: string
    scrimClass: string
    frameClass: string
    pillClass: string
  }
> = {
  SOLD_OUT: {
    stamp: 'SOLD OUT',
    centered: true,
    imgClass: 'scale-[1.01] grayscale opacity-40 brightness-90',
    scrimClass: 'bg-[#16151a]/48',
    frameClass: 'border-white/90 bg-[#1d1d1f]/92 text-white shadow-[4px_4px_0px_#a288c7]',
    pillClass: 'border border-[#c8c8ce] bg-[#e8e8ec] text-[#3a3a40]',
  },
  COMING_SOON: {
    stamp: 'COMING SOON',
    centered: true,
    imgClass: 'scale-[1.02] opacity-55 saturate-75',
    scrimClass: 'bg-[#2a2138]/44',
    frameClass: 'border-[#d4c4ec] bg-[#1d1d1f]/92 text-[#f2eef8] shadow-[4px_4px_0px_#9da8e8]',
    pillClass: 'border border-[#b8c0ea] bg-[#e5e8fa] text-[#39418a]',
  },
  PRE_ORDER: {
    stamp: 'PRE-ORDER',
    centered: false,
    imgClass: 'group-hover:scale-105',
    scrimClass: 'bg-gradient-to-br from-[#a288c7]/22 via-transparent to-[#1d1d1f]/55',
    frameClass: 'border-white/90 bg-[#a288c7]/95 text-white shadow-[3px_3px_0px_#1d1d1f]',
    pillClass: 'border border-[#c4b1e1] bg-[#ece4f7] text-[#4e3874]',
  },
  LIMITED: {
    stamp: 'LIMITED',
    centered: false,
    imgClass: 'group-hover:scale-105',
    scrimClass: 'bg-gradient-to-br from-[#F4A7C8]/22 via-[#B983C7]/12 to-[#1d1d1f]/55',
    frameClass:
      'bg-gradient-to-br from-[#F8CBE0] via-[#D8B4E8] to-[#B8D4EE] text-[#2A1E35]',
    pillClass:
      'border border-[#c4b1e1] bg-gradient-to-r from-[#FDF1F6] via-[#F3EAF9] to-[#EDF4FC] text-[#2A1E35]',
  },
  AVAILABLE: {
    stamp: 'IN STOCK',
    centered: false,
    imgClass: 'group-hover:scale-105',
    scrimClass: 'bg-gradient-to-t from-[#1d1d1f]/55 via-transparent to-transparent',
    frameClass: 'border-[#1d1d1f] bg-white/95 text-[#1d1d1f] shadow-[3px_3px_0px_#a288c7]',
    pillClass: 'border border-[#8dc9a5] bg-[#e2f4e9] text-[#175032]',
  },
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

interface MerchInspectModalProps {
  item: MerchItem
  itemCategories: MerchCategory[]
  itemStatuses: MerchStatus[]
  currentIndex: number
  totalCount: number
  copied: boolean
  prefersReduced: boolean
  onStep: (delta: -1 | 1) => void
  onCopyLink: (itemId: number) => void
  onClose: () => void
}

const MerchInspectModal = memo(function MerchInspectModal({
  item,
  itemCategories,
  itemStatuses,
  currentIndex,
  totalCount,
  copied,
  prefersReduced,
  onStep,
  onCopyLink,
  onClose,
}: MerchInspectModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)

  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    zoom: number
    moved: boolean
  } | null>(null)

  const canStep = totalCount > 1
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onStepRef = useRef(onStep)
  onStepRef.current = onStep
  const canStepRef = useRef(canStep)
  canStepRef.current = canStep

  const isSoldOut = itemStatuses.includes('SOLD_OUT')
  const isComingSoon = !isSoldOut && itemStatuses.includes('COMING_SOON')

  // Reset zoom & pan cleanly whenever switching to another merch item
  useEffect(() => {
    setView({ zoom: 1, x: 0, y: 0 })
    setIsDragging(false)
    dragRef.current = null
  }, [item.id])

  // Body scroll-lock while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    const prevPaddingRight = document.body.style.paddingRight
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`
    }
    return () => {
      document.body.style.overflow = prevOverflow
      document.body.style.paddingRight = prevPaddingRight
    }
  }, [])

  // Focus entry, Tab focus trap, Escape / Arrow keys, and restore focus on close
  useEffect(() => {
    const prevFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus({ preventScroll: true })
    }, 0)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseRef.current()
        return
      }
      if (e.key === 'ArrowLeft' && canStepRef.current) {
        e.preventDefault()
        onStepRef.current(-1)
        return
      }
      if (e.key === 'ArrowRight' && canStepRef.current) {
        e.preventDefault()
        onStepRef.current(1)
        return
      }
      if (e.key === 'Tab') {
        const container = dialogRef.current
        if (!container) return
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter(el => el.offsetParent !== null || el === document.activeElement)
        if (focusables.length === 0) {
          e.preventDefault()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const active = document.activeElement as HTMLElement | null
        if (e.shiftKey) {
          if (!active || active === first || !container.contains(active)) {
            e.preventDefault()
            last.focus()
          }
        } else if (!active || active === last || !container.contains(active)) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown)
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus({ preventScroll: true })
      }
    }
  }, [])

  // Non-passive wheel zoom on the product photo stage
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = -e.deltaY * 0.0022
      setView(prev => {
        const nextZoom = clampNumber(prev.zoom + delta, 1, 3)
        if (nextZoom <= 1.02) return { zoom: 1, x: 0, y: 0 }
        const maxX = (stage.clientWidth * (nextZoom - 1)) / 2
        const maxY = (stage.clientHeight * (nextZoom - 1)) / 2
        return {
          zoom: nextZoom,
          x: clampNumber(prev.x, -maxX, maxX),
          y: clampNumber(prev.y, -maxY, maxY),
        }
      })
    }
    stage.addEventListener('wheel', onWheel, { passive: false })
    return () => stage.removeEventListener('wheel', onWheel)
  }, [])

  const toggleZoom = useCallback(() => {
    setView(prev => (prev.zoom > 1.05 ? { zoom: 1, x: 0, y: 0 } : { zoom: 2, x: 0, y: 0 }))
  }, [])

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: view.x,
      originY: view.y,
      zoom: view.zoom,
      moved: false,
    }
    if (view.zoom > 1.02) {
      setIsDragging(true)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    if (Math.hypot(dx, dy) > 5) {
      drag.moved = true
    }
    if (drag.zoom > 1.02 && stageRef.current) {
      const maxX = (stageRef.current.clientWidth * (drag.zoom - 1)) / 2
      const maxY = (stageRef.current.clientHeight * (drag.zoom - 1)) / 2
      setView({
        zoom: drag.zoom,
        x: clampNumber(drag.originX + dx, -maxX, maxX),
        y: clampNumber(drag.originY + dy, -maxY, maxY),
      })
    }
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== e.pointerId) return
    dragRef.current = null
    setIsDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    if (!drag.moved) {
      toggleZoom()
    }
  }

  const handlePointerCancel = () => {
    dragRef.current = null
    setIsDragging(false)
  }

  const isZoomed = view.zoom > 1.02

  return (
    <m.div
      key="merch-inspect-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.2 }}
      onClick={onClose}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0d0b14]/92 p-3 sm:bg-[#0d0b14]/82 sm:p-6 sm:backdrop-blur-sm"
    >
      <m.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="merch-lightbox-title"
        initial={prefersReduced ? false : { opacity: 0, scale: 0.94, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReduced ? undefined : { opacity: 0, scale: 0.96, y: 10 }}
        transition={prefersReduced ? { duration: 0 } : APPLE_SPRING_SNAPPY}
        onClick={e => e.stopPropagation()}
        className="relative flex max-h-[92svh] w-full max-w-[640px] flex-col overflow-hidden rounded-[26px] border-2 border-[#1d1d1f] bg-white text-[#1d1d1f] not-italic shadow-[8px_8px_0px_#a288c7,0_32px_80px_-20px_rgba(0,0,0,0.55)] lg:grid lg:h-[min(86svh,680px)] lg:max-w-[1040px] lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.85fr)]"
      >
        {/* Close Button */}
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Close product viewer"
          className="absolute top-3.5 right-3.5 z-30 grid h-9 w-9 cursor-pointer place-items-center rounded-full border-2 border-[#1d1d1f] bg-white text-[#1d1d1f] shadow-[2px_2px_0px_#1d1d1f] transition-colors hover:bg-[#a288c7] hover:text-white focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:ring-offset-2 focus-visible:outline-none active:scale-95"
        >
          <XIcon className="h-4 w-4" />
        </button>

        {/* Interactive Zoom & Pan Product Photo Stage */}
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          style={{ touchAction: 'none' }}
          className={cn(
            'relative flex h-[34svh] min-h-[200px] max-h-[300px] w-full shrink-0 items-center justify-center overflow-hidden bg-[#16151a] select-none sm:h-[42svh] sm:max-h-[360px] lg:h-full lg:max-h-none',
            isZoomed ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
          )}
        >
          <img
            src={item.imageUrl}
            alt={item.name}
            draggable={false}
            style={{
              transform: `translate3d(${view.x.toFixed(1)}px, ${view.y.toFixed(1)}px, 0) scale(${view.zoom.toFixed(3)})`,
              transition:
                isDragging || prefersReduced
                  ? 'none'
                  : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="h-full w-full object-contain will-change-transform"
          />

          {/* Top-Left Zoom Control + Counter HUD */}
          <div className="absolute top-3.5 left-3.5 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleZoom}
              aria-label={isZoomed ? 'Reset zoom to 1x' : 'Zoom in to 2x'}
              className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-[#16151a]/92 px-3 text-[11px] font-bold tracking-[0.06em] text-white uppercase shadow-md transition-colors hover:border-[#d4c4ec] hover:bg-[#a288c7] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              {isZoomed ? (
                <ZoomOutIcon className="h-3.5 w-3.5" />
              ) : (
                <ZoomInIcon className="h-3.5 w-3.5" />
              )}
              <span className="tabular-nums">{Math.round(view.zoom * 100)}%</span>
            </button>

            {canStep && currentIndex >= 0 && (
              <span className="inline-flex h-8.5 items-center rounded-full border border-white/15 bg-[#16151a]/92 px-3 text-[11px] font-bold tracking-[0.08em] text-white/85 tabular-nums">
                {String(currentIndex + 1).padStart(2, '0')} / {String(totalCount).padStart(2, '0')}
              </span>
            )}
          </div>

          {/* Prev / Next Item Stepping */}
          {canStep && (
            <>
              <button
                type="button"
                onClick={() => onStep(-1)}
                aria-label="Previous merch item"
                className="absolute top-1/2 left-3 z-20 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/20 bg-[#16151a]/92 text-white shadow-lg transition-colors hover:bg-[#a288c7] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none active:scale-95"
              >
                <ChevronLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => onStep(1)}
                aria-label="Next merch item"
                className="absolute top-1/2 right-3 z-20 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/20 bg-[#16151a]/92 text-white shadow-lg transition-colors hover:bg-[#a288c7] focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none active:scale-95"
              >
                <ChevronRightIcon className="h-5 w-5" />
              </button>
            </>
          )}

          {/* Subtle Bottom Gesture Hint */}
          <span className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full border border-white/15 bg-[#16151a]/92 px-3 py-1 text-[11px] font-semibold tracking-[0.02em] whitespace-nowrap text-white/85">
            {isZoomed ? 'Drag to pan · Tap to reset' : 'Tap or scroll to zoom'}
          </span>
        </div>

        {/* Product Details & Action Panel */}
        <div className="flex min-h-0 flex-1 flex-col justify-between bg-white p-4 sm:p-6 lg:border-l lg:border-[#1d1d1f]/10 lg:p-7">
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {/* Categories + Status Pills */}
            <div className="flex flex-wrap items-center gap-1.5 lg:pr-10">
              {itemCategories.map(cat => {
                const isOutOfDateCat = cat === OUT_OF_DATE_MERCH_CATEGORY
                return (
                  <span
                    key={cat}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11.5px] leading-[1.15] font-semibold',
                      isOutOfDateCat
                        ? 'border border-amber-400/85 bg-amber-50 text-amber-900'
                        : 'border border-[#d8d3e2] bg-[#f2eef8]/80 text-[#3a3545]'
                    )}
                  >
                    {cat}
                  </span>
                )
              })}
              {itemStatuses.map(st =>
                st === 'LIMITED' ? (
                  <span key={st} className="p5-prism-pill inline-flex shrink-0">
                    <span className="rounded-full bg-gradient-to-r from-[#FDF1F6] via-[#F3EAF9] to-[#EDF4FC] px-3 py-1 text-[11.5px] leading-[1.15] font-bold text-[#2A1E35]">
                      {STATUS_BADGE[st]}
                    </span>
                  </span>
                ) : (
                  <span
                    key={st}
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-1 text-[11.5px] leading-[1.15] font-semibold',
                      STATUS_VISUAL[st].pillClass
                    )}
                  >
                    {STATUS_BADGE[st]}
                  </span>
                )
              )}
            </div>

            {item.editionLabel?.trim() && (
              <p className="mt-3 text-[11.5px] font-bold tracking-[0.09em] text-[#6f5894] uppercase">
                {item.editionLabel}
              </p>
            )}

            <h3
              id="merch-lightbox-title"
              className={cn(
                'mt-1.5 text-[22px] leading-tight font-bold tracking-[-0.025em] sm:text-[26px]',
                isSoldOut ? 'text-[#6e6e73]' : 'text-[#1d1d1f]'
              )}
            >
              {item.name}
            </h3>

            <div className="mt-3.5 flex flex-wrap items-center gap-3">
              <span
                className={cn(
                  'inline-flex -skew-x-6 rounded-xl border-2 border-[#1d1d1f] bg-[#f5f5f7] px-4 py-1.5 text-[17px] leading-none font-black tracking-[-0.015em] text-[#1d1d1f] tabular-nums shadow-[3px_3px_0px_#a288c7]',
                  isSoldOut && 'line-through opacity-70'
                )}
              >
                {item.price}
              </span>
              {!isSoldOut && (
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#6e6e73]">
                  <PackageIcon className="h-3.5 w-3.5 text-[#6f5894]" />
                  <span>Shipping calculated in form</span>
                </span>
              )}
            </div>

            <p className="mt-4 text-[14.5px] leading-relaxed font-medium whitespace-pre-line text-[#52525b] sm:text-[15px]">
              {item.description}
            </p>
          </div>

          <div className="mt-4 flex shrink-0 flex-col gap-2 border-t border-[#1d1d1f]/10 pt-3.5 sm:mt-5 sm:pt-4">
            {isSoldOut && (
              <p className="text-[12px] font-medium text-[#6e6e73]">
                Sold out — archived here for collectors to inspect.
              </p>
            )}
            <div className="flex items-center gap-2.5">
              {isSoldOut ? (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="inline-flex h-11 min-w-0 flex-1 cursor-not-allowed items-center justify-center gap-2 rounded-full bg-[#e8e8ed] px-4 text-xs font-bold tracking-[0.1em] text-[#6e6e73] uppercase select-none"
                >
                  <ShoppingBagIcon className="h-4 w-4 shrink-0 opacity-60" />
                  <span className="truncate">Sold Out</span>
                </button>
              ) : (
                <a
                  href={safeExternalHref(item.googleFormUrl, 'https://docs.google.com/forms')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-[#1d1d1f] px-4 text-xs font-bold tracking-[0.1em] text-white uppercase shadow-[3px_3px_0px_#a288c7] transition-colors hover:bg-[#5a4280] active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none"
                >
                  <ShoppingBagIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {isComingSoon ? 'Notify · Google Form' : 'Buy · Google Form'}
                  </span>
                  <ExternalLinkIcon className="h-3.5 w-3.5 shrink-0" />
                </a>
              )}

              <button
                type="button"
                onClick={() => onCopyLink(item.id)}
                title={copied ? 'Link copied!' : 'Copy item link'}
                aria-label={copied ? 'Link copied!' : 'Copy item link'}
                className={cn(
                  'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border-2 border-[#1d1d1f] px-3.5 text-xs font-bold tracking-[0.06em] uppercase transition-colors focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none active:scale-95 sm:px-4',
                  copied
                    ? 'bg-[#a288c7] text-white shadow-[2px_2px_0px_#1d1d1f]'
                    : 'bg-white text-[#1d1d1f] shadow-[2.5px_2.5px_0px_#a288c7] hover:bg-[#f2eef8]'
                )}
              >
                {copied ? (
                  <>
                    <CheckIcon className="h-4 w-4 shrink-0" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Link2Icon className="h-4 w-4 shrink-0 text-[#6f5894]" />
                    <span className="hidden sm:inline">Copy Link</span>
                    <span className="sm:hidden">Share</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </m.div>
    </m.div>
  )
})

export const MerchSection = memo(function MerchSection({
  items,
  mode = 'page',
  totalCount,
  onViewAll,
  siteCopy = DEFAULT_SITE_COPY,
  merchCategories: propMerchCategories,
  onSaveMerchCategories,
  onSaveMerchSubtitle,
  isAdminLoggedIn = false,
  onManageMerch,
  onAddMerch,
  onEditMerchItem,
  editMode,
  onEditSection,
  dataSource = 'api',
}: MerchSectionProps) {
  const activeMerchCategories = useMemo(
    () =>
      propMerchCategories && propMerchCategories.length > 0
        ? propMerchCategories
        : [...DEFAULT_MERCH_CATEGORIES],
    [propMerchCategories]
  )
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | MerchCategory>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<MerchSortId>('newest')
  const [sortOpen, setSortOpen] = useState(false)
  const sortRef = useRef<HTMLDivElement>(null)
  const [inspectedItemId, setInspectedItemId] = useState<number | null>(null)
  const [copiedItemId, setCopiedItemId] = useState<number | null>(null)
  const handledDeepLinkRef = useRef(false)
  const copyTimerRef = useRef<number | null>(null)
  const [editingTypes, setEditingTypes] = useState(false)
  const [newTypeName, setNewTypeName] = useState('')
  const [savingTypes, setSavingTypes] = useState(false)
  const [typeNotice, setTypeNotice] = useState<string | null>(null)
  const [typeError, setTypeError] = useState<string | null>(null)
  const typeNoticeTimerRef = useRef<number | null>(null)
  const [editingSubtitle, setEditingSubtitle] = useState(false)
  const [subtitleDraft, setSubtitleDraft] = useState(siteCopy.merchPageSubtitle)
  const [savingSubtitle, setSavingSubtitle] = useState(false)
  const [subtitleSaved, setSubtitleSaved] = useState(false)
  const [subtitleError, setSubtitleError] = useState<string | null>(null)
  const subtitleTimerRef = useRef<number | null>(null)
  const prefersReduced = useReducedMotion()
  const [isCoarsePointer] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(hover: none) and (pointer: coarse)').matches)
  )
  const [filterPulse, setFilterPulse] = useState(0)
  const didMountFilterRef = useRef(false)

  const syncMerchQueryParam = useCallback(
    (id: number | null) => {
      if (mode !== 'page' || typeof window === 'undefined') return
      try {
        const url = new URL(window.location.href)
        if (id !== null) {
          url.searchParams.set('merch', String(id))
        } else {
          url.searchParams.delete('merch')
        }
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
      } catch {
        // Ignore History API errors
      }
    },
    [mode]
  )

  const openInspectItem = useCallback(
    (id: number) => {
      setInspectedItemId(id)
      syncMerchQueryParam(id)
    },
    [syncMerchQueryParam]
  )

  const closeInspectItem = useCallback(() => {
    setInspectedItemId(null)
    syncMerchQueryParam(null)
  }, [syncMerchQueryParam])

  // Deep-link ?merch={id} on mount / API hydration (mode === 'page') -> open matching product inspect modal
  useEffect(() => {
    if (mode !== 'page' || handledDeepLinkRef.current || items.length === 0) return
    const rawParam = new URLSearchParams(window.location.search).get('merch')
    if (!rawParam) {
      handledDeepLinkRef.current = true
      return
    }
    const targetId = Number(rawParam)
    if (!Number.isInteger(targetId) || targetId <= 0) {
      handledDeepLinkRef.current = true
      return
    }
    if (items.some(i => i.id === targetId)) {
      handledDeepLinkRef.current = true
      setInspectedItemId(targetId)
      return
    }
    // Wait for API hydration if we're still showing local seed items
    if (dataSource === 'api') {
      handledDeepLinkRef.current = true
    }
  }, [items, mode, dataSource])

  const handleCopyMerchLink = useCallback(async (itemId: number) => {
    const url = `${window.location.origin}/merch?merch=${encodeURIComponent(String(itemId))}`
    let ok = false
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea')
        ta.value = url
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        ta.style.pointerEvents = 'none'
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }
    if (ok) {
      setCopiedItemId(itemId)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedItemId(null)
        copyTimerRef.current = null
      }, 1800)
    }
  }, [])

  useEffect(() => {
    if (!didMountFilterRef.current) {
      didMountFilterRef.current = true
      return
    }
    if (mode === 'page' && !prefersReduced) {
      setFilterPulse(n => n + 1)
    }
  }, [statusFilter, categoryFilter, sortBy, mode, prefersReduced])

  useEffect(() => {
    if (!sortOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [sortOpen])

  // Compute live counts per category (scoped to current statusFilter + searchQuery so counts never lie!)
  // Matches any item whose 1..3 selected statuses include statusFilter (LIMITED is NOT forced into AVAILABLE).
  const statusScopedItems = useMemo(() => {
    if (mode !== 'page' || statusFilter === 'ALL') return items
    return items.filter(item => resolveMerchStatuses(item).includes(statusFilter))
  }, [items, mode, statusFilter])

  const normalizedSearch = searchQuery.trim().toLowerCase()
  const searchScopedItems = useMemo(() => {
    if (mode !== 'page' || !normalizedSearch) return statusScopedItems
    return statusScopedItems.filter(item => {
      const cats = resolveMerchCategories(item, activeMerchCategories)
      return (
        item.name.toLowerCase().includes(normalizedSearch) ||
        item.description.toLowerCase().includes(normalizedSearch) ||
        (item.editionLabel ?? '').toLowerCase().includes(normalizedSearch) ||
        cats.some(c => c.toLowerCase().includes(normalizedSearch))
      )
    })
  }, [activeMerchCategories, mode, normalizedSearch, statusScopedItems])

  const allCategoryCounts = useMemo(() => {
    const counts = new Map<MerchCategory, number>()
    for (const item of items) {
      for (const cat of resolveMerchCategories(item, activeMerchCategories)) {
        counts.set(cat, (counts.get(cat) ?? 0) + 1)
      }
    }
    return counts
  }, [items, activeMerchCategories])

  const categoryCounts = useMemo(() => {
    const counts = new Map<MerchCategory, number>()
    for (const item of searchScopedItems) {
      for (const cat of resolveMerchCategories(item, activeMerchCategories)) {
        counts.set(cat, (counts.get(cat) ?? 0) + 1)
      }
    }
    return counts
  }, [searchScopedItems, activeMerchCategories])

  const visibleCategories = useMemo(() => {
    const ordered: string[] = []
    for (const cat of activeMerchCategories) {
      if ((allCategoryCounts.get(cat) ?? 0) > 0) {
        ordered.push(cat)
      }
    }
    // Include any item category not in activeMerchCategories (such as "Out of Date")
    for (const cat of allCategoryCounts.keys()) {
      if (!ordered.some(o => o.toLowerCase() === cat.toLowerCase())) {
        ordered.push(cat)
      }
    }
    return ordered
  }, [activeMerchCategories, allCategoryCounts])

  // Auto-reset categoryFilter if items change and that category no longer exists at all
  useEffect(() => {
    if (categoryFilter !== 'ALL' && !visibleCategories.includes(categoryFilter)) {
      setCategoryFilter('ALL')
    }
  }, [categoryFilter, visibleCategories])

  const displayedItems = useMemo(() => {
    if (mode !== 'page') return items
    const filtered = searchScopedItems.filter(item =>
      categoryFilter === 'ALL'
        ? true
        : resolveMerchCategories(item, activeMerchCategories).some(
            c => c.toLowerCase() === categoryFilter.toLowerCase()
          )
    )
    const copy = [...filtered]
    switch (sortBy) {
      case 'price-asc':
        return copy.sort((a, b) => parsePriceNumber(a.price) - parsePriceNumber(b.price) || a.id - b.id)
      case 'price-desc':
        return copy.sort((a, b) => parsePriceNumber(b.price) - parsePriceNumber(a.price) || a.id - b.id)
      case 'name-asc':
        return copy.sort((a, b) => a.name.localeCompare(b.name))
      case 'newest':
      default:
        return copy.sort((a, b) => b.id - a.id)
    }
  }, [activeMerchCategories, categoryFilter, items, mode, searchScopedItems, sortBy])

  const inspectedItem = useMemo(
    () => (inspectedItemId !== null ? (items.find(i => i.id === inspectedItemId) ?? null) : null),
    [items, inspectedItemId]
  )

  const inspectStepList = useMemo(() => {
    if (!inspectedItem) return displayedItems
    return displayedItems.some(i => i.id === inspectedItem.id) ? displayedItems : items
  }, [displayedItems, inspectedItem, items])

  const inspectedIndex = useMemo(
    () => (inspectedItem ? inspectStepList.findIndex(i => i.id === inspectedItem.id) : -1),
    [inspectStepList, inspectedItem]
  )

  const handleStepInspect = useCallback(
    (delta: -1 | 1) => {
      if (inspectStepList.length <= 1 || inspectedIndex < 0) return
      const nextIdx = (inspectedIndex + delta + inspectStepList.length) % inspectStepList.length
      const nextId = inspectStepList[nextIdx].id
      setInspectedItemId(nextId)
      syncMerchQueryParam(nextId)
    },
    [inspectStepList, inspectedIndex, syncMerchQueryParam]
  )

  const handleAddMerchType = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!onSaveMerchCategories || savingTypes) return
    const trimmed = newTypeName.trim()
    if (!trimmed) return
    if (trimmed.toLowerCase() === OUT_OF_DATE_MERCH_CATEGORY.toLowerCase()) {
      setTypeError('"Out of Date" is reserved for items from deleted merch types.')
      return
    }
    if (activeMerchCategories.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
      setTypeError(`"${trimmed}" already exists.`)
      return
    }
    setSavingTypes(true)
    setTypeError(null)
    setTypeNotice(null)
    try {
      await onSaveMerchCategories([...activeMerchCategories, trimmed])
      setNewTypeName('')
      setTypeNotice(`Added merch type "${trimmed}".`)
      if (typeNoticeTimerRef.current !== null) {
        window.clearTimeout(typeNoticeTimerRef.current)
      }
      typeNoticeTimerRef.current = window.setTimeout(() => {
        setTypeNotice(null)
        typeNoticeTimerRef.current = null
      }, 2600)
    } catch (err) {
      setTypeError(`Could not add type (${err instanceof Error ? err.message : 'error'})`)
    } finally {
      setSavingTypes(false)
    }
  }

  const handleDeleteMerchType = async (cat: string) => {
    if (!onSaveMerchCategories || savingTypes || activeMerchCategories.length <= 1) return
    const next = activeMerchCategories.filter(c => c !== cat)
    setSavingTypes(true)
    setTypeError(null)
    setTypeNotice(null)
    try {
      const moved = await onSaveMerchCategories(next, cat)
      if (categoryFilter === cat) {
        setCategoryFilter(moved > 0 ? OUT_OF_DATE_MERCH_CATEGORY : 'ALL')
      }
      setTypeNotice(
        moved > 0
          ? `Deleted "${cat}" — ${moved} existing item(s) moved to "${OUT_OF_DATE_MERCH_CATEGORY}".`
          : `Deleted merch type "${cat}".`
      )
      if (typeNoticeTimerRef.current !== null) {
        window.clearTimeout(typeNoticeTimerRef.current)
      }
      typeNoticeTimerRef.current = window.setTimeout(() => {
        setTypeNotice(null)
        typeNoticeTimerRef.current = null
      }, 3500)
    } catch (err) {
      setTypeError(`Could not delete type (${err instanceof Error ? err.message : 'error'})`)
    } finally {
      setSavingTypes(false)
    }
  }

  useEffect(() => {
    if (!isAdminLoggedIn && editingSubtitle) {
      setEditingSubtitle(false)
      setSubtitleError(null)
    }
  }, [isAdminLoggedIn, editingSubtitle])

  useEffect(() => {
    return () => {
      if (subtitleTimerRef.current !== null) {
        window.clearTimeout(subtitleTimerRef.current)
      }
      if (typeNoticeTimerRef.current !== null) {
        window.clearTimeout(typeNoticeTimerRef.current)
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const openSubtitleEditor = () => {
    setSubtitleDraft(siteCopy.merchPageSubtitle)
    setSubtitleError(null)
    setEditingSubtitle(true)
  }

  const handleSaveSubtitleInline = async () => {
    const cleaned = subtitleDraft.trim()
    if (!cleaned) {
      setSubtitleError('Please enter intro text before saving.')
      return
    }
    if (!onSaveMerchSubtitle) return
    if (cleaned === siteCopy.merchPageSubtitle.trim()) {
      setEditingSubtitle(false)
      return
    }
    setSavingSubtitle(true)
    setSubtitleError(null)
    try {
      await onSaveMerchSubtitle(cleaned)
      setEditingSubtitle(false)
      setSubtitleSaved(true)
      if (subtitleTimerRef.current !== null) window.clearTimeout(subtitleTimerRef.current)
      subtitleTimerRef.current = window.setTimeout(() => setSubtitleSaved(false), 2600)
    } catch (err) {
      setSubtitleError(`Could not save (${err instanceof Error ? err.message : 'error'})`)
    } finally {
      setSavingSubtitle(false)
    }
  }

  const { ref: sectionRef, inView } = useSectionInView<HTMLElement>()
  const activeSort = SORT_OPTIONS.find(o => o.id === sortBy) ?? SORT_OPTIONS[0]
  const hasActiveFilters =
    statusFilter !== 'ALL' || categoryFilter !== 'ALL' || searchQuery.trim().length > 0

  return (
    <section
      ref={sectionRef}
      id="merch"
      data-offscreen={inView ? undefined : 'true'}
      className={cn(
        'bg-[#f5f5f7] text-[#1d1d1f]',
        mode === 'page' ? 'min-h-[calc(100svh-56px)] py-14 sm:py-20' : 'py-20 sm:py-28'
      )}
    >
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        {/* Section Header */}
        <ScrollReveal
          variant="headline"
          className={cn(
            'flex flex-col gap-5 border-b border-[#1d1d1f]/12 pb-8 md:flex-row md:items-end md:justify-between',
            mode === 'page' ? 'mb-8' : 'mb-14'
          )}
        >
          <div>
            {editMode && onEditSection && (
              <button
                type="button"
                onClick={onEditSection}
                className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#a288c7] bg-white px-3 py-1 text-[11px] font-semibold text-[#6f5894] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
              >
                <PencilIcon className="h-3 w-3" />
                Edit Merch Text
              </button>
            )}
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4 sm:gap-y-3">
              <h2 className="font-impact text-[clamp(44px,7vw,88px)] leading-[0.95] tracking-[0.01em] text-[#1d1d1f] uppercase [text-shadow:0.045em_0.045em_0_#a288c7]">
                {mode === 'home' ? siteCopy.homeMerchTitle : siteCopy.pageMerchTitle}
              </h2>
              <span className="font-script inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-2 text-[22px] leading-snug font-bold select-none sm:text-[clamp(24px,3.2vw,32px)]">
                <span className="script-prism-text">Official Drops ·</span>
                <HandwritingHighlightBadge
                  text={`${totalCount ?? items.length} ${(totalCount ?? items.length) === 1 ? 'Item' : 'Items'}`}
                  variant="obsidian"
                />
              </span>
            </div>
          </div>

          {mode === 'home' && onViewAll ? (
            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-end">
              {isAdminLoggedIn && onAddMerch && (
                <button
                  type="button"
                  onClick={onAddMerch}
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-[#1d1d1f] bg-[#a288c7] px-5 text-xs font-bold tracking-[0.1em] text-white uppercase shadow-[3px_3px_0px_#1d1d1f] transition hover:-translate-y-0.5 hover:bg-[#1d1d1f]"
                >
                  <PlusIcon className="h-4 w-4" />
                  <span>Add Item</span>
                </button>
              )}
              {isAdminLoggedIn && onManageMerch && (
                <button
                  type="button"
                  onClick={onManageMerch}
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-[#a288c7]/60 bg-white px-5 text-xs font-bold tracking-[0.1em] text-[#6f5894] uppercase shadow-xs transition hover:-translate-y-0.5 hover:bg-[#a288c7] hover:text-white"
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  <span>Edit Merch</span>
                </button>
              )}
              <button
                type="button"
                onClick={onViewAll}
                className="inline-flex h-11 items-center gap-2.5 rounded-full bg-[#1d1d1f] px-6 text-xs font-bold tracking-[0.14em] text-white uppercase transition hover:bg-[#a288c7]"
              >
                <span>View All {totalCount ?? items.length} Merch</span>
                <ArrowRightIcon className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-2.5 md:items-end">
              {isAdminLoggedIn && items.length === 0 && onAddMerch && (
                <button
                  type="button"
                  onClick={onAddMerch}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border-2 border-[#1d1d1f] bg-[#a288c7] px-4 text-[11.5px] font-bold tracking-[0.06em] text-white uppercase shadow-[3px_3px_0px_#1d1d1f] transition hover:-translate-y-0.5 hover:bg-[#1d1d1f]"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add First Item</span>
                </button>
              )}
              {isAdminLoggedIn && onSaveMerchSubtitle ? (
                editingSubtitle ? (
                  <div className="w-full max-w-md rounded-2xl border border-[#1d1d1f]/12 bg-white p-3.5 text-left not-italic shadow-[0_14px_34px_-16px_rgba(29,29,31,0.22)] md:w-[440px]">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold tracking-[0.08em] text-[#6f5894] uppercase">
                        Merch Intro Text
                      </span>
                      {subtitleDraft.trim() !== DEFAULT_SITE_COPY.merchPageSubtitle && (
                        <button
                          type="button"
                          onClick={() => {
                            setSubtitleDraft(DEFAULT_SITE_COPY.merchPageSubtitle)
                            setSubtitleError(null)
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#6e6e73] transition hover:bg-[#f2eef8] hover:text-[#6f5894]"
                        >
                          <RotateCcwIcon className="h-3 w-3" />
                          Reset
                        </button>
                      )}
                    </div>
                    <textarea
                      autoFocus
                      rows={3}
                      value={subtitleDraft}
                      onChange={e => {
                        setSubtitleDraft(e.target.value)
                        if (subtitleError) setSubtitleError(null)
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Escape') {
                          e.preventDefault()
                          setEditingSubtitle(false)
                          setSubtitleError(null)
                        } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                          e.preventDefault()
                          void handleSaveSubtitleInline()
                        }
                      }}
                      placeholder={DEFAULT_SITE_COPY.merchPageSubtitle}
                      className="w-full resize-none rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3 py-2.5 text-[16px] leading-relaxed text-[#1d1d1f] transition focus:border-[#a288c7] focus:bg-white focus:outline-none sm:text-[14px]"
                    />
                    {subtitleError && (
                      <p className="mt-1.5 text-[12px] font-medium text-red-600">{subtitleError}</p>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      {onEditSection ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubtitle(false)
                            onEditSection()
                          }}
                          className="cursor-pointer text-[11.5px] font-semibold text-[#6f5894] transition hover:text-[#1d1d1f]"
                        >
                          All Merch Text ›
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingSubtitle}
                          onClick={() => {
                            setEditingSubtitle(false)
                            setSubtitleError(null)
                          }}
                          className="inline-flex h-9 cursor-pointer items-center rounded-full border border-[#d2d2d7] bg-white px-3.5 text-[12px] font-semibold text-[#6e6e73] transition hover:bg-[#f5f5f7] hover:text-[#1d1d1f] active:scale-95 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingSubtitle || !subtitleDraft.trim()}
                          onClick={() => void handleSaveSubtitleInline()}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-4 text-[12px] font-semibold text-white transition hover:bg-[#a288c7] active:scale-95 disabled:opacity-50"
                        >
                          <CheckIcon className="h-3.5 w-3.5" />
                          <span>{savingSubtitle ? 'Saving…' : 'Save'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="group/sub flex w-full max-w-md flex-col items-start gap-1.5 md:items-end">
                    <div className="flex items-center gap-2 not-italic">
                      {subtitleSaved && (
                        <span className="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-700">
                          <CheckIcon className="h-3 w-3" />
                          Saved
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={openSubtitleEditor}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border border-[#a288c7]/60 bg-white px-2.5 text-[11px] font-semibold text-[#6f5894] shadow-xs transition hover:bg-[#a288c7] hover:text-white active:scale-95"
                      >
                        <PencilIcon className="h-3 w-3" />
                        <span>Edit Text</span>
                      </button>
                    </div>
                    <p
                      onClick={openSubtitleEditor}
                      title="Click to edit intro text"
                      className="max-w-md cursor-pointer rounded-xl px-2 py-1 -mx-2 -my-1 text-sm leading-relaxed text-[#6e6e73] transition hover:bg-[#a288c7]/10 hover:text-[#1d1d1f] md:text-right"
                    >
                      {siteCopy.merchPageSubtitle}
                    </p>
                  </div>
                )
              ) : (
                <p className="max-w-md text-sm leading-relaxed text-[#6e6e73] md:text-right">
                  {siteCopy.merchPageSubtitle}
                </p>
              )}
            </div>
          )}
        </ScrollReveal>

        {/* TAeOH Editorial Filter, Category & Sort Studio (Merchandise Page) */}
        {mode === 'page' && items.length > 0 && (
          <div className="mb-10 space-y-3.5">
            {/* Row 1: Wrapping Spotify-Style Pills on Mobile/Tablet (Zero Cut-Off!) + Single Capsule on PC */}
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div
                role="tablist"
                aria-label="Filter merchandise by availability"
                className="flex flex-wrap items-center gap-2 xl:inline-flex xl:flex-nowrap xl:gap-1 xl:rounded-full xl:border-2 xl:border-[#1d1d1f] xl:bg-white xl:p-1.5 xl:shadow-[4px_4px_0px_#1d1d1f]"
              >
                {STATUS_TABS.map(tab => {
                  const Icon = tab.icon
                  const active = statusFilter === tab.id
                  const tid = tab.id
                  const statusCount =
                    tid === 'ALL'
                      ? items.length
                      : items.filter(m => resolveMerchStatuses(m).includes(tid)).length
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.id)}
                      className={cn(
                        'relative inline-flex h-9.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-bold tracking-[0.03em] whitespace-nowrap not-italic transition-[color,transform,background-color,border-color] duration-200 active:scale-[0.96] xl:h-9',
                        active
                          ? 'border-[1.5px] border-transparent text-white'
                          : statusCount === 0
                            ? 'border-[1.5px] border-[#1d1d1f]/12 bg-white/75 text-[#6e6e73]/60 hover:border-[#1d1d1f]/30 hover:bg-white hover:text-[#1d1d1f] xl:border-transparent xl:bg-transparent xl:hover:bg-[#f5f5f7]'
                            : 'border-[1.5px] border-[#1d1d1f]/18 bg-white text-[#1d1d1f]/85 shadow-[2px_2px_0px_rgba(29,29,31,0.08)] hover:border-[#a288c7] hover:bg-[#f2eef8] hover:text-[#6f5894] xl:border-transparent xl:bg-transparent xl:shadow-none xl:hover:bg-[#f2eef8]'
                      )}
                    >
                      {active && (
                        <m.span
                          layoutId={prefersReduced ? undefined : 'merch-status-active-pill'}
                          transition={APPLE_SPRING_SNAPPY}
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-[1.5px] rounded-full border-[1.5px] border-[#1d1d1f] bg-[#1d1d1f] shadow-[2.5px_2.5px_0px_#a288c7] xl:inset-0 xl:border-transparent xl:shadow-[2px_2px_0px_#a288c7]"
                        />
                      )}
                      <Icon
                        className={cn(
                          'relative z-10 h-3.5 w-3.5 shrink-0',
                          active ? 'text-[#d4c4ec]' : 'text-[#8d72b5]'
                        )}
                      />
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  )
                })}
              </div>

              {/* Admin Quick Add/Manage (right beside Sold Out on PC; paired cleanly with Sort on Tablet & Mobile) */}
              <div
                className={cn(
                  'flex flex-wrap items-center gap-2.5 xl:flex-1',
                  isAdminLoggedIn && (onAddMerch || onManageMerch)
                    ? 'justify-between'
                    : 'justify-start xl:justify-end'
                )}
              >
                {isAdminLoggedIn && (onAddMerch || onManageMerch) && (
                  <div className="inline-flex h-10 shrink-0 items-center overflow-hidden rounded-full border-2 border-[#1d1d1f] bg-white p-0.5 shadow-[3px_3px_0px_#1d1d1f]">
                    {onAddMerch && (
                      <button
                        type="button"
                        onClick={onAddMerch}
                        className="inline-flex h-full cursor-pointer items-center gap-1.5 rounded-full bg-[#a288c7] px-3.5 text-[11.5px] font-bold tracking-[0.05em] text-white uppercase not-italic transition hover:bg-[#1d1d1f]"
                      >
                        <PlusIcon className="h-3.5 w-3.5 shrink-0" />
                        <span>Add Item</span>
                      </button>
                    )}
                    {onManageMerch && (
                      <button
                        type="button"
                        onClick={onManageMerch}
                        title="Manage & reorder merchandise"
                        aria-label="Manage and reorder merchandise"
                        className="inline-flex h-full cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11.5px] font-bold tracking-[0.05em] text-[#6f5894] uppercase not-italic transition hover:bg-[#f2eef8] hover:text-[#1d1d1f]"
                      >
                        <PencilIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="hidden sm:inline">Manage</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Sort Dropdown */}
                <div ref={sortRef} className="relative z-20">
                  <button
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={sortOpen}
                    onClick={() => setSortOpen(v => !v)}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border-2 border-[#1d1d1f] bg-white px-3.5 text-[11.5px] font-bold tracking-[0.05em] text-[#1d1d1f] uppercase not-italic shadow-[3px_3px_0px_#a288c7] transition-colors hover:bg-[#f2eef8] sm:px-4"
                  >
                    <ArrowDownUpIcon className="h-3.5 w-3.5 text-[#8d72b5]" />
                    <span className="hidden text-[#6e6e73] sm:inline">Sort</span>
                    <span className="text-[#1d1d1f]">{activeSort.shortLabel}</span>
                    <ChevronDownIcon
                      className={cn(
                        'h-3.5 w-3.5 text-[#6e6e73] transition-transform duration-200',
                        sortOpen && 'rotate-180'
                      )}
                    />
                  </button>

                  <AnimatePresence>
                    {sortOpen && (
                      <m.div
                        role="listbox"
                        aria-label="Sort merchandise"
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.16 }}
                        className={cn(
                          'absolute mt-2 w-52 overflow-hidden rounded-2xl border-2 border-[#1d1d1f] bg-white p-1.5 text-[#1d1d1f] shadow-[5px_5px_0px_#1d1d1f,0_18px_36px_-12px_rgba(29,29,31,0.3)]',
                          isAdminLoggedIn && (onAddMerch || onManageMerch)
                            ? 'right-0 left-auto origin-top-right'
                            : 'left-0 origin-top-left xl:right-0 xl:left-auto xl:origin-top-right'
                        )}
                      >
                        {SORT_OPTIONS.map(opt => {
                          const selected = opt.id === sortBy
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => {
                                setSortBy(opt.id)
                                setSortOpen(false)
                              }}
                              className={cn(
                                'flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-[12px] font-bold not-italic transition-colors',
                                selected
                                  ? 'bg-[#f2eef8] text-[#6f5894]'
                                  : 'text-[#1d1d1f] hover:bg-[#f5f5f7]'
                              )}
                            >
                              <span>{opt.label}</span>
                              {selected && <CheckIcon className="h-3.5 w-3.5 text-[#8d72b5]" />}
                            </button>
                          )
                        })}
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Row 2: Category Chips with Live Item Counts + Compact Keyword Search Pill */}
            <div className="flex flex-col-reverse gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('ALL')}
                  className={cn(
                    'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-bold not-italic transition-colors duration-150',
                    categoryFilter === 'ALL'
                      ? 'border border-[#1d1d1f] bg-[#a288c7] text-white shadow-[2px_2px_0px_#1d1d1f]'
                      : 'border border-[#1d1d1f]/15 bg-white text-[#1d1d1f] hover:border-[#a288c7] hover:text-[#6f5894]'
                  )}
                >
                  <span>All</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold tabular-nums',
                      categoryFilter === 'ALL'
                        ? 'bg-[#1d1d1f]/25 text-white'
                        : 'bg-[#f2eef8] text-[#6f5894]'
                    )}
                  >
                    {searchScopedItems.length}
                  </span>
                </button>

                {visibleCategories.map(cat => {
                  const count = categoryCounts.get(cat) ?? 0
                  const active = categoryFilter === cat
                  const isOutOfDate = cat === OUT_OF_DATE_MERCH_CATEGORY
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={cn(
                        'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-bold not-italic transition-colors duration-150',
                        active
                          ? isOutOfDate
                            ? 'border border-[#1d1d1f] bg-amber-500 text-white shadow-[2px_2px_0px_#1d1d1f]'
                            : 'border border-[#1d1d1f] bg-[#a288c7] text-white shadow-[2px_2px_0px_#1d1d1f]'
                          : isOutOfDate
                            ? 'border border-amber-300 bg-amber-50 text-amber-800 hover:border-amber-500'
                            : count === 0
                              ? 'border border-[#1d1d1f]/10 bg-white/70 text-[#6e6e73]/65 hover:border-[#a288c7]'
                              : 'border border-[#1d1d1f]/15 bg-white text-[#1d1d1f] hover:border-[#a288c7] hover:text-[#6f5894]'
                      )}
                    >
                      <span>{cat}</span>
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold tabular-nums',
                          active
                            ? 'bg-[#1d1d1f]/25 text-white'
                            : isOutOfDate
                              ? 'bg-amber-200/70 text-amber-900'
                              : 'bg-[#f2eef8] text-[#6f5894]'
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  )
                })}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('ALL')
                      setCategoryFilter('ALL')
                      setSearchQuery('')
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-[#6f5894] not-italic transition hover:bg-[#f2eef8]"
                  >
                    <RotateCcwIcon className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                )}

                {isAdminLoggedIn && onSaveMerchCategories && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTypes(v => !v)
                      setTypeError(null)
                      setTypeNotice(null)
                    }}
                    className={cn(
                      'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[11px] font-bold tracking-[0.04em] uppercase not-italic transition-colors',
                      editingTypes
                        ? 'border border-[#1d1d1f] bg-[#1d1d1f] text-white'
                        : 'border border-[#a288c7]/70 bg-[#f2eef8] text-[#6f5894] hover:bg-[#a288c7] hover:text-white'
                    )}
                  >
                    <TagIcon className="h-3 w-3" />
                    <span>{editingTypes ? 'Done Types' : 'Edit Types'}</span>
                  </button>
                )}
              </div>

              {/* Compact Keyword Search Pill */}
              <div className="relative w-full shrink-0 lg:w-[272px] xl:w-[300px]">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8d72b5]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search merch, edition, or type..."
                  aria-label="Search merchandise"
                  className="h-9.5 w-full rounded-full border-2 border-[#1d1d1f] bg-white pr-9 pl-9.5 text-[16px] font-medium text-[#1d1d1f] not-italic placeholder:text-[#6e6e73] shadow-[3px_3px_0px_#a288c7] transition-shadow focus:shadow-[3px_3px_0px_#1d1d1f] focus:outline-none sm:text-[13px]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear merchandise search"
                    className="absolute top-1/2 right-2.5 grid h-6 w-6 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-[#6e6e73] transition-colors hover:bg-[#f2eef8] hover:text-[#1d1d1f] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Inline Admin Merch Types Manager (Add / Delete Types -> Reassigns Items to "Out of Date") */}
            <AnimatePresence>
              {editingTypes && isAdminLoggedIn && onSaveMerchCategories && (
                <m.div
                  initial={{ opacity: 0, y: -6, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.99 }}
                  transition={{ duration: 0.18 }}
                  className="rounded-2xl border-2 border-[#1d1d1f] bg-white p-4 shadow-[4px_4px_0px_#a288c7] sm:p-5"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-bold text-[#1d1d1f] not-italic">
                        Manage Merch Types
                      </p>
                      <p className="text-[11.5px] text-[#6e6e73] not-italic">
                        Add new types or click × to remove a type — existing items in a deleted type automatically become{' '}
                        <span className="font-semibold text-amber-700">Out of Date</span>.
                      </p>
                    </div>
                  </div>

                  {typeNotice && (
                    <div className="mb-3 flex items-center gap-1.5 rounded-xl bg-[#f2eef8] px-3 py-2 text-[12px] font-semibold text-[#6f5894] not-italic">
                      <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{typeNotice}</span>
                    </div>
                  )}
                  {typeError && (
                    <div className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-600 not-italic">
                      {typeError}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {activeMerchCategories.map(cat => {
                      const count = allCategoryCounts.get(cat) ?? 0
                      return (
                        <span
                          key={cat}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#1d1d1f]/15 bg-[#f5f5f7] py-1 pr-1.5 pl-3 text-[12px] font-semibold text-[#1d1d1f] not-italic"
                        >
                          <span>{cat}</span>
                          <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#6f5894] tabular-nums">
                            {count}
                          </span>
                          {activeMerchCategories.length > 1 && (
                            <button
                              type="button"
                              disabled={savingTypes}
                              onClick={() => void handleDeleteMerchType(cat)}
                              aria-label={`Delete merch type ${cat}`}
                              title={
                                count > 0
                                  ? `Delete "${cat}" (${count} item(s) will move to Out of Date)`
                                  : `Delete "${cat}"`
                              }
                              className="grid h-5 w-5 cursor-pointer place-items-center rounded-full text-[#6e6e73] transition hover:bg-red-100 hover:text-red-600 disabled:opacity-40"
                            >
                              <XIcon className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      )
                    })}
                  </div>

                  <form onSubmit={e => void handleAddMerchType(e)} className="mt-3.5 flex flex-wrap gap-2 sm:flex-nowrap">
                    <input
                      type="text"
                      maxLength={60}
                      value={newTypeName}
                      onChange={e => setNewTypeName(e.target.value)}
                      placeholder="New merch type (e.g. Plushies, Artbooks, Tote Bags)..."
                      className="h-10 min-w-0 flex-1 rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[13px] not-italic focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingTypes || !newTypeName.trim()}
                      className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#1d1d1f] px-4 text-[12px] font-bold text-white not-italic transition hover:bg-[#a288c7] disabled:opacity-40"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                      <span>{savingTypes ? 'Saving...' : 'Add Type'}</span>
                    </button>
                  </form>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Editorial Split Merch Cards */}
        {items.length === 0 ? (
          <div className="rounded-3xl border border-[#1d1d1f]/10 bg-white px-6 py-16 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">
              {mode === 'home'
                ? isAdminLoggedIn
                  ? 'No merch selected for Home yet'
                  : 'Starlight drops coming soon'
                : 'No merchandise available yet'}
            </p>
            <p className="mt-2 text-sm text-[#6e6e73]">
              {isAdminLoggedIn
                ? mode === 'home'
                  ? 'Open Admin Studio to toggle which merch drops appear on the Home page.'
                  : 'Open Admin Studio or click Add First Item to publish your first drop.'
                : 'New Starlight drops are on the way — check back soon.'}
            </p>
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[#1d1d1f]/18 bg-white px-6 py-14 text-center">
            <p className="text-lg font-bold text-[#1d1d1f] not-italic">
              No merch matches this filter right now.
            </p>
            <p className="mt-1.5 text-sm text-[#6e6e73] not-italic">
              {searchQuery.trim()
                ? 'Try a different keyword or reset filters to browse all official TAeOH drops.'
                : 'Try switching availability or category to browse all official TAeOH drops.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL')
                setCategoryFilter('ALL')
                setSearchQuery('')
              }}
              className="mt-5 inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-5 text-xs font-bold tracking-[0.1em] text-white uppercase not-italic transition hover:bg-[#a288c7]"
            >
              <RotateCcwIcon className="h-3.5 w-3.5" />
              <span>Show All {items.length} Drops</span>
            </button>
          </div>
        ) : (
          <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-2">
            <AnimatePresence mode="popLayout" initial={false}>
              {displayedItems.map((item, idx) => {
                const num = String(idx + 1).padStart(2, '0')
                const animateShuffle = mode === 'page' && !prefersReduced && !isCoarsePointer
                const allowSettle = mode === 'page' && !prefersReduced
                const itemStatuses = resolveMerchStatuses(item)
                const isSoldOut = itemStatuses.includes('SOLD_OUT')
                const isComingSoon = !isSoldOut && itemStatuses.includes('COMING_SOON')
                const isLimited = itemStatuses.includes('LIMITED')
                const primaryVisualKey: MerchStatus = isSoldOut
                  ? 'SOLD_OUT'
                  : isComingSoon
                    ? 'COMING_SOON'
                    : isLimited
                      ? 'LIMITED'
                      : itemStatuses.includes('PRE_ORDER')
                        ? 'PRE_ORDER'
                        : 'AVAILABLE'
                const visual = STATUS_VISUAL[primaryVisualKey] ?? STATUS_VISUAL.PRE_ORDER
                const itemCategories = resolveMerchCategories(item, activeMerchCategories)
                return (
                  <m.div
                    key={item.id}
                    layout={animateShuffle ? 'position' : false}
                    initial={animateShuffle ? { opacity: 0, scale: 0.88 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={animateShuffle ? { opacity: 0, scale: 0.86, zIndex: 0 } : undefined}
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : {
                            layout: { duration: 0.54, ease: [0.22, 1, 0.36, 1] },
                            opacity: { duration: 0.26, ease: 'easeOut' },
                            scale: { duration: 0.38, ease: [0.22, 1, 0.36, 1] },
                          }
                    }
                    className="relative z-[1] flex flex-col"
                  >
                    <ScrollReveal
                      disabled={mode !== 'home'}
                      delay={Math.min(idx * 60, 240)}
                      scale
                      className={cn(
                        'flex flex-1 flex-col',
                        allowSettle &&
                          filterPulse > 0 &&
                          (filterPulse % 2 === 1 ? 'animate-card-settle-a' : 'animate-card-settle-b')
                      )}
                      style={
                        allowSettle && filterPulse > 0
                          ? { animationDelay: `${Math.min(idx * 28, 180)}ms` }
                          : undefined
                      }
                    >
                    <article
                      className={cn(
                        'group flex flex-1 flex-col transition-[transform,box-shadow] duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] active:scale-[0.992]',
                        isLimited
                          ? 'p5-prism-card hover:-translate-y-1.5'
                          : cn(
                              'overflow-hidden rounded-3xl border-2 border-[#1d1d1f] bg-white shadow-[6px_6px_0px_#1d1d1f]',
                              isSoldOut
                                ? 'opacity-95'
                                : 'hover:-translate-y-1.5 hover:shadow-[10px_10px_0px_#a288c7]'
                            )
                      )}
                    >
                  <div
                    className={cn(
                      'flex flex-1 flex-col',
                      isLimited && 'overflow-hidden rounded-[20px] bg-white'
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1d1d1f]/10 px-5 py-3.5 sm:px-6 sm:py-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex shrink-0 -skew-x-6 whitespace-nowrap rounded-md bg-[#1d1d1f] px-2.5 py-1 text-[11px] font-bold tracking-[0.12em] text-white tabular-nums uppercase">
                          MERCH {num}
                        </span>
                        {itemCategories.map(cat => {
                          const isOutOfDateCat = cat === OUT_OF_DATE_MERCH_CATEGORY
                          return (
                            <span
                              key={cat}
                              className={cn(
                                'rounded-full px-2.5 py-1 text-[11.5px] leading-[1.15] font-semibold not-italic sm:text-[12px]',
                                isOutOfDateCat
                                  ? 'border border-amber-400/85 bg-amber-50 text-amber-900'
                                  : 'border border-[#d8d3e2] bg-[#f2eef8]/80 text-[#3a3545]'
                              )}
                            >
                              {cat}
                            </span>
                          )
                        })}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {itemStatuses.map(st =>
                          st === 'LIMITED' ? (
                            <span key={st} className="p5-prism-pill inline-flex shrink-0">
                              <span className="rounded-full bg-gradient-to-r from-[#FDF1F6] via-[#F3EAF9] to-[#EDF4FC] px-3 py-1 text-[11.5px] leading-[1.15] font-bold text-[#2A1E35] sm:text-[12px]">
                                {STATUS_BADGE[st]}
                              </span>
                            </span>
                          ) : (
                            <span
                              key={st}
                              className={cn(
                                'shrink-0 rounded-full px-2.5 py-1 text-[11.5px] leading-[1.15] font-semibold sm:px-3 sm:text-[12px]',
                                STATUS_VISUAL[st].pillClass
                              )}
                            >
                              {STATUS_BADGE[st]}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    <div className="group/photo relative aspect-[16/10] w-full overflow-hidden bg-[#1d1d1f]">
                      <button
                        type="button"
                        onClick={() => openInspectItem(item.id)}
                        aria-label={`Inspect ${item.name} product photo`}
                        className="block h-full w-full cursor-zoom-in text-left focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none focus-visible:ring-inset"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          decoding="async"
                          className={cn('h-full w-full object-cover transition duration-500', visual.imgClass)}
                        />
                      </button>
                      <div className={cn('pointer-events-none absolute inset-0', visual.scrimClass)} />

                      {/* If item is LIMITED + (SOLD_OUT or COMING_SOON), keep LIMITED corner badge while showing centered overlay */}
                      {isLimited && visual.centered && (
                        <span className="p5-prism-badge pointer-events-none absolute top-3.5 left-4 z-10 inline-flex -skew-x-6 sm:top-4 sm:left-5">
                          <span
                            className={cn(
                              'font-impact inline-flex items-center rounded-[9.5px] px-4 py-1.5 text-[16px] leading-none tracking-[0.07em] uppercase sm:px-4 sm:py-1.5 sm:text-[19px]',
                              STATUS_VISUAL.LIMITED.frameClass
                            )}
                          >
                            {STATUS_VISUAL.LIMITED.stamp}
                          </span>
                        </span>
                      )}

                      {/* Status-Matched Impact-Font Frame Stamp */}
                      {visual.centered ? (
                        <div
                          aria-label={STATUS_BADGE[primaryVisualKey]}
                          className="pointer-events-none absolute inset-0 flex items-center justify-center"
                        >
                          <span
                            className={cn(
                              'font-impact inline-flex -skew-x-6 items-center rounded-xl border-2 px-6 py-2 text-[clamp(24px,3.8vw,34px)] leading-none tracking-[0.08em] uppercase',
                              visual.frameClass
                            )}
                          >
                            {visual.stamp}
                          </span>
                        </div>
                      ) : isLimited ? (
                        <span className="p5-prism-badge pointer-events-none absolute top-3.5 left-4 z-10 inline-flex -skew-x-6 sm:top-4 sm:left-5">
                          <span
                            className={cn(
                              'font-impact inline-flex items-center rounded-[9.5px] px-4 py-1.5 text-[17px] leading-none tracking-[0.07em] uppercase sm:px-4.5 sm:py-2 sm:text-[21px]',
                              visual.frameClass
                            )}
                          >
                            {visual.stamp}
                          </span>
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'font-impact pointer-events-none absolute top-3.5 left-4 inline-flex -skew-x-6 items-center rounded-xl border-2 px-4 py-1.5 text-[17px] leading-none tracking-[0.07em] uppercase sm:top-4 sm:left-5 sm:px-4.5 sm:py-2 sm:text-[21px]',
                            visual.frameClass
                          )}
                        >
                          {visual.stamp}
                        </span>
                      )}

                      {/* Subtle Bottom-Left Inspect Zoom Cue */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-4 left-4 z-10 grid h-8.5 w-8.5 place-items-center rounded-xl border border-white/25 bg-[#16151a]/92 text-white/90 shadow-sm transition-colors duration-200 group-hover/photo:border-[#d4c4ec] group-hover/photo:bg-[#a288c7] group-hover/photo:text-white sm:left-5"
                      >
                        <ZoomInIcon className="h-4 w-4" />
                      </span>

                      <span
                        className={cn(
                          'pointer-events-none absolute right-4 bottom-4 -skew-x-6 rounded-xl border-2 border-[#1d1d1f] bg-white px-4.5 py-2 text-[15px] leading-none font-black tracking-[-0.015em] text-[#1d1d1f] tabular-nums shadow-[4px_4px_0px_#1d1d1f] sm:right-5 sm:px-5 sm:py-2.5 sm:text-[17px]',
                          isSoldOut && 'line-through opacity-70'
                        )}
                      >
                        {item.price}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8">
                      <div>
                        <h3
                          className={cn(
                            'text-[22px] leading-tight font-bold tracking-[-0.025em] sm:text-[26px]',
                            isSoldOut ? 'text-[#6e6e73]' : 'text-[#1d1d1f]'
                          )}
                        >
                          {item.name}
                        </h3>
                        <p className="mt-3 text-[15.5px] leading-relaxed font-medium text-[#6e6e73] sm:text-[16.5px]">
                          {item.description}
                        </p>
                      </div>

                      <div
                        className={cn(
                          'flex border-t border-[#1d1d1f]/8 pt-5 sm:flex-row sm:items-center sm:justify-between',
                          isSoldOut ? 'flex-row items-center gap-2.5' : 'flex-col gap-2.5'
                        )}
                      >
                        {/* Mobile: symmetric row pairing Copy Link + Edit + Shipping/Sold Out; Desktop: Copy/Edit on left, Shipping + Buy on right */}
                        {(mode === 'page' || (isAdminLoggedIn && onEditMerchItem) || !isSoldOut) && (
                          <div className="flex items-center gap-2 sm:flex-nowrap">
                            {mode === 'page' && (
                              <button
                                type="button"
                                onClick={() => void handleCopyMerchLink(item.id)}
                                aria-label={
                                  copiedItemId === item.id
                                    ? `Copied link for ${item.name}`
                                    : `Copy link to ${item.name}`
                                }
                                title={copiedItemId === item.id ? 'Copied!' : 'Copy direct link'}
                                className={cn(
                                  'inline-flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#1d1d1f] not-italic transition-colors focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none active:scale-95',
                                  copiedItemId === item.id
                                    ? 'bg-[#a288c7] text-white shadow-[2px_2px_0px_#1d1d1f]'
                                    : 'bg-white text-[#6f5894] shadow-[3px_3px_0px_#a288c7] hover:bg-[#f2eef8] hover:text-[#1d1d1f]'
                                )}
                              >
                                {copiedItemId === item.id ? (
                                  <CheckIcon className="h-4 w-4" />
                                ) : (
                                  <Link2Icon className="h-4 w-4" />
                                )}
                              </button>
                            )}

                            {isAdminLoggedIn && onEditMerchItem && (
                              <button
                                type="button"
                                onClick={() => onEditMerchItem(item.id)}
                                className="inline-flex h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#a288c7]/70 bg-[#f2eef8] px-4 text-xs font-bold tracking-[0.1em] text-[#6f5894] uppercase not-italic transition hover:bg-[#a288c7] hover:text-white"
                              >
                                <PencilIcon className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                            )}

                            {!isSoldOut && (
                              <ShippingPostBoxButton className="flex-1 sm:hidden" />
                            )}
                          </div>
                        )}

                        <div
                          className={cn(
                            'flex items-center gap-2.5 sm:ml-auto sm:justify-end',
                            isSoldOut && 'min-w-0 flex-1 sm:flex-none'
                          )}
                        >
                          {!isSoldOut && <ShippingPostBoxButton className="hidden sm:block" />}

                          {isSoldOut ? (
                            <span
                              aria-disabled="true"
                              className="inline-flex h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-full bg-[#e8e8ed] px-6 text-xs font-bold tracking-[0.14em] text-[#6e6e73] uppercase select-none sm:h-[42px] sm:w-auto"
                            >
                              <ShoppingBagIcon className="h-4 w-4 opacity-60" />
                              <span>Sold Out</span>
                            </span>
                          ) : (
                            <a
                              href={safeExternalHref(item.googleFormUrl, 'https://docs.google.com/forms')}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-[44px] w-full items-center justify-center gap-2.5 rounded-full bg-[#1d1d1f] px-5.5 text-xs font-bold tracking-[0.14em] text-white uppercase transition hover:bg-[#a288c7] sm:h-[42px] sm:w-auto"
                            >
                              <ShoppingBagIcon className="h-4 w-4" />
                              <span>{isComingSoon ? 'Notify · Google Form' : 'Buy · Google Form'}</span>
                              <ExternalLinkIcon className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                    </article>
                    </ScrollReveal>
                  </m.div>
                )
              })}
            </AnimatePresence>
          </div>
        )}

        {/* Compact Modern Drop Alerts Card on Merch Page */}
        {mode === 'page' && (
          <AppleShowcaseStage fromScale={0.98} fromY={14} className="relative z-[2] mx-auto mt-14 max-w-3xl">
            <div className="relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-[24px] border-2 border-[#1d1d1f] bg-[#16151a] px-6 py-6 text-white shadow-[5px_5px_0px_#a288c7] sm:flex-row sm:items-center sm:px-8 sm:py-7">
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] overflow-hidden">
                <div className="gallery-prism-ribbon animate-prism h-full w-[200%]" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <h3 className="text-[19px] leading-snug font-bold tracking-[-0.02em] text-white sm:text-[22px]">
                  {siteCopy.dropAlertTitle}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-white/65">
                  {siteCopy.dropAlertSubtitle}
                </p>
              </div>
              <div className="shrink-0">
                <StarlightButton
                  href={safeExternalHref(siteCopy.dropAlertUrl, 'https://x.com/taeotsunaide')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-6 text-[12.5px]"
                >
                  <span>{siteCopy.dropAlertButton}</span>
                  <ArrowUpRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </StarlightButton>
              </div>
            </div>
          </AppleShowcaseStage>
        )}
      </div>

      {/* Product Photo Inspect Lightbox Portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {inspectedItem && (
              <MerchInspectModal
                item={inspectedItem}
                itemCategories={resolveMerchCategories(inspectedItem, activeMerchCategories)}
                itemStatuses={resolveMerchStatuses(inspectedItem)}
                currentIndex={inspectedIndex}
                totalCount={inspectStepList.length}
                copied={copiedItemId === inspectedItem.id}
                prefersReduced={Boolean(prefersReduced)}
                onStep={handleStepInspect}
                onCopyLink={id => void handleCopyMerchLink(id)}
                onClose={closeInspectItem}
              />
            )}
          </AnimatePresence>,
          document.body
        )}
    </section>
  )
})
