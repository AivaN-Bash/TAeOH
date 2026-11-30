import { useCallback, useEffect, useMemo, useState } from 'react'
import { domAnimation, LazyMotion } from 'motion/react'
import { TaeohHero, type TaeohShowcaseDisc } from '@/components/TaeohHero'
import { PageNavbar, type PageRoute } from '@/components/PageNavbar'
import { SongsSection } from '@/components/SongsSection'
import { MerchSection } from '@/components/MerchSection'
import { BrandStrip } from '@/components/BrandStrip'
import { AdminModal } from '@/components/AdminModal'
import { BackToTop } from '@/components/BackToTop'
import { StatusScreen } from '@/components/ErrorBoundary'
import { SEED_MERCH, SEED_SONGS } from '@/data/seed'
import { fetchMerch, fetchSongs, getStoredToken } from '@/lib/api'
import type { MerchItem, Song } from '@/types'

function routeFromPath(pathname: string): PageRoute {
  if (pathname === '/' || pathname === '') return 'home'
  if (pathname === '/songs' || pathname.startsWith('/songs/')) return 'songs'
  if (pathname === '/merch' || pathname.startsWith('/merch/')) return 'merch'
  return 'not-found'
}

function sortByDisplayOrder<T extends { id: number; displayOrder?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const orderA = a.displayOrder && a.displayOrder > 0 ? a.displayOrder : a.id
    const orderB = b.displayOrder && b.displayOrder > 0 ? b.displayOrder : b.id
    return orderA - orderB || a.id - b.id
  })
}

function swapFeaturedOrder<T extends { id: number; featured?: boolean; displayOrder?: number }>(
  items: T[],
  targetId: number,
  nextPos: number,
  defaultFeatured: boolean
): T[] {
  const sorted = sortByDisplayOrder(items)
  const featured = sorted.filter(item => item.featured ?? defaultFeatured)
  const hidden = sorted.filter(item => !(item.featured ?? defaultFeatured))
  const oldIdx = featured.findIndex(item => item.id === targetId)
  if (oldIdx < 0 || featured.length <= 1) return sorted

  const newIdx = Math.max(0, Math.min(featured.length - 1, nextPos - 1))
  const reordered = [...featured]
  if (newIdx !== oldIdx) {
    const temp = reordered[oldIdx]
    reordered[oldIdx] = reordered[newIdx]
    reordered[newIdx] = temp
  }

  return [
    ...reordered.map((item, idx) => ({ ...item, displayOrder: idx + 1 })),
    ...hidden.map(item => ({ ...item, displayOrder: 9999 })),
  ]
}

