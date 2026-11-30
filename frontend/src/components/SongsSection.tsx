import { useMemo, useState } from 'react'
import { ArrowRightIcon, ArrowUpRightIcon, PlayIcon, SearchIcon, XIcon } from 'lucide-react'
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
}: SongsSectionProps) {
  const [query, setQuery] = useState('')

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
        'relative bg-[#af52de] text-white',
        mode === 'page' ? 'min-h-[calc(100svh-56px)] py-14 sm:py-20' : 'py-20 sm:py-24'
      )}
    >
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        {/* Editorial Header Row */}
        <div className="mb-10 flex flex-col gap-6 border-b border-white/25 pb-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="font-mono-tech mb-3 text-[11px] tracking-[0.22em] text-white/80 uppercase">
              {mode === 'home' ? '01 / FEATURED ON HOME' : 'DISCOGRAPHY ARCHIVE'} ·{' '}
              {dataSource === 'api' ? 'LIVE SPRING API' : 'LOCAL CATALOG'}
            </p>
            <h2 className="font-impact text-[clamp(44px,7vw,92px)] leading-[0.9] tracking-[0.01em] uppercase">
              {mode === 'home' ? 'FEATURED SONGS' : 'SONGS & COVERS'}
            </h2>
          </div>

          {mode === 'home' ? (
            onViewAll && (
              <button
                type="button"
                onClick={onViewAll}
                className="inline-flex h-12 items-center gap-2.5 self-start rounded-full bg-[#1d1d1f] px-6 text-xs font-bold tracking-[0.14em] text-white uppercase shadow-lg transition hover:bg-white hover:text-[#1d1d1f] lg:self-end"
              >
                <span>View All {totalCount ?? songs.length} Songs</span>
                <ArrowRightIcon className="h-4 w-4" />
              </button>
            )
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
                    className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded-full p-1 text-[#6e6e73] hover:bg-[#ede6f5] hover:text-[#1d1d1f]"
                  >
                    <XIcon className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {FILTERS.map(chip => {
                  const active = activeFilter === chip.id
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => onFilterChange(chip.id)}
                      className={cn(
                        'min-h-[36px] rounded-full px-4 py-1.5 text-[11px] font-bold tracking-[0.14em] uppercase transition',
                        active
                          ? 'bg-[#1d1d1f] text-white shadow-md'
                          : 'border border-white/35 bg-white/10 text-white hover:bg-white/20'
                      )}
                    >
                      {chip.label}
                    </button>
                  )
                })}
                <span className="font-mono-tech ml-auto text-[11px] tracking-[0.14em] text-white/85 uppercase">
                  {filtered.length}/{songs.length} TRACKS
                </span>
              </div>
            </div>
          )}
        </div>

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
          <div className="grid grid-cols-1 gap-x-6 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((song, idx) => {
              const num = String(idx + 1).padStart(2, '0')
              const styleVariant = idx % 3

              return (
                <article key={song.id} className="group flex flex-col">
                  {/* Strict fixed aspect-[16/10] frame with absolute inset-0 inner wrapper so all 3 variants match 100% */}
                  <button
                    type="button"
                    onClick={() => openYoutube(song.youtubeId)}
                    className="relative block aspect-[16/10] w-full overflow-hidden bg-white text-left text-[#1d1d1f] shadow-[0_24px_50px_-24px_rgba(29,29,31,0.55)] transition duration-500 group-hover:-translate-y-1.5"
                  >
                    <div className="absolute inset-0 flex flex-col">
                      {styleVariant === 0 && (
                        <>
                          {/* Variant A: White top strip + artwork below */}
                          <div className="flex h-[46px] shrink-0 items-center justify-between gap-3 bg-white px-4">
                            <span className="font-display truncate text-[20px] leading-none font-extrabold tracking-tight text-[#1d1d1f] uppercase">
                              TRACK {num}
                            </span>
                            <span className="font-mono-tech shrink-0 text-[10px] tracking-[0.16em] text-[#6e6e73] uppercase">
                              {song.duration} · {song.artist}
                            </span>
                          </div>
                          <div className="relative min-h-0 flex-1 overflow-hidden bg-[#1d1d1f]">
                            <img
                              src={song.coverUrl}
                              alt={song.title}
                              className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#1d1d1f]/75 via-transparent to-transparent opacity-65 transition group-hover:opacity-85" />
                            <div className="absolute right-3 bottom-3 left-3 flex items-end justify-between gap-2 text-white">
                              <p className="line-clamp-1 text-xs font-semibold tracking-wide">
                                {song.title}
                              </p>
                              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#af52de] text-white transition group-hover:scale-110">
                                <PlayIcon className="h-3.5 w-3.5 fill-current" />
                              </span>
                            </div>
                          </div>
                        </>
                      )}

                      {styleVariant === 1 && (
                        <>
                          {/* Variant B: Artwork on top + Instrument Serif bottom strip */}
                          <div className="relative min-h-0 flex-1 overflow-hidden bg-[#1d1d1f]">
                            <img
                              src={song.coverUrl}
                              alt={song.title}
                              className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                            />
                            <span className="absolute top-3 right-3 grid h-8 w-8 place-items-center rounded-full bg-[#1d1d1f]/80 text-white backdrop-blur-md transition group-hover:bg-[#af52de]">
                              <PlayIcon className="h-3.5 w-3.5 fill-current" />
                            </span>
                          </div>
                          <div className="flex h-[46px] shrink-0 items-center justify-between gap-3 bg-white px-4">
                            <span className="font-serif-editorial text-[28px] leading-none tracking-tight text-[#1d1d1f] uppercase">
                              TRACK {num}
                            </span>
                            <div className="min-w-0 text-right">
                              <p className="truncate text-[11px] font-bold text-[#1d1d1f]">{song.title}</p>
                              <p className="font-mono-tech text-[10px] text-[#af52de] uppercase">
                                {song.artist} · {song.duration}
                              </p>
                            </div>
                          </div>
                        </>
                      )}

                      {styleVariant === 2 && (
                        <>
                          {/* Variant C: Full-bleed artwork with bold condensed Impact overlay */}
                          <div className="relative h-full w-full overflow-hidden bg-[#1d1d1f]">
                            <img
                              src={song.coverUrl}
                              alt={song.title}
                              className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#1d1d1f]/90 via-[#1d1d1f]/20 to-transparent" />
                            <div className="absolute top-3 right-3 left-3 flex items-center justify-between text-white">
                              <span className="font-mono-tech rounded-full bg-black/55 px-2.5 py-1 text-[10px] tracking-[0.14em] uppercase backdrop-blur-md">
                                {song.artist} · {song.duration}
                              </span>
                              <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#1d1d1f] transition group-hover:bg-[#af52de] group-hover:text-white">
                                <PlayIcon className="h-3.5 w-3.5 fill-current" />
                              </span>
                            </div>
                            <div className="absolute right-3 bottom-2.5 left-3 flex items-end justify-between gap-2">
                              <span className="font-impact text-[clamp(32px,3vw,44px)] leading-[0.88] text-white uppercase drop-shadow-md">
                                TRACK {num}
                              </span>
                              <p className="line-clamp-2 max-w-[55%] text-right text-[11px] font-semibold text-white/90">
                                {song.title}
                              </p>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </button>

                  {/* Caption Bar beneath card */}
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold tracking-[0.14em] uppercase">
                    <button
                      type="button"
                      onClick={() => openYoutube(song.youtubeId)}
                      className="inline-flex min-w-0 items-center gap-1.5 text-white/95 hover:text-[#1d1d1f]"
                    >
                      <span className="truncate">{song.title}</span>
                      <ArrowUpRightIcon className="h-3.5 w-3.5 shrink-0" />
                    </button>
                    <span className="font-mono-tech ml-3 shrink-0 text-white/85">
                      {idx + 1}/{filtered.length}
                    </span>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
