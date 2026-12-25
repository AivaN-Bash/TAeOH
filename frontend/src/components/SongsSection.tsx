import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import {
  ArrowDownUpIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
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
import { cn } from '@/lib/utils'
import { useSectionInView } from '@/lib/useInView'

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
  const [filterPulse, setFilterPulse] = useState(0)
  const didMountFilterRef = useRef(false)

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
    const onDown = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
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

  const openYoutube = (youtubeId: string) => {
    const cleanId = youtubeId.trim()
    if (!/^[a-zA-Z0-9_-]{6,32}$/.test(cleanId)) return
    window.open(
      `https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}`,
      '_blank',
      'noopener,noreferrer'
    )
  }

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
              {mode === 'home' ? 'No songs selected for Home yet' : 'No matching tracks found'}
            </p>
            <p className="mt-2 text-sm text-white/80">
              {mode === 'home'
                ? 'Open Admin Studio to toggle which songs appear on the Home page.'
                : 'Try a different keyword or reset the category filter.'}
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
                const animateShuffle = mode === 'page' && !prefersReduced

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
                      animateShuffle &&
                        filterPulse > 0 &&
                        (filterPulse % 2 === 1 ? 'animate-card-settle-a' : 'animate-card-settle-b')
                    )}
                    style={
                      animateShuffle && filterPulse > 0
                        ? { animationDelay: `${Math.min(idx * 24, 180)}ms` }
                        : undefined
                    }
                  >
                  {/* Unified TRACK card with Persona 5 Royal-inspired crisp ink border + kinetic offset shadow */}
                  <div
                    role="link"
                    tabIndex={0}
                    onClick={() => openYoutube(song.youtubeId)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        openYoutube(song.youtubeId)
                      }
                    }}
                    className="relative isolate block aspect-[16/10] w-full cursor-pointer overflow-hidden rounded-2xl border-2 border-[#1d1d1f] bg-[#1d1d1f] text-left text-[#1d1d1f] shadow-[6px_6px_0px_#1d1d1f] transition-[transform,box-shadow] duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1.5 group-hover:shadow-[10px_10px_0px_#1d1d1f] active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none"
                  >
                    <div className="absolute inset-0 flex flex-col">
                      {/* Crisp white Apple-styled top bar with angled P5R-style track badge + 1-click Admin Edit */}
                      <div className="flex h-[50px] shrink-0 items-center justify-between gap-2.5 border-b border-[#1d1d1f]/10 bg-white px-4">
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="inline-flex shrink-0 -skew-x-6 items-center whitespace-nowrap rounded-md bg-[#1d1d1f] px-2.5 py-1 text-[13px] leading-none font-extrabold tracking-[0.06em] text-white tabular-nums uppercase">
                            TRACK {num}
                          </span>
                          {isAdminLoggedIn && onEditSongItem && (
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation()
                                onEditSongItem(song.id)
                              }}
                              className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[#a288c7]/70 bg-[#f2eef8] px-3 text-[11px] leading-none font-bold tracking-[0.05em] text-[#6f5894] uppercase not-italic transition hover:bg-[#a288c7] hover:text-white active:scale-95"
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
                          className="block h-full w-full scale-[1.01] object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
                        />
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
    </section>
  )
})
