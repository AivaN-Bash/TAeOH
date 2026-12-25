import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, domMax, LazyMotion, m, useReducedMotion } from 'motion/react'
import { PencilIcon } from 'lucide-react'
import { TaeohHero, type TaeohShowcaseDisc } from '@/components/TaeohHero'
import { PageNavbar, type PageRoute } from '@/components/PageNavbar'
import { BrandStrip } from '@/components/BrandStrip'
import { BackToTop } from '@/components/BackToTop'
import { StatusScreen } from '@/components/ErrorBoundary'
import { lazyWithRetry } from '@/lib/chunkRecovery'

const loadUpcomingEvents = () => import('@/components/UpcomingEventsSection')
const loadSongsSection = () => import('@/components/SongsSection')
const loadMerchSection = () => import('@/components/MerchSection')
const loadLiveSchedule = () => import('@/components/LiveScheduleSection')
const loadGallerySection = () => import('@/components/GallerySection')

const UpcomingEventsSection = lazyWithRetry(() =>
  loadUpcomingEvents().then(m => ({ default: m.UpcomingEventsSection }))
)
const SongsSection = lazyWithRetry(() =>
  loadSongsSection().then(m => ({ default: m.SongsSection }))
)
const MerchSection = lazyWithRetry(() =>
  loadMerchSection().then(m => ({ default: m.MerchSection }))
)
const LiveScheduleSection = lazyWithRetry(() =>
  loadLiveSchedule().then(m => ({ default: m.LiveScheduleSection }))
)
const GallerySection = lazyWithRetry(() =>
  loadGallerySection().then(m => ({ default: m.GallerySection }))
)
const AdminModal = lazyWithRetry(() =>
  import('@/components/AdminModal').then(m => ({ default: m.AdminModal }))
)
import { SEED_MERCH, SEED_SONGS } from '@/data/seed'
import {
  buildHeroLayoutPatch,
  DEFAULT_SITE_COPY,
  getBangkokTodayKey,
  mergeSiteCopy,
  OUT_OF_DATE_MERCH_CATEGORY,
  parseHeroLayouts,
  parseMerchCategories,
  parseScheduleEvents,
  parseUpcomingEvents,
  resolveMerchCategories,
  type HeroStageLayout,
  type HeroViewport,
  type ScheduleEvent,
  type SiteCopy,
  type SiteCopySection,
  type UpcomingEvent,
} from '@/data/siteCopy'
import {
  createGalleryItem,
  createUpcomingEvent,
  deleteGalleryItem,
  deleteUpcomingEvent,
  fetchBootstrap,
  hasValidStoredToken,
  readCachedSnapshot,
  reassignMerchCategory,
  saveSiteCopy,
  updateGalleryItem,
  updateMerch,
  updateUpcomingEvent,
  writeCachedSnapshot,
  type UpcomingEventPayload,
} from '@/lib/api'
import type { GalleryItem, GalleryItemPayload, MerchItem, Song } from '@/types'

