import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import {
  ArchiveIcon,
  ArrowDownUpIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  BellIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  ExternalLinkIcon,
  LayoutGridIcon,
  PackageCheckIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  ShoppingBagIcon,
  SparklesIcon,
  TagIcon,
  XIcon,
} from 'lucide-react'
import { StarlightButton } from '@/components/ui/starlight-button'
import {
  DEFAULT_MERCH_CATEGORIES,
  DEFAULT_SITE_COPY,
  OUT_OF_DATE_MERCH_CATEGORY,
  type SiteCopy,
} from '@/data/siteCopy'
import type { MerchCategory, MerchItem, MerchStatus } from '@/types'
import { cn } from '@/lib/utils'

export const MERCH_CATEGORIES: readonly string[] = DEFAULT_MERCH_CATEGORIES

const VALID_STATUS_SET = new Set<MerchStatus>([
  'AVAILABLE',
  'PRE_ORDER',
  'LIMITED',
  'COMING_SOON',
  'SOLD_OUT',
])

const DISPLAY_STATUS_ORDER: readonly MerchStatus[] = [
  'AVAILABLE',
  'PRE_ORDER',
  'COMING_SOON',
  'SOLD_OUT',
  'LIMITED',
]

/**
 * Resolves 1..3 statuses for a merch item without forcing LIMITED to be AVAILABLE.
 */
export function resolveMerchStatuses(
  item: Pick<MerchItem, 'status' | 'statuses'>
): MerchStatus[] {
  const raw = Array.isArray(item.statuses) && item.statuses.length > 0 ? item.statuses : [item.status]
  const unique: MerchStatus[] = []
  for (const s of raw) {
    if (VALID_STATUS_SET.has(s) && !unique.includes(s)) {
      unique.push(s)
    }
    if (unique.length >= 3) break
  }
  const fallback = unique.length > 0 ? unique : (['PRE_ORDER'] as MerchStatus[])
  return [...fallback].sort(
    (a, b) => DISPLAY_STATUS_ORDER.indexOf(a) - DISPLAY_STATUS_ORDER.indexOf(b)
  )
}

/**
 * Resolves 1..3 merch categories/types for an item, falling back to single resolveMerchCategory.
 */
export function resolveMerchCategories(
  item: Pick<MerchItem, 'name' | 'editionLabel' | 'description' | 'category' | 'categories'>,
  activeCategories: readonly string[] = DEFAULT_MERCH_CATEGORIES
): MerchCategory[] {
  if (Array.isArray(item.categories) && item.categories.length > 0) {
    const clean: string[] = []
    for (const raw of item.categories) {
      const s = typeof raw === 'string' ? raw.trim() : ''
      if (!s) continue
      const normalized =
        s.toLowerCase() === OUT_OF_DATE_MERCH_CATEGORY.toLowerCase()
          ? OUT_OF_DATE_MERCH_CATEGORY
          : s
      if (!clean.some(c => c.toLowerCase() === normalized.toLowerCase())) {
        clean.push(normalized)
      }
      if (clean.length >= 3) break
    }
    if (clean.length > 0) return clean
  }
  return [resolveMerchCategory(item, activeCategories)]
}

/**
 * Resolves an item's category using its saved category first (preserving custom types and "Out of Date"),
 * with smart keyword inference only for legacy rows that defaulted to generic 'Collectibles'.
 */