export function App() {
  const [page, setPage] = useState<PageRoute>(() => routeFromPath(window.location.pathname))
  const [songs, setSongs] = useState<Song[]>(SEED_SONGS)
  const [merch, setMerch] = useState<MerchItem[]>(SEED_MERCH)
  const [dataSource, setDataSource] = useState<'api' | 'local'>('local')
  const [songFilter, setSongFilter] = useState('all')
  const [adminOpen, setAdminOpen] = useState(false)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(() => Boolean(getStoredToken()))

  const navigate = useCallback((next: PageRoute) => {
    const targetPath = next === 'home' ? '/' : next === 'not-found' ? '/404' : `/${next}`
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
    setPage(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  useEffect(() => {
    const onPop = () => setPage(routeFromPath(window.location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const loadCatalog = useCallback(async () => {
    const [songRes, merchRes] = await Promise.all([fetchSongs(), fetchMerch()])
    setSongs(sortByDisplayOrder(songRes.songs))
    setMerch(sortByDisplayOrder(merchRes.merch))
    setDataSource(songRes.source === 'api' || merchRes.source === 'api' ? 'api' : 'local')
  }, [])

  useEffect(() => {
    void loadCatalog()
  }, [loadCatalog])

  const homeSongs = useMemo(() => songs.filter(s => Boolean(s.featured)), [songs])
  const homeMerch = useMemo(() => merch.filter(m => m.featured ?? true), [merch])

  const showcaseDiscs = useMemo<TaeohShowcaseDisc[]>(() => {
    const pool = homeSongs.length > 0 ? homeSongs : songs
    const featured = pool.slice(0, 4)
    const arts: TaeohShowcaseDisc['art'][] = ['starlight', 'violet', 'midnight', 'sakura']
    const palettes = [
      { cover: '#1d1d1f', type: '#ffffff', spine: '#a288c7' },
      { cover: '#2a183b', type: '#f5f5f7', spine: '#c4b1e1' },
      { cover: '#1d1d1f', type: '#ffffff', spine: '#9da8e8' },
      { cover: '#311a47', type: '#f5f5f7', spine: '#a288c7' },
    ]
    return featured.map((song, idx) => ({
      label: idx === 0 ? 'Latest Release' : `Featured 0${idx + 1}`,
      title: song.title,
      coverLines: song.title
        .replace(/〖歌ってみた〗/g, '')
        .trim()
        .split(' ')
        .slice(0, 3),
      topics: [song.artist, song.duration],
      art: arts[idx % arts.length],
      imageUrl: song.coverUrl,
      colors: palettes[idx % palettes.length],
      chapter: `Track 0${idx + 1}`,
      chapterTitle: song.artist,
      text: `${song.title} — ${song.duration}. Click the purple arrow below to listen on YouTube.`,
      youtubeId: song.youtubeId,
    }))
  }, [homeSongs, songs])

  return (
    <LazyMotion features={domAnimation}>
      <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f]">
        {/* One unified, crystal-clear Apple navbar on EVERY page (Home, Songs, Merch) */}
        <PageNavbar
          currentPage={page}
          onNavigate={navigate}
          onOpenAdmin={() => setAdminOpen(true)}
          isAdminLoggedIn={isAdminLoggedIn}
        />

        {page === 'home' && (
          <>
            <TaeohHero
              brand={{ name: 'TAeOH', href: '/' }}
              navStatus={{ label: 'ON AIR', detail: 'STARLIGHT ARCHIVE' }}
              navCta={{ label: 'YouTube', href: 'https://www.youtube.com/c/TAeOH' }}
              name={{ first: 'TAeOH', last: 'VTUBER' }}
              intro={{
                roles: ['VTUBER', 'VOCALIST', 'STORYTELLER'],
                headline: ['Songs sung under', 'lavender skies.'],
                description:
                  'คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? Explore covers, Thai adaptations, collaborations & limited drops.',
              }}
              portrait={{
                src: '/images/vtuber-about.png',
                alt: 'TAeOH VTuber cut-out portrait',
                width: 720,
                height: 820,
              }}
              discs={showcaseDiscs}
              discCard={{
                href: '/songs',
                open: 'Inspect release',
                close: 'Close release',
                folio: 'TAeOH',
              }}
              letter={{
                eyebrow: 'Note from TAeOH',
                greeting: 'Dear Starlight,',
                stamp: 'LIVE\nTONIGHT',
                postmark: 'TAEOH',
                seal: 'T',
                sealing: 'Sealing for next stream',
                counter: 'Note',
                messages: [
                  'คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? Thank you for listening to every cover and late-night stream.',
                  'Every song in this archive carries a memory we sang together — search your favorite track in the Songs page.',
                  'Limited Badge Collection & Collector Cards are ready for pre-order via our official Google Form.',
                ],
              }}
              socialLinks={[
                { label: 'YouTube', href: 'https://www.youtube.com/c/TAeOH' },
                { label: 'Songs', href: '/songs' },
                { label: 'Merch', href: '/merch' },
              ]}
              onSelectSongFilter={setSongFilter}
              onNavigate={navigate}
              onOpenAdmin={() => setAdminOpen(true)}
              isAdminLoggedIn={isAdminLoggedIn}
            />

            <main>
              <SongsSection
                songs={homeSongs}
                totalCount={songs.length}
                activeFilter={songFilter}
                onFilterChange={setSongFilter}
                dataSource={dataSource}
                mode="home"
                onViewAll={() => navigate('songs')}
              />
              <MerchSection
                items={homeMerch}
                totalCount={merch.length}
                mode="home"
                onViewAll={() => navigate('merch')}
              />
              <BrandStrip onNavigate={navigate} />
            </main>
          </>
        )}

        {page === 'songs' && (
          <main>
            <SongsSection
              songs={songs}
              activeFilter={songFilter}
              onFilterChange={setSongFilter}
              dataSource={dataSource}
              mode="page"
            />
            <BrandStrip onNavigate={navigate} />
          </main>
        )}

        {page === 'merch' && (
          <main>
            <MerchSection items={merch} mode="page" />
            <BrandStrip onNavigate={navigate} />
          </main>
        )}

        {page === 'not-found' && (
          <main>
            <StatusScreen
              badge="404 · WORK IN PROGRESS"
              title="PAGE UNDER CONSTRUCTION"
              description="The page you're looking for is either still being crafted or moved. Jump back to Home, Songs, or Merchandise anytime."
              onGoHome={() => navigate('home')}
            />
            <BrandStrip onNavigate={navigate} />
          </main>
        )}

        <BackToTop />

        <AdminModal
          open={adminOpen}
          onClose={() => setAdminOpen(false)}
          songs={songs}
          merch={merch}
          isLoggedIn={isAdminLoggedIn}
          onAuthChange={setIsAdminLoggedIn}
          onCatalogUpdated={loadCatalog}
          onLocalSongAdd={song => setSongs(prev => sortByDisplayOrder([...prev, song]))}
          onLocalSongUpdate={song =>
            setSongs(prev => sortByDisplayOrder(prev.map(s => (s.id === song.id ? song : s))))
          }
          onLocalSongDelete={id => setSongs(prev => prev.filter(s => s.id !== id))}
          onLocalSongToggleHome={(id, featured) =>
            setSongs(prev => prev.map(s => (s.id === id ? { ...s, featured } : s)))
          }
          onLocalSongOrderChange={(id, displayOrder) =>
            setSongs(prev => swapFeaturedOrder(prev, id, displayOrder, false))
          }
          onLocalMerchAdd={item => setMerch(prev => sortByDisplayOrder([...prev, item]))}
          onLocalMerchUpdate={item =>
            setMerch(prev => sortByDisplayOrder(prev.map(m => (m.id === item.id ? item : m))))
          }
          onLocalMerchDelete={id => setMerch(prev => prev.filter(m => m.id !== id))}
          onLocalMerchToggleHome={(id, featured) =>
            setMerch(prev => prev.map(m => (m.id === id ? { ...m, featured } : m)))
          }
          onLocalMerchOrderChange={(id, displayOrder) =>
            setMerch(prev => swapFeaturedOrder(prev, id, displayOrder, true))
          }
          dataSource={dataSource}
        />
      </div>
    </LazyMotion>
  )
}

export default App
