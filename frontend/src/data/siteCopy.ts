import type { GalleryItem, MerchCategory, MerchItem, MerchStatus } from '@/types'

export type SiteCopySection = 'hero' | 'intro' | 'letter' | 'schedule' | 'songs' | 'merch' | 'gallery'

export type HeroViewport = 'desktop' | 'tablet' | 'mobile'

export interface HeroStageLayout {
  imageScale: number
  imageOffsetX: number
  imageOffsetY: number
  imageLayer: 'front' | 'back'
  word1Scale: number
  word1OffsetX: number
  word1OffsetY: number
  word2Scale: number
  word2OffsetX: number
  word2OffsetY: number
}

export interface HeroResponsiveLayouts {
  desktop: HeroStageLayout
  tablet: HeroStageLayout
  mobile: HeroStageLayout
}

export const DEFAULT_HERO_STAGE_LAYOUT: HeroStageLayout = {
  imageScale: 1,
  imageOffsetX: 0,
  imageOffsetY: 0,
  imageLayer: 'front',
  word1Scale: 1,
  word1OffsetX: 0,
  word1OffsetY: 0,
  word2Scale: 1,
  word2OffsetX: 0,
  word2OffsetY: 0,
}

export function detectHeroViewport(width?: number): HeroViewport {
  const w = typeof width === 'number' ? width : typeof window !== 'undefined' ? window.innerWidth : 1280
  if (w >= 900) return 'desktop'
  if (w >= 640) return 'tablet'
  return 'mobile'
}

function clampNum(raw: unknown, fallback: number, min: number, max: number, decimals = 3): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseFloat(raw) : NaN
  if (!Number.isFinite(n)) return fallback
  const clamped = Math.min(max, Math.max(min, n))
  const factor = 10 ** decimals
  return Math.round(clamped * factor) / factor
}

function sanitizeStageLayout(
  raw: Partial<HeroStageLayout> | null | undefined,
  fallback: HeroStageLayout = DEFAULT_HERO_STAGE_LAYOUT
): HeroStageLayout {
  if (!raw || typeof raw !== 'object') return { ...fallback }
  return {
    imageScale: clampNum(raw.imageScale, fallback.imageScale, 0.35, 3, 3),
    imageOffsetX: clampNum(raw.imageOffsetX, fallback.imageOffsetX, -400, 400, 0),
    imageOffsetY: clampNum(raw.imageOffsetY, fallback.imageOffsetY, -400, 400, 0),
    imageLayer: raw.imageLayer === 'back' ? 'back' : raw.imageLayer === 'front' ? 'front' : fallback.imageLayer,
    word1Scale: clampNum(raw.word1Scale, fallback.word1Scale, 0.5, 1.8, 3),
    word1OffsetX: clampNum(raw.word1OffsetX, fallback.word1OffsetX, -400, 400, 0),
    word1OffsetY: clampNum(raw.word1OffsetY, fallback.word1OffsetY, -400, 400, 0),
    word2Scale: clampNum(raw.word2Scale, fallback.word2Scale, 0.5, 1.8, 3),
    word2OffsetX: clampNum(raw.word2OffsetX, fallback.word2OffsetX, -400, 400, 0),
    word2OffsetY: clampNum(raw.word2OffsetY, fallback.word2OffsetY, -400, 400, 0),
  }
}

export function isHeroLayoutCustomized(layout: HeroStageLayout): boolean {
  return (
    Math.abs(layout.imageScale - 1) > 0.005 ||
    layout.imageOffsetX !== 0 ||
    layout.imageOffsetY !== 0 ||
    layout.imageLayer !== 'front' ||
    Math.abs(layout.word1Scale - 1) > 0.005 ||
    layout.word1OffsetX !== 0 ||
    layout.word1OffsetY !== 0 ||
    Math.abs(layout.word2Scale - 1) > 0.005 ||
    layout.word2OffsetX !== 0 ||
    layout.word2OffsetY !== 0
  )
}

