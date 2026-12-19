import type { MerchCategory, MerchItem, MerchStatus } from '@/types'

export type SiteCopySection = 'hero' | 'intro' | 'letter' | 'schedule' | 'songs' | 'merch'

export type StreamCategory = 'Game' | 'Singing' | 'Collab' | 'Chatting' | 'Special'

export interface ScheduleEvent {
  id: string
  date: string // YYYY-MM-DD
  time: string // e.g. "21:00"
  title: string
  category: StreamCategory
  platform: 'YouTube' | 'Twitch'
}

/** Returns today's YYYY-MM-DD key in Asia/Bangkok (UTC+7), matching TAeOH's official schedule timezone. */
export function getBangkokTodayKey(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
    const y = parts.find(p => p.type === 'year')?.value
    const m = parts.find(p => p.type === 'month')?.value
    const d = parts.find(p => p.type === 'day')?.value
    if (y && m && d) return `${y}-${m}-${d}`
  } catch {
    // Fallback to local clock if Intl timeZone is unavailable
  }
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function formatOffsetDate(daysFromToday: number): string {
  const d = new Date()
  d.setDate(d.getDate() + daysFromToday)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export const DEFAULT_SCHEDULE_EVENTS: ScheduleEvent[] = [
  {
    id: 'evt-1',
    date: formatOffsetDate(1),
    time: '21:00',
    title: 'Labyr — นักเวทเสียงหลง w/บ้านสระโอ',
    category: 'Collab',
    platform: 'YouTube',
  },
  {
    id: 'evt-2',
    date: formatOffsetDate(2),
    time: '20:00',
    title: 'Persona 3 Reload — ไต่หอคอยค้นหาความจริง... part 6',
    category: 'Game',
    platform: 'YouTube',
  },
]

export function parseScheduleEvents(json?: string): ScheduleEvent[] {
  if (!json) return DEFAULT_SCHEDULE_EVENTS
  try {
    const parsed = JSON.parse(json)
    if (!Array.isArray(parsed)) return DEFAULT_SCHEDULE_EVENTS
    return parsed
      .filter(
        (item): item is ScheduleEvent =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.date === 'string' &&
          typeof item.title === 'string'
      )
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
  } catch {
    return DEFAULT_SCHEDULE_EVENTS
  }
}

export interface UpcomingEvent {
  id: string
  title: string
  eventDate: string // ISO local datetime "YYYY-MM-DDTHH:mm"
  subtitle: string  // e.g. "YouTube Live · Free"
  imageUrl: string
  ctaLabel: string  // e.g. "Set Reminder"
  ctaUrl: string    // e.g. "https://www.youtube.com/c/TAeOH"
}

function formatOffsetDateTime(daysFromToday: number, time = '20:00'): string {
  return `${formatOffsetDate(daysFromToday)}T${time}`
}

export const DEFAULT_UPCOMING_EVENTS: UpcomingEvent[] = [
  {
    id: 'up-1',
    title: 'Starlight Acoustic Night',
    eventDate: formatOffsetDateTime(4, '20:00'),
    subtitle: 'YouTube Live · Special Cover Set',
    imageUrl: '/images/Song_2.jpg',
    ctaLabel: 'Set Reminder',
    ctaUrl: 'https://www.youtube.com/c/TAeOH',
  },
  {
    id: 'up-2',
    title: 'TAeOH × Friends Collab',
    eventDate: formatOffsetDateTime(9, '21:00'),
    subtitle: 'Special Guest Stream',
    imageUrl: '/images/Song_5.jpg',
    ctaLabel: 'Watch Channel',
    ctaUrl: 'https://www.youtube.com/c/TAeOH',
  },
  {
    id: 'up-3',
    title: 'Next Merch Drop Reveal',
    eventDate: formatOffsetDateTime(15, '19:00'),
    subtitle: 'Limited Edition Preview',
    imageUrl: '/images/Merch_2.jpg',
    ctaLabel: 'Follow Updates',
    ctaUrl: 'https://x.com/taeotsunaide',
  },
  {
    id: 'up-4',
    title: 'Late-Night Chatting & Q&A',
    eventDate: formatOffsetDateTime(21, '22:00'),
    subtitle: 'Chill Talk · Starlight Lounge',
    imageUrl: '/images/Song_6.jpg',
    ctaLabel: 'Join Stream',
    ctaUrl: 'https://www.youtube.com/c/TAeOH',
  },
]

export function parseUpcomingEvents(json?: string): UpcomingEvent[] {
  if (!json) return DEFAULT_UPCOMING_EVENTS
  try {
    const parsed = JSON.parse(json)
    if (!Array.isArray(parsed)) return DEFAULT_UPCOMING_EVENTS
    return parsed.filter(
      (item): item is UpcomingEvent =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.eventDate === 'string'
    )
  } catch {
    return DEFAULT_UPCOMING_EVENTS
  }
}

export const OUT_OF_DATE_MERCH_CATEGORY = 'Out of Date'

export const DEFAULT_MERCH_CATEGORIES: string[] = [
  'Collectibles',
  'Badges',
  'Cards & Prints',
  'Acrylic',
  'Apparel',
  'Stickers',
  'Keychains',
  'Digital',
  'Bundles',
]

export function parseMerchCategories(json?: string): string[] {
  if (!json) return [...DEFAULT_MERCH_CATEGORIES]
  try {
    const parsed = JSON.parse(json)
    if (!Array.isArray(parsed)) return [...DEFAULT_MERCH_CATEGORIES]
    const seen = new Set<string>()
    const clean: string[] = []
    for (const raw of parsed) {
      if (typeof raw !== 'string') continue
      const trimmed = raw.trim()
      if (!trimmed || trimmed.length > 60) continue
      if (trimmed.toLowerCase() === OUT_OF_DATE_MERCH_CATEGORY.toLowerCase()) continue
      const key = trimmed.toLowerCase()
      if (!seen.has(key)) {
        seen.add(key)
        clean.push(trimmed)
      }
    }
    return clean.length > 0 ? clean : [...DEFAULT_MERCH_CATEGORIES]
  } catch {
    return [...DEFAULT_MERCH_CATEGORIES]
  }
}

const VALID_MERCH_STATUS_SET = new Set<MerchStatus>([
  'AVAILABLE',
  'PRE_ORDER',
  'LIMITED',
  'COMING_SOON',
  'SOLD_OUT',
])

const DISPLAY_MERCH_STATUS_ORDER: readonly MerchStatus[] = [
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
    if (VALID_MERCH_STATUS_SET.has(s) && !unique.includes(s)) {
      unique.push(s)
    }
    if (unique.length >= 3) break
  }
  const fallback = unique.length > 0 ? unique : (['PRE_ORDER'] as MerchStatus[])
  return [...fallback].sort(
    (a, b) => DISPLAY_MERCH_STATUS_ORDER.indexOf(a) - DISPLAY_MERCH_STATUS_ORDER.indexOf(b)
  )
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

export interface SiteCopy {
  // Hero Section
  heroFirstName: string
  heroLastName: string
  heroRoles: string
  heroHeadlineLine1: string
  heroHeadlineLine2: string
  heroDescription: string
  heroImageUrl: string
  heroImageScale: string
  heroImageOffsetX: string
  heroImageOffsetY: string
  heroImageLayer: string
  heroWord1Scale: string
  heroWord1OffsetX: string
  heroWord1OffsetY: string
  heroWord2Scale: string
  heroWord2OffsetX: string
  heroWord2OffsetY: string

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
  scheduleEventsJson: string

  // Upcoming Events (Hanging Lanyard Cards)
  upcomingTitle: string
  upcomingSubtitle: string
  upcomingEventsJson: string
  nearestUpcomingEventId: string

  // Songs Section
  homeSongsTitle: string
  pageSongsTitle: string

  // Merch Section
  homeMerchTitle: string
  pageMerchTitle: string
  merchPageSubtitle: string
  merchCategoriesJson: string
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
  heroImageUrl: '/images/vtuber-model-hd.png',
  heroImageScale: '1',
  heroImageOffsetX: '0',
  heroImageOffsetY: '0',
  heroImageLayer: 'front',
  heroWord1Scale: '1',
  heroWord1OffsetX: '0',
  heroWord1OffsetY: '0',
  heroWord2Scale: '1',
  heroWord2OffsetX: '0',
  heroWord2OffsetY: '0',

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
  scheduleSubtitle: 'Tap any highlighted date to see what TAeOH is streaming. Follow @taeotsunaide on X for sudden streams.',
  scheduleImageUrl: '/images/live-schedule.jpg',
  scheduleEventsJson: JSON.stringify(DEFAULT_SCHEDULE_EVENTS),

  upcomingTitle: 'UPCOMING EVENTS',
  upcomingSubtitle: 'Pull or sway a hanging event pass — live countdowns to special streams & drops.',
  upcomingEventsJson: JSON.stringify(DEFAULT_UPCOMING_EVENTS),
  nearestUpcomingEventId: '',

  homeSongsTitle: 'FEATURED SONGS',
  pageSongsTitle: 'SONGS & COVERS',

  homeMerchTitle: 'FEATURED MERCH',
  pageMerchTitle: 'MERCHANDISE',
  merchPageSubtitle:
    'Official TAeOH collectibles crafted for Starlight Dreamers. Click Buy · Google Form on any item to reserve your drop directly.',
  merchCategoriesJson: JSON.stringify(DEFAULT_MERCH_CATEGORIES),
  dropAlertTitle: 'Want early access to the next TAeOH drop?',
  dropAlertSubtitle: 'Pre-register via Google Form to reserve limited acrylic stands & vinyls.',
  dropAlertButton: 'Open Order Form',
}

export function mergeSiteCopy(overrides?: Record<string, string> | null): SiteCopy {
  if (!overrides) return { ...DEFAULT_SITE_COPY }
  const merged = { ...DEFAULT_SITE_COPY }
  for (const key of Object.keys(DEFAULT_SITE_COPY) as (keyof SiteCopy)[]) {
    const val = overrides[key]
    if (key === 'nearestUpcomingEventId' && typeof val === 'string') {
      merged[key] = val.trim()
      continue
    }
    if (typeof val === 'string' && val.trim().length > 0) {
      merged[key] = val
    }
  }
  if (
    merged.heroImageUrl === '/images/vtuber-model-v2.png' ||
    merged.heroImageUrl === '/images/vtuber-about.png'
  ) {
    merged.heroImageUrl = '/images/vtuber-model-hd.png'
  }
  return merged
}