export function resolveMerchCategory(
  item: Pick<MerchItem, 'name' | 'editionLabel' | 'description' | 'category'>,
  activeCategories: readonly string[] = DEFAULT_MERCH_CATEGORIES
): MerchCategory {
  const explicit = item.category?.trim()
  if (explicit) {
    if (explicit.toLowerCase() === OUT_OF_DATE_MERCH_CATEGORY.toLowerCase()) {
      return OUT_OF_DATE_MERCH_CATEGORY
    }
    if (explicit !== 'Collectibles') {
      return explicit
    }
  }

  const hay = `${item.name} ${item.editionLabel} ${item.description}`.toLowerCase()
  const hasActive = (candidate: string) =>
    activeCategories.some(c => c.toLowerCase() === candidate.toLowerCase())

  if (/\bbadge|\bpin\b|เข็มกลัด/.test(hay) && hasActive('Badges')) return 'Badges'
  if (/\bcard|\bprint|\bposter|\bpostcard|\bphotocard|การ์ด|โปสการ์ด/.test(hay) && hasActive('Cards & Prints'))
    return 'Cards & Prints'
  if (/\bacrylic|\bstandee|\bstand\b|อะคริลิค|สแตนดี้/.test(hay) && hasActive('Acrylic')) return 'Acrylic'
  if (/\bshirt|\bhoodie|\btee\b|\bapparel|\bjacket|\bcap\b|เสื้อ|ฮู้ด/.test(hay) && hasActive('Apparel'))
    return 'Apparel'
  if (/\bsticker|สติกเกอร์/.test(hay) && hasActive('Stickers')) return 'Stickers'
  if (/\bkeychain|\bcharm|\bstrap|พวงกุญแจ/.test(hay) && hasActive('Keychains')) return 'Keychains'
  if (/\bdigital|\bvoice|\bwallpaper|ดิจิทัล/.test(hay) && hasActive('Digital')) return 'Digital'
  if (/\bbundle|\bset\s*box|\bfull\s*set|ชุดเซ็ต/.test(hay) && hasActive('Bundles')) return 'Bundles'
  return hasActive('Collectibles') ? 'Collectibles' : (activeCategories[0] ?? OUT_OF_DATE_MERCH_CATEGORY)
}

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
type MerchSortId = 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'name-asc'

const STATUS_TABS: readonly {
  id: StatusFilter
  label: string
  icon: typeof LayoutGridIcon
}[] = [
  { id: 'ALL', label: 'All Drops', icon: LayoutGridIcon },
  { id: 'AVAILABLE', label: 'In Stock', icon: PackageCheckIcon },
  { id: 'PRE_ORDER', label: 'Pre-Order', icon: ClockIcon },
  { id: 'LIMITED', label: 'Limited', icon: SparklesIcon },
  { id: 'COMING_SOON', label: 'Coming Soon', icon: BellIcon },
  { id: 'SOLD_OUT', label: 'Sold Out', icon: ArchiveIcon },
] as const

const SORT_OPTIONS: readonly { id: MerchSortId; label: string; shortLabel: string }[] = [
  { id: 'featured', label: 'Recommended', shortLabel: 'Recommended' },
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
  isAdminLoggedIn?: boolean
  onManageMerch?: () => void
  onEditMerchItem?: (itemId: number) => void
  editMode?: boolean
  onEditSection?: () => void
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
    pillClass: 'bg-[#1d1d1f]/8 text-[#6e6e73]',
  },
  COMING_SOON: {
    stamp: 'COMING SOON',
    centered: true,
    imgClass: 'scale-[1.02] opacity-55 saturate-75',
    scrimClass: 'bg-[#2a2138]/44',
    frameClass: 'border-[#d4c4ec] bg-[#1d1d1f]/92 text-[#f2eef8] shadow-[4px_4px_0px_#9da8e8]',
    pillClass: 'bg-[#ece9f9] text-[#5c64b0]',
  },
  PRE_ORDER: {
    stamp: 'PRE-ORDER',
    centered: false,
    imgClass: 'group-hover:scale-105',
    scrimClass: 'bg-gradient-to-br from-[#a288c7]/22 via-transparent to-[#1d1d1f]/55',
    frameClass: 'border-white/90 bg-[#a288c7]/95 text-white shadow-[3px_3px_0px_#1d1d1f]',
    pillClass: 'bg-[#f2eef8] text-[#6f5894]',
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
    pillClass: 'bg-[#eef6f1] text-[#2b6a46]',
  },
}