/**
 * Parses per-viewport (desktop / tablet / mobile) hero stage layouts from siteCopy.
 * Desktop falls back to legacy flat keys for 100% backwards compatibility;
 * tablet & mobile always start clean at defaults unless explicitly customized.
 */
export function parseHeroLayouts(copy: SiteCopy): HeroResponsiveLayouts {
  const legacyDesktop = sanitizeStageLayout({
    imageScale: parseFloat(copy.heroImageScale),
    imageOffsetX: parseFloat(copy.heroImageOffsetX),
    imageOffsetY: parseFloat(copy.heroImageOffsetY),
    imageLayer: copy.heroImageLayer === 'back' ? 'back' : 'front',
    word1Scale: parseFloat(copy.heroWord1Scale),
    word1OffsetX: parseFloat(copy.heroWord1OffsetX),
    word1OffsetY: parseFloat(copy.heroWord1OffsetY),
    word2Scale: parseFloat(copy.heroWord2Scale),
    word2OffsetX: parseFloat(copy.heroWord2OffsetX),
    word2OffsetY: parseFloat(copy.heroWord2OffsetY),
  })

  if (!copy.heroLayoutsJson?.trim()) {
    return {
      desktop: legacyDesktop,
      tablet: { ...DEFAULT_HERO_STAGE_LAYOUT },
      mobile: { ...DEFAULT_HERO_STAGE_LAYOUT },
    }
  }

  try {
    const parsed = JSON.parse(copy.heroLayoutsJson) as Partial<
      Record<HeroViewport, Partial<HeroStageLayout>>
    >
    return {
      desktop: sanitizeStageLayout(parsed?.desktop, legacyDesktop),
      tablet: sanitizeStageLayout(parsed?.tablet, DEFAULT_HERO_STAGE_LAYOUT),
      mobile: sanitizeStageLayout(parsed?.mobile, DEFAULT_HERO_STAGE_LAYOUT),
    }
  } catch {
    return {
      desktop: legacyDesktop,
      tablet: { ...DEFAULT_HERO_STAGE_LAYOUT },
      mobile: { ...DEFAULT_HERO_STAGE_LAYOUT },
    }
  }
}

/**
 * Produces a SiteCopy patch updating ONLY the target viewport's stage layout
 * (leaving the other two viewports untouched). Also keeps legacy flat keys synced with desktop.
 */
export function buildHeroLayoutPatch(
  currentCopy: SiteCopy,
  viewport: HeroViewport,
  nextLayout: HeroStageLayout
): Partial<SiteCopy> & Record<string, string> {
  const existing = parseHeroLayouts(currentCopy)
  const sanitized = sanitizeStageLayout(nextLayout)
  const updated: HeroResponsiveLayouts = {
    ...existing,
    [viewport]: sanitized,
  }
  const patch: Partial<SiteCopy> & Record<string, string> = {
    heroLayoutsJson: JSON.stringify(updated),
  }
  if (viewport === 'desktop') {
    patch.heroImageScale = String(sanitized.imageScale)
    patch.heroImageOffsetX = String(sanitized.imageOffsetX)
    patch.heroImageOffsetY = String(sanitized.imageOffsetY)
    patch.heroImageLayer = sanitized.imageLayer
    patch.heroWord1Scale = String(sanitized.word1Scale)
    patch.heroWord1OffsetX = String(sanitized.word1OffsetX)
    patch.heroWord1OffsetY = String(sanitized.word1OffsetY)
    patch.heroWord2Scale = String(sanitized.word2Scale)
    patch.heroWord2OffsetX = String(sanitized.word2OffsetX)
    patch.heroWord2OffsetY = String(sanitized.word2OffsetY)
  }
  return patch
}

export type StreamCategory = 'Game' | 'Singing' | 'Collab' | 'Chatting' | 'Special'

