import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import {
  ArrowDownUpIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Link2Icon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react'
import { APPLE_SPRING_SNAPPY } from '@/components/AppleMotion'
import { HandwritingHighlightBadge } from '@/components/HandwritingHighlightBadge'
import { ScrollReveal } from '@/components/ScrollReveal'
import { DEFAULT_SITE_COPY, type SiteCopy } from '@/data/siteCopy'
import type { Song } from '@/types'
import { cn, safeExternalHref } from '@/lib/utils'
import { useSectionInView } from '@/lib/useInView'

const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{6,32}$/

const CATEGORY_LABELS: Record<string, string> = {
  taeoh: 'TAeOH',
  cover: 'Cover',
  collab: 'Collab',
  original: 'Original',
}

function extractSongYear(song: Song): number | null {
  if (song.releaseYear && song.releaseYear >= 2000) return song.releaseYear
  if (song.releaseDate) {
    const match = /^(\d{4})/.exec(song.releaseDate.trim())
    if (match) {
      const yr = Number(match[1])
      if (yr >= 2000) return yr
    }
  }
  return null
}

function readQuerySongId(): number | null {
  if (typeof window === 'undefined') return null
  const raw = new URLSearchParams(window.location.search).get('song')?.trim()
  if (!raw || !/^\d+$/.test(raw)) return null
  const parsed = Number(raw)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

type SortKey =
  | 'newest'
  | 'oldest'
  | 'alpha-asc'
  | 'alpha-desc'
  | 'duration-asc'
  | 'duration-desc'
  | 'featured'

const SORT_OPTIONS: { id: SortKey; label: string; shortLabel: string }[] = [
  { id: 'newest', label: 'Newest Published', shortLabel: 'Newest' },
  { id: 'oldest', label: 'Oldest Published', shortLabel: 'Oldest' },
  { id: 'alpha-asc', label: 'Title A → Z', shortLabel: 'A → Z' },
  { id: 'alpha-desc', label: 'Title Z → A', shortLabel: 'Z → A' },
  { id: 'duration-asc', label: 'Shortest → Longest', shortLabel: 'Shortest' },
  { id: 'duration-desc', label: 'Longest → Shortest', shortLabel: 'Longest' },
  { id: 'featured', label: 'Featured Order', shortLabel: 'Featured' },
]

/** Strips 〖歌ってみた〗 prefix so alphabetical sorting compares actual song titles */
function cleanSortTitle(title: string): string {
  return title.replace(/〖歌ってみた〗/g, '').trim().toLowerCase()
}

/** Parses "M:SS" or "H:MM:SS" into total seconds for accurate duration sorting */
function parseDurationSeconds(duration: string): number {
  const parts = duration.split(':').map(n => parseInt(n, 10))
  if (parts.some(Number.isNaN)) return 0
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  return parts[0] || 0
}

/** Returns numeric timestamp prioritizing publish releaseDate (YYYY-MM-DD), falling back to createdAt -> releaseYear -> id */
function publishTimestamp(song: Song): number {
  if (song.releaseDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(song.releaseDate.trim())
    if (m) {
      const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
      if (Number.isFinite(utc)) return utc
    }
    const parsed = Date.parse(song.releaseDate)
    if (Number.isFinite(parsed)) return parsed
  }
  if (song.createdAt) {
    const ms = Date.parse(song.createdAt)
    if (Number.isFinite(ms)) return ms
  }
  if (song.releaseYear && song.releaseYear >= 2000) {
    return Date.UTC(song.releaseYear, 0, 1)
  }
  return song.id
}

interface SongsSectionProps {
  songs: Song[]
  activeFilter: string
  onFilterChange: (filter: string) => void
  dataSource: 'api' | 'local'
  mode?: 'home' | 'page'
  totalCount?: number
  onViewAll?: () => void
  siteCopy?: SiteCopy
  isAdminLoggedIn?: boolean
  onManageSongs?: () => void
  onAddSong?: () => void
  onEditSongItem?: (songId: number) => void
  editMode?: boolean
  onEditSection?: () => void
}

const FILTERS = [
  { id: 'all', label: 'All Tracks' },
  { id: 'taeoh', label: 'TAeOH' },
  { id: 'cover', label: 'Covers' },
  { id: 'collab', label: 'Collaborations' },
]

export const SongsSection = memo(function SongsSection({
  songs,
  activeFilter,
  onFilterChange,
  dataSource,
  mode = 'page',
  totalCount,
  onViewAll,
  siteCopy = DEFAULT_SITE_COPY,
  isAdminLoggedIn = false,
  onManageSongs,
  onAddSong,
  onEditSongItem,
  editMode,
  onEditSection,
}: SongsSectionProps) {
  const { ref: sectionRef, inView } = useSectionInView<HTMLElement>()
  const [query, setQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('newest')
  const [sortOpen, setSortOpen] = useState(false)
  const sortRef = useRef<HTMLDivElement>(null)
  const prefersReduced = useReducedMotion()
  const [isCoarsePointer] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(hover: none) and (pointer: coarse)').matches)
  )
  const [filterPulse, setFilterPulse] = useState(0)
  const didMountFilterRef = useRef(false)

  // In-site YouTube Track Spotlight modal state
  const [activeSongId, setActiveSongId] = useState<number | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const pendingQuerySongIdRef = useRef<number | null>(mode === 'page' ? readQuerySongId() : null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const lastFocusedRef = useRef<HTMLElement | null>(null)
  const wasModalOpenRef = useRef(false)
  const copyTimerRef = useRef<number | null>(null)

  const clearCopyTimer = useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
  }, [])

  const syncSongUrl = useCallback(
    (songId: number | null) => {
      if (mode !== 'page' || typeof window === 'undefined') return
      try {
        const url = new URL(window.location.href)
        if (songId !== null) {
          url.searchParams.set('song', String(songId))
        } else {
          url.searchParams.delete('song')
        }
        window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
      } catch {
        // Ignore history restrictions in sandboxed frames
      }
    },
    [mode]
  )

  useEffect(() => clearCopyTimer, [clearCopyTimer])

  // Auto-open matching ?song={id} on /songs page mount (and once API songs hydrate)
  useEffect(() => {
    if (mode !== 'page') return
    const pendingId = pendingQuerySongIdRef.current
    if (pendingId === null) return
    const match = songs.find(s => s.id === pendingId)
    if (match) {
      pendingQuerySongIdRef.current = null
      setActiveSongId(match.id)
    } else if (dataSource === 'api') {
      pendingQuerySongIdRef.current = null
    }
  }, [mode, songs, dataSource])

  useEffect(() => {
    if (!didMountFilterRef.current) {
      didMountFilterRef.current = true
      return
    }
    if (mode === 'page' && !prefersReduced) {
      setFilterPulse(n => n + 1)
    }
  }, [activeFilter, sortBy, mode, prefersReduced])

  useEffect(() => {
    if (!sortOpen) return
    const onDown = (e: PointerEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [sortOpen])

  const filtered = useMemo(() => {
    if (mode === 'home') return songs
    const q = query.trim().toLowerCase()
    const matched = songs.filter(song => {
      const matchesFilter =
        activeFilter === 'all' ||
        song.categories.some(c => c.toLowerCase() === activeFilter.toLowerCase())

      const matchesQuery =
        !q ||
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.categories.some(c => c.toLowerCase().includes(q))

      return matchesFilter && matchesQuery
    })

    const sorted = [...matched]
    switch (sortBy) {
      case 'newest':
        sorted.sort((a, b) => publishTimestamp(b) - publishTimestamp(a) || b.id - a.id)
        break
      case 'oldest':
        sorted.sort((a, b) => publishTimestamp(a) - publishTimestamp(b) || a.id - b.id)
        break
      case 'alpha-asc':
        sorted.sort((a, b) => cleanSortTitle(a.title).localeCompare(cleanSortTitle(b.title)))
        break
      case 'alpha-desc':
        sorted.sort((a, b) => cleanSortTitle(b.title).localeCompare(cleanSortTitle(a.title)))
        break
      case 'duration-asc':
        sorted.sort((a, b) => parseDurationSeconds(a.duration) - parseDurationSeconds(b.duration))
        break
      case 'duration-desc':
        sorted.sort((a, b) => parseDurationSeconds(b.duration) - parseDurationSeconds(a.duration))
        break
      case 'featured':
        sorted.sort((a, b) => {
          const oa = a.displayOrder && a.displayOrder > 0 ? a.displayOrder : a.id
          const ob = b.displayOrder && b.displayOrder > 0 ? b.displayOrder : b.id
          return oa - ob || a.id - b.id
        })
        break
    }
    return sorted
  }, [songs, activeFilter, query, mode, sortBy])

  const activeSortOption = SORT_OPTIONS.find(o => o.id === sortBy) ?? SORT_OPTIONS[0]

  const activeSong = useMemo(() => {
    if (activeSongId === null) return null
    return filtered.find(s => s.id === activeSongId) ?? songs.find(s => s.id === activeSongId) ?? null
  }, [activeSongId, filtered, songs])

  const activeFilteredIndex = useMemo(() => {
    if (!activeSong) return -1
    return filtered.findIndex(s => s.id === activeSong.id)
  }, [activeSong, filtered])

  const canStepTracks = filtered.length > 1

  const openSpotlight = useCallback(
    (songId: number) => {
      pendingQuerySongIdRef.current = null
      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        lastFocusedRef.current = document.activeElement
      }
      clearCopyTimer()
      setCopiedLink(false)
      setActiveSongId(songId)
      syncSongUrl(songId)
    },
    [clearCopyTimer, syncSongUrl]
  )

  const closeSpotlight = useCallback(() => {
    clearCopyTimer()
    setCopiedLink(false)
    setActiveSongId(null)
    syncSongUrl(null)
  }, [clearCopyTimer, syncSongUrl])

  const stepSpotlight = useCallback(
    (delta: -1 | 1) => {
      if (filtered.length <= 1) return
      const currentIdx = activeSong ? filtered.findIndex(s => s.id === activeSong.id) : -1
      const nextIdx =
        currentIdx === -1
          ? 0
          : (currentIdx + delta + filtered.length) % filtered.length
      const nextSong = filtered[nextIdx]
      if (!nextSong) return
      clearCopyTimer()
      setCopiedLink(false)
      setActiveSongId(nextSong.id)
      syncSongUrl(nextSong.id)
    },
    [activeSong, filtered, clearCopyTimer, syncSongUrl]
  )

  const handleCopyLink = useCallback(async () => {
    if (!activeSong || typeof window === 'undefined') return
    const shareUrl = `${window.location.origin}/songs?song=${encodeURIComponent(String(activeSong.id))}`
    let ok = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea')
        ta.value = shareUrl
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        ok = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        ok = false
      }
    }
    if (ok) {
      clearCopyTimer()
      setCopiedLink(true)
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false)
        copyTimerRef.current = null
      }, 1800)
    }
  }, [activeSong, clearCopyTimer])

  // Body scroll lock, focus entry/trap, focus restore, and keyboard controls while Spotlight modal is open
  const isSpotlightOpen = activeSong !== null
  const canStepTracksRef = useRef(canStepTracks)
  canStepTracksRef.current = canStepTracks
  const closeSpotlightRef = useRef(closeSpotlight)
  closeSpotlightRef.current = closeSpotlight
  const stepSpotlightRef = useRef(stepSpotlight)
  stepSpotlightRef.current = stepSpotlight

  useEffect(() => {
    if (!isSpotlightOpen) {
      if (wasModalOpenRef.current) {
        wasModalOpenRef.current = false
        const prev = lastFocusedRef.current
        lastFocusedRef.current = null
        if (prev && prev.isConnected) {
          prev.focus()
        }
      }
      return
    }

    wasModalOpenRef.current = true
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusRaf = window.requestAnimationFrame(() => {
      if (closeBtnRef.current) {
        closeBtnRef.current.focus()
      } else {
        dialogRef.current?.focus()
      }
    })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeSpotlightRef.current()
        return
      }
      if (e.key === 'ArrowLeft' && canStepTracksRef.current) {
        e.preventDefault()
        stepSpotlightRef.current(-1)
        return
      }
      if (e.key === 'ArrowRight' && canStepTracksRef.current) {
        e.preventDefault()
        stepSpotlightRef.current(1)
        return
      }
      if (e.key === 'Tab') {
        const root = dialogRef.current
        if (!root) return
        const nodes = Array.from(
          root.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])'
          )
        ).filter(el => el.offsetParent !== null || el === document.activeElement)

        if (nodes.length === 0) {
          e.preventDefault()
          root.focus()
          return
        }
        const first = nodes[0]
        const last = nodes[nodes.length - 1]
        const current = document.activeElement as HTMLElement | null
        if (e.shiftKey) {
          if (!current || current === first || !root.contains(current)) {
            e.preventDefault()
            last.focus()
          }
        } else if (!current || current === last || !root.contains(current)) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(focusRaf)
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isSpotlightOpen])

  const activeYoutubeId = activeSong ? activeSong.youtubeId.trim() : ''
  const isValidYoutubeId = YOUTUBE_ID_RE.test(activeYoutubeId)
  const embedSrc = isValidYoutubeId
    ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeYoutubeId)}?autoplay=1&rel=0`
    : ''
  const externalYoutubeHref = activeSong
    ? safeExternalHref(
        isValidYoutubeId
          ? `https://www.youtube.com/watch?v=${encodeURIComponent(activeYoutubeId)}`
          : activeYoutubeId
      )
    : ''
  const activeSongYear = activeSong ? extractSongYear(activeSong) : null

  return (
    <section
      ref={sectionRef}
      id="songs"
      data-offscreen={inView ? undefined : 'true'}
      className={cn(
        'relative bg-[#a288c7] text-white',
        mode === 'page' ? 'min-h-[calc(100svh-56px)] py-14 sm:py-20' : 'py-20 sm:py-24'
      )}
    >
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        {/* Editorial Header Row */}
        <ScrollReveal variant="headline" className="mb-10 flex flex-col gap-6 border-b border-white/25 pb-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            {editMode && onEditSection && (
              <button
                type="button"
                onClick={onEditSection}
                className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#6f5894] shadow-sm transition hover:bg-[#1d1d1f] hover:text-white"
              >
                <PencilIcon className="h-3 w-3" />
                Edit Songs Heading
              </button>
            )}
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4 sm:gap-y-3">
              <h2 className="font-impact text-[clamp(44px,7vw,92px)] leading-[0.95] tracking-[0.01em] uppercase [text-shadow:0.06em_0.06em_0_#1d1d1f,0_10px_22px_rgba(29,29,31,0.28)]">
                {mode === 'home' ? siteCopy.homeSongsTitle : siteCopy.pageSongsTitle}
              </h2>
              <span className="font-script inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-2 text-[23px] leading-snug font-bold text-white select-none sm:text-[clamp(25px,3.2vw,33px)]">
                <span>Curated ·</span>
                <HandwritingHighlightBadge
                  text={`${totalCount ?? songs.length} ${(totalCount ?? songs.length) === 1 ? 'Track' : 'Tracks'}`}
                  variant="paper"
                />
              </span>
            </div>
          </div>

          {mode === 'home' ? (
            <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-end">
              {isAdminLoggedIn && onAddSong && (
                <button
                  type="button"
                  onClick={onAddSong}
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full bg-white px-5 text-xs font-bold tracking-[0.1em] text-[#1d1d1f] uppercase shadow-md transition hover:-translate-y-0.5 hover:bg-[#f2eef8] hover:text-[#6f5894]"
                >
                  <PlusIcon className="h-4 w-4 text-[#a288c7]" />
                  <span>Add Song</span>
                </button>
              )}
              {isAdminLoggedIn && onManageSongs && (
                <button
                  type="button"
                  onClick={onManageSongs}
                  className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full bg-white/90 px-5 text-xs font-bold tracking-[0.1em] text-[#6f5894] uppercase shadow-md transition hover:-translate-y-0.5 hover:bg-white"
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  <span>Edit Songs</span>
                </button>
              )}
              {onViewAll && (
                <button
                  type="button"
                  onClick={onViewAll}
                  className="inline-flex h-11 items-center gap-2.5 rounded-full bg-[#1d1d1f] px-6 text-xs font-bold tracking-[0.14em] text-white uppercase shadow-lg transition hover:bg-white hover:text-[#1d1d1f]"
                >
                  <span>View All {totalCount ?? songs.length} Songs</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex w-full flex-col gap-3 lg:max-w-[540px]">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#1d1d1f]/60" />
                <input
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Search title, artist, or collab..."
                  aria-label="Search songs"
                  className="h-12 w-full rounded-full bg-white pr-11 pl-11 text-sm font-medium text-[#1d1d1f] placeholder:text-[#6e6e73] shadow-lg focus:ring-2 focus:ring-[#1d1d1f] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-[#6e6e73] hover:bg-[#f2eef8] hover:text-[#1d1d1f]"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {FILTERS.map(chip => {
                  const active = activeFilter === chip.id
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => onFilterChange(chip.id)}
                      className={cn(
                        'relative min-h-[36px] cursor-pointer rounded-full px-4 py-1.5 text-[11.5px] font-bold tracking-[0.08em] uppercase transition-[color,transform] duration-200 active:scale-[0.96]',
                        active
                          ? 'text-white'
                          : 'bg-white/95 text-[#1d1d1f] shadow-[0_2px_8px_-2px_rgba(29,29,31,0.14)] hover:bg-white hover:text-[#6f5894]'
                      )}
                    >
                      {active && (
                        <m.span
                          layoutId={prefersReduced ? undefined : 'songs-filter-active-pill'}
                          transition={APPLE_SPRING_SNAPPY}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-full bg-[#1d1d1f] shadow-[3px_3px_0px_rgba(255,255,255,0.88)]"
                        />
                      )}
                      <span className="relative z-10">{chip.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </ScrollReveal>

        {/* Sort Menu + Quick Admin Add/Manage (Left) + Live Track Counter (Right) */}
        {mode === 'page' && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <div ref={sortRef} className="relative z-20">
                <m.button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={sortOpen}
                  onClick={() => setSortOpen(v => !v)}
                  whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.02 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 440, damping: 26 }}
                  className="inline-flex h-9.5 cursor-pointer items-center gap-2 rounded-full bg-white/95 px-3.5 text-[11.5px] font-bold tracking-[0.06em] text-[#1d1d1f] uppercase shadow-[3px_3px_0px_#1d1d1f] transition hover:bg-white sm:px-4"
                >
                  <ArrowDownUpIcon className="h-3.5 w-3.5 text-[#a288c7]" />
                  <span className="hidden sm:inline">Sort:</span>
                  <span className="text-[#6f5894]">{activeSortOption.shortLabel}</span>
                  <ChevronDownIcon
                    className={cn(
                      'h-3.5 w-3.5 text-[#6e6e73] transition-transform duration-200',
                      sortOpen && 'rotate-180'
                    )}
                  />
                </m.button>

                <AnimatePresence>
                  {sortOpen && (
                    <m.div
                      role="listbox"
                      aria-label="Sort tracks"
                      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 30, mass: 0.7 }}
                      className="absolute left-0 mt-2 w-52 origin-top-left overflow-hidden rounded-2xl border-2 border-[#1d1d1f] bg-white p-1.5 text-[#1d1d1f] shadow-[5px_5px_0px_#1d1d1f,0_18px_36px_-12px_rgba(29,29,31,0.35)]"
                    >
                      {SORT_OPTIONS.map(option => {
                        const selected = option.id === sortBy
                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setSortBy(option.id)
                              setSortOpen(false)
                            }}
                            className={cn(
                              'flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left text-[12.5px] font-semibold transition',
                              selected
                                ? 'bg-[#f2eef8] text-[#6f5894]'
                                : 'text-[#1d1d1f] hover:bg-[#f5f5f7]'
                            )}
                          >
                            <span>{option.label}</span>
                            {selected && <CheckIcon className="h-3.5 w-3.5 text-[#a288c7]" />}
                          </button>
                        )
                      })}
                    </m.div>
                  )}
                </AnimatePresence>
              </div>

              {isAdminLoggedIn && (onAddSong || onManageSongs) && (
                <div className="inline-flex h-9.5 items-center overflow-hidden rounded-full border-2 border-[#1d1d1f] bg-white p-0.5 shadow-[3px_3px_0px_#1d1d1f]">
                  {onAddSong && (
                    <button
                      type="button"
                      onClick={onAddSong}
                      className="inline-flex h-full cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3 text-[11px] font-bold tracking-[0.05em] text-white uppercase not-italic transition hover:bg-[#6f5894] sm:px-3.5 sm:text-[11.5px]"
                    >
                      <PlusIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="sm:hidden">Add</span>
                      <span className="hidden sm:inline">Add Song</span>
                    </button>
                  )}
                  {onManageSongs && (
                    <button
                      type="button"
                      onClick={onManageSongs}
                      title="Manage & reorder songs"
                      aria-label="Manage and reorder songs"
                      className="inline-flex h-full cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-bold tracking-[0.05em] text-[#6f5894] uppercase not-italic transition hover:bg-[#f2eef8] hover:text-[#1d1d1f] sm:px-3 sm:text-[11.5px]"
                    >
                      <PencilIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="hidden sm:inline">Manage</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <span className="inline-flex -skew-x-6 items-center gap-1.5 rounded-md bg-[#1d1d1f] px-3.5 py-1.5 text-[11.5px] font-bold tracking-[0.1em] text-white tabular-nums uppercase shadow-[3px_3px_0px_rgba(255,255,255,0.8)]">
              {filtered.length === songs.length
                ? `${songs.length} ${songs.length === 1 ? 'TRACK' : 'TRACKS'}`
                : `${filtered.length} / ${songs.length} TRACKS`}
            </span>
          </div>
        )}

        {/* Uniform-Height Editorial 3-Column Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-white/25 bg-white/10 px-6 py-16 text-center backdrop-blur-sm">
            <p className="font-display text-2xl font-extrabold uppercase">
              {mode === 'home'
                ? isAdminLoggedIn
                  ? 'No songs selected for Home yet'
                  : 'Tracks Coming Soon'
                : 'No matching tracks found'}
            </p>
            <p className="mt-2 text-sm text-white/80">
              {mode === 'home'
                ? isAdminLoggedIn
                  ? 'Open Admin Studio to toggle which songs appear on the Home page.'
                  : 'Tracks are being curated — check back soon.'
                : 'No tracks match this filter yet. Try a different keyword or reset the category filter.'}
            </p>
            {mode === 'page' && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  onFilterChange('all')
                }}
                className="mt-5 rounded-full bg-[#1d1d1f] px-6 py-2.5 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-white hover:text-[#1d1d1f]"
              >
                Reset Search
              </button>
            )}
          </div>
        ) : (
          <div className="relative grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout" initial={false}>
              {filtered.map((song, idx) => {
                const num = String(idx + 1).padStart(2, '0')
                const animateShuffle = mode === 'page' && !prefersReduced && !isCoarsePointer
                const allowSettle = mode === 'page' && !prefersReduced

                return (
                  <m.article
                    key={song.id}
                    layout={animateShuffle ? 'position' : false}
                    initial={animateShuffle ? { opacity: 0, scale: 0.88 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={animateShuffle ? { opacity: 0, scale: 0.86, zIndex: 0 } : undefined}
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : {
                            layout: { duration: 0.52, ease: [0.22, 1, 0.36, 1] },
                            opacity: { duration: 0.26, ease: 'easeOut' },
                            scale: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
                          }
                    }
                    className="group relative z-[1] flex flex-col"
                  >
                  <ScrollReveal
                    disabled={mode !== 'home'}
                    delay={Math.min(idx * 55, 220)}
                    scale
                    className={cn(
                      'flex flex-1 flex-col',
                      allowSettle &&
                        filterPulse > 0 &&
                        (filterPulse % 2 === 1 ? 'animate-card-settle-a' : 'animate-card-settle-b')
                    )}
                    style={
                      allowSettle && filterPulse > 0
                        ? { animationDelay: `${Math.min(idx * 24, 180)}ms` }
                        : undefined
                    }
                  >
                  {/* Unified TRACK card with Persona 5 Royal-inspired crisp ink border + kinetic offset shadow */}
                  <div className="relative isolate block aspect-[16/10] w-full overflow-hidden rounded-2xl border-2 border-[#1d1d1f] bg-[#1d1d1f] text-left text-[#1d1d1f] shadow-[6px_6px_0px_#1d1d1f] transition-[transform,box-shadow] duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1.5 group-hover:shadow-[10px_10px_0px_#1d1d1f] active:scale-[0.985] has-[>button:focus-visible]:ring-2 has-[>button:focus-visible]:ring-white">
                    <button
                      type="button"
                      onClick={() => openSpotlight(song.id)}
                      aria-label={`Play ${song.title} by ${song.artist}`}
                      className="absolute inset-0 z-[1] cursor-pointer rounded-[14px] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#a288c7] focus-visible:outline-none"
                    />
                    <div className="pointer-events-none absolute inset-0 z-[2] flex flex-col">
                      {/* Crisp white Apple-styled top bar with angled P5R-style track badge + 1-click Admin Edit */}
                      <div className="flex h-[50px] shrink-0 items-center justify-between gap-2.5 border-b border-[#1d1d1f]/10 bg-white px-4">
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="inline-flex shrink-0 -skew-x-6 items-center whitespace-nowrap rounded-md bg-[#1d1d1f] px-2.5 py-1 text-[13px] leading-none font-extrabold tracking-[0.06em] text-white tabular-nums uppercase">
                            TRACK {num}
                          </span>
                          {isAdminLoggedIn && onEditSongItem && (
                            <button
                              type="button"
                              onClick={() => onEditSongItem(song.id)}
                              className="pointer-events-auto relative z-10 inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#a288c7]/70 bg-[#f2eef8] px-3 text-[11px] leading-none font-bold tracking-[0.05em] text-[#6f5894] uppercase not-italic transition hover:bg-[#a288c7] hover:text-white focus-visible:ring-2 focus-visible:ring-[#1d1d1f] focus-visible:outline-none active:scale-95"
                            >
                              <PencilIcon className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                          )}
                        </div>
                        <span className="min-w-0 truncate text-[12.5px] font-semibold tracking-[-0.01em] text-[#3a3a40] tabular-nums sm:text-[13px]">
                          {song.duration}
                          <span className="mx-1 text-[#9a86ba]" aria-hidden="true">
                            ·
                          </span>
                          {song.artist}
                        </span>
                      </div>

                      {/* Full-bleed artwork */}
                      <div className="relative isolate min-h-0 flex-1 overflow-hidden bg-[#1d1d1f]">
                        <img
                          src={song.coverUrl}
                          alt={song.title}
                          loading="lazy"
                          decoding="async"
                          className="block h-full w-full scale-[1.01] object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                        />
                        <span aria-hidden="true" className="taeoh-track-sheen" />
                        <div className="pointer-events-none absolute -inset-px bg-[linear-gradient(to_top,rgba(16,14,22,0.9)_0%,rgba(16,14,22,0.72)_16%,rgba(16,14,22,0.44)_32%,rgba(16,14,22,0.2)_48%,rgba(16,14,22,0.06)_62%,rgba(16,14,22,0)_76%)] opacity-92 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100" />
                        <div className="absolute right-3.5 bottom-3 left-3.5 flex items-center justify-between gap-3 text-white">
                          <p className="-m-2 min-w-0 flex-1 truncate p-2 text-[17px] leading-snug font-bold tracking-[-0.015em] [text-shadow:0_1px_2px_rgba(0,0,0,0.82),1px_1.5px_0_rgba(16,14,22,0.88),0_3px_10px_rgba(0,0,0,0.58),0_6px_16px_rgba(0,0,0,0.36)] sm:text-[18px] lg:text-[19px]">
                            {song.title}
                          </p>
                          <span
                            aria-hidden="true"
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#1d1d1f] shadow-[0_6px_16px_rgba(0,0,0,0.38)] transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:scale-[1.06] group-hover:bg-[#cbb3f2] group-hover:shadow-[0_10px_22px_rgba(162,136,199,0.55),0_4px_10px_rgba(0,0,0,0.28)] group-active:scale-95 sm:h-9.5 sm:w-9.5"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4 translate-x-[0.5px] fill-current"
                              aria-hidden="true"
                            >
                              <path d="M7.5 6.2A1.4 1.4 0 0 1 9.6 5l9.4 5.8a1.4 1.4 0 0 1 0 2.4L9.6 19a1.4 1.4 0 0 1-2.1-1.2V6.2Z" />
                            </svg>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  </ScrollReveal>
                  </m.article>
                )
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* In-Site YouTube Track Spotlight Player (Portal to document.body; unmounts immediately on close) */}
      {activeSong &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto p-3 sm:p-6">
            <div
              aria-hidden="true"
              onClick={closeSpotlight}
              className="fixed inset-0 bg-[#0d0c11]/82 backdrop-blur-md"
            />
            <m.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="song-spotlight-title"
              tabIndex={-1}
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={prefersReduced ? { duration: 0 } : APPLE_SPRING_SNAPPY}
              className="relative z-10 my-auto flex max-h-[calc(100svh-24px)] w-full max-w-4xl flex-col overflow-y-auto rounded-2xl border-2 border-[#1d1d1f] bg-[#141318] text-white shadow-[8px_8px_0px_#a288c7] focus:outline-none sm:max-h-[calc(100svh-48px)]"
            >
              {/* Top Obsidian Chrome Bar */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1a1820] px-4 py-3 sm:px-5">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex shrink-0 -skew-x-6 items-center gap-1.5 rounded-md bg-[#a288c7] px-2.5 py-1 text-[11.5px] leading-none font-extrabold tracking-[0.08em] text-[#1d1d1f] tabular-nums uppercase">
                    {isValidYoutubeId && (
                      <span aria-hidden="true" className="inline-flex h-2.5 items-end gap-[2px]">
                        <span className="taeoh-eq-bar h-full w-[2px] rounded-full bg-[#1d1d1f]" />
                        <span className="taeoh-eq-bar taeoh-eq-bar--2 h-full w-[2px] rounded-full bg-[#1d1d1f]" />
                        <span className="taeoh-eq-bar taeoh-eq-bar--3 h-full w-[2px] rounded-full bg-[#1d1d1f]" />
                      </span>
                    )}
                    <span>
                      {activeFilteredIndex >= 0
                        ? `TRACK ${String(activeFilteredIndex + 1).padStart(2, '0')} / ${String(filtered.length).padStart(2, '0')}`
                        : 'SPOTLIGHT'}
                    </span>
                  </span>
                  {activeSongYear && (
                    <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.06em] text-white/80 tabular-nums">
                      {activeSongYear}
                    </span>
                  )}
                  {activeSong.categories.map(cat => (
                    <span
                      key={cat}
                      className="inline-flex items-center rounded-full border border-[#a288c7]/40 bg-[#a288c7]/15 px-2.5 py-0.5 text-[10.5px] font-bold tracking-[0.08em] text-[#dcd0f0] uppercase"
                    >
                      {CATEGORY_LABELS[cat.toLowerCase()] ?? cat}
                    </span>
                  ))}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canStepTracks}
                    onClick={() => stepSpotlight(-1)}
                    aria-label="Previous track"
                    title="Previous track (Left Arrow)"
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:border-[#a288c7] hover:bg-[#a288c7] hover:text-[#1d1d1f] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronLeftIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={!canStepTracks}
                    onClick={() => stepSpotlight(1)}
                    aria-label="Next track"
                    title="Next track (Right Arrow)"
                    className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-white transition hover:border-[#a288c7] hover:bg-[#a288c7] hover:text-[#1d1d1f] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ChevronRightIcon className="h-4 w-4" />
                  </button>
                  <button
                    ref={closeBtnRef}
                    type="button"
                    onClick={closeSpotlight}
                    aria-label="Close track player"
                    title="Close (Escape)"
                    className="ml-1 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:border-white hover:bg-white hover:text-[#1d1d1f] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 16:9 YouTube Privacy-Enhanced Stage (or Fallback Card) */}
              <div className="relative aspect-video max-h-[56svh] w-full shrink-0 bg-[#0b0a0f]">
                {isValidYoutubeId ? (
                  <iframe
                    key={activeSong.id}
                    src={embedSrc}
                    title={`${activeSong.title} — ${activeSong.artist}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="block h-full w-full border-0"
                  />
                ) : (
                  <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden p-6 text-center">
                    {activeSong.coverUrl && (
                      <img
                        src={activeSong.coverUrl}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
                      />
                    )}
                    <div className="relative z-10 max-w-md rounded-2xl border border-white/15 bg-[#141318]/92 px-6 py-5 shadow-xl">
                      <p className="font-display text-base font-extrabold tracking-[0.04em] text-white uppercase sm:text-lg">
                        In-site playback unavailable
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-white/70 sm:text-sm">
                        This track does not have a valid YouTube embed ID.
                      </p>
                      {externalYoutubeHref && (
                        <a
                          href={externalYoutubeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#a288c7] px-5 text-xs font-extrabold tracking-[0.08em] text-[#1d1d1f] uppercase transition hover:bg-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                        >
                          <span>Open External Link</span>
                          <ArrowUpRightIcon className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Track Metadata & Controls Footer */}
              <div className="flex shrink-0 flex-col gap-3.5 overflow-y-auto border-t border-white/10 bg-[#141318] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0 flex-1">
                  <h3
                    id="song-spotlight-title"
                    className="font-display text-lg leading-snug font-extrabold tracking-[-0.01em] break-words text-white sm:text-xl"
                  >
                    {activeSong.title}
                  </h3>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-white/75 sm:text-sm">
                    <span className="truncate">{activeSong.artist}</span>
                    {activeSong.duration && (
                      <>
                        <span className="text-[#a288c7]" aria-hidden="true">
                          ·
                        </span>
                        <span className="tabular-nums text-white/65">{activeSong.duration}</span>
                      </>
                    )}
                    {canStepTracks && (
                      <span className="hidden text-[11px] font-medium text-white/40 sm:inline">
                        · Esc to close · ← → switch tracks
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    aria-live="polite"
                    className={cn(
                      'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-xs font-bold tracking-[0.08em] uppercase transition focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none active:scale-[0.97]',
                      copiedLink
                        ? 'border-[#a288c7] bg-[#a288c7]/25 text-white'
                        : 'border-white/15 bg-white/8 text-white hover:border-[#a288c7] hover:bg-white/14'
                    )}
                  >
                    {copiedLink ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5 text-[#d6c5f0]" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Link2Icon className="h-3.5 w-3.5 text-[#a288c7]" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  {externalYoutubeHref && (
                    <a
                      href={externalYoutubeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#a288c7] px-4.5 text-xs font-extrabold tracking-[0.08em] text-[#1d1d1f] uppercase shadow-[3px_3px_0px_#1d1d1f] transition hover:bg-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none active:scale-[0.97]"
                    >
                      <span>Watch on YouTube</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </m.div>
          </div>,
          document.body
        )}
    </section>
  )
})
