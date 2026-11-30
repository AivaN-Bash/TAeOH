export type SiteCopySection = 'hero' | 'letter' | 'schedule' | 'songs' | 'merch'

export interface SiteCopy {
  // Hero Section
  heroFirstName: string
  heroLastName: string
  heroRoles: string
  heroHeadlineLine1: string
  heroHeadlineLine2: string
  heroDescription: string

  // Note from TAeOH (Letter)
  letterEyebrow: string
  letterGreeting: string
  letterStamp: string
  letterMessage1: string
  letterMessage2: string
  letterMessage3: string

  // Live Schedule
  scheduleTitle: string
  scheduleSubtitle: string
  scheduleImageUrl: string

  // Songs Section
  homeSongsTitle: string
  pageSongsTitle: string

  // Merch Section
  homeMerchTitle: string
  pageMerchTitle: string
  merchPageSubtitle: string
  dropAlertTitle: string
  dropAlertSubtitle: string
  dropAlertButton: string
}

export const DEFAULT_SITE_COPY: SiteCopy = {
  heroFirstName: 'TAeOH',
  heroLastName: 'VTUBER',
  heroRoles: 'VTUBER / VOCALIST / STORYTELLER',
  heroHeadlineLine1: 'Songs sung under',
  heroHeadlineLine2: 'lavender skies.',
  heroDescription:
    'คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? Explore covers, Thai adaptations, collaborations & limited drops.',

  letterEyebrow: 'Note from TAeOH',
  letterGreeting: 'Dear Starlight,',
  letterStamp: 'LIVE\nTONIGHT',
  letterMessage1:
    'คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? Thank you for listening to every cover and late-night stream.',
  letterMessage2:
    'Every song in this archive carries a memory we sang together — search your favorite track in the Songs page.',
  letterMessage3:
    'Limited Badge Collection & Collector Cards are ready for pre-order via our official Google Form.',

  scheduleTitle: 'LIVE SCHEDULE',
  scheduleSubtitle: 'Updated weekly · Follow @taeotsunaide on X for sudden streams & updates.',
  scheduleImageUrl: '/images/live-schedule.jpg',

  homeSongsTitle: 'FEATURED SONGS',
  pageSongsTitle: 'SONGS & COVERS',

  homeMerchTitle: 'FEATURED MERCH',
  pageMerchTitle: 'MERCHANDISE',
  merchPageSubtitle:
    'Official TAeOH collectibles crafted for Starlight Dreamers. Click Buy · Google Form on any item to reserve your drop directly.',
  dropAlertTitle: 'Want early access to the next TAeOH drop?',
  dropAlertSubtitle: 'Pre-register via Google Form to reserve limited acrylic stands & vinyls.',
  dropAlertButton: 'Open Order Form',
}

export function mergeSiteCopy(overrides?: Record<string, string> | null): SiteCopy {
  if (!overrides) return { ...DEFAULT_SITE_COPY }
  const merged = { ...DEFAULT_SITE_COPY }
  for (const key of Object.keys(DEFAULT_SITE_COPY) as (keyof SiteCopy)[]) {
    const val = overrides[key]
    if (typeof val === 'string' && val.trim().length > 0) {
      merged[key] = val
    }
  }
  return merged
}