export interface ScheduleEvent {
  id: string
  date: string // YYYY-MM-DD
  time: string // e.g. "21:00"
  title: string
  category: StreamCategory
  platform: 'YouTube' | 'Twitch'
  streamUrl?: string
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
  heroLayoutsJson: string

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
  dropAlertUrl: string

  // Fan Art Gallery Section
  galleryPageTitle: string
  galleryPageSubtitle: string
}

export const DEFAULT_GALLERY_PLACEHOLDERS: GalleryItem[] = [
  {
    id: 'placeholder-1',
    title: 'Golden Filigree Key Visual',
    artist: 'TAeOH Official',
    artistUrl: 'https://x.com/taeotsunaide',
    description:
      'Official key visual of TAeOH framed in gilded floral filigree — capturing the quiet elegance of songs sung under lavender skies.',
    imageUrl: '/images/Body.jpg',
    displayOrder: 1,
  },
  {
    id: 'placeholder-2',
    title: 'Under Lavender Skies',
    artist: 'Starlight Archive',
    artistUrl: 'https://x.com/taeotsunaide',
    description:
      'A vibrant ensemble memory from TAeOH’s music showcase, celebrating shared stages and unforgettable harmonies with friends.',
    imageUrl: '/images/Song_1.jpg',
    displayOrder: 2,
  },
  {
    id: 'placeholder-3',
    title: 'Starlight Stage Encore',
    artist: 'Starlight Archive',
    artistUrl: 'https://x.com/taeotsunaide',
    description:
      'Spotlight moments under twilight lavender lights — remembering the energy, melodies, and warmth of live encore performances.',
    imageUrl: '/images/Song_2.jpg',
    displayOrder: 3,
  },
  {
    id: 'placeholder-4',
    title: 'Midnight Serenade',
    artist: 'Starlight Archive',
    artistUrl: 'https://x.com/taeotsunaide',
    description:
      'Inspired by late-night acoustic covers and hushed singing streams shared together with Starlight Dreamers.',
    imageUrl: '/images/Song_3.jpg',
    displayOrder: 4,
  },
  {
    id: 'placeholder-5',
    title: 'Twilight Duet',
    artist: 'Starlight Archive',
    artistUrl: 'https://x.com/taeotsunaide',
    description:
      'A Polaroid keepsake celebrating special vocal collaborations, Thai adaptations, and cherished stage memories.',
    imageUrl: '/images/Song_4.jpg',
    displayOrder: 5,
  },
  {
    id: 'placeholder-6',
    title: 'On Air Broadcast Desk',
    artist: 'Starlight Archive',
    artistUrl: 'https://x.com/taeotsunaide',
    description:
      'Behind the mic at TAeOH’s late-night broadcast studio, where every stream begins with a song and a story.',
    imageUrl: '/images/live-schedule.jpg',
    displayOrder: 6,
  },
]

export const DEFAULT_SITE_COPY: SiteCopy = {
  heroFirstName: 'TAeOH',
  heroLastName: 'VTUBER',
  heroRoles: 'VTUBER / VOCALIST / STORYTELLER',
  heroHeadlineLine1: 'Songs sung under',
  heroHeadlineLine2: 'lavender skies.',
  heroDescription:
    'คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? Explore covers, Thai adaptations, collaborations & limited drops.',
  heroImageUrl: '/images/vtuber-model-hd.webp',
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
  heroLayoutsJson: '',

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
  dropAlertUrl: 'https://x.com/taeotsunaide',

  galleryPageTitle: 'FAN ART GALLERY',
  galleryPageSubtitle:
    'Polaroid memories and cherished illustrations drawn by Starlight Dreamers. Tap any Polaroid to inspect the full artwork and artist credit.',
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
    merged.heroImageUrl === '/images/vtuber-model-hd.png' ||
    merged.heroImageUrl === '/images/vtuber-model-v2.png' ||
    merged.heroImageUrl === '/images/vtuber-about.png'
  ) {
    merged.heroImageUrl = '/images/vtuber-model-hd.webp'
  }
  return merged
}
