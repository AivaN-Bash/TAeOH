import type { MerchItem, Song } from '@/types'

export const DEFAULT_GOOGLE_FORM_URL =
  import.meta.env.VITE_MERCH_GOOGLE_FORM_URL ||
  'https://docs.google.com/forms/d/e/1FAIpQLSeTAeOHMerchOrderFormExample/viewform'

export const SEED_SONGS: Song[] = [
  {
    id: 1,
    title: '〖歌ってみた〗千本桜 (Senbonzakura)',
    artist: 'Hermes',
    duration: '4:02',
    youtubeId: 'A85lgJWrrs0',
    coverUrl: '/images/Song_1.jpg',
    categories: ['cover'],
    releaseYear: 2024,
    featured: true,
  },
  {
    id: 2,
    title: '〖歌ってみた〗Ruby Love',
    artist: 'Marsces',
    duration: '3:08',
    youtubeId: 'LPuv0kuqunQ',
    coverUrl: '/images/Song_2.jpg',
    categories: ['cover'],
    releaseYear: 2024,
    featured: true,
  },
  {
    id: 3,
    title: '〖歌ってみた〗Apple (Thai Ver.)',
    artist: 'TAeOH',
    duration: '3:31',
    youtubeId: 'UqPC4L_EG2M',
    coverUrl: '/images/Song_3.jpg',
    categories: ['cover', 'taeoh'],
    releaseYear: 2024,
    featured: true,
  },
  {
    id: 4,
    title: '〖歌ってみた〗会いたくて会いたくて',
    artist: 'TAeOH',
    duration: '4:42',
    youtubeId: 'nQz0jPPVwTU',
    coverUrl: '/images/Song_4.jpg',
    categories: ['cover', 'taeoh'],
    releaseYear: 2023,
  },
  {
    id: 5,
    title: '〖歌ってみた〗Love Forever',
    artist: 'TAeOH ft. Ushivaca',
    duration: '5:51',
    youtubeId: 'YGCjMSt872w',
    coverUrl: '/images/Song_5.jpg',
    categories: ['cover', 'collab', 'taeoh'],
    releaseYear: 2023,
    featured: true,
  },
  {
    id: 6,
    title: '〖歌ってみた〗夜に溺れる (Yoru ni Oboreru)',
    artist: 'TAeOH',
    duration: '3:52',
    youtubeId: '1AtgpVk6YV4',
    coverUrl: '/images/Song_6.jpg',
    categories: ['cover', 'taeoh'],
    releaseYear: 2024,
  },
]

export const SEED_MERCH: MerchItem[] = [
  {
    id: 1,
    name: 'TAeOH Badge Collection',
    editionLabel: 'DROP 01 / ENAMEL SERIES',
    description:
      'Limited edition metallic enamel badges featuring exclusive TAeOH starlight portraits and monochrome signature backing cards.',
    price: '฿290 THB',
    status: 'PRE_ORDER',
    imageUrl: '/images/Merch_1.jpg',
    googleFormUrl: `${DEFAULT_GOOGLE_FORM_URL}?usp=pp_url&entry.1000001=TAeOH+Badge+Collection`,
    featured: true,
  },
  {
    id: 2,
    name: 'TAeOH Collector Card Set',
    editionLabel: 'DROP 02 / HOLOGRAPHIC EDITION',
    description:
      'Collectible trading cards with lilac foil stamping, custom studio artwork, and numbered rare holographic inserts.',
    price: '฿350 THB',
    status: 'LIMITED',
    imageUrl: '/images/Merch_2.jpg',
    googleFormUrl: `${DEFAULT_GOOGLE_FORM_URL}?usp=pp_url&entry.1000001=TAeOH+Collector+Card+Set`,
    featured: true,
  },
]

export const JOURNEY_TIMELINE = [
  {
    year: '2021',
    code: 'CH. 01',
    title: 'The Beginning',
    body: 'Started with a single dream: creating a digital persona that bridges Thai and Japanese music culture through late-night live streams.',
  },
  {
    year: '2022',
    code: 'CH. 02',
    title: 'First Original Song',
    body: 'Released "Starlight Dreams", crossing 100K views in its opening week and shaping TAeOH’s signature lavender-pop and acoustic sound.',
  },
  {
    year: '2023',
    code: 'CH. 03',
    title: 'Community Growth',
    body: 'Welcomed over 50,000 Starlight Dreamers across platforms, launched the debut merchandise drop, and recorded duets with fellow VTubers.',
  },
  {
    year: '2024',
    code: 'CH. 04',
    title: 'International Stage',
    body: 'Performed virtual concerts across Japan, Thailand, and South Korea alongside the "Digital Heart" EP and next-gen Live2D tracking.',
  },
]

export const STATS = [
  { value: '100K+', label: 'Subscribers' },
  { value: '50+', label: 'Songs Released' },
  { value: '500+', label: 'Live Streams' },
  { value: '15M+', label: 'Total Views' },
]
