import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { domMax, LazyMotion, useReducedMotion } from 'motion/react'
import { PencilIcon } from 'lucide-react'
import {
  PAGE_ORDER,
  PAGE_TITLES,
  routeFromPath,
  sortByDisplayOrder,
  swapFeaturedOrder,
  type DocumentWithViewTransition,
  type ViewTransitionLike,
} from '@/app/routes'
import {
  AdminModal,
  AUTH_EXPIRED_EVENT,
  fetchAdminMerch,
  hasValidStoredToken,
  saveSiteCopy,
} from '@/features/admin'
import {
  createGalleryItem,
  deleteGalleryItem,
  GallerySection,
  updateGalleryItem,
  updateGalleryOrder,
  type GalleryItem,
  type GalleryItemPayload,
} from '@/features/gallery'
import {
  buildHeroLayoutPatch,
  markHeroSplashSeen,
  parseHeroLayouts,
  TaeohHero,
  type HeroStageLayout,
  type HeroViewport,
  type TaeohShowcaseDisc,
} from '@/features/hero'
import {
  MerchSection,
  OUT_OF_DATE_MERCH_CATEGORY,
  parseMerchCategories,
  reassignMerchCategory,
  resolveMerchCategories,
  SEED_MERCH,
  updateMerch,
  type MerchItem,
} from '@/features/merch'
import {
  createUpcomingEvent,
  deleteUpcomingEvent,
  getBangkokTodayKey,
  LiveScheduleSection,
  parseScheduleEvents,
  parseUpcomingEvents,
  UpcomingEventsSection,
  updateUpcomingEvent,
  type ScheduleEvent,
  type UpcomingEvent,
  type UpcomingEventPayload,
} from '@/features/schedule'
import { SEED_SONGS, SongsSection, type Song } from '@/features/songs'
import {
  AppleScrollProgress,
  BackToTop,
  BrandStrip,
  DEFAULT_SITE_COPY,
  fetchBootstrap,
  mergeSiteCopy,
  PageNavbar,
  readCachedSnapshot,
  refreshAppleScroll,
  StatusScreen,
  writeCachedSnapshot,
  type PageRoute,
  type SiteCopy,
  type SiteCopySection,
} from '@/shared'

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
  const siteCopyRef = useRef(siteCopy)
  siteCopyRef.current = siteCopy
  const upcomingEventsRef = useRef(upcomingEvents)
  upcomingEventsRef.current = upcomingEvents
  const galleryItemsRef = useRef(galleryItems)
  galleryItemsRef.current = galleryItems
  const merchRef = useRef(merch)
  merchRef.current = merch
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
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false)
  const sessionToastTimerRef = useRef<number | null>(null)

  // Immediately clear stale admin UI state whenever any API call detects an expired/revoked JWT
  useEffect(() => {
    const onAuthExpired = () => {
      setIsAdminLoggedIn(false)
      setEditMode(false)
      setMerch(prev => prev.filter(m => !m.isDraft))
      setSessionExpiredNotice(true)
      if (sessionToastTimerRef.current !== null) {
        window.clearTimeout(sessionToastTimerRef.current)
      }
      sessionToastTimerRef.current = window.setTimeout(() => {
        sessionToastTimerRef.current = null
        setSessionExpiredNotice(false)
      }, 8000)
    }
    window.addEventListener(AUTH_EXPIRED_EVENT, onAuthExpired)
    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, onAuthExpired)
      if (sessionToastTimerRef.current !== null) {
        window.clearTimeout(sessionToastTimerRef.current)
      }
    }
  }, [])
  const [initialAdminTab, setInitialAdminTab] = useState<'songs' | 'merch' | 'gallery' | 'copy' | null>(null)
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
      const previousJson = siteCopyRef.current.scheduleEventsJson
      setSiteCopy(prev => ({ ...prev, scheduleEventsJson: json }))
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
      const previousSubtitle = siteCopyRef.current.merchPageSubtitle
      setSiteCopy(prev => ({ ...prev, merchPageSubtitle: cleaned }))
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
          const next = [...upcomingEventsRef.current, fallbackItem].sort((a, b) =>
            a.eventDate.localeCompare(b.eventDate)
          )
          await saveSiteCopy({ upcomingEventsJson: JSON.stringify(next) })
          setUpcomingEvents(next)
          return fallbackItem
        }
        throw err
      }
    },
    [markAdminMutation]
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
          const next = upcomingEventsRef.current
            .map(ev => (ev.id === id ? fallbackItem : ev))
            .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
          await saveSiteCopy({ upcomingEventsJson: JSON.stringify(next) })
          setUpcomingEvents(next)
          return fallbackItem
        }
        throw err
      }
    },
    [markAdminMutation]
  )

  const handleDeleteUpcomingEvent = useCallback(
    async (id: string): Promise<void> => {
      markAdminMutation()
      const prevEvents = upcomingEventsRef.current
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
    [markAdminMutation]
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
      const snapshot = galleryItemsRef.current
      setGalleryItems(prev => prev.filter(item => item.id !== id))
      try {
        await deleteGalleryItem(id)
      } catch (err) {
        setGalleryItems(snapshot)
        throw err
      }
    },
    [markAdminMutation]
  )

  const handleReorderGallery = useCallback(
    async (id: string, displayOrder: number): Promise<void> => {
      if (!/^\d+$/.test(id)) return
      markAdminMutation()
      const snapshot = galleryItemsRef.current
      const sorted = [...snapshot].sort(
        (a, b) => (a.displayOrder ?? 9999) - (b.displayOrder ?? 9999) || String(a.id).localeCompare(String(b.id))
      )
      const oldIdx = sorted.findIndex(item => item.id === id)
      if (oldIdx >= 0 && sorted.length > 1) {
        const clampedIdx = Math.max(0, Math.min(sorted.length - 1, displayOrder - 1))
        const next = [...sorted]
        const [moved] = next.splice(oldIdx, 1)
        next.splice(clampedIdx, 0, moved)
        setGalleryItems(next.map((item, idx) => ({ ...item, displayOrder: idx + 1 })))
      }
      try {
        const res = await updateGalleryOrder(id, displayOrder)
        if (Array.isArray(res) && res.length > 0) {
          setGalleryItems(res)
        }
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
      const prevJson = siteCopyRef.current.merchCategoriesJson
      setSiteCopy(prev => ({ ...prev, merchCategoriesJson: json }))

      let movedCount = 0
      const prevMerch = merchRef.current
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
                  const cur = resolveMerchCategories(item, merchCategories)
                  const nextCats: string[] = []
                  for (const c of cur) {
                    const mapped = c.toLowerCase() === targetLower ? OUT_OF_DATE_MERCH_CATEGORY : c
                    if (!nextCats.some(x => x.toLowerCase() === mapped.toLowerCase())) {
                      nextCats.push(mapped)
                    }
                  }
                  const finalCats = nextCats.length > 0 ? nextCats.slice(0, 3) : [OUT_OF_DATE_MERCH_CATEGORY]
                  await updateMerch(item.id, {
                    name: item.name,
                    editionLabel: item.editionLabel,
                    category: finalCats[0],
                    categories: finalCats,
                    description: item.description,
                    price: item.price,
                    status: item.status,
                    statuses: item.statuses,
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
    [markAdminMutation, merchCategories]
  )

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
  const [navDir, setNavDir] = useState<1 | -1>(1)
  const [fallbackAnimSeq, setFallbackAnimSeq] = useState(0)
  const pageRef = useRef<PageRoute>(page)
  pageRef.current = page
  const prefersReducedRef = useRef(prefersReducedMotion)
  prefersReducedRef.current = prefersReducedMotion
  const activeVtRef = useRef<ViewTransitionLike | null>(null)
  const vtTokenRef = useRef(0)
  const routeGlideTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (routeGlideTimerRef.current !== null) {
        window.clearTimeout(routeGlideTimerRef.current)
      }
      document.documentElement.classList.remove('is-route-gliding')
    }
  }, [])

  const resetScrollInstant = useCallback(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    } catch {
      window.scrollTo(0, 0)
    }
    refreshAppleScroll()
  }, [])

  /**
   * 120fps Hardware-Composited Page Switcher:
   * - Uses native View Transitions API (Chrome, Edge, Vivaldi, Brave, Safari 18+, Firefox 144+)
   *   so the outgoing and incoming viewports cross-glide simultaneously on the GPU with ZERO blank flash,
   *   while keeping the Navbar & spring pill rock-solid pinned when at top or on sticky mobile.
   * - Gracefully falls back to a zero-void directional CSS glide on older browsers.
   */
  const transitionToPage = useCallback(
    (next: PageRoute) => {
      if (next === pageRef.current) return
      const dir: 1 | -1 = PAGE_ORDER[next] >= PAGE_ORDER[pageRef.current] ? 1 : -1
      // Navigating into Home from another tab skips the first-visit cut-in splash so Home glides straight in
      if (next === 'home' && pageRef.current !== 'home') {
        markHeroSplashSeen()
      }

      const doc = document as DocumentWithViewTransition
      const canUseVt =
        !prefersReducedRef.current &&
        typeof doc.startViewTransition === 'function' &&
        !document.hidden

      if (!canUseVt) {
        const root = document.documentElement
        try {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
        } catch {
          window.scrollTo(0, 0)
        }
        setNavDir(dir)
        if (!prefersReducedRef.current) {
          root.classList.add('is-route-gliding')
          if (routeGlideTimerRef.current !== null) {
            window.clearTimeout(routeGlideTimerRef.current)
          }
          routeGlideTimerRef.current = window.setTimeout(() => {
            routeGlideTimerRef.current = null
            root.classList.remove('is-route-gliding')
          }, 340)
          setFallbackAnimSeq(s => s + 1)
        }
        setPage(next)
        refreshAppleScroll()
        return
      }

      try {
        activeVtRef.current?.skipTransition?.()
      } catch {
        // Ignore if previous transition already settled
      }

      const token = ++vtTokenRef.current
      const root = document.documentElement
      const pinNavbar = window.scrollY < 48 || window.innerWidth < 1024
      root.classList.add('is-route-gliding')
      root.dataset.vtActive = '1'
      root.dataset.pageDir = dir > 0 ? 'forward' : 'back'
      root.dataset.vtNav = pinNavbar ? 'pinned' : 'scroll'

      try {
        const vt = doc.startViewTransition!(() => {
          // Scroll to top BEFORE mounting incoming page so above-the-fold ScrollReveal & AppleShowcaseStage measure at y=0
          try {
            window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
          } catch {
            window.scrollTo(0, 0)
          }
          root.style.backgroundColor = next === 'songs' || next === 'gallery' ? '#a288c7' : '#f5f5f7'
          flushSync(() => {
            setNavDir(dir)
            setPage(next)
          })
          refreshAppleScroll()
        })
        activeVtRef.current = vt
        vt.finished
          .catch(() => {})
          .finally(() => {
            if (vtTokenRef.current === token) {
              activeVtRef.current = null
              root.classList.remove('is-route-gliding')
              delete root.dataset.vtActive
              delete root.dataset.pageDir
              delete root.dataset.vtNav
            }
          })
      } catch {
        root.classList.remove('is-route-gliding')
        delete root.dataset.vtActive
        delete root.dataset.pageDir
        delete root.dataset.vtNav
        resetScrollInstant()
        setNavDir(dir)
        setFallbackAnimSeq(s => s + 1)
        setPage(next)
      }
    },
    [resetScrollInstant]
  )

  const navigate = useCallback(
    (next: PageRoute) => {
      const targetPath = next === 'home' ? '/' : next === 'not-found' ? '/404' : `/${next}`
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath)
      }
      if (next === pageRef.current) {
        // Already on this page — glide smoothly back to top
        try {
          window.scrollTo({ top: 0, behavior: prefersReducedRef.current ? 'auto' : 'smooth' })
        } catch {
          window.scrollTo(0, 0)
        }
        return
      }
      transitionToPage(next)
    },
    [transitionToPage]
  )

  useEffect(() => {
    document.title = PAGE_TITLES[page] || PAGE_TITLES.home
    if (!document.documentElement.classList.contains('ea-booting')) {
      document.documentElement.style.backgroundColor =
        page === 'songs' || page === 'gallery' ? '#a288c7' : '#f5f5f7'
    }

    const path = page === 'home' ? '/' : page === 'not-found' ? '/404' : `/${page}`
    const canonicalHref = `https://frontend-cdov.vercel.app${path}`
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = canonicalHref

    let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!robots) {
      robots = document.createElement('meta')
      robots.name = 'robots'
      document.head.appendChild(robots)
    }
    robots.content = page === 'not-found' ? 'noindex, nofollow' : 'index, follow'
  }, [page])

  useEffect(() => {
    const onPop = () => {
      const next = routeFromPath(window.location.pathname)
      transitionToPage(next)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [transitionToPage])

  const loadCatalog = useCallback(async (state?: { cancelled: boolean }) => {
    const startVersion = mutationVersionRef.current
    const res = await fetchBootstrap()
    if (state?.cancelled || mutationVersionRef.current !== startVersion) return

    if (res.source === 'api' || res.source === 'edge' || res.source === 'cache') {
      setSongs(sortByDisplayOrder(res.data.songs))
      setMerch(prev => {
        const nextPublic = res.data.merch
        if (!hasValidStoredToken()) return sortByDisplayOrder(nextPublic)
        const pubIds = new Set(nextPublic.map(m => m.id))
        const preservedDrafts = prev.filter(m => m.isDraft && !pubIds.has(m.id))
        return sortByDisplayOrder([...nextPublic, ...preservedDrafts])
      })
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
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return
      const delays = [3500, 8000, 14000, 22000]
      for (const waitMs of delays) {
        await new Promise(resolve => window.setTimeout(resolve, waitMs))
        if (state?.cancelled || mutationVersionRef.current !== startVersion) return
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return
        const direct = await fetchBootstrap({ timeoutMs: 20000 })
        if (state?.cancelled || mutationVersionRef.current !== startVersion) return
        if (direct.source === 'api' || direct.source === 'edge') {
          setSongs(sortByDisplayOrder(direct.data.songs))
          setMerch(prev => {
            const nextPublic = direct.data.merch
            if (!hasValidStoredToken()) return sortByDisplayOrder(nextPublic)
            const pubIds = new Set(nextPublic.map(m => m.id))
            const preservedDrafts = prev.filter(m => m.isDraft && !pubIds.has(m.id))
            return sortByDisplayOrder([...nextPublic, ...preservedDrafts])
          })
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
    const onOnline = () => {
      if (!state.cancelled) {
        void loadCatalog(state)
      }
    }
    window.addEventListener('online', onOnline)
    return () => {
      state.cancelled = true
      window.removeEventListener('online', onOnline)
    }
  }, [loadCatalog])

  // When signed in as admin, hydrate full merch catalog (including hidden drafts) for Admin Studio.
  // When signed out, strip any drafts from client memory immediately.
  useEffect(() => {
    if (!isAdminLoggedIn) {
      setMerch(prev => (prev.some(m => m.isDraft) ? prev.filter(m => !m.isDraft) : prev))
      return
    }
    let cancelled = false
    void fetchAdminMerch()
      .then(allMerch => {
        if (!cancelled && Array.isArray(allMerch)) {
          setMerch(sortByDisplayOrder(allMerch))
        }
      })
      .catch(() => {
        // Keep current public merch list if admin fetch fails transiently
      })
    return () => {
      cancelled = true
    }
  }, [isAdminLoggedIn])

  const publicMerch = useMemo(() => merch.filter(m => !m.isDraft), [merch])

  // Persist admin edits into localStorage (initial load is already cached inside fetchBootstrap)
  useEffect(() => {
    if (!hasRealSnapshot || mutationVersionRef.current === 0) return
    writeCachedSnapshot({
      songs,
      merch: publicMerch,
      upcomingEvents,
      galleryItems,
      siteCopy: siteCopy as unknown as Record<string, string>,
    })
  }, [hasRealSnapshot, songs, publicMerch, upcomingEvents, galleryItems, siteCopy])

  const homeSongs = useMemo(() => songs.filter(s => Boolean(s.featured)), [songs])
  const homeMerch = useMemo(() => publicMerch.filter(m => m.featured ?? true), [publicMerch])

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
      src: siteCopy.heroImageUrl || '/images/vtuber-model-hd.webp',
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
      sealing: nextCalendarStreamDate ? 'Sealing for next stream' : 'Hope you rest well',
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

  const isLavenderPage = page === 'songs' || page === 'gallery'
  const fallbackPageClass =
    fallbackAnimSeq > 0 && !prefersReducedMotion
      ? navDir > 0
        ? 'apple-page-fallback-fwd'
        : 'apple-page-fallback-back'
      : undefined

  const mainClassName = fallbackPageClass ? `${fallbackPageClass} outline-none` : 'outline-none'

  return (
    <LazyMotion features={domMax}>
      <div
        className={`min-h-screen text-[#1d1d1f] ${
          isLavenderPage ? 'bg-[#a288c7]' : 'bg-[#f5f5f7]'
        }`}
      >
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {PAGE_TITLES[page]}
        </div>

        {/* Razor-thin Apple-style Starlight scroll progress & directional route sweep hairline */}
        <AppleScrollProgress routeKey={page} navDir={navDir} />

        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-full focus:bg-[#1d1d1f] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#a288c7]"
        >
          Skip to content
        </a>

        {/* One unified, crystal-clear Apple navbar on EVERY page (Home, Songs, Merch, Gallery) */}
        <PageNavbar
          currentPage={page}
          onNavigate={navigate}
          onOpenAdmin={handleOpenAdmin}
          isAdminLoggedIn={isAdminLoggedIn}
        />

        {page === 'home' && (
          <main
            id="main-content"
            tabIndex={-1}
            key={`page-home-${fallbackAnimSeq}`}
            className={mainClassName}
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
            <UpcomingEventsSection
              events={upcomingEvents}
              siteCopy={siteCopy}
              isAdminLoggedIn={isAdminLoggedIn}
              onCreateEvent={handleCreateUpcomingEvent}
              onUpdateEvent={handleUpdateUpcomingEvent}
              onDeleteEvent={handleDeleteUpcomingEvent}
            />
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
            <MerchSection
              items={homeMerch}
              totalCount={merch.length}
              mode="home"
              dataSource={dataSource}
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
            <LiveScheduleSection
              siteCopy={siteCopy}
              bkkTodayKey={bkkTodayKey}
              isAdminLoggedIn={isAdminLoggedIn}
              onSaveScheduleEvents={handleSaveScheduleEvents}
              editMode={isAdminLoggedIn && editMode}
              onEditSection={handleEditScheduleCopy}
            />
            <BrandStrip onNavigate={navigate} />
          </main>
        )}

        {page === 'songs' && (
          <main
            id="main-content"
            tabIndex={-1}
            key={`page-songs-${fallbackAnimSeq}`}
            className={mainClassName}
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
              <BrandStrip onNavigate={navigate} />
          </main>
        )}

        {page === 'merch' && (
          <main
            id="main-content"
            tabIndex={-1}
            key={`page-merch-${fallbackAnimSeq}`}
            className={mainClassName}
          >
              <MerchSection
                items={publicMerch}
                mode="page"
                dataSource={dataSource}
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
              <BrandStrip onNavigate={navigate} />
          </main>
        )}

        {page === 'gallery' && (
          <main
            id="main-content"
            tabIndex={-1}
            key={`page-gallery-${fallbackAnimSeq}`}
            className={mainClassName}
          >
              <GallerySection
                items={galleryItems}
                siteCopy={siteCopy}
                isAdminLoggedIn={isAdminLoggedIn}
                onCreateItem={handleCreateGalleryItem}
                onUpdateItem={handleUpdateGalleryItem}
                onDeleteItem={handleDeleteGalleryItem}
              />
              <BrandStrip onNavigate={navigate} />
          </main>
        )}

        {page === 'not-found' && (
          <main
            id="main-content"
            tabIndex={-1}
            key={`page-404-${fallbackAnimSeq}`}
            className={mainClassName}
          >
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

        {sessionExpiredNotice && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border-2 border-[#a288c7] bg-[#1d1d1f]/95 px-4 py-2.5 text-xs font-semibold text-white shadow-[0_12px_32px_rgba(29,29,31,0.35)]"
          >
            <span>Admin session expired — sign in again.</span>
            <button
              type="button"
              onClick={() => {
                setSessionExpiredNotice(false)
                setAdminOpen(true)
              }}
              className="rounded-full bg-[#a288c7] px-3 py-1 text-[11px] font-bold text-white transition hover:bg-[#8f71ba]"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setSessionExpiredNotice(false)}
              aria-label="Dismiss session expired notice"
              className="rounded-full px-1.5 py-0.5 text-white/70 transition hover:text-white"
            >
              ×
            </button>
          </div>
        )}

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
          <AdminModal
            open={adminOpen}
            onClose={() => setAdminOpen(false)}
            songs={songs}
            merch={merch}
            galleryItems={galleryItems}
            onCreateGalleryItem={handleCreateGalleryItem}
            onUpdateGalleryItem={handleUpdateGalleryItem}
            onDeleteGalleryItem={handleDeleteGalleryItem}
            onReorderGallery={handleReorderGallery}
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
              if (!loggedIn) {
                setEditMode(false)
                setMerch(prev => prev.filter(m => !m.isDraft))
              }
            }}
            onCatalogUpdated={async () => {
              await loadCatalog()
              if (hasValidStoredToken()) {
                try {
                  const allMerch = await fetchAdminMerch()
                  if (Array.isArray(allMerch)) setMerch(sortByDisplayOrder(allMerch))
                } catch {
                  // Ignore transient admin refresh failure
                }
              }
            }}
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
        )}
      </div>
    </LazyMotion>
  )
}

export default App
