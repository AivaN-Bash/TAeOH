import { useMemo, useState } from 'react'
import { m, useReducedMotion } from 'motion/react'
import { ArrowRightIcon, PencilIcon, PlayIcon, SearchIcon, XIcon } from 'lucide-react'
import { DEFAULT_SITE_COPY, type SiteCopy } from '@/data/siteCopy'
import type { Song } from '@/types'
import { cn } from '@/lib/utils'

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
  editMode?: boolean
  onEditSection?: () => void
}

const FILTERS = [
  { id: 'all', label: 'All Tracks' },
  { id: 'taeoh', label: 'TAeOH' },
  { id: 'cover', label: 'Covers' },
  { id: 'collab', label: 'Collaborations' },
]

export function SongsSection({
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
  editMode,
  onEditSection,
}: SongsSectionProps) {
  const [query, setQuery] = useState('')
  const prefersReduced = useReducedMotion()

  const filtered = useMemo(() => {
    if (mode === 'home') return songs
    const q = query.trim().toLowerCase()
    return songs.filter(song => {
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
  }, [songs, activeFilter, query, mode])

  const openYoutube = (youtubeId: string) => {
    window.open(`https://www.youtube.com/watch?v=${youtubeId}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <section
      id="songs"
      className={cn(
        'relative bg-[#a288c7] text-white',
        mode === 'page' ? 'min-h-[calc(100svh-56px)] py-14 sm:py-20' : 'py-20 sm:py-24'
      )}
    >
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        {/* Editorial Header Row */}
        <div className="mb-10 flex flex-col gap-6 border-b border-white/25 pb-8 lg:flex-row lg:items-end lg:justify-between">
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
            <h2 className="font-impact text-[clamp(44px,7vw,92px)] leading-[0.9] tracking-[0.01em] uppercase [text-shadow:0.06em_0.06em_0_#1d1d1f,0_10px_22px_rgba(29,29,31,0.28)]">
              {mode === 'home' ? siteCopy.homeSongsTitle : siteCopy.pageSongsTitle}
            </h2>
          </div>

          {mode === 'home' ? (
            <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-end">
              {isAdminLoggedIn && onManageSongs && (
                <button
                  type="button"
                  onClick={onManageSongs}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-5 text-xs font-bold tracking-[0.1em] text-[#6f5894] uppercase shadow-md transition hover:-translate-y-0.5 hover:bg-[#f2eef8]"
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
              {isAdminLoggedIn && onManageSongs && (
                <div className="flex justify-start lg:justify-end">
                  <button
                    type="button"
                    onClick={onManageSongs}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[11.5px] font-bold tracking-[0.08em] text-[#6f5894] uppercase shadow-sm transition hover:-translate-y-0.5 hover:bg-[#f2eef8]"
                  >
                    <PencilIcon className="h-3.5 w-3.5" />
                    <span>Edit / Reorder Songs</span>
                  </button>
                </div>
              )}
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
                    <m.button
                      key={chip.id}
                      type="button"
                      onClick={() => onFilterChange(chip.id)}
                      whileHover={prefersReduced ? undefined : { y: -2.5, scale: 1.035 }}
                      whileTap={prefersReduced ? undefined : { y: 0, scale: 0.96 }}
                      transition={{ type: 'spring', stiffness: 440, damping: 26, mass: 0.65 }}
                      className={cn(
                        'group relative min-h-[36px] cursor-pointer overflow-hidden rounded-full px-4 py-1.5 text-[11.5px] font-bold tracking-[0.08em] uppercase transition-[background-color,color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                        active
                          ? 'bg-[#1d1d1f] text-white shadow-[3px_3px_0px_rgba(255,255,255,0.88),0_10px_22px_-8px_rgba(29,29,31,0.4)]'
                          : 'bg-white/95 text-[#1d1d1f] shadow-[0_2px_8px_-2px_rgba(29,29,31,0.14)] hover:bg-white hover:text-[#6f5894] hover:shadow-[0_10px_24px_-6px_rgba(29,29,31,0.28),0_0_0_2px_rgba(242,238,248,0.8)]'
                      )}
                    >
                      {/* Subtle Apple-style specular glass sheen on hover */}
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/45 to-transparent transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-full"
                      />
                      <span className="relative z-10">{chip.label}</span>
                    </m.button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Live Track Counter aligned flush above the top-right card */}
        {mode === 'page' && (
          <div className="mb-4 flex justify-end">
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
          <div className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((song, idx) => {
              const num = String(idx + 1).padStart(2, '0')

              return (
                <article key={song.id} className="group flex flex-col">
                  {/* Unified TRACK card with Persona 5 Royal-inspired crisp ink border + kinetic offset shadow */}
                  <button
                    type="button"
                    onClick={() => openYoutube(song.youtubeId)}
                    className="relative block aspect-[16/10] w-full overflow-hidden rounded-2xl border-2 border-[#1d1d1f] bg-white text-left text-[#1d1d1f] shadow-[6px_6px_0px_#1d1d1f] transition duration-300 group-hover:-translate-y-1.5 group-hover:shadow-[10px_10px_0px_#1d1d1f]"
                  >
                    <div className="absolute inset-0 flex flex-col">
                      {/* Crisp white Apple-styled top bar with angled P5R-style track badge */}
                      <div className="flex h-[50px] shrink-0 items-center justify-between gap-3 border-b border-[#1d1d1f]/10 bg-white px-4">
                        <span className="inline-flex -skew-x-6 items-center rounded-md bg-[#1d1d1f] px-2.5 py-1 text-[13px] leading-none font-extrabold tracking-[0.06em] text-white tabular-nums uppercase">
                          TRACK {num}
                        </span>
                        <span className="truncate text-[12px] font-medium tracking-[-0.01em] text-[#6e6e73] tabular-nums">
                          {song.duration} · {song.artist}
                        </span>
                      </div>

                      {/* Full-bleed artwork */}
                      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#1d1d1f]">
                        <img
                          src={song.coverUrl}
                          alt={song.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#1d1d1f]/80 via-transparent to-transparent opacity-70 transition group-hover:opacity-90" />
                        <div className="absolute right-3.5 bottom-3 left-3.5 flex items-end justify-between gap-2 text-white">
                          <p className="line-clamp-1 text-[13.5px] font-semibold tracking-[-0.01em] drop-shadow">
                            {song.title}
                          </p>
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/25 bg-[#a288c7] text-white shadow-md transition group-hover:scale-110">
                            <PlayIcon className="h-3.5 w-3.5 fill-current" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