function routeFromPath(pathname: string): PageRoute {
  const lower = pathname.toLowerCase()
  if (lower === '/' || lower === '' || lower === '/index.html') return 'home'
  if (lower === '/songs' || lower.startsWith('/songs/')) return 'songs'
  if (lower === '/merch' || lower.startsWith('/merch/')) return 'merch'
  if (lower === '/gallery' || lower.startsWith('/gallery/')) return 'gallery'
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

const HERO_NAV_STATUS = { label: 'ON AIR', detail: 'STARLIGHT ARCHIVE' } as const
const HERO_NAV_CTA = { label: 'YouTube', href: 'https://www.youtube.com/c/TAeOH' } as const
const HERO_DISC_CARD = {
  href: '/songs',
  open: 'Inspect release',
  close: 'Close release',
  folio: 'TAeOH',
} as const

export function App() {
  const initialSnapshot = useMemo(() => readCachedSnapshot(), [])
  const [page, setPage] = useState<PageRoute>(() => routeFromPath(window.location.pathname))
  const [songs, setSongs] = useState<Song[]>(() =>
    initialSnapshot ? sortByDisplayOrder(initialSnapshot.songs) : SEED_SONGS
  )
  const [merch, setMerch] = useState<MerchItem[]>(() =>
    initialSnapshot ? sortByDisplayOrder(initialSnapshot.merch) : SEED_MERCH
  )
  const [siteCopy, setSiteCopy] = useState<SiteCopy>(() =>
    initialSnapshot ? mergeSiteCopy(initialSnapshot.siteCopy) : DEFAULT_SITE_COPY
  )
  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingEvent[]>(() => {
    if (initialSnapshot?.upcomingEvents) {
      return [...initialSnapshot.upcomingEvents].sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    }
    return parseUpcomingEvents(initialSnapshot?.siteCopy?.upcomingEventsJson)
  })
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>(() =>
    Array.isArray(initialSnapshot?.galleryItems) ? initialSnapshot.galleryItems : []
  )
  const [dataSource, setDataSource] = useState<'api' | 'local'>(() =>
    initialSnapshot ? 'api' : 'local'
  )
  const [hasRealSnapshot, setHasRealSnapshot] = useState(() => Boolean(initialSnapshot))
  const mutationVersionRef = useRef(0)
  const markAdminMutation = useCallback(() => {
    mutationVersionRef.current += 1
    setHasRealSnapshot(true)
  }, [])
  const [songFilter, setSongFilter] = useState('all')
  const [adminOpen, setAdminOpen] = useState(false)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(() => hasValidStoredToken())
  const [editMode, setEditMode] = useState(false)
  const [initialAdminTab, setInitialAdminTab] = useState<'songs' | 'merch' | 'copy' | null>(null)
  const [initialCreateTab, setInitialCreateTab] = useState<'songs' | 'merch' | null>(null)
  const [initialEditSongId, setInitialEditSongId] = useState<number | null>(null)
  const [initialEditMerchId, setInitialEditMerchId] = useState<number | null>(null)
  const [initialCopySection, setInitialCopySection] = useState<SiteCopySection | null>(null)

  const openCopyEditor = useCallback((section: SiteCopySection) => {
    setInitialAdminTab('copy')
    setInitialCreateTab(null)
    setInitialEditSongId(null)
    setInitialEditMerchId(null)
    setInitialCopySection(section)
    setAdminOpen(true)
  }, [])

  const openCatalogManager = useCallback((tab: 'songs' | 'merch') => {
    setInitialAdminTab(tab)
    setInitialCreateTab(null)
    setInitialEditSongId(null)
    setInitialEditMerchId(null)
    setInitialCopySection(null)
    setAdminOpen(true)
  }, [])

  const openCatalogCreator = useCallback((tab: 'songs' | 'merch') => {
    setInitialAdminTab(null)
    setInitialCreateTab(tab)
    setInitialEditSongId(null)
    setInitialEditMerchId(null)
    setInitialCopySection(null)
    setAdminOpen(true)
  }, [])

  const openSongItemEditor = useCallback((songId: number) => {
    setInitialAdminTab(null)
    setInitialCreateTab(null)
    setInitialCopySection(null)
    setInitialEditMerchId(null)
    setInitialEditSongId(songId)
    setAdminOpen(true)
  }, [])

  const openMerchItemEditor = useCallback((itemId: number) => {
    setInitialAdminTab(null)
    setInitialCreateTab(null)
    setInitialCopySection(null)
    setInitialEditSongId(null)
    setInitialEditMerchId(itemId)
    setAdminOpen(true)
  }, [])

  const handleSaveScheduleEvents = useCallback(
    async (nextEvents: ScheduleEvent[]) => {
      markAdminMutation()
      const json = JSON.stringify(nextEvents)
      let previousJson = ''
      setSiteCopy(prev => {
        previousJson = prev.scheduleEventsJson
        return { ...prev, scheduleEventsJson: json }
      })
      try {
        await saveSiteCopy({ scheduleEventsJson: json })
      } catch (err) {
        setSiteCopy(prev => ({ ...prev, scheduleEventsJson: previousJson }))
        throw err
      }
    },
    [markAdminMutation]
  )

  const handleSaveMerchSubtitle = useCallback(
    async (nextSubtitle: string) => {
      const cleaned = nextSubtitle.trim()
      if (!cleaned) throw new Error('Text cannot be empty')
      markAdminMutation()
      let previousSubtitle = ''
      setSiteCopy(prev => {
        previousSubtitle = prev.merchPageSubtitle
        return { ...prev, merchPageSubtitle: cleaned }
      })
      try {
        await saveSiteCopy({ merchPageSubtitle: cleaned })
      } catch (err) {
        setSiteCopy(prev => ({ ...prev, merchPageSubtitle: previousSubtitle }))
        throw err
      }
    },
    [markAdminMutation]
  )

  const handleCreateUpcomingEvent = useCallback(
    async (payload: UpcomingEventPayload): Promise<UpcomingEvent> => {
      markAdminMutation()
      try {
        const created = await createUpcomingEvent(payload)
        setUpcomingEvents(prev =>
          [...prev, created].sort((a, b) => a.eventDate.localeCompare(b.eventDate))
        )
        return created
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('HTTP 404')) {
          const fallbackItem: UpcomingEvent = { id: `up-${Date.now()}`, ...payload }
          const next = [...upcomingEvents, fallbackItem].sort((a, b) =>
            a.eventDate.localeCompare(b.eventDate)
          )
          await saveSiteCopy({ upcomingEventsJson: JSON.stringify(next) })
          setUpcomingEvents(next)
          return fallbackItem
        }
        throw err
      }
    },
    [markAdminMutation, upcomingEvents]
  )

  const handleUpdateUpcomingEvent = useCallback(
    async (id: string, payload: UpcomingEventPayload): Promise<UpcomingEvent> => {
      markAdminMutation()
      try {
        const updated = await updateUpcomingEvent(id, payload)
        setUpcomingEvents(prev =>
          prev
            .map(ev => (ev.id === id ? updated : ev))
            .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
        )
        return updated
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('HTTP 404')) {
          const fallbackItem: UpcomingEvent = { id, ...payload }
          const next = upcomingEvents
            .map(ev => (ev.id === id ? fallbackItem : ev))
            .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
          await saveSiteCopy({ upcomingEventsJson: JSON.stringify(next) })
          setUpcomingEvents(next)
          return fallbackItem
        }
        throw err
      }
    },
    [markAdminMutation, upcomingEvents]
  )

  const handleDeleteUpcomingEvent = useCallback(
    async (id: string): Promise<void> => {
      markAdminMutation()
      const prevEvents = upcomingEvents
      const next = prevEvents.filter(ev => ev.id !== id)
      setUpcomingEvents(next)
      try {
        await deleteUpcomingEvent(id)
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('HTTP 404')) {
          await saveSiteCopy({ upcomingEventsJson: JSON.stringify(next) })
          return
        }
        setUpcomingEvents(prevEvents)
        throw err
      }
    },
    [markAdminMutation, upcomingEvents]
  )

  const handleCreateGalleryItem = useCallback(
    async (payload: GalleryItemPayload): Promise<GalleryItem> => {
      markAdminMutation()
      const created = await createGalleryItem(payload)
      setGalleryItems(prev => [...prev, created])
      return created
    },
    [markAdminMutation]
  )

  const handleUpdateGalleryItem = useCallback(
    async (id: string, payload: GalleryItemPayload): Promise<GalleryItem> => {
      markAdminMutation()
      const updated = await updateGalleryItem(id, payload)
      setGalleryItems(prev => {
        const exists = prev.some(item => item.id === id)
        return exists ? prev.map(item => (item.id === id ? updated : item)) : [...prev, updated]
      })
      return updated
    },
    [markAdminMutation]
  )

  const handleDeleteGalleryItem = useCallback(
    async (id: string): Promise<void> => {
      markAdminMutation()
      let snapshot: GalleryItem[] = []
      setGalleryItems(prev => {
        snapshot = prev
        return prev.filter(item => item.id !== id)
      })
      try {
        await deleteGalleryItem(id)
      } catch (err) {
        setGalleryItems(snapshot)
        throw err
      }
    },
    [markAdminMutation]
  )

  const merchCategories = useMemo(
    () => parseMerchCategories(siteCopy.merchCategoriesJson),
    [siteCopy.merchCategoriesJson]
  )

  const handleSaveMerchCategories = useCallback(
    async (nextCategories: string[], deletedCategory?: string): Promise<number> => {
      markAdminMutation()
      const json = JSON.stringify(nextCategories)
      let prevJson = ''
      setSiteCopy(prev => {
        prevJson = prev.merchCategoriesJson
        return { ...prev, merchCategoriesJson: json }
      })

      let movedCount = 0
      const prevMerch = merch
      try {
        await saveSiteCopy({ merchCategoriesJson: json })

        if (deletedCategory) {
          const targetLower = deletedCategory.trim().toLowerCase()
          const affected = prevMerch.filter(m =>
            resolveMerchCategories(m, merchCategories).some(c => c.toLowerCase() === targetLower)
          )
          movedCount = affected.length
          if (affected.length > 0) {
            const affectedIds = affected.map(a => a.id)
            const affectedSet = new Set(affectedIds)
            setMerch(prev =>
              prev.map(m => {
                if (!affectedSet.has(m.id)) return m
                const cur = resolveMerchCategories(m, merchCategories)
                const nextCats: string[] = []
                for (const c of cur) {
                  const mapped = c.toLowerCase() === targetLower ? OUT_OF_DATE_MERCH_CATEGORY : c
                  if (!nextCats.some(x => x.toLowerCase() === mapped.toLowerCase())) {
                    nextCats.push(mapped)
                  }
                }
                const finalCats = nextCats.length > 0 ? nextCats.slice(0, 3) : [OUT_OF_DATE_MERCH_CATEGORY]
                return { ...m, category: finalCats[0], categories: finalCats }
              })
            )
            try {
              const updatedList = await reassignMerchCategory(
                deletedCategory,
                OUT_OF_DATE_MERCH_CATEGORY,
                affectedIds
              )
              if (Array.isArray(updatedList) && updatedList.length > 0) {
                setMerch(sortByDisplayOrder(updatedList))
              }
            } catch (err) {
              // Plan B: if Render is still rolling out /reassign-category, update each affected item individually
              if (err instanceof Error && err.message.startsWith('HTTP 404')) {
                for (const item of affected) {
                  await updateMerch(item.id, {
                    name: item.name,
                    editionLabel: item.editionLabel,
                    category: OUT_OF_DATE_MERCH_CATEGORY,
                    description: item.description,
                    price: item.price,
                    status: item.status,
                    imageUrl: item.imageUrl,
                    googleFormUrl: item.googleFormUrl,
                    featured: item.featured,
                    displayOrder: item.displayOrder,
                  })
                }
              } else {
                setMerch(prevMerch)
                throw err
              }
            }
          }
        }
        return movedCount
      } catch (err) {
        setSiteCopy(prev => ({ ...prev, merchCategoriesJson: prevJson }))
        throw err
      }
    },
    [markAdminMutation, merch, merchCategories]
  )

  const siteCopyRef = useRef(siteCopy)
  siteCopyRef.current = siteCopy

  const handleSaveHeroModel = useCallback(
    async (next: {
      viewport: HeroViewport
      src: string
      layout: HeroStageLayout
    }) => {
      markAdminMutation()
      const prevSnapshot = siteCopyRef.current
      const updates: Partial<SiteCopy> & Record<string, string> = {
        heroImageUrl: next.src,
        ...buildHeroLayoutPatch(prevSnapshot, next.viewport, next.layout),
      }
      setSiteCopy(prev => ({ ...prev, ...updates }))
      try {
        await saveSiteCopy(updates)
      } catch (err) {
        setSiteCopy(prevSnapshot)
        throw err
      }
    },
    [markAdminMutation]
  )

  const prefersReducedMotion = useReducedMotion()
  const pageRef = useRef<PageRoute>(page)
  pageRef.current = page

  const navigate = useCallback((next: PageRoute) => {
    const targetPath = next === 'home' ? '/' : next === 'not-found' ? '/404' : `/${next}`
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath)
    }
    if (next === pageRef.current) {
      // Already on this page — glide smoothly back to top
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } catch {
        window.scrollTo(0, 0)
      }
      return
    }
    setPage(next)
  }, [])

  const resetScrollInstant = useCallback(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    } catch {
      window.scrollTo(0, 0)
    }
  }, [])

  useEffect(() => {
    const onPop = () => setPage(routeFromPath(window.location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const loadCatalog = useCallback(async (state?: { cancelled: boolean }) => {
    const startVersion = mutationVersionRef.current
    const res = await fetchBootstrap()
    if (state?.cancelled || mutationVersionRef.current !== startVersion) return

    if (res.source === 'api' || res.source === 'edge' || res.source === 'cache') {
      setSongs(sortByDisplayOrder(res.data.songs))
      setMerch(sortByDisplayOrder(res.data.merch))
      const mergedCopy = mergeSiteCopy(res.data.siteCopy)
      setSiteCopy(mergedCopy)
      if (Array.isArray(res.data.upcomingEvents)) {
        setUpcomingEvents(
          [...res.data.upcomingEvents].sort((a, b) => a.eventDate.localeCompare(b.eventDate))
        )
      } else {
        setUpcomingEvents(parseUpcomingEvents(mergedCopy.upcomingEventsJson))
      }
      if (Array.isArray(res.data.galleryItems)) {
        setGalleryItems(res.data.galleryItems)
      }
      setDataSource('api')
      setHasRealSnapshot(true)
    }

    // Only poll direct backend if BOTH Edge and direct missed (e.g. cold Edge POP during Render cold boot).
    // When res.source === 'edge', Vercel CDN already served the cached snapshot and revalidates asynchronously.
    if (res.source === 'cache' || res.source === 'local') {
      const delays = [3500, 8000, 14000, 22000]
      for (const waitMs of delays) {
        await new Promise(resolve => window.setTimeout(resolve, waitMs))
        if (state?.cancelled || mutationVersionRef.current !== startVersion) return
        const direct = await fetchBootstrap({ timeoutMs: 20000 })
        if (state?.cancelled || mutationVersionRef.current !== startVersion) return
        if (direct.source === 'api' || direct.source === 'edge') {
          setSongs(sortByDisplayOrder(direct.data.songs))
          setMerch(sortByDisplayOrder(direct.data.merch))
          const mergedCopy = mergeSiteCopy(direct.data.siteCopy)
          setSiteCopy(mergedCopy)
          if (Array.isArray(direct.data.upcomingEvents)) {
            setUpcomingEvents(
              [...direct.data.upcomingEvents].sort((a, b) => a.eventDate.localeCompare(b.eventDate))
            )
          } else {
            setUpcomingEvents(parseUpcomingEvents(mergedCopy.upcomingEventsJson))
          }
          if (Array.isArray(direct.data.galleryItems)) {
            setGalleryItems(direct.data.galleryItems)
          }
          setDataSource('api')
          setHasRealSnapshot(true)
          break
        }
      }
    }
  }, [])

  useEffect(() => {
    const state = { cancelled: false }
    void loadCatalog(state)
    return () => {
      state.cancelled = true
    }
  }, [loadCatalog])

  // Persist admin edits into localStorage (initial load is already cached inside fetchBootstrap)
  useEffect(() => {
    if (!hasRealSnapshot || mutationVersionRef.current === 0) return
    writeCachedSnapshot({
      songs,
      merch,
      upcomingEvents,
      galleryItems,
      siteCopy: siteCopy as unknown as Record<string, string>,
    })
  }, [hasRealSnapshot, songs, merch, upcomingEvents, galleryItems, siteCopy])

  const homeSongs = useMemo(() => songs.filter(s => Boolean(s.featured)), [songs])
  const homeMerch = useMemo(() => merch.filter(m => m.featured ?? true), [merch])

  const [bkkTodayKey, setBkkTodayKey] = useState(() => getBangkokTodayKey())

  useEffect(() => {
    let timer = 0
    const syncAndSchedule = () => {
      const next = getBangkokTodayKey()
      setBkkTodayKey(prev => (prev === next ? prev : next))
      // Asia/Bangkok is fixed UTC+7 (no DST); refresh once at 00:00:01 BKK.
      const bkkOffsetMs = 7 * 60 * 60 * 1000
      const msIntoDay = (Date.now() + bkkOffsetMs) % 86_400_000
      timer = window.setTimeout(syncAndSchedule, 86_400_000 - msIntoDay + 1000)
    }
    const onVisibility = () => {
      if (!document.hidden) {
        window.clearTimeout(timer)
        syncAndSchedule()
      }
    }
    syncAndSchedule()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const calendarStamp = useMemo(() => {
    const upcoming = parseScheduleEvents(siteCopy.scheduleEventsJson)
      .filter(evt => evt.date >= bkkTodayKey)
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
    const next = upcoming[0]
    if (!next) {
      return { variant: 'rest' as const, nextDate: null, label: 'SEE YOU\nSOON' }
    }
    const [y, m, d] = next.date.split('-').map(Number)
    const parsed = new Date(Date.UTC(y || 0, (m || 1) - 1, d || 1))
    const formatted = Number.isNaN(parsed.getTime())
      ? null
      : parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toUpperCase()
    if (next.date === bkkTodayKey) {
      const custom = siteCopy.letterStamp.trim()
      const label = custom && !/^live\s*(tonight|today)$/i.test(custom) ? custom : 'LIVE\nTODAY'
      return { variant: 'live' as const, nextDate: formatted, label }
    }
    return {
      variant: 'upcoming' as const,
      nextDate: formatted,
      label: formatted ? `SEE YOU ON\n${formatted}` : 'SEE YOU\nSOON',
    }
  }, [siteCopy.scheduleEventsJson, siteCopy.letterStamp, bkkTodayKey])
  const nextCalendarStreamDate = calendarStamp.nextDate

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

  // Pause all infinite CSS animations site-wide when the browser tab is hidden,
  // and always resync on BFCache pageshow restores (Safari, Firefox, Zen, Vivaldi, Chrome)
  useEffect(() => {
    const syncTabVisibility = () => {
      document.documentElement.classList.toggle('is-tab-hidden', document.hidden)
    }
    const onPageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) {
        document.documentElement.classList.remove('ea-booting')
      }
      syncTabVisibility()
    }
    syncTabVisibility()
    document.addEventListener('visibilitychange', syncTabVisibility)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      document.removeEventListener('visibilitychange', syncTabVisibility)
      window.removeEventListener('pageshow', onPageShow)
      document.documentElement.classList.remove('is-tab-hidden')
    }
  }, [])

  // Preload lazy section chunks right after initial Hero paint so scrolling & navigation feel instant
  useEffect(() => {
    const preload = () => {
      void loadUpcomingEvents().catch(() => {})
      void loadSongsSection().catch(() => {})
      void loadMerchSection().catch(() => {})
      void loadLiveSchedule().catch(() => {})
      void loadGallerySection().catch(() => {})
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(preload, { timeout: 900 })
      return () => win.cancelIdleCallback?.(id)
    }
    const timer = window.setTimeout(preload, 320)
    return () => window.clearTimeout(timer)
  }, [])

  const handleOpenAdmin = useCallback(() => setAdminOpen(true), [])
  const handleViewAllSongs = useCallback(() => navigate('songs'), [navigate])
  const handleViewAllMerch = useCallback(() => navigate('merch'), [navigate])
  const handleManageSongs = useCallback(() => openCatalogManager('songs'), [openCatalogManager])
  const handleAddSong = useCallback(() => openCatalogCreator('songs'), [openCatalogCreator])
  const handleManageMerch = useCallback(() => openCatalogManager('merch'), [openCatalogManager])
  const handleAddMerch = useCallback(() => openCatalogCreator('merch'), [openCatalogCreator])
  const handleEditSongsCopy = useCallback(() => openCopyEditor('songs'), [openCopyEditor])
  const handleEditMerchCopy = useCallback(() => openCopyEditor('merch'), [openCopyEditor])
  const handleEditScheduleCopy = useCallback(() => openCopyEditor('schedule'), [openCopyEditor])

  const heroLayouts = useMemo(() => parseHeroLayouts(siteCopy), [siteCopy])

  const heroBrand = useMemo(
    () => ({ name: siteCopy.heroFirstName, href: '/' }),
    [siteCopy.heroFirstName]
  )

  const heroName = useMemo(
    () => ({
      first: siteCopy.heroFirstName,
      last: siteCopy.heroLastName,
      word1Scale: heroLayouts.desktop.word1Scale,
      word1OffsetX: heroLayouts.desktop.word1OffsetX,
      word1OffsetY: heroLayouts.desktop.word1OffsetY,
      word2Scale: heroLayouts.desktop.word2Scale,
      word2OffsetX: heroLayouts.desktop.word2OffsetX,
      word2OffsetY: heroLayouts.desktop.word2OffsetY,
    }),
    [siteCopy.heroFirstName, siteCopy.heroLastName, heroLayouts.desktop]
  )

  const heroIntro = useMemo(
    () => ({
      roles: siteCopy.heroRoles
        .split('/')
        .map(r => r.trim())
        .filter(Boolean),
      headline: [siteCopy.heroHeadlineLine1, siteCopy.heroHeadlineLine2] as [string, string],
      description: siteCopy.heroDescription,
    }),
    [
      siteCopy.heroRoles,
      siteCopy.heroHeadlineLine1,
      siteCopy.heroHeadlineLine2,
      siteCopy.heroDescription,
    ]
  )

  const heroPortrait = useMemo(
    () => ({
      src: siteCopy.heroImageUrl || '/images/vtuber-model-hd.png',
      alt: 'TAeOH VTuber cut-out portrait',
      width: 1251,
      height: 1380,
      scale: Number.isFinite(parseFloat(siteCopy.heroImageScale))
        ? parseFloat(siteCopy.heroImageScale)
        : 1,
      offsetX: Number.isFinite(parseFloat(siteCopy.heroImageOffsetX))
        ? parseFloat(siteCopy.heroImageOffsetX)
        : 0,
      offsetY: Number.isFinite(parseFloat(siteCopy.heroImageOffsetY))
        ? parseFloat(siteCopy.heroImageOffsetY)
        : 0,
      layer: (siteCopy.heroImageLayer === 'back' ? 'back' : 'front') as 'front' | 'back',
    }),
    [
      siteCopy.heroImageUrl,
      siteCopy.heroImageScale,
      siteCopy.heroImageOffsetX,
      siteCopy.heroImageOffsetY,
      siteCopy.heroImageLayer,
    ]
  )

  const heroLetter = useMemo(
    () => ({
      eyebrow: siteCopy.letterEyebrow,
      greeting: siteCopy.letterGreeting,
      stamp: calendarStamp.label,
      stampVariant: calendarStamp.variant,
      postmark: 'TAEOH',
      seal: 'T',
      sealing: nextCalendarStreamDate ? 'Sealing for next stream' : 'Hope you rest well ✨',
      sealingDate: nextCalendarStreamDate ?? '',
      postmarkDate: nextCalendarStreamDate ?? 'REST WELL',
      counter: 'Note',
      messages: [siteCopy.letterMessage1, siteCopy.letterMessage2, siteCopy.letterMessage3],
    }),
    [
      siteCopy.letterEyebrow,
      siteCopy.letterGreeting,
      siteCopy.letterMessage1,
      siteCopy.letterMessage2,
      siteCopy.letterMessage3,
      calendarStamp.label,
      calendarStamp.variant,
      nextCalendarStreamDate,
    ]
  )

  return (
    <LazyMotion features={domMax}>
      <div className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f]">
        {/* One unified, crystal-clear Apple navbar on EVERY page (Home, Songs, Merch) */}
        <PageNavbar
          currentPage={page}
          onNavigate={navigate}
          onOpenAdmin={handleOpenAdmin}
          isAdminLoggedIn={isAdminLoggedIn}
        />

        <AnimatePresence mode="wait" initial={false} onExitComplete={resetScrollInstant}>
          {page === 'home' && (
            <m.div
              key="page-home"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <TaeohHero
                brand={heroBrand}
                navStatus={HERO_NAV_STATUS}
                navCta={HERO_NAV_CTA}
                name={heroName}
                intro={heroIntro}
                portrait={heroPortrait}
                stageLayouts={heroLayouts}
                onSaveHeroModel={handleSaveHeroModel}
                discs={showcaseDiscs}
                discCard={HERO_DISC_CARD}
                letter={heroLetter}
                onSelectSongFilter={setSongFilter}
                onNavigate={navigate}
                onOpenAdmin={handleOpenAdmin}
                isAdminLoggedIn={isAdminLoggedIn}
                editMode={isAdminLoggedIn && editMode}
                onEditSection={openCopyEditor}
              />

              <main>
                <Suspense fallback={<section id="upcoming-events" className="min-h-[560px] bg-[#f5f5f7]" />}>
                  <UpcomingEventsSection
                    events={upcomingEvents}
                    siteCopy={siteCopy}
                    isAdminLoggedIn={isAdminLoggedIn}
                    onCreateEvent={handleCreateUpcomingEvent}
                    onUpdateEvent={handleUpdateUpcomingEvent}
                    onDeleteEvent={handleDeleteUpcomingEvent}
                  />
                </Suspense>
                <Suspense fallback={<section id="songs" className="min-h-[680px] bg-[#a288c7]" />}>
                  <SongsSection
                    songs={homeSongs}
                    totalCount={songs.length}
                    activeFilter={songFilter}
                    onFilterChange={setSongFilter}
                    dataSource={dataSource}
                    mode="home"
                    onViewAll={handleViewAllSongs}
                    siteCopy={siteCopy}
                    isAdminLoggedIn={isAdminLoggedIn}
                    onManageSongs={handleManageSongs}
                    onAddSong={handleAddSong}
                    onEditSongItem={openSongItemEditor}
                    editMode={isAdminLoggedIn && editMode}
                    onEditSection={handleEditSongsCopy}
                  />
                </Suspense>
                <Suspense fallback={<section id="merch" className="min-h-[680px] bg-[#f5f5f7]" />}>
                  <MerchSection
                    items={homeMerch}
                    totalCount={merch.length}
                    mode="home"
                    onViewAll={handleViewAllMerch}
                    siteCopy={siteCopy}
                    merchCategories={merchCategories}
                    onSaveMerchCategories={handleSaveMerchCategories}
                    isAdminLoggedIn={isAdminLoggedIn}
                    onManageMerch={handleManageMerch}
                    onAddMerch={handleAddMerch}
                    onEditMerchItem={openMerchItemEditor}
                    editMode={isAdminLoggedIn && editMode}
                    onEditSection={handleEditMerchCopy}
                  />
                </Suspense>
                <Suspense fallback={<section id="schedule" className="min-h-[460px] bg-[#ede7f6]" />}>
                  <LiveScheduleSection
                    siteCopy={siteCopy}
                    isAdminLoggedIn={isAdminLoggedIn}
                    onSaveScheduleEvents={handleSaveScheduleEvents}
                    editMode={isAdminLoggedIn && editMode}
                    onEditSection={handleEditScheduleCopy}
                  />
                </Suspense>
                <BrandStrip onNavigate={navigate} />
              </main>
            </m.div>
          )}

          {page === 'songs' && (
            <m.main
              key="page-songs"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <Suspense
                fallback={<section id="songs" className="min-h-[calc(100svh-56px)] bg-[#a288c7]" />}
              >
                <SongsSection
                  songs={songs}
                  activeFilter={songFilter}
                  onFilterChange={setSongFilter}
                  dataSource={dataSource}
                  mode="page"
                  siteCopy={siteCopy}
                  isAdminLoggedIn={isAdminLoggedIn}
                  onManageSongs={handleManageSongs}
                  onAddSong={handleAddSong}
                  onEditSongItem={openSongItemEditor}
                  editMode={isAdminLoggedIn && editMode}
                  onEditSection={handleEditSongsCopy}
                />
              </Suspense>
              <BrandStrip onNavigate={navigate} />
            </m.main>
          )}

          {page === 'merch' && (
            <m.main
              key="page-merch"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <Suspense
                fallback={<section id="merch" className="min-h-[calc(100svh-56px)] bg-[#f5f5f7]" />}
              >
                <MerchSection
                  items={merch}
                  mode="page"
                  siteCopy={siteCopy}
                  merchCategories={merchCategories}
                  onSaveMerchCategories={handleSaveMerchCategories}
                  onSaveMerchSubtitle={handleSaveMerchSubtitle}
                  isAdminLoggedIn={isAdminLoggedIn}
                  onManageMerch={handleManageMerch}
                  onAddMerch={handleAddMerch}
                  onEditMerchItem={openMerchItemEditor}
                  editMode={isAdminLoggedIn && editMode}
                  onEditSection={handleEditMerchCopy}
                />
              </Suspense>
              <BrandStrip onNavigate={navigate} />
            </m.main>
          )}

          {page === 'gallery' && (
            <m.main
              key="page-gallery"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <Suspense
                fallback={<section id="gallery" className="min-h-[calc(100svh-56px)] bg-[#a288c7]" />}
              >
                <GallerySection
                  items={galleryItems}
                  siteCopy={siteCopy}
                  isAdminLoggedIn={isAdminLoggedIn}
                  onCreateItem={handleCreateGalleryItem}
                  onUpdateItem={handleUpdateGalleryItem}
                  onDeleteItem={handleDeleteGalleryItem}
                />
              </Suspense>
              <BrandStrip onNavigate={navigate} />
            </m.main>
          )}

          {page === 'not-found' && (
            <m.main
              key="page-404"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
              }
            >
              <StatusScreen
                badge="404 · WORK IN PROGRESS"
                title="PAGE UNDER CONSTRUCTION"
                description="The page you're looking for is either still being crafted or moved. Jump back to Home, Songs, or Merchandise anytime."
                onGoHome={() => navigate('home')}
              />
              <BrandStrip onNavigate={navigate} />
            </m.main>
          )}
        </AnimatePresence>

        <BackToTop />

        {isAdminLoggedIn && editMode && (
          <div className="fixed bottom-5 left-4 z-40 flex items-center gap-2 rounded-full border border-white/15 bg-[#1d1d1f]/95 px-3.5 py-2 text-xs font-semibold text-white shadow-xl sm:bottom-7 sm:left-7">
            <PencilIcon className="h-3.5 w-3.5 text-[#c4b1e1]" />
            <span>Edit Mode</span>
            <button
              type="button"
              onClick={() => openCopyEditor('hero')}
              className="rounded-full bg-white/12 px-2.5 py-1 text-[11px] transition hover:bg-[#a288c7]"
            >
              All Text
            </button>
            <button
              type="button"
              onClick={() => setEditMode(false)}
              className="rounded-full bg-white px-2.5 py-1 text-[11px] text-[#1d1d1f] transition hover:bg-[#f2eef8]"
            >
              Done
            </button>
          </div>
        )}

        {adminOpen && (
          <Suspense fallback={null}>
            <AdminModal
              open={adminOpen}
              onClose={() => setAdminOpen(false)}
              songs={songs}
              merch={merch}
              merchCategories={merchCategories}
              onSaveMerchCategories={handleSaveMerchCategories}
              siteCopy={siteCopy}
              onSiteCopyChange={next => {
                markAdminMutation()
                setSiteCopy(next)
              }}
              editMode={editMode}
              onToggleEditMode={() => setEditMode(v => !v)}
              initialTab={initialAdminTab}
              onClearInitialTab={() => setInitialAdminTab(null)}
              initialCreateTab={initialCreateTab}
              onClearInitialCreateTab={() => setInitialCreateTab(null)}
              initialEditSongId={initialEditSongId}
              onClearInitialEditSong={() => setInitialEditSongId(null)}
              initialEditMerchId={initialEditMerchId}
              onClearInitialEditMerch={() => setInitialEditMerchId(null)}
              initialCopySection={initialCopySection}
              onClearInitialCopySection={() => setInitialCopySection(null)}
              isLoggedIn={isAdminLoggedIn}
              onAuthChange={loggedIn => {
                setIsAdminLoggedIn(loggedIn)
                if (!loggedIn) setEditMode(false)
              }}
              onCatalogUpdated={() => loadCatalog()}
              onLocalSongAdd={song => {
                markAdminMutation()
                setSongs(prev => sortByDisplayOrder([...prev, song]))
              }}
              onLocalSongUpdate={song => {
                markAdminMutation()
                setSongs(prev => sortByDisplayOrder(prev.map(s => (s.id === song.id ? song : s))))
              }}
              onLocalSongDelete={id => {
                markAdminMutation()
                setSongs(prev => prev.filter(s => s.id !== id))
              }}
              onLocalSongToggleHome={(id, featured) => {
                markAdminMutation()
                setSongs(prev => prev.map(s => (s.id === id ? { ...s, featured } : s)))
              }}
              onLocalSongOrderChange={(id, displayOrder) => {
                markAdminMutation()
                setSongs(prev => swapFeaturedOrder(prev, id, displayOrder, false))
              }}
              onLocalMerchAdd={item => {
                markAdminMutation()
                setMerch(prev => sortByDisplayOrder([...prev, item]))
              }}
              onLocalMerchUpdate={item => {
                markAdminMutation()
                setMerch(prev => sortByDisplayOrder(prev.map(m => (m.id === item.id ? item : m))))
              }}
              onLocalMerchDelete={id => {
                markAdminMutation()
                setMerch(prev => prev.filter(m => m.id !== id))
              }}
              onLocalMerchToggleHome={(id, featured) => {
                markAdminMutation()
                setMerch(prev => prev.map(m => (m.id === id ? { ...m, featured } : m)))
              }}
              onLocalMerchOrderChange={(id, displayOrder) => {
                markAdminMutation()
                setMerch(prev => swapFeaturedOrder(prev, id, displayOrder, true))
              }}
              dataSource={dataSource}
            />
          </Suspense>
        )}
      </div>
    </LazyMotion>
  )
}

export default App