export function MerchSection({
  items,
  mode = 'page',
  totalCount,
  onViewAll,
  siteCopy = DEFAULT_SITE_COPY,
  merchCategories: propMerchCategories,
  onSaveMerchCategories,
  isAdminLoggedIn = false,
  onManageMerch,
  onEditMerchItem,
  editMode,
  onEditSection,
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
  const [sortBy, setSortBy] = useState<MerchSortId>('featured')
  const [sortOpen, setSortOpen] = useState(false)
  const sortRef = useRef<HTMLDivElement>(null)
  const [editingTypes, setEditingTypes] = useState(false)
  const [newTypeName, setNewTypeName] = useState('')
  const [savingTypes, setSavingTypes] = useState(false)
  const [typeNotice, setTypeNotice] = useState<string | null>(null)
  const [typeError, setTypeError] = useState<string | null>(null)
  const prefersReduced = useReducedMotion()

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

  // Compute live counts per category (scoped to current statusFilter so counts never lie!)
  // Matches any item whose 1..3 selected statuses include statusFilter (LIMITED is NOT forced into AVAILABLE).
  const statusScopedItems = useMemo(() => {
    if (mode !== 'page' || statusFilter === 'ALL') return items
    return items.filter(item => resolveMerchStatuses(item).includes(statusFilter))
  }, [items, mode, statusFilter])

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
    for (const item of statusScopedItems) {
      for (const cat of resolveMerchCategories(item, activeMerchCategories)) {
        counts.set(cat, (counts.get(cat) ?? 0) + 1)
      }
    }
    return counts
  }, [statusScopedItems, activeMerchCategories])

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
    const filtered = statusScopedItems.filter(item =>
      categoryFilter === 'ALL'
        ? true
        : resolveMerchCategories(item, activeMerchCategories).some(
            c => c.toLowerCase() === categoryFilter.toLowerCase()
          )
    )
    const copy = [...filtered]
    switch (sortBy) {
      case 'newest':
        return copy.sort((a, b) => b.id - a.id)
      case 'price-asc':
        return copy.sort((a, b) => parsePriceNumber(a.price) - parsePriceNumber(b.price) || a.id - b.id)
      case 'price-desc':
        return copy.sort((a, b) => parsePriceNumber(b.price) - parsePriceNumber(a.price) || a.id - b.id)
      case 'name-asc':
        return copy.sort((a, b) => a.name.localeCompare(b.name))
      case 'featured':
      default:
        return copy
    }
  }, [activeMerchCategories, categoryFilter, items, mode, sortBy, statusScopedItems])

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
      window.setTimeout(() => setTypeNotice(null), 2600)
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
      window.setTimeout(() => setTypeNotice(null), 3500)
    } catch (err) {
      setTypeError(`Could not delete type (${err instanceof Error ? err.message : 'error'})`)
    } finally {
      setSavingTypes(false)
    }
  }

  const activeSort = SORT_OPTIONS.find(o => o.id === sortBy) ?? SORT_OPTIONS[0]
  const hasActiveFilters = statusFilter !== 'ALL' || categoryFilter !== 'ALL'

  return (
    <section
      id="merch"
      className={cn(
        'bg-[#f5f5f7] text-[#1d1d1f]',
        mode === 'page' ? 'min-h-[calc(100svh-56px)] py-14 sm:py-20' : 'py-20 sm:py-28'
      )}
    >
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        {/* Section Header */}
        <div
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
            <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4 sm:gap-y-1">
              <h2 className="font-impact text-[clamp(44px,7vw,88px)] leading-[0.9] tracking-[0.01em] text-[#1d1d1f] uppercase [text-shadow:0.045em_0.045em_0_#a288c7]">
                {mode === 'home' ? siteCopy.homeMerchTitle : siteCopy.pageMerchTitle}
              </h2>
              <span className="font-script script-prism-text inline-block rotate-0 pr-1 text-[22px] leading-tight font-bold select-none sm:-rotate-3 sm:text-[clamp(24px,3.6vw,34px)]">
                Official Drops · {totalCount ?? items.length} Items
              </span>
            </div>
          </div>

          {mode === 'home' && onViewAll ? (
            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-end">
              {isAdminLoggedIn && onManageMerch && (
                <button
                  type="button"
                  onClick={onManageMerch}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#a288c7]/60 bg-white px-5 text-xs font-bold tracking-[0.1em] text-[#6f5894] uppercase shadow-xs transition hover:-translate-y-0.5 hover:bg-[#a288c7] hover:text-white"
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
              {isAdminLoggedIn && onManageMerch && (
                <button
                  type="button"
                  onClick={onManageMerch}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#a288c7]/60 bg-white px-4 text-[11.5px] font-bold tracking-[0.08em] text-[#6f5894] uppercase shadow-xs transition hover:-translate-y-0.5 hover:bg-[#a288c7] hover:text-white"
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  <span>Edit / Reorder Merch</span>
                </button>
              )}
              <p className="max-w-md text-sm leading-relaxed text-[#6e6e73] md:text-right">
                {siteCopy.merchPageSubtitle}
              </p>
            </div>
          )}
        </div>

        {/* TAeOH Editorial Filter, Category & Sort Studio (Merchandise Page) */}
        {mode === 'page' && items.length > 0 && (
          <div className="mb-10 space-y-3.5">
            {/* Row 1: Segmented Availability Capsule (Left) + Sort Dropdown (Right) */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div
                role="tablist"
                aria-label="Filter merchandise by availability"
                className="flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border-2 border-[#1d1d1f] bg-white p-1.5 shadow-[4px_4px_0px_#1d1d1f] [scrollbar-width:none] sm:inline-flex sm:rounded-full [&::-webkit-scrollbar]:hidden"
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
                    <m.button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.id)}
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      className={cn(
                        'relative isolate inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-[11.5px] font-bold tracking-[0.04em] whitespace-nowrap not-italic transition-colors duration-200 sm:rounded-full',
                        active
                          ? 'text-white'
                          : statusCount === 0
                            ? 'text-[#6e6e73]/55 hover:bg-[#f5f5f7] hover:text-[#1d1d1f]'
                            : 'text-[#1d1d1f]/80 hover:bg-[#f2eef8] hover:text-[#6f5894]'
                      )}
                    >
                      {active && (
                        <m.span
                          layoutId={prefersReduced ? undefined : 'merch-status-pill'}
                          aria-hidden="true"
                          style={{ borderRadius: 9999 }}
                          transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.85 }}
                          className="pointer-events-none absolute inset-0 z-0 rounded-full bg-[#1d1d1f] shadow-[2px_2px_0px_#a288c7]"
                        />
                      )}
                      <Icon
                        className={cn(
                          'relative z-10 h-3.5 w-3.5 shrink-0 transition-colors duration-200',
                          active ? 'text-[#d4c4ec]' : 'text-[#8d72b5]'
                        )}
                      />
                      <span className="relative z-10">{tab.label}</span>
                    </m.button>
                  )
                })}
              </div>

              {/* Sort Dropdown */}
              <div ref={sortRef} className="relative z-20 self-start lg:self-auto">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={sortOpen}
                  onClick={() => setSortOpen(v => !v)}
                  className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border-2 border-[#1d1d1f] bg-white px-4 text-[11.5px] font-bold tracking-[0.05em] text-[#1d1d1f] uppercase not-italic shadow-[3px_3px_0px_#a288c7] transition-colors hover:bg-[#f2eef8]"
                >
                  <ArrowDownUpIcon className="h-3.5 w-3.5 text-[#8d72b5]" />
                  <span className="text-[#6e6e73]">Sort</span>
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
                      className="absolute left-0 mt-2 w-52 origin-top-left overflow-hidden rounded-2xl border-2 border-[#1d1d1f] bg-white p-1.5 text-[#1d1d1f] shadow-[5px_5px_0px_#1d1d1f,0_18px_36px_-12px_rgba(29,29,31,0.3)] lg:right-0 lg:left-auto lg:origin-top-right"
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

            {/* Row 2: Category Chips with Live Item Counts */}
            <div className="flex flex-wrap items-center gap-2">
              <m.button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                whileHover={prefersReduced ? undefined : { y: -1 }}
                whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                className={cn(
                  'relative isolate inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border bg-white px-3.5 text-[11.5px] font-bold not-italic transition-colors duration-200',
                  categoryFilter === 'ALL'
                    ? 'border-transparent bg-transparent text-white'
                    : 'border-[#1d1d1f]/15 bg-white text-[#1d1d1f] hover:border-[#a288c7] hover:text-[#6f5894]'
                )}
              >
                {categoryFilter === 'ALL' && (
                  <m.span
                    layoutId={prefersReduced ? undefined : 'merch-category-pill'}
                    aria-hidden="true"
                    style={{ borderRadius: 9999 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.85 }}
                    className="pointer-events-none absolute -inset-px z-0 rounded-full border border-[#1d1d1f] bg-[#a288c7] shadow-[2px_2px_0px_#1d1d1f]"
                  />
                )}
                <span className="relative z-10">All</span>
                <span
                  className={cn(
                    'relative z-10 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold tabular-nums transition-colors duration-200',
                    categoryFilter === 'ALL'
                      ? 'bg-[#1d1d1f]/25 text-white'
                      : 'bg-[#f2eef8] text-[#6f5894]'
                  )}
                >
                  {statusScopedItems.length}
                </span>
              </m.button>

              {visibleCategories.map(cat => {
                const count = categoryCounts.get(cat) ?? 0
                const active = categoryFilter === cat
                const isOutOfDate = cat === OUT_OF_DATE_MERCH_CATEGORY
                return (
                  <m.button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    whileHover={prefersReduced ? undefined : { y: -1 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                    className={cn(
                      'relative isolate inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[11.5px] font-bold not-italic transition-colors duration-200',
                      active
                        ? 'border-transparent bg-transparent text-white'
                        : isOutOfDate
                          ? 'border-amber-300 bg-amber-50 text-amber-800 hover:border-amber-500'
                          : count === 0
                            ? 'border-[#1d1d1f]/10 bg-white/70 text-[#6e6e73]/65 hover:border-[#a288c7]'
                            : 'border-[#1d1d1f]/15 bg-white text-[#1d1d1f] hover:border-[#a288c7] hover:text-[#6f5894]'
                    )}
                  >
                    {active && (
                      <m.span
                        layoutId={prefersReduced ? undefined : 'merch-category-pill'}
                        aria-hidden="true"
                        style={{ borderRadius: 9999 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.85 }}
                        className={cn(
                          'pointer-events-none absolute -inset-px z-0 rounded-full border border-[#1d1d1f] shadow-[2px_2px_0px_#1d1d1f]',
                          isOutOfDate ? 'bg-amber-500' : 'bg-[#a288c7]'
                        )}
                      />
                    )}
                    <span className="relative z-10">{cat}</span>
                    <span
                      className={cn(
                        'relative z-10 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-extrabold tabular-nums transition-colors duration-200',
                        active
                          ? 'bg-[#1d1d1f]/25 text-white'
                          : isOutOfDate
                            ? 'bg-amber-200/70 text-amber-900'
                            : 'bg-[#f2eef8] text-[#6f5894]'
                      )}
                    >
                      {count}
                    </span>
                  </m.button>
                )
              })}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL')
                    setCategoryFilter('ALL')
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
              {mode === 'home' ? 'No merch selected for Home yet' : 'No merchandise available yet'}
            </p>
            <p className="mt-2 text-sm text-[#6e6e73]">
              Open Admin Studio to toggle which merch drops appear on the Home page.
            </p>
          </div>
        ) : displayedItems.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-[#1d1d1f]/18 bg-white px-6 py-14 text-center">
            <p className="text-lg font-bold text-[#1d1d1f] not-italic">
              No merchandise matches this filter right now
            </p>
            <p className="mt-1.5 text-sm text-[#6e6e73] not-italic">
              Try switching availability or category to browse all official TAeOH drops.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL')
                setCategoryFilter('ALL')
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
                const animateShuffle = mode === 'page' && !prefersReduced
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
                    <article
                      className={cn(
                        'group flex flex-1 flex-col transition duration-300',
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
                                'rounded-full px-2.5 py-1 text-[10.5px] font-semibold not-italic',
                                isOutOfDateCat
                                  ? 'border border-amber-300 bg-amber-50 text-amber-800'
                                  : 'bg-[#f5f5f7] text-[#6e6e73]'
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
                              <span className="rounded-full bg-gradient-to-r from-[#FDF1F6] via-[#F3EAF9] to-[#EDF4FC] px-3 py-1 text-[11px] leading-none font-semibold text-[#2A1E35]">
                                {STATUS_BADGE[st]}
                              </span>
                            </span>
                          ) : (
                            <span
                              key={st}
                              className={cn(
                                'shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold',
                                STATUS_VISUAL[st].pillClass
                              )}
                            >
                              {STATUS_BADGE[st]}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1d1d1f]">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className={cn('h-full w-full object-cover transition duration-500', visual.imgClass)}
                      />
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

                      <span
                        className={cn(
                          'absolute right-4 bottom-4 -skew-x-6 rounded-xl border-2 border-[#1d1d1f] bg-white px-4.5 py-2 text-[15px] leading-none font-black tracking-[-0.015em] text-[#1d1d1f] tabular-nums shadow-[4px_4px_0px_#1d1d1f] sm:right-5 sm:px-5 sm:py-2.5 sm:text-[17px]',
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

                      <div className="flex flex-col gap-2.5 border-t border-[#1d1d1f]/8 pt-5 sm:flex-row sm:items-center sm:justify-between">
                        {/* Mobile: symmetric row pairing Edit + Shipping pill; Desktop: Edit on left, Shipping + Buy on right */}
                        <div className="flex items-center gap-2.5 sm:contents">
                          {isAdminLoggedIn && onEditMerchItem ? (
                            <button
                              type="button"
                              onClick={() => onEditMerchItem(item.id)}
                              className="inline-flex h-[42px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#a288c7]/70 bg-[#f2eef8] px-4 text-xs font-bold tracking-[0.1em] text-[#6f5894] uppercase not-italic transition hover:bg-[#a288c7] hover:text-white"
                            >
                              <PencilIcon className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                          ) : (
                            <span className="hidden sm:inline" />
                          )}

                          {!isSoldOut && (
                            <ShippingPostBoxButton className="flex-1 sm:hidden" />
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 sm:justify-end">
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
                              href={item.googleFormUrl}
                              target="_blank"
                              rel="noreferrer"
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
                  </m.div>
                )
              })}
            </AnimatePresence>
          </div>
        )}

        {/* Compact Modern Drop Alerts Card on Merch Page */}
        {mode === 'page' && (
          <div className="relative z-[2] mx-auto mt-14 flex max-w-3xl flex-col items-start justify-between gap-6 rounded-[24px] border-2 border-[#1d1d1f] bg-[#16151a] px-6 py-6 text-white shadow-[5px_5px_0px_#a288c7] sm:flex-row sm:items-center sm:px-8 sm:py-7">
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
                href={items[0]?.googleFormUrl || 'https://docs.google.com/forms'}
                target="_blank"
                rel="noreferrer"
                className="h-11 px-6 text-[12.5px]"
              >
                <span>{siteCopy.dropAlertButton}</span>
                <ArrowUpRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </StarlightButton>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
