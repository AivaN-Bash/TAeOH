import { useCallback, useEffect, useMemo, useState } from 'react'
import { domAnimation, LazyMotion } from 'motion/react'
import { TaeohHero, type TaeohShowcaseDisc } from '@/components/TaeohHero'
import { SongsSection } from '@/components/SongsSection'
import { MerchSection } from '@/components/MerchSection'
import { DeepDiveTimeline } from '@/components/DeepDiveTimeline'
import { BrandStrip } from '@/components/BrandStrip'
import { AdminModal } from '@/components/AdminModal'
import { SEED_MERCH, SEED_SONGS } from '@/data/seed'
import { fetchMerch, fetchSongs, getStoredToken } from '@/lib/api'
import type { MerchItem, Song } from '@/types'

export function App() {
  const [songs, setSongs] = useState<Song[]>(SEED_SONGS)
  const [merch, setMerch] = useState<MerchItem[]>(SEED_MERCH)
  const [dataSource, setDataSource] = useState<'api' | 'local'>('local')
  const [songFilter, setSongFilter] = useState('all')
  const [adminOpen, setAdminOpen] = useState(false)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(() => Boolean(getStoredToken()))

  const loadCatalog = useCallback(async () => {
    const [songRes, merchRes] = await Promise.all([fetchSongs(), fetchMerch()])
    setSongs(songRes.songs)
    setMerch(merchRes.merch)
    setDataSource(songRes.source === 'api' || merchRes.source === 'api' ? 'api' : 'local')
  }, [])

  useEffect(() => {
    void loadCatalog()
  }, [loadCatalog])

  const showcaseDiscs = useMemo<TaeohShowcaseDisc[]>(() => {
    const featured = songs.slice(0, 4)
    const arts: TaeohShowcaseDisc['art'][] = ['starlight', 'violet', 'midnight', 'sakura']
    const palettes = [
      { cover: '#1d1d1f', type: '#ffffff', spine: '#af52de' },
      { cover: '#2a183b', type: '#f5f5f7', spine: '#bf5af2' },
      { cover: '#1d1d1f', type: '#ffffff', spine: '#5e5ce6' },
      { cover: '#311a47', type: '#f5f5f7', spine: '#af52de' },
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
  }, [songs])

  return (
    <LazyMotion features={domAnimation}>
    <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f]">
      <TaeohHero
        brand={{ name: 'TAeOH', href: '#top' }}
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
          href: '#songs',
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
            'Every song in this archive carries a memory we sang together — search your favorite track below.',
            'Limited Badge Collection & Collector Cards are ready for pre-order via our official Google Form.',
          ],
        }}
        socialLinks={[
          { label: 'YouTube', href: 'https://www.youtube.com/c/TAeOH' },
          { label: 'Songs', href: '#songs' },
          { label: 'Merch', href: '#merch' },
          { label: 'Timeline', href: '#timeline' },
        ]}
        onSelectSongFilter={setSongFilter}
        onOpenAdmin={() => setAdminOpen(true)}
        isAdminLoggedIn={isAdminLoggedIn}
      />

      <main>
        <SongsSection
          songs={songs}
          activeFilter={songFilter}
          onFilterChange={setSongFilter}
          dataSource={dataSource}
        />
        <MerchSection items={merch} />
        <DeepDiveTimeline />
        <BrandStrip />
      </main>

      <AdminModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        songs={songs}
        merch={merch}
        isLoggedIn={isAdminLoggedIn}
        onAuthChange={setIsAdminLoggedIn}
        onCatalogUpdated={loadCatalog}
        onLocalSongAdd={song => setSongs(prev => [song, ...prev])}
        onLocalSongDelete={id => setSongs(prev => prev.filter(s => s.id !== id))}
        onLocalMerchAdd={item => setMerch(prev => [item, ...prev])}
        onLocalMerchDelete={id => setMerch(prev => prev.filter(m => m.id !== id))}
        dataSource={dataSource}
      />
    </div>
    </LazyMotion>
  )
}

export default App
