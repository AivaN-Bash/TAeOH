import { useEffect, useRef, useState } from 'react'
import { m } from 'motion/react'
import {
  CalendarIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  HistoryIcon,
  HomeIcon,
  ImageIcon,
  LayersIcon,
  LockIcon,
  LogOutIcon,
  MailIcon,
  MinusIcon,
  MonitorIcon,
  Music2Icon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SaveIcon,
  SearchIcon,
  ShoppingBagIcon,
  SlidersHorizontalIcon,
  SmartphoneIcon,
  SparklesIcon,
  TabletIcon,
  Trash2Icon,
  TypeIcon,
  XIcon,
} from 'lucide-react'
import { TaeohLogo } from '@/components/TaeohLogo'
import { GalleryArtworkStudio, getGalleryFraming, getGalleryImageStyle } from '@/components/GalleryArtworkStudio'
import { PhotoUploader } from '@/components/PhotoUploader'
import { TypedDateInput } from '@/components/TypedDateInput'
import { computeGalleryBentoLayout, normalizeCardSize, normalizeFrameTone } from '@/lib/galleryLayout'
import {
  buildHeroLayoutPatch,
  DEFAULT_GALLERY_PLACEHOLDERS,
  DEFAULT_HERO_STAGE_LAYOUT,
  DEFAULT_SITE_COPY,
  detectHeroViewport,
  isHeroLayoutCustomized,
  parseHeroLayouts,
  parseScheduleEvents,
  type HeroStageLayout,
  type HeroViewport,
  type ScheduleEvent,
  type SiteCopy,
  type SiteCopySection,
  type StreamCategory,
} from '@/data/siteCopy'
import {
  createMerch,
  createSong,
  deleteMerch,
  deleteSong,
  fetchYouTubeMeta,
  loginAdmin,
  prewarmBackend,
  saveSiteCopy,
  setMerchDraft,
  setStoredToken,
  toggleMerchFeatured,
  toggleSongFeatured,
  updateMerch,
  updateMerchOrder,
  updateSong,
  updateSongOrder,
} from '@/lib/api'
import {
  MERCH_CATEGORIES,
  resolveMerchCategories,
  resolveMerchStatuses,
} from '@/components/MerchSection'
import type {
  GalleryCardSize,
  GalleryFrameTone,
  GalleryItem,
  GalleryItemPayload,
  MerchCategory,
  MerchItem,
  MerchStatus,
  Song,
  SongCategory,
} from '@/types'

const MERCH_STATUS_OPTIONS: readonly { id: MerchStatus; label: string }[] = [
  { id: 'AVAILABLE', label: 'In Stock' },
  { id: 'PRE_ORDER', label: 'Pre-Order Open' },
  { id: 'LIMITED', label: 'Limited Edition' },
  { id: 'COMING_SOON', label: 'Coming Soon' },
  { id: 'SOLD_OUT', label: 'Sold Out' },
]

interface AdminModalProps {
  open: boolean
  onClose: () => void
  songs: Song[]
  merch: MerchItem[]
  galleryItems?: GalleryItem[]
  onCreateGalleryItem?: (payload: GalleryItemPayload) => Promise<GalleryItem>
  onUpdateGalleryItem?: (id: string, payload: GalleryItemPayload) => Promise<GalleryItem>
  onDeleteGalleryItem?: (id: string) => Promise<void>
  onReorderGallery?: (id: string, displayOrder: number) => Promise<void>
  merchCategories?: string[]
  onSaveMerchCategories?: (nextCategories: string[], deletedCategory?: string) => Promise<number>
  siteCopy: SiteCopy
  onSiteCopyChange: (next: SiteCopy) => void
  editMode: boolean
  onToggleEditMode: () => void
  initialTab: 'songs' | 'merch' | 'gallery' | 'copy' | null
  onClearInitialTab: () => void
  initialCreateTab?: 'songs' | 'merch' | null
  onClearInitialCreateTab?: () => void
  initialEditSongId?: number | null
  onClearInitialEditSong?: () => void
  initialEditMerchId?: number | null
  onClearInitialEditMerch?: () => void
  initialCopySection: SiteCopySection | null
  onClearInitialCopySection: () => void
  isLoggedIn: boolean
  onAuthChange: (loggedIn: boolean) => void
  onCatalogUpdated: () => Promise<void>
  onLocalSongAdd: (song: Song) => void
  onLocalSongUpdate: (song: Song) => void
  onLocalSongDelete: (id: number) => void
  onLocalSongToggleHome: (id: number, featured: boolean) => void
  onLocalSongOrderChange: (id: number, displayOrder: number) => void
  onLocalMerchAdd: (item: MerchItem) => void
  onLocalMerchUpdate: (item: MerchItem) => void
  onLocalMerchDelete: (id: number) => void
  onLocalMerchToggleHome: (id: number, featured: boolean) => void
  onLocalMerchOrderChange: (id: number, displayOrder: number) => void
  dataSource: 'api' | 'local'
}

/** Compact inline number input for instant display-order swapping (1 = first) */
function OrderNumberInput({
  value,
  max,
  label,
  disabled = false,
  onCommit,
}: {
  value: number
  max: number
  label: string
  disabled?: boolean
  onCommit: (nextOrder: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  const [lastProp, setLastProp] = useState(value)

  if (value !== lastProp) {
    setLastProp(value)
    setDraft(String(value))
  }

  const commit = () => {
    if (disabled) return
    const parsed = parseInt(draft, 10)
    if (!Number.isFinite(parsed) || parsed < 1) {
      setDraft(String(value))
      return
    }
    const clamped = Math.min(Math.max(1, max), parsed)
    setDraft(String(clamped))
    if (clamped !== value) {
      onCommit(clamped)
    }
  }

  return (
    <label
      className={`flex shrink-0 items-center gap-0.5 rounded-xl border border-[#1d1d1f]/12 bg-white px-2 py-1 text-[11px] font-semibold text-[#6e6e73] transition focus-within:border-[#a288c7] focus-within:text-[#6f5894] ${
        disabled ? 'opacity-50' : ''
      }`}
      title={`Swap position for ${label} (1–${max})`}
    >
      <span className="select-none">#</span>
      <input
        type="number"
        min={1}
        max={Math.max(1, max)}
        disabled={disabled}
        aria-label={`Display order for ${label}`}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            setDraft(String(value))
            e.currentTarget.blur()
          }
        }}
        className="w-8 bg-transparent text-center text-[12px] font-bold text-[#1d1d1f] tabular-nums focus:outline-none disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </label>
  )
}

/** Extracts a YouTube Video ID from a full URL or raw ID */
function extractYoutubeId(input: string): string {
  const trimmed = input.trim()
  const match = trimmed.match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/)([a-zA-Z0-9_-]{11})/)
  return match ? match[1] : trimmed
}

export function AdminModal({
  open,
  onClose,
  songs,
  merch,
  galleryItems = [],
  onCreateGalleryItem,
  onUpdateGalleryItem,
  onDeleteGalleryItem,
  onReorderGallery,
  merchCategories: propMerchCategories,
  onSaveMerchCategories,
  siteCopy,
  onSiteCopyChange,
  editMode,
  onToggleEditMode,
  initialTab,
  onClearInitialTab,
  initialCreateTab,
  onClearInitialCreateTab,
  initialEditSongId,
  onClearInitialEditSong,
  initialEditMerchId,
  onClearInitialEditMerch,
  initialCopySection,
  onClearInitialCopySection,
  isLoggedIn,
  onAuthChange,
  onCatalogUpdated,
  onLocalSongAdd,
  onLocalSongUpdate,
  onLocalSongDelete,
  onLocalSongToggleHome,
  onLocalSongOrderChange,
  onLocalMerchAdd,
  onLocalMerchUpdate,
  onLocalMerchDelete,
  onLocalMerchToggleHome,
  onLocalMerchOrderChange,
  dataSource,
}: AdminModalProps) {
  const [tab, setTab] = useState<'songs' | 'merch' | 'gallery' | 'copy'>('songs')
  const [copySection, setCopySection] = useState<SiteCopySection>('hero')
  const [copyPage, setCopyPage] = useState<'menu' | 'detail'>('menu')
  const [copyDraft, setCopyDraft] = useState<SiteCopy>(siteCopy)
  const [previousCopy, setPreviousCopy] = useState<SiteCopy | null>(() => {
    try {
      const raw = localStorage.getItem('taeoh_site_copy_prev')
      return raw ? (JSON.parse(raw) as SiteCopy) : null
    } catch {
      return null
    }
  })
  const [view, setView] = useState<'form' | 'list'>('list')
  const [editingSongId, setEditingSongId] = useState<number | null>(null)
  const [editingMerchId, setEditingMerchId] = useState<number | null>(null)
  const [editingGalleryItem, setEditingGalleryItem] = useState<GalleryItem | null>(null)
  const [gallerySaving, setGallerySaving] = useState(false)
  const [confirmDeleteGalleryId, setConfirmDeleteGalleryId] = useState<string | null>(null)
  const [confirmDeleteSongId, setConfirmDeleteSongId] = useState<number | null>(null)
  const [confirmDeleteMerchId, setConfirmDeleteMerchId] = useState<number | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false)
  const [songManageQuery, setSongManageQuery] = useState('')
  const [merchManageQuery, setMerchManageQuery] = useState('')
  const [showStagePosition, setShowStagePosition] = useState(false)
  const [stageViewport, setStageViewport] = useState<HeroViewport>(() => detectHeroViewport())

  // Live Schedule event draft state
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [eventTime, setEventTime] = useState('21:00')
  const [eventTitle, setEventTitle] = useState('')
  const [eventCategory, setEventCategory] = useState<StreamCategory>('Game')
  const [eventPlatform, setEventPlatform] = useState<'YouTube' | 'Twitch'>('YouTube')

  useEffect(() => {
    if (open) {
      prewarmBackend()
      setCopyDraft(siteCopy)
      setStageViewport(detectHeroViewport())
      if (initialEditSongId !== undefined && initialEditSongId !== null) {
        const target = songs.find(s => s.id === initialEditSongId)
        if (target) {
          setErrorMsg(null)
          setStatusMsg(null)
          setTab('songs')
          setEditingSongId(target.id)
          setTitle(target.title)
          setArtist(target.artist)
          setDuration(target.duration)
          setYoutubeInput(target.youtubeId)
          setCoverUrl(target.coverUrl)
          setSelectedCategories(target.categories.length > 0 ? target.categories : ['cover'])
          setSongShowOnHome(Boolean(target.featured))
          setSongOrder(target.displayOrder && target.displayOrder > 0 ? String(target.displayOrder) : '')
          setSongReleaseYear(target.releaseYear ?? null)
          setSongReleaseDate(target.releaseDate ?? '')
          setYtHint(null)
          // Auto-fetch releaseDate from YouTube if this existing song doesn't have one saved yet
          lastFetchedYtIdRef.current = target.releaseDate ? target.youtubeId : ''
          autoFilledRef.current = { title: '', coverUrl: '' }
          setView('form')
        } else {
          setTab('songs')
          setView('list')
        }
        onClearInitialEditSong?.()
        return
      }
      if (initialEditMerchId !== undefined && initialEditMerchId !== null) {
        const target = merch.find(m => m.id === initialEditMerchId)
        if (target) {
          setErrorMsg(null)
          setStatusMsg(null)
          setTab('merch')
          setEditingMerchId(target.id)
          setConfirmDelete(false)
          setMerchName(target.name)
          setEditionLabel(target.editionLabel)
          setMerchSelectedCategories(resolveMerchCategories(target, activeMerchCategories))
          setMerchDesc(target.description)
          setPrice(target.price)
          setMerchSelectedStatuses(resolveMerchStatuses(target))
          setMerchImageUrl(target.imageUrl)
          setGoogleFormUrl(target.googleFormUrl)
          setMerchShowOnHome(target.featured ?? true)
          setMerchOrder(target.displayOrder && target.displayOrder > 0 ? String(target.displayOrder) : '')
          setView('form')
        } else {
          setTab('merch')
          setView('list')
        }
        onClearInitialEditMerch?.()
        return
      }
      if (initialCreateTab === 'songs') {
        setErrorMsg(null)
        setStatusMsg(null)
        setTab('songs')
        setEditingSongId(null)
        setConfirmDelete(false)
        setTitle('')
        setArtist('TAeOH')
        setDuration('3:45')
        setYoutubeInput('')
        setCoverUrl('')
        setSelectedCategories(['cover', 'taeoh'])
        setSongShowOnHome(true)
        setSongOrder('')
        setSongReleaseYear(null)
        setSongReleaseDate('')
        setYtHint(null)
        lastFetchedYtIdRef.current = ''
        autoFilledRef.current = { title: '', coverUrl: '' }
        setView('form')
        onClearInitialCreateTab?.()
        return
      }
      if (initialCreateTab === 'merch') {
        setErrorMsg(null)
        setStatusMsg(null)
        setTab('merch')
        setEditingMerchId(null)
        setConfirmDelete(false)
        setMerchName('')
        setEditionLabel('LIMITED EDITION')
        setMerchSelectedCategories([activeMerchCategories[0] || 'Collectibles'])
        setMerchDesc('')
        setPrice('฿290 THB')
        setMerchSelectedStatuses(['PRE_ORDER'])
        setMerchImageUrl('')
        setGoogleFormUrl('')
        setMerchShowOnHome(true)
        setMerchOrder('')
        setView('form')
        onClearInitialCreateTab?.()
        return
      }
      if (initialTab) {
        setTab(initialTab)
        if (initialTab !== 'copy') setView('list')
        else if (!initialCopySection) setCopyPage('menu')
        onClearInitialTab()
      }
      if (initialCopySection) {
        setTab('copy')
        setCopySection(initialCopySection)
        setCopyPage('detail')
        onClearInitialCopySection()
      }
    }
  }, [
    open,
    siteCopy,
    songs,
    merch,
    initialTab,
    onClearInitialTab,
    initialCreateTab,
    onClearInitialCreateTab,
    initialEditSongId,
    onClearInitialEditSong,
    initialEditMerchId,
    onClearInitialEditMerch,
    initialCopySection,
    onClearInitialCopySection,
  ])

  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Song form state
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('TAeOH')
  const [duration, setDuration] = useState('3:45')
  const [youtubeInput, setYoutubeInput] = useState('')
  const [coverUrl, setCoverUrl] = useState('')
  const [selectedCategories, setSelectedCategories] = useState<SongCategory[]>(['cover', 'taeoh'])
  const [songShowOnHome, setSongShowOnHome] = useState(true)
  const [songOrder, setSongOrder] = useState('')
  const [songReleaseYear, setSongReleaseYear] = useState<number | null>(null)
  const [songReleaseDate, setSongReleaseDate] = useState('')
  const [ytFetching, setYtFetching] = useState(false)
  const [ytHint, setYtHint] = useState<string | null>(null)
  const lastFetchedYtIdRef = useRef<string>('')
  const autoFilledRef = useRef<{ title: string; coverUrl: string }>({ title: '', coverUrl: '' })

  const applyYouTubeMeta = (meta: {
    duration: string
    releaseYear: number | null
    releaseDate?: string
    title: string
    thumbnailUrl: string
  }) => {
    if (meta.duration) setDuration(meta.duration)
    if (meta.releaseYear) setSongReleaseYear(meta.releaseYear)
    const cleanDate = meta.releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(meta.releaseDate.trim())
      ? meta.releaseDate.trim()
      : ''
    if (cleanDate) {
      setSongReleaseDate(cleanDate)
    }
    if (meta.title) {
      setTitle(prev => {
        if (!prev.trim() || prev === autoFilledRef.current.title) {
          autoFilledRef.current.title = meta.title
          return meta.title
        }
        return prev
      })
    }
    if (meta.thumbnailUrl) {
      setCoverUrl(prev => {
        if (!prev.trim() || prev === autoFilledRef.current.coverUrl) {
          autoFilledRef.current.coverUrl = meta.thumbnailUrl
          return meta.thumbnailUrl
        }
        return prev
      })
    }
    if (meta.duration && cleanDate) {
      setYtHint(`Auto-filled ${meta.duration} · ${cleanDate}`)
    } else if (meta.duration) {
      setYtHint(`Auto-filled length ${meta.duration}`)
    } else if (cleanDate) {
      setYtHint(`Auto-filled publish date ${cleanDate}`)
    } else if (meta.title) {
      setYtHint('Auto-filled title & cover (enter length & date manually)')
    } else {
      setYtHint(null)
    }
  }

  // Auto-fetch YouTube duration & metadata whenever a new YouTube URL / 11-char ID is pasted
  useEffect(() => {
    if (!open || !isLoggedIn || tab !== 'songs' || view !== 'form') return
    const cleanId = extractYoutubeId(youtubeInput)
    if (!/^[a-zA-Z0-9_-]{11}$/.test(cleanId)) return
    if (cleanId === lastFetchedYtIdRef.current) return

    let cancelled = false
    const timer = window.setTimeout(async () => {
      lastFetchedYtIdRef.current = cleanId
      setYtFetching(true)
      setYtHint(null)
      try {
        const meta = await fetchYouTubeMeta(cleanId)
        if (cancelled) return
        applyYouTubeMeta(meta)
      } catch {
        if (!cancelled) {
          setYtHint('Could not auto-detect length — you can enter it manually.')
        }
      } finally {
        if (!cancelled) setYtFetching(false)
      }
    }, 400)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [open, isLoggedIn, tab, view, youtubeInput])

  // Merch form state
  const [merchName, setMerchName] = useState('')
  const [editionLabel, setEditionLabel] = useState('LIMITED EDITION')
  const [merchSelectedCategories, setMerchSelectedCategories] = useState<MerchCategory[]>(['Collectibles'])
  const [merchDesc, setMerchDesc] = useState('')
  const [price, setPrice] = useState('฿290 THB')
  const [merchSelectedStatuses, setMerchSelectedStatuses] = useState<MerchStatus[]>(['PRE_ORDER'])
  const [merchImageUrl, setMerchImageUrl] = useState('')
  const [googleFormUrl, setGoogleFormUrl] = useState('')
  const [merchIsDraft, setMerchIsDraft] = useState(false)
  const [merchShowOnHome, setMerchShowOnHome] = useState(true)
  const [merchOrder, setMerchOrder] = useState('')
  const [newMerchTypeInput, setNewMerchTypeInput] = useState('')
  const [savingTypes, setSavingTypes] = useState(false)

  const activeMerchCategories = propMerchCategories && propMerchCategories.length > 0
    ? propMerchCategories
    : [...MERCH_CATEGORIES]

  const toggleMerchStatusPill = (st: MerchStatus) => {
    setMerchSelectedStatuses(prev => {
      if (prev.includes(st)) {
        return prev.length > 1 ? prev.filter(x => x !== st) : prev
      }
      if (prev.length >= 3) return prev
      return [...prev, st]
    })
  }

  const toggleMerchCategoryPill = (cat: MerchCategory) => {
    setMerchSelectedCategories(prev => {
      const exists = prev.some(c => c.toLowerCase() === cat.toLowerCase())
      if (exists) {
        return prev.length > 1 ? prev.filter(c => c.toLowerCase() !== cat.toLowerCase()) : prev
      }
      if (prev.length >= 3) return prev
      return [...prev, cat]
    })
  }

  const hasCopyChanges = JSON.stringify(copyDraft) !== JSON.stringify(siteCopy)

  const hasUnsavedSongForm = (() => {
    if (!isLoggedIn || tab !== 'songs' || view !== 'form') return false
    if (editingSongId !== null) {
      const orig = songs.find(s => s.id === editingSongId)
      if (!orig) return title.trim().length > 0 || youtubeInput.trim().length > 0
      const origCats = orig.categories.length > 0 ? orig.categories : ['cover']
      const origOrder = orig.displayOrder && orig.displayOrder > 0 ? String(orig.displayOrder) : ''
      return (
        title !== orig.title ||
        artist !== orig.artist ||
        duration !== orig.duration ||
        youtubeInput !== orig.youtubeId ||
        coverUrl !== orig.coverUrl ||
        Boolean(songShowOnHome) !== Boolean(orig.featured) ||
        songOrder !== origOrder ||
        songReleaseDate !== (orig.releaseDate ?? '') ||
        JSON.stringify([...selectedCategories].sort()) !== JSON.stringify([...origCats].sort())
      )
    }
    return (
      title.trim().length > 0 ||
      youtubeInput.trim().length > 0 ||
      coverUrl.trim().length > 0 ||
      songOrder.trim().length > 0 ||
      songReleaseDate.trim().length > 0 ||
      artist.trim() !== 'TAeOH' ||
      duration.trim() !== '3:45'
    )
  })()

  const hasUnsavedMerchForm = (() => {
    if (!isLoggedIn || tab !== 'merch' || view !== 'form') return false
    if (editingMerchId !== null) {
      const orig = merch.find(m => m.id === editingMerchId)
      if (!orig) return merchName.trim().length > 0 || merchDesc.trim().length > 0
      const origOrder = orig.displayOrder && orig.displayOrder > 0 ? String(orig.displayOrder) : ''
      const origCats = resolveMerchCategories(orig, activeMerchCategories)
      const origStatuses = resolveMerchStatuses(orig)
      return (
        merchName !== orig.name ||
        editionLabel !== orig.editionLabel ||
        merchDesc !== orig.description ||
        price !== orig.price ||
        merchImageUrl !== orig.imageUrl ||
        googleFormUrl !== orig.googleFormUrl ||
        merchShowOnHome !== (orig.featured ?? true) ||
        merchOrder !== origOrder ||
        JSON.stringify([...merchSelectedCategories].sort()) !== JSON.stringify([...origCats].sort()) ||
        JSON.stringify([...merchSelectedStatuses].sort()) !== JSON.stringify([...origStatuses].sort())
      )
    }
    return (
      merchName.trim().length > 0 ||
      merchDesc.trim().length > 0 ||
      merchImageUrl.trim().length > 0 ||
      googleFormUrl.trim().length > 0 ||
      merchOrder.trim().length > 0 ||
      price.trim() !== '฿290 THB' ||
      editionLabel.trim() !== 'LIMITED EDITION'
    )
  })()

  const hasUnsavedScheduleDraft =
    isLoggedIn && tab === 'copy' && copyPage === 'detail' && copySection === 'schedule' && eventTitle.trim().length > 0

  const hasUnsavedChanges =
    isLoggedIn && (hasCopyChanges || hasUnsavedSongForm || hasUnsavedMerchForm || hasUnsavedScheduleDraft)

  const clearInlineDeleteConfirms = () => {
    setConfirmDeleteSongId(null)
    setConfirmDeleteMerchId(null)
    setConfirmDeleteGalleryId(null)
    setConfirmDelete(false)
  }

  const performClose = () => {
    setConfirmDiscardOpen(false)
    clearInlineDeleteConfirms()
    onClose()
  }

  const requestClose = () => {
    if (hasUnsavedChanges) {
      setConfirmDiscardOpen(true)
      return
    }
    performClose()
  }

  const requestCloseRef = useRef(requestClose)
  requestCloseRef.current = requestClose
  const confirmDiscardOpenRef = useRef(confirmDiscardOpen)
  confirmDiscardOpenRef.current = confirmDiscardOpen

  // Lock body scroll while open and clear transient confirmation states on close
  useEffect(() => {
    if (!open) {
      setConfirmDiscardOpen(false)
      setConfirmDeleteSongId(null)
      setConfirmDeleteMerchId(null)
      setConfirmDeleteGalleryId(null)
      setConfirmDelete(false)
      return
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [open])

  // Auto-dismiss discard confirmation if changes are saved or reverted
  useEffect(() => {
    if (!hasUnsavedChanges && confirmDiscardOpen) {
      setConfirmDiscardOpen(false)
    }
  }, [hasUnsavedChanges, confirmDiscardOpen])

  // Escape key closes modal while respecting dirty state
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      if (confirmDiscardOpenRef.current) {
        setConfirmDiscardOpen(false)
        return
      }
      requestCloseRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  if (!open) return null

  const resetSongForm = () => {
    setEditingSongId(null)
    setConfirmDelete(false)
    setTitle('')
    setArtist('TAeOH')
    setDuration('3:45')
    setYoutubeInput('')
    setCoverUrl('')
    setSelectedCategories(['cover', 'taeoh'])
    setSongShowOnHome(true)
    setSongOrder('')
    setSongReleaseYear(null)
    setSongReleaseDate('')
    setYtHint(null)
    lastFetchedYtIdRef.current = ''
    autoFilledRef.current = { title: '', coverUrl: '' }
  }

  const resetMerchForm = () => {
    setEditingMerchId(null)
    setConfirmDelete(false)
    setMerchName('')
    setEditionLabel('LIMITED EDITION')
    setMerchSelectedCategories([activeMerchCategories[0] || 'Collectibles'])
    setMerchDesc('')
    setPrice('฿290 THB')
    setMerchSelectedStatuses(['PRE_ORDER'])
    setMerchImageUrl('')
    setGoogleFormUrl('')
    setMerchIsDraft(false)
    setMerchShowOnHome(true)
    setMerchOrder('')
  }

  const startEditSong = (song: Song) => {
    setErrorMsg(null)
    setStatusMsg(null)
    setConfirmDelete(false)
    setTab('songs')
    setEditingSongId(song.id)
    setTitle(song.title)
    setArtist(song.artist)
    setDuration(song.duration)
    setYoutubeInput(song.youtubeId)
    setCoverUrl(song.coverUrl)
    setSelectedCategories(song.categories.length > 0 ? song.categories : ['cover'])
    setSongShowOnHome(Boolean(song.featured))
    setSongOrder(song.displayOrder && song.displayOrder > 0 ? String(song.displayOrder) : '')
    setSongReleaseYear(song.releaseYear ?? null)
    setSongReleaseDate(song.releaseDate ?? '')
    setYtHint(null)
    // Auto-fetch releaseDate from YouTube if this existing song doesn't have one saved yet
    lastFetchedYtIdRef.current = song.releaseDate ? song.youtubeId : ''
    autoFilledRef.current = { title: '', coverUrl: '' }
    setView('form')
  }

  const startEditMerch = (item: MerchItem) => {
    setErrorMsg(null)
    setStatusMsg(null)
    setConfirmDelete(false)
    setTab('merch')
    setEditingMerchId(item.id)
    setMerchName(item.name)
    setEditionLabel(item.editionLabel)
    setMerchSelectedCategories(resolveMerchCategories(item, activeMerchCategories))
    setMerchDesc(item.description)
    setPrice(item.price)
    setMerchSelectedStatuses(resolveMerchStatuses(item))
    setMerchImageUrl(item.imageUrl)
    setGoogleFormUrl(item.googleFormUrl)
    setMerchIsDraft(Boolean(item.isDraft))
    setMerchShowOnHome(item.featured ?? true)
    setMerchOrder(item.displayOrder && item.displayOrder > 0 ? String(item.displayOrder) : '')
    setView('form')
  }

  const toggleCategory = (cat: SongCategory) => {
    setSelectedCategories(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    )
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setStatusMsg(null)
    setLoading(true)
    try {
      await loginAdmin(username, password)
      onAuthChange(true)
      setStatusMsg('Signed in successfully.')
      setPassword('')
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      if (msg.includes('429')) {
        setErrorMsg('Too many login attempts — please wait a few minutes and try again.')
      } else if (msg.includes('401') || msg.includes('403')) {
        setErrorMsg('Wrong username or password. Please try again.')
      } else {
        setErrorMsg('Server is waking up — please wait a moment and try again.')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    setStoredToken(null)
    onAuthChange(false)
    setStatusMsg(null)
    setErrorMsg(null)
  }

  const handleSaveSong = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setStatusMsg(null)

    const finalCover = coverUrl || '/images/Song_1.jpg'
    const cleanYoutubeId = extractYoutubeId(youtubeInput)
    const cats: SongCategory[] = selectedCategories.length > 0 ? selectedCategories : ['cover']

    const existingSong = editingSongId !== null ? songs.find(s => s.id === editingSongId) : undefined
    const parsedOrder = songOrder.trim() ? parseInt(songOrder.trim(), 10) : undefined
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(songReleaseDate.trim()) ? songReleaseDate.trim() : ''
    const yearFromDate = cleanDate ? parseInt(cleanDate.slice(0, 4), 10) : null
    const payload = {
      title,
      artist,
      duration,
      youtubeId: cleanYoutubeId,
      coverUrl: finalCover,
      categories: cats,
      releaseYear: yearFromDate ?? songReleaseYear ?? existingSong?.releaseYear ?? new Date().getFullYear(),
      releaseDate: cleanDate,
      featured: songShowOnHome,
      ...(parsedOrder && parsedOrder >= 1 && parsedOrder <= 9999 ? { displayOrder: parsedOrder } : {}),
    }

    setLoading(true)
    try {
      if (editingSongId !== null) {
        const updated = await updateSong(editingSongId, payload)
        onLocalSongUpdate(updated)
        setStatusMsg('Song updated — live for all visitors!')
      } else {
        const created = await createSong(payload)
        onLocalSongAdd(created)
        setStatusMsg('Song published — live for all visitors!')
      }
      resetSongForm()
      setView('list')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('401') || msg.includes('403')) onAuthChange(false)
      setErrorMsg(`Could not save song (${msg})`)
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteSong = async (id: number) => {
    setErrorMsg(null)
    setStatusMsg(null)
    onLocalSongDelete(id)
    try {
      await deleteSong(id)
      setStatusMsg('Song deleted.')
    } catch {
      void onCatalogUpdated()
      setErrorMsg('Could not delete song from database.')
    }
  }

  const handleToggleSongHome = async (song: Song) => {
    const next = !song.featured
    setErrorMsg(null)
    setStatusMsg(null)
    onLocalSongToggleHome(song.id, next)
    try {
      const updated = await toggleSongFeatured(song.id, next)
      onLocalSongUpdate(updated)
      setStatusMsg(next ? 'Pinned to Display — live for all visitors!' : 'Hidden from Display — live for all visitors!')
    } catch {
      onLocalSongToggleHome(song.id, !next)
      setErrorMsg('Could not save to database. Please sign in again or wait a moment for the API to wake up.')
    }
  }

  const handleSongOrderChange = async (song: Song, nextOrder: number) => {
    const prevOrder = song.displayOrder && song.displayOrder > 0 ? song.displayOrder : song.id
    setErrorMsg(null)
    setStatusMsg(null)
    onLocalSongOrderChange(song.id, nextOrder)
    try {
      await updateSongOrder(song.id, nextOrder)
      setStatusMsg(`Order updated to #${nextOrder} — live for all visitors!`)
    } catch (err) {
      onLocalSongOrderChange(song.id, prevOrder)
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('401') || msg.includes('403')) onAuthChange(false)
      setErrorMsg(`Could not update order (${msg})`)
    }
  }

  const handleSaveMerch = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setStatusMsg(null)

    const finalImg = merchImageUrl || '/images/Merch_1.jpg'
    const parsedOrder = merchOrder.trim() ? parseInt(merchOrder.trim(), 10) : undefined
    const cleanCats = merchSelectedCategories.length > 0 ? merchSelectedCategories.slice(0, 3) : ['Collectibles']
    const cleanStatuses: MerchStatus[] =
      merchSelectedStatuses.length > 0 ? merchSelectedStatuses.slice(0, 3) : ['PRE_ORDER']
    const primaryStatus: MerchStatus = cleanStatuses.includes('SOLD_OUT')
      ? 'SOLD_OUT'
      : cleanStatuses.includes('COMING_SOON')
        ? 'COMING_SOON'
        : cleanStatuses.includes('LIMITED')
          ? 'LIMITED'
          : cleanStatuses[0]
    const payload = {
      name: merchName,
      editionLabel,
      category: cleanCats[0],
      categories: cleanCats,
      description: merchDesc,
      price,
      status: primaryStatus,
      statuses: cleanStatuses,
      imageUrl: finalImg,
      googleFormUrl,
      isDraft: merchIsDraft,
      featured: merchIsDraft ? false : merchShowOnHome,
      ...(parsedOrder && !merchIsDraft && parsedOrder >= 1 && parsedOrder <= 9999
        ? { displayOrder: parsedOrder }
        : {}),
    }

    setLoading(true)
    try {
      if (editingMerchId !== null) {
        const updated = await updateMerch(editingMerchId, payload)
        onLocalMerchUpdate(updated)
        if (parsedOrder) void onCatalogUpdated()
        setStatusMsg(
          updated.isDraft
            ? 'Merch saved as Draft (hidden from visitors).'
            : 'Merch updated — live for all visitors!'
        )
      } else {
        const created = await createMerch(payload)
        onLocalMerchAdd(created)
        if (parsedOrder) void onCatalogUpdated()
        setStatusMsg(
          created.isDraft
            ? 'Draft saved — hidden until you publish it.'
            : 'Merch published — live for all visitors!'
        )
      }
      resetMerchForm()
      setView('list')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('401') || msg.includes('403')) onAuthChange(false)
      setErrorMsg(`Could not save merch (${msg})`)
    } finally {
      setLoading(false)
    }
  }

  const handleMerchOrderChange = async (item: MerchItem, nextOrder: number) => {
    const prevOrder = item.displayOrder && item.displayOrder > 0 ? item.displayOrder : item.id
    setErrorMsg(null)
    setStatusMsg(null)
    onLocalMerchOrderChange(item.id, nextOrder)
    try {
      await updateMerchOrder(item.id, nextOrder)
      setStatusMsg(`Order updated to #${nextOrder} — live for all visitors!`)
    } catch (err) {
      onLocalMerchOrderChange(item.id, prevOrder)
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('401') || msg.includes('403')) onAuthChange(false)
      setErrorMsg(`Could not update order (${msg})`)
    }
  }

  const snapshotPreviousCopy = (snapshot: SiteCopy) => {
    setPreviousCopy(snapshot)
    try {
      localStorage.setItem('taeoh_site_copy_prev', JSON.stringify(snapshot))
    } catch {
      // Ignore storage quota errors
    }
  }

  const handleSaveSiteCopy = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setStatusMsg(null)

    // Only transmit keys that actually changed (avoids re-uploading large JSON/image fields)
    const payload: Record<string, string> = {}
    for (const [k, v] of Object.entries(copyDraft)) {
      if (v !== siteCopy[k as keyof SiteCopy]) {
        payload[k] = v
      }
    }
    if (typeof payload.dropAlertUrl === 'string') {
      const trimmedUrl = payload.dropAlertUrl.trim()
      if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
        setErrorMsg('Drop Alerts link must start with https:// or http://')
        return
      }
      payload.dropAlertUrl = trimmedUrl
    }
    if (Object.keys(payload).length === 0) {
      setStatusMsg('No changes to save.')
      return
    }

    const previous = { ...siteCopy }
    const nextCopy: SiteCopy = { ...copyDraft, ...payload }
    snapshotPreviousCopy(previous)
    setCopyDraft(nextCopy)
    onSiteCopyChange(nextCopy)
    setLoading(true)
    try {
      await saveSiteCopy(payload)
      setStatusMsg('Site text updated — live for all visitors!')
    } catch (err) {
      onSiteCopyChange(previous)
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('401') || msg.includes('403')) onAuthChange(false)
      setErrorMsg(`Could not save site text (${msg})`)
    } finally {
      setLoading(false)
    }
  }

  const handleLoadPreviousCopy = () => {
    setErrorMsg(null)
    const hasUnsavedChanges = JSON.stringify(copyDraft) !== JSON.stringify(siteCopy)
    if (hasUnsavedChanges) {
      setCopyDraft({ ...siteCopy })
      setStatusMsg('Restored your currently live text.')
      return
    }
    if (previousCopy) {
      setCopyDraft({ ...previousCopy })
      setStatusMsg('Loaded previous saved text — click Save Site Text to publish.')
    }
  }

  const handleResetAllToDefault = () => {
    setErrorMsg(null)
    snapshotPreviousCopy({ ...copyDraft })
    setCopyDraft({ ...DEFAULT_SITE_COPY })
    setStatusMsg('Reset all text to default — click Save Site Text to publish (or Load Previous to undo).')
  }

  const updateStageDeviceLayout = (patch: Partial<HeroStageLayout>) => {
    setCopyDraft(prev => {
      const current = parseHeroLayouts(prev)[stageViewport]
      const nextLayout: HeroStageLayout = { ...current, ...patch }
      return { ...prev, ...buildHeroLayoutPatch(prev, stageViewport, nextLayout) }
    })
  }

  const handleResetCopySection = () => {
    if (copySection === 'hero') {
      setCopyDraft(prev => ({
        ...prev,
        ...buildHeroLayoutPatch(prev, stageViewport, DEFAULT_HERO_STAGE_LAYOUT),
      }))
      return
    }
    const keysBySection: Record<Exclude<SiteCopySection, 'hero'>, (keyof SiteCopy)[]> = {
      intro: ['heroRoles', 'heroHeadlineLine1', 'heroHeadlineLine2', 'heroDescription'],
      letter: ['letterEyebrow', 'letterGreeting', 'letterStamp', 'letterMessage1', 'letterMessage2', 'letterMessage3'],
      schedule: ['scheduleTitle', 'scheduleSubtitle', 'scheduleEventsJson'],
      songs: ['homeSongsTitle', 'pageSongsTitle'],
      merch: [
        'homeMerchTitle',
        'pageMerchTitle',
        'merchPageSubtitle',
        'dropAlertTitle',
        'dropAlertSubtitle',
        'dropAlertButton',
        'dropAlertUrl',
      ],
      gallery: ['galleryPageTitle', 'galleryPageSubtitle'],
    }
    setCopyDraft(prev => {
      const next = { ...prev }
      for (const k of keysBySection[copySection]) {
        next[k] = DEFAULT_SITE_COPY[k]
      }
      return next
    })
  }

  const handleDeleteMerch = async (id: number) => {
    setErrorMsg(null)
    setStatusMsg(null)
    onLocalMerchDelete(id)
    try {
      await deleteMerch(id)
      setStatusMsg('Merch deleted.')
    } catch {
      void onCatalogUpdated()
      setErrorMsg('Could not delete merch from database.')
    }
  }

  const handleToggleMerchHome = async (item: MerchItem) => {
    if (item.isDraft) {
      setErrorMsg('Publish this draft merch first before featuring it on Home.')
      return
    }
    const next = !(item.featured ?? true)
    setErrorMsg(null)
    setStatusMsg(null)
    onLocalMerchToggleHome(item.id, next)
    try {
      const updated = await toggleMerchFeatured(item.id, next)
      onLocalMerchUpdate(updated)
      setStatusMsg(next ? 'Merch set to On Display — live for all visitors!' : 'Merch hidden from Display — live for all visitors!')
    } catch {
      onLocalMerchToggleHome(item.id, !next)
      setErrorMsg('Could not save to database. Please sign in again or wait a moment for the API to wake up.')
    }
  }

  const handleToggleMerchDraft = async (item: MerchItem) => {
    const nextDraft = !Boolean(item.isDraft)
    setErrorMsg(null)
    setStatusMsg(null)
    const prevSnapshot = item
    onLocalMerchUpdate({
      ...item,
      isDraft: nextDraft,
      featured: nextDraft ? false : item.featured,
    })
    try {
      const updated = await setMerchDraft(item.id, nextDraft)
      onLocalMerchUpdate(updated)
      setStatusMsg(
        nextDraft
          ? `"${item.name}" moved to Draft — hidden from visitors.`
          : `"${item.name}" published — now live on the Merch page!`
      )
    } catch (err) {
      onLocalMerchUpdate(prevSnapshot)
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('401') || msg.includes('403')) onAuthChange(false)
      setErrorMsg(`Could not update draft state (${msg})`)
    }
  }

  const handleGalleryOrderChange = async (item: GalleryItem, nextOrder: number) => {
    if (!onReorderGallery || gallerySaving) return
    setErrorMsg(null)
    setStatusMsg(null)
    setGallerySaving(true)
    try {
      await onReorderGallery(item.id, nextOrder)
      setStatusMsg(`Gallery order updated to #${nextOrder} — live for all visitors!`)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      if (msg.includes('401') || msg.includes('403')) onAuthChange(false)
      setErrorMsg(`Could not update gallery order (${msg})`)
    } finally {
      setGallerySaving(false)
    }
  }

  const isEditing =
    (tab === 'songs' && editingSongId !== null) ||
    (tab === 'merch' && editingMerchId !== null) ||
    (tab === 'gallery' && editingGalleryItem !== null)
  const isInSubView =
    isLoggedIn && ((tab !== 'copy' && view === 'form') || (tab === 'copy' && copyPage === 'detail'))
  const copySectionTitle: Record<SiteCopySection, string> = {
    hero: 'Hero Stage',
    intro: 'Intro & Bio',
    letter: 'Note Letter',
    schedule: 'Live Schedule',
    songs: 'Songs Headings',
    merch: 'Merch Text & Banner',
    gallery: 'Fan Art Gallery',
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="TAeOH Studio"
      onClick={e => {
        if (e.target === e.currentTarget) requestClose()
      }}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        className={`relative flex max-h-[92svh] w-full flex-col overflow-hidden rounded-t-[28px] bg-white text-[#1d1d1f] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.42)] transition-[max-width] duration-200 sm:max-h-[90vh] sm:rounded-[28px] ${
          tab === 'gallery' && view === 'form' ? 'max-w-[680px]' : 'max-w-[600px]'
        }`}
      >
        {/* Fixed Apple + Spotify Sheet Header */}
        <div className="shrink-0 border-b border-[#1d1d1f]/[0.07] bg-white px-5 pt-2.5 pb-3.5 sm:px-7 sm:pt-5">
          {/* Mobile sheet grabber */}
          <span
            aria-hidden="true"
            className="mx-auto mb-2.5 block h-1 w-9 rounded-full bg-[#1d1d1f]/15 sm:hidden"
          />

          <div className="flex items-center justify-between gap-2">
            {isInSubView ? (
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null)
                    setStatusMsg(null)
                    if (tab === 'copy') {
                      setCopyPage('menu')
                    } else {
                      resetSongForm()
                      resetMerchForm()
                      setEditingGalleryItem(null)
                      setView('list')
                    }
                  }}
                  className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-0.5 rounded-full bg-[#f5f5f7] pr-3 pl-2 text-[13px] font-semibold text-[#6f5894] transition hover:bg-[#f2eef8] active:scale-95"
                >
                  <ChevronLeftIcon className="h-4 w-4" />
                  <span>
                    {tab === 'copy'
                      ? 'Customize'
                      : tab === 'songs'
                        ? 'Songs'
                        : tab === 'merch'
                          ? 'Merch'
                          : 'Gallery'}
                  </span>
                </button>
                <h2 className="truncate text-[17px] font-bold tracking-tight text-[#1d1d1f]">
                  {tab === 'copy'
                    ? copySectionTitle[copySection]
                    : tab === 'gallery'
                      ? editingGalleryItem
                        ? /^\d+$/.test(editingGalleryItem.id)
                          ? 'Edit Fan Art'
                          : 'Publish Fan Art'
                        : 'New Fan Art'
                      : isEditing
                        ? tab === 'songs'
                          ? 'Edit Song'
                          : 'Edit Item'
                        : tab === 'songs'
                          ? 'New Song'
                          : 'New Item'}
                </h2>
              </div>
            ) : (
              <div className="flex min-w-0 items-center gap-3">
                <TaeohLogo size={34} />
                <div className="min-w-0">
                  <h2 className="truncate text-[18px] font-bold tracking-tight text-[#1d1d1f]">
                    TAeOH Studio
                  </h2>
                  <p className="flex items-center gap-1.5 text-[11.5px] text-[#6e6e73]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        dataSource === 'api' ? 'bg-emerald-500' : 'bg-[#a288c7]'
                      }`}
                    />
                    <span className="truncate">
                      {dataSource === 'api' ? 'Live Database' : 'Local Preview'}
                    </span>
                  </p>
                </div>
              </div>
            )}

            <div className="flex shrink-0 items-center gap-1.5">
              {isLoggedIn && tab === 'copy' && copyPage === 'detail' && (
                <button
                  type="button"
                  onClick={handleResetCopySection}
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full bg-[#f5f5f7] px-3 text-[11.5px] font-semibold text-[#6e6e73] transition hover:bg-[#f2eef8] hover:text-[#6f5894] active:scale-95"
                >
                  <RotateCcwIcon className="h-3.5 w-3.5" />
                  <span>
                    {copySection === 'hero'
                      ? `Reset ${stageViewport === 'desktop' ? 'PC' : stageViewport === 'tablet' ? 'Tablet' : 'Mobile'}`
                      : 'Reset'}
                  </span>
                </button>
              )}

              {isLoggedIn && !isInSubView && (
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign Out"
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#f5f5f7] px-3.5 text-[12px] font-semibold text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600 active:scale-95"
                >
                  <LogOutIcon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              )}

              <button
                type="button"
                onClick={requestClose}
                aria-label="Close"
                className="grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#e8e8ed] active:scale-95"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* Full-Width Touch-Friendly Apple / Spotify 4-Tab Segmented Bar (Root Views) */}
          {isLoggedIn && !isInSubView && (
            <div className="mt-3.5 grid grid-cols-4 gap-1 rounded-2xl bg-[#f5f5f7] p-1">
              <button
                type="button"
                onClick={() => {
                  clearInlineDeleteConfirms()
                  setTab('songs')
                  setEditingMerchId(null)
                  setEditingGalleryItem(null)
                  setView('list')
                }}
                className={`inline-flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition sm:h-10 sm:flex-row sm:gap-1.5 sm:px-2 sm:py-0 sm:text-[12.5px] ${
                  tab === 'songs'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                <Music2Icon className={`h-3.5 w-3.5 shrink-0 ${tab === 'songs' ? 'text-[#6f5894]' : ''}`} />
                <span className="truncate">Songs</span>
                <span className="hidden rounded-full bg-[#f2eef8] px-1.5 py-0.5 text-[10px] leading-none text-[#6f5894] tabular-nums sm:inline">
                  {songs.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearInlineDeleteConfirms()
                  setTab('merch')
                  setEditingSongId(null)
                  setEditingGalleryItem(null)
                  setView('list')
                }}
                className={`inline-flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition sm:h-10 sm:flex-row sm:gap-1.5 sm:px-2 sm:py-0 sm:text-[12.5px] ${
                  tab === 'merch'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                <ShoppingBagIcon className={`h-3.5 w-3.5 shrink-0 ${tab === 'merch' ? 'text-[#6f5894]' : ''}`} />
                <span className="truncate">Merch</span>
                <span className="hidden rounded-full bg-[#f2eef8] px-1.5 py-0.5 text-[10px] leading-none text-[#6f5894] tabular-nums sm:inline">
                  {merch.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearInlineDeleteConfirms()
                  setTab('gallery')
                  setEditingSongId(null)
                  setEditingMerchId(null)
                  setEditingGalleryItem(null)
                  setView('list')
                }}
                className={`inline-flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition sm:h-10 sm:flex-row sm:gap-1.5 sm:px-2 sm:py-0 sm:text-[12.5px] ${
                  tab === 'gallery'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                <ImageIcon className={`h-3.5 w-3.5 shrink-0 ${tab === 'gallery' ? 'text-[#6f5894]' : ''}`} />
                <span className="truncate">Gallery</span>
                {galleryItems.length > 0 && (
                  <span className="hidden rounded-full bg-[#f2eef8] px-1.5 py-0.5 text-[10px] leading-none text-[#6f5894] tabular-nums sm:inline">
                    {galleryItems.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearInlineDeleteConfirms()
                  setTab('copy')
                  setCopyPage('menu')
                  setEditingSongId(null)
                  setEditingMerchId(null)
                  setEditingGalleryItem(null)
                }}
                className={`inline-flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[11px] font-bold transition sm:h-10 sm:flex-row sm:gap-1.5 sm:px-2 sm:py-0 sm:text-[12.5px] ${
                  tab === 'copy'
                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                <SlidersHorizontalIcon className={`h-3.5 w-3.5 shrink-0 ${tab === 'copy' ? 'text-[#6f5894]' : ''}`} />
                <span className="truncate">Customize</span>
              </button>
            </div>
          )}
        </div>

        {/* Inline Dirty-Exit Confirmation Bar */}
        {confirmDiscardOpen && (
          <div
            role="alert"
            className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 bg-amber-50/95 px-5 py-2.5 sm:px-7"
          >
            <p className="text-[12.5px] font-semibold text-amber-950">
              You have unsaved changes. Discard &amp; close?
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="inline-flex h-8 cursor-pointer items-center rounded-full border border-amber-300/80 bg-white px-3 text-[11.5px] font-semibold text-[#1d1d1f] transition hover:bg-[#f5f5f7] active:scale-95"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setCopyDraft(siteCopy)
                  resetSongForm()
                  resetMerchForm()
                  setEditingGalleryItem(null)
                  setEventTitle('')
                  setEditingEventId(null)
                  performClose()
                }}
                className="inline-flex h-8 cursor-pointer items-center rounded-full bg-red-600 px-3 text-[11.5px] font-bold text-white transition hover:bg-red-700 active:scale-95"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Smooth Independently Scrolling Sheet Body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-7 sm:py-6 [-webkit-overflow-scrolling:touch]">
          {/* Status Toast */}
          {statusMsg && (
            <div className="mb-4 flex items-center gap-2 rounded-2xl bg-[#f2eef8] px-4 py-3 text-[13px] font-medium text-[#6f5894]">
              <CheckCircle2Icon className="h-4 w-4 shrink-0 text-[#a288c7]" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-600">
              {errorMsg}
            </div>
          )}

          {!isLoggedIn ? (
            <form onSubmit={handleLogin} className="space-y-5">
              <p className="text-[14px] leading-relaxed text-[#6e6e73]">
                Sign in to manage songs, merch drops, schedule dates, and responsive hero styling.
              </p>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  className="h-12 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[15px] transition focus:border-[#a288c7] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-12 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[15px] transition focus:border-[#a288c7] focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#a288c7] text-[15px] font-semibold text-white transition hover:bg-[#8d72b5] disabled:opacity-50"
              >
                <LockIcon className="h-4 w-4" />
                {loading ? 'Signing In...' : 'Continue'}
              </button>
            </form>
          ) : (
            <div>

            {/* SONG ADD / EDIT FORM */}
            {tab === 'songs' && view === 'form' && (
              <form onSubmit={handleSaveSong} className="space-y-5">
                <PhotoUploader label="Cover Photo" value={coverUrl} onChange={setCoverUrl} />

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    Song Name
                  </label>
                  <input
                    required
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder="e.g. Apple (Thai Ver.)"
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                      Artist
                    </label>
                    <input
                      required
                      value={artist}
                      onChange={e => setArtist(e.target.value)}
                      className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                      Length
                    </label>
                    <input
                      required
                      value={duration}
                      onChange={e => setDuration(e.target.value)}
                      placeholder="3:45"
                      className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="block text-[13px] font-medium text-[#1d1d1f]">
                      YouTube Link
                    </label>
                    {ytFetching ? (
                      <span className="text-[11px] font-semibold text-[#6f5894]">
                        Detecting video length &amp; date...
                      </span>
                    ) : ytHint ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#f2eef8] px-2.5 py-0.5 text-[11px] font-semibold text-[#6f5894]">
                        <SparklesIcon className="h-3 w-3" />
                        {ytHint}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <input
                      required
                      value={youtubeInput}
                      onChange={e => setYoutubeInput(e.target.value)}
                      placeholder="Paste YouTube URL or Video ID (auto-fills length & date)"
                      className="h-11 min-w-0 flex-1 rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={ytFetching || !/^[a-zA-Z0-9_-]{6,32}$/.test(extractYoutubeId(youtubeInput))}
                      onClick={async () => {
                        const cleanId = extractYoutubeId(youtubeInput)
                        if (!/^[a-zA-Z0-9_-]{6,32}$/.test(cleanId)) return
                        lastFetchedYtIdRef.current = cleanId
                        setYtFetching(true)
                        setYtHint(null)
                        try {
                          const meta = await fetchYouTubeMeta(cleanId)
                          applyYouTubeMeta(meta)
                        } catch {
                          setYtHint('Could not detect YouTube info — enter manually')
                        } finally {
                          setYtFetching(false)
                        }
                      }}
                      className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-[#d2d2d7] bg-white px-3.5 text-[12px] font-semibold text-[#1d1d1f] transition hover:border-[#a288c7] hover:bg-[#f2eef8] hover:text-[#6f5894] disabled:opacity-45"
                    >
                      <SparklesIcon className="h-3.5 w-3.5" />
                      <span>Auto-fill</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-[13px] font-medium text-[#1d1d1f]">
                    Tags
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(['taeoh', 'cover', 'collab', 'original'] as SongCategory[]).map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`rounded-full px-4 py-1.5 text-[12px] font-semibold capitalize transition ${
                          selectedCategories.includes(cat)
                            ? 'bg-[#a288c7] text-white'
                            : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed]'
                        }`}
                      >
                        {cat === 'taeoh' ? 'TAeOH' : cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="block text-[13px] font-medium text-[#1d1d1f]">
                        Publish Date <span className="font-normal text-[#6e6e73]">(orders Newest)</span>
                      </label>
                      {songReleaseDate && (
                        <button
                          type="button"
                          onClick={() => setSongReleaseDate('')}
                          className="text-[11px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f]"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <TypedDateInput
                      value={songReleaseDate}
                      onChange={val => {
                        setSongReleaseDate(val)
                        if (/^\d{4}/.test(val)) {
                          setSongReleaseYear(parseInt(val.slice(0, 4), 10))
                        }
                      }}
                      allowEmpty
                      guideEmpty="Type Day / Month / Year (e.g. 18 / 11 / 2025) or auto-fill via YouTube"
                      guideValidPrefix="Published:"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                      Display Order <span className="font-normal text-[#6e6e73]">(1 = First, optional)</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={9999}
                      value={songOrder}
                      onChange={e => setSongOrder(e.target.value)}
                      placeholder={`e.g. ${songs.length + 1}`}
                      className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] tabular-nums focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-[#6e6e73]">
                      Featured slot on Home page (leave blank for automatic)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={songShowOnHome}
                  onClick={() => setSongShowOnHome(v => !v)}
                  className="flex w-full items-center justify-between rounded-2xl bg-[#f5f5f7] px-4 py-3 text-left"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-[#1d1d1f]">Show on Home page</p>
                    <p className="text-[11px] text-[#6e6e73]">Turn off to show only on the Songs page</p>
                  </div>
                  <span
                    className={`inline-flex h-7 w-12 items-center rounded-full p-0.5 transition ${
                      songShowOnHome ? 'bg-[#a288c7]' : 'bg-[#d2d2d7]'
                    }`}
                  >
                    <span
                      className={`h-6 w-6 rounded-full bg-white shadow transition ${
                        songShowOnHome ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1d1d1f] text-[14px] font-semibold text-white transition hover:bg-[#a288c7] disabled:opacity-50"
                >
                  {editingSongId !== null ? <SaveIcon className="h-4 w-4" /> : <PlusIcon className="h-4 w-4" />}
                  {loading ? 'Saving...' : editingSongId !== null ? 'Save Changes' : 'Publish Song'}
                </button>

                {editingSongId !== null && (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={async () => {
                          const idToDelete = editingSongId
                          setConfirmDelete(false)
                          resetSongForm()
                          setView('list')
                          await handleDeleteSong(idToDelete)
                        }}
                        className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full border-2 border-[#7f1d1d] bg-[#b91c1c] text-[13.5px] font-bold text-white shadow-sm ring-2 ring-red-200 transition hover:bg-[#991b1b] disabled:opacity-50"
                      >
                        <Trash2Icon className="h-4 w-4" />
                        Yes, Permanently Delete Song
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="inline-flex h-12 items-center justify-center rounded-full border border-[#d2d2d7] bg-[#f5f5f7] px-5 text-[13px] font-semibold text-[#1d1d1f] transition hover:bg-[#e8e8ed]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#dc2626] text-[13.5px] font-bold text-white shadow-sm transition hover:bg-[#b91c1c] disabled:opacity-50"
                    >
                      <Trash2Icon className="h-4 w-4" />
                      Delete Song
                    </button>
                  )
                )}
              </form>
            )}

            {/* SONGS MANAGE LIST */}
            {tab === 'songs' && view === 'list' && (() => {
              const featuredSongs = songs.filter(s => Boolean(s.featured))
              const hiddenSongs = songs.filter(s => !s.featured)
              const orderedSongs = [...featuredSongs, ...hiddenSongs]
              const normalizedSongQuery = songManageQuery.trim().toLowerCase()
              const filteredSongs = normalizedSongQuery
                ? orderedSongs.filter(s => {
                    const hay = `${s.title} ${s.artist} ${s.categories.join(' ')} ${s.releaseDate ?? ''}`.toLowerCase()
                    return hay.includes(normalizedSongQuery)
                  })
                : orderedSongs

              return (
                <div>
                  <p className="mb-3 text-[12px] text-[#6e6e73]">
                    Change a <span className="font-semibold text-[#1d1d1f]">#</span> number and press Enter to swap positions (e.g. 2 → 5 swaps #2 and #5). Hidden songs stay unnumbered until set to On Display.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearInlineDeleteConfirms()
                      resetSongForm()
                      setView('form')
                    }}
                    className="group/add mb-3 flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[#a288c7]/75 bg-[#f2eef8]/75 px-4 py-3.5 text-[14px] font-bold text-[#6f5894] transition hover:border-[#a288c7] hover:bg-[#a288c7] hover:text-white"
                  >
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-[#a288c7] text-white transition group-hover/add:bg-white group-hover/add:text-[#a288c7]">
                      <PlusIcon className="h-4 w-4" />
                    </span>
                    <span>Add New Song</span>
                  </button>

                  {orderedSongs.length > 0 && (
                    <div className="relative mb-3">
                      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6e6e73]" />
                      <input
                        type="search"
                        value={songManageQuery}
                        onChange={e => setSongManageQuery(e.target.value)}
                        placeholder={`Search ${orderedSongs.length} songs by title, artist, or tag...`}
                        aria-label="Search songs"
                        className="h-10 w-full rounded-full border border-[#1d1d1f]/10 bg-[#f5f5f7] pr-20 pl-10 text-[16px] text-[#1d1d1f] transition placeholder:text-[#6e6e73] focus:border-[#a288c7] focus:bg-white focus:outline-none sm:text-[13.5px]"
                      />
                      {songManageQuery && (
                        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#6e6e73] tabular-nums">
                            {filteredSongs.length}/{orderedSongs.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSongManageQuery('')}
                            aria-label="Clear song search"
                            className="grid h-6 w-6 cursor-pointer place-items-center rounded-full bg-[#e8e8ed] text-[#1d1d1f] transition hover:bg-[#d2d2d7]"
                          >
                            <XIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {filteredSongs.length === 0 ? (
                    <div className="rounded-2xl bg-[#f5f5f7] px-4 py-7 text-center">
                      <p className="text-[13.5px] font-semibold text-[#1d1d1f]">
                        {normalizedSongQuery
                          ? `No songs match "${songManageQuery.trim()}"`
                          : 'No songs in the archive yet.'}
                      </p>
                      {normalizedSongQuery && (
                        <button
                          type="button"
                          onClick={() => setSongManageQuery('')}
                          className="mt-2.5 inline-flex h-8 cursor-pointer items-center rounded-full bg-white px-3.5 text-[12px] font-semibold text-[#6f5894] ring-1 ring-[#1d1d1f]/10 transition hover:bg-[#f2eef8]"
                        >
                          Clear search
                        </button>
                      )}
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {filteredSongs.map(s => {
                        const featuredIdx = s.featured ? featuredSongs.findIndex(f => f.id === s.id) : -1
                        const confirmingThis = confirmDeleteSongId === s.id

                        return (
                          <li
                            key={s.id}
                            className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#f5f5f7] p-3"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              {s.featured ? (
                                <OrderNumberInput
                                  value={featuredIdx + 1}
                                  max={featuredSongs.length}
                                  label={s.title}
                                  onCommit={nextOrder => void handleSongOrderChange(s, nextOrder)}
                                />
                              ) : (
                                <span
                                  title="Hidden — toggle On Display to assign a position"
                                  className="grid h-[30px] w-[52px] shrink-0 place-items-center rounded-xl border border-dashed border-[#1d1d1f]/12 text-[11px] font-medium text-[#6e6e73]/60 select-none"
                                >
                                  —
                                </span>
                              )}
                              <img src={s.coverUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                              <div className="min-w-0">
                                <p className="truncate text-[14px] font-semibold text-[#1d1d1f]">
                                  {s.title}
                                </p>
                                <p className="text-[12px] text-[#6e6e73]">
                                  {s.artist} · {s.duration}
                                  {s.releaseDate ? ` · ${s.releaseDate}` : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {confirmingThis ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteSongId(null)
                                      void handleDeleteSong(s.id)
                                    }}
                                    className="inline-flex h-9 cursor-pointer items-center rounded-full bg-red-600 px-3 text-[11.5px] font-bold text-white transition hover:bg-red-700 active:scale-95"
                                  >
                                    Delete?
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSongId(null)}
                                    className="h-9 cursor-pointer rounded-full px-2 text-[11.5px] font-semibold text-[#6e6e73] transition hover:text-[#1d1d1f]"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleSongHome(s)}
                                    className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full text-[11px] font-semibold not-italic whitespace-nowrap transition sm:w-[108px] ${
                                      s.featured
                                        ? 'bg-[#a288c7] text-white'
                                        : 'bg-white text-[#6e6e73] hover:text-[#1d1d1f]'
                                    }`}
                                    title="Toggle On Display visibility"
                                  >
                                    <HomeIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span className="hidden sm:inline">{s.featured ? 'On Display' : 'Hidden'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteSongId(null)
                                      startEditSong(s)
                                    }}
                                    aria-label={`Edit ${s.title}`}
                                    title="Edit song"
                                    className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894]"
                                  >
                                    <PencilIcon className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteSongId(s.id)}
                                    aria-label={`Delete ${s.title}`}
                                    title="Delete song"
                                    className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2Icon className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )
            })()}

            {/* MERCH ADD / EDIT FORM */}
            {tab === 'merch' && view === 'form' && (
              <form onSubmit={handleSaveMerch} className="space-y-5">
                <PhotoUploader label="Product Photo" value={merchImageUrl} onChange={setMerchImageUrl} />

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    Product Name
                  </label>
                  <input
                    required
                    value={merchName}
                    onChange={e => setMerchName(e.target.value)}
                    placeholder="e.g. TAeOH Acrylic Stand"
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    Price
                  </label>
                  <input
                    required
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="block text-[13px] font-medium text-[#1d1d1f]">
                      Status <span className="font-normal text-[#6e6e73]">(pick 1 to 3 — 1 is fine too)</span>
                    </label>
                    <span className="rounded-full bg-[#f2eef8] px-2.5 py-0.5 text-[11px] font-semibold text-[#6f5894] tabular-nums">
                      {merchSelectedStatuses.length} / 3 selected
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {MERCH_STATUS_OPTIONS.map(opt => {
                      const selected = merchSelectedStatuses.includes(opt.id)
                      const atMax = !selected && merchSelectedStatuses.length >= 3
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={atMax}
                          onClick={() => toggleMerchStatusPill(opt.id)}
                          className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold not-italic transition ${
                            selected
                              ? opt.id === 'LIMITED'
                                ? 'border border-[#a288c7] bg-gradient-to-r from-[#F8CBE0] via-[#D8B4E8] to-[#B8D4EE] text-[#2A1E35] shadow-xs'
                                : opt.id === 'SOLD_OUT'
                                  ? 'bg-[#1d1d1f] text-white shadow-xs'
                                  : 'bg-[#a288c7] text-white shadow-xs'
                              : atMax
                                ? 'cursor-not-allowed bg-[#f5f5f7] text-[#6e6e73]/40'
                                : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      )
                    })}
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#6e6e73]">
                    Combine freely — e.g. <span className="font-semibold">Limited Edition + In Stock</span>,{' '}
                    <span className="font-semibold">Limited Edition + Sold Out</span>, or a single status.
                  </p>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="block text-[13px] font-medium text-[#1d1d1f]">
                      Merch Type <span className="font-normal text-[#6e6e73]">(pick 1 to 3, add, or remove)</span>
                    </label>
                    <span className="rounded-full bg-[#f2eef8] px-2.5 py-0.5 text-[11px] font-semibold text-[#6f5894] tabular-nums">
                      {merchSelectedCategories.length} / 3 selected
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(merchSelectedCategories.some(c => c === 'Out of Date')
                      ? [...activeMerchCategories, 'Out of Date']
                      : activeMerchCategories
                    ).map(cat => {
                      const isOutOfDate = cat === 'Out of Date'
                      const selected = merchSelectedCategories.some(
                        c => c.toLowerCase() === cat.toLowerCase()
                      )
                      const atMax = !selected && merchSelectedCategories.length >= 3
                      return (
                        <span
                          key={cat}
                          className={`inline-flex items-center gap-1 rounded-full py-1 pr-1.5 pl-3.5 text-[12px] font-semibold not-italic transition ${
                            selected
                              ? isOutOfDate
                                ? 'bg-amber-500 text-white shadow-xs'
                                : 'bg-[#a288c7] text-white shadow-xs'
                              : isOutOfDate
                                ? 'border border-amber-200 bg-amber-50 text-amber-700'
                                : atMax
                                  ? 'bg-[#f5f5f7] text-[#6e6e73]/40'
                                  : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]'
                          }`}
                        >
                          <button
                            type="button"
                            disabled={atMax}
                            onClick={() => toggleMerchCategoryPill(cat)}
                            className={`pr-1.5 leading-none ${atMax ? 'cursor-not-allowed' : ''}`}
                          >
                            {cat}
                          </button>
                          {onSaveMerchCategories && !isOutOfDate && activeMerchCategories.length > 1 && (
                            <button
                              type="button"
                              disabled={savingTypes}
                              title={`Delete "${cat}" (moves existing items to Out of Date)`}
                              aria-label={`Delete merch type ${cat}`}
                              onClick={async () => {
                                const next = activeMerchCategories.filter(c => c !== cat)
                                setSavingTypes(true)
                                setErrorMsg(null)
                                try {
                                  const moved = await onSaveMerchCategories(next, cat)
                                  setMerchSelectedCategories(prev => {
                                    const filtered = prev.filter(
                                      c => c.toLowerCase() !== cat.toLowerCase()
                                    )
                                    return filtered.length > 0 ? filtered : ['Out of Date']
                                  })
                                  setStatusMsg(
                                    moved > 0
                                      ? `Removed "${cat}" — ${moved} item(s) moved to Out of Date.`
                                      : `Removed merch type "${cat}".`
                                  )
                                } catch (err) {
                                  const msg = err instanceof Error ? err.message : 'Unknown error'
                                  setErrorMsg(`Could not remove type (${msg})`)
                                } finally {
                                  setSavingTypes(false)
                                }
                              }}
                              className={`grid h-5 w-5 place-items-center rounded-full transition ${
                                selected
                                  ? 'text-white/90 hover:bg-white/25'
                                  : 'text-[#6e6e73] hover:bg-red-100 hover:text-red-600'
                              }`}
                            >
                              <XIcon className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      )
                    })}
                  </div>
                  {onSaveMerchCategories && (
                    <div className="mt-2.5 flex gap-2">
                      <input
                        type="text"
                        value={newMerchTypeInput}
                        onChange={e => setNewMerchTypeInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            const trimmed = newMerchTypeInput.trim()
                            if (!trimmed || savingTypes) return
                            if (activeMerchCategories.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
                              toggleMerchCategoryPill(trimmed)
                              setNewMerchTypeInput('')
                              return
                            }
                            setSavingTypes(true)
                            void onSaveMerchCategories([...activeMerchCategories, trimmed])
                              .then(() => {
                                setMerchSelectedCategories(prev =>
                                  prev.length < 3 ? [...prev, trimmed] : [prev[0], prev[1], trimmed]
                                )
                                setNewMerchTypeInput('')
                                setStatusMsg(`Added merch type "${trimmed}".`)
                              })
                              .catch(err => {
                                setErrorMsg(`Could not add type (${err instanceof Error ? err.message : 'error'})`)
                              })
                              .finally(() => setSavingTypes(false))
                          }
                        }}
                        placeholder="Add new merch type (e.g. Plushies, Posters)..."
                        className="h-9 min-w-0 flex-1 rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3 text-[12.5px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingTypes || !newMerchTypeInput.trim()}
                        onClick={async () => {
                          const trimmed = newMerchTypeInput.trim()
                          if (!trimmed || savingTypes) return
                          if (activeMerchCategories.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
                            toggleMerchCategoryPill(trimmed)
                            setNewMerchTypeInput('')
                            return
                          }
                          setSavingTypes(true)
                          setErrorMsg(null)
                          try {
                            await onSaveMerchCategories([...activeMerchCategories, trimmed])
                            setMerchSelectedCategories(prev =>
                              prev.length < 3 ? [...prev, trimmed] : [prev[0], prev[1], trimmed]
                            )
                            setNewMerchTypeInput('')
                            setStatusMsg(`Added merch type "${trimmed}".`)
                          } catch (err) {
                            setErrorMsg(`Could not add type (${err instanceof Error ? err.message : 'error'})`)
                          } finally {
                            setSavingTypes(false)
                          }
                        }}
                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#1d1d1f] px-3 text-[11.5px] font-semibold text-white transition hover:bg-[#a288c7] disabled:opacity-40"
                      >
                        <PlusIcon className="h-3.5 w-3.5" />
                        <span>Add Type</span>
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    Google Form Link
                  </label>
                  <input
                    required
                    type="url"
                    value={googleFormUrl}
                    onChange={e => setGoogleFormUrl(e.target.value)}
                    placeholder="https://docs.google.com/forms/..."
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    Short Description
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={merchDesc}
                    onChange={e => setMerchDesc(e.target.value)}
                    placeholder="Tell fans about this item..."
                    className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    Display Order <span className="font-normal text-[#6e6e73]">(1 = First, optional)</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={merchOrder}
                    onChange={e => setMerchOrder(e.target.value)}
                    placeholder={`e.g. ${merch.length + 1}`}
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] tabular-nums focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={merchIsDraft}
                  onClick={() =>
                    setMerchIsDraft(v => {
                      const next = !v
                      if (next) setMerchShowOnHome(false)
                      return next
                    })
                  }
                  className="flex w-full items-center justify-between rounded-2xl bg-[#f5f5f7] px-4 py-3 text-left"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-[#1d1d1f]">Save as Draft</p>
                    <p className="text-[11px] text-[#6e6e73]">
                      Hidden from public Home &amp; Merch pages until you publish
                    </p>
                  </div>
                  <span
                    className={`inline-flex h-7 w-12 items-center rounded-full p-0.5 transition ${
                      merchIsDraft ? 'bg-[#1d1d1f]' : 'bg-[#d2d2d7]'
                    }`}
                  >
                    <span
                      className={`h-6 w-6 rounded-full bg-white shadow transition ${
                        merchIsDraft ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  disabled={merchIsDraft}
                  aria-checked={!merchIsDraft && merchShowOnHome}
                  onClick={() => setMerchShowOnHome(v => !v)}
                  className={`flex w-full items-center justify-between rounded-2xl bg-[#f5f5f7] px-4 py-3 text-left transition ${
                    merchIsDraft ? 'cursor-not-allowed opacity-50' : ''
                  }`}
                >
                  <div>
                    <p className="text-[13px] font-semibold text-[#1d1d1f]">Show on Home page</p>
                    <p className="text-[11px] text-[#6e6e73]">
                      {merchIsDraft
                        ? 'Turn off Draft to feature this item on Home'
                        : 'Turn off to show only on the Merch page'}
                    </p>
                  </div>
                  <span
                    className={`inline-flex h-7 w-12 items-center rounded-full p-0.5 transition ${
                      !merchIsDraft && merchShowOnHome ? 'bg-[#a288c7]' : 'bg-[#d2d2d7]'
                    }`}
                  >
                    <span
                      className={`h-6 w-6 rounded-full bg-white shadow transition ${
                        !merchIsDraft && merchShowOnHome ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1d1d1f] text-[14px] font-semibold text-white transition hover:bg-[#a288c7] disabled:opacity-50"
                >
                  {editingMerchId !== null ? <SaveIcon className="h-4 w-4" /> : <PlusIcon className="h-4 w-4" />}
                  {loading
                    ? 'Saving...'
                    : merchIsDraft
                      ? editingMerchId !== null
                        ? 'Save Draft'
                        : 'Create Draft'
                      : editingMerchId !== null
                        ? 'Save Changes'
                        : 'Publish Merch'}
                </button>

                {editingMerchId !== null && (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={async () => {
                          const idToDelete = editingMerchId
                          setConfirmDelete(false)
                          resetMerchForm()
                          setView('list')
                          await handleDeleteMerch(idToDelete)
                        }}
                        className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full border-2 border-[#7f1d1d] bg-[#b91c1c] text-[13.5px] font-bold text-white shadow-sm ring-2 ring-red-200 transition hover:bg-[#991b1b] disabled:opacity-50"
                      >
                        <Trash2Icon className="h-4 w-4" />
                        Yes, Permanently Delete Merch
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="inline-flex h-12 items-center justify-center rounded-full border border-[#d2d2d7] bg-[#f5f5f7] px-5 text-[13px] font-semibold text-[#1d1d1f] transition hover:bg-[#e8e8ed]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#dc2626] text-[13.5px] font-bold text-white shadow-sm transition hover:bg-[#b91c1c] disabled:opacity-50"
                    >
                      <Trash2Icon className="h-4 w-4" />
                      Delete Merch
                    </button>
                  )
                )}
              </form>
            )}

            {/* MERCH MANAGE LIST */}
            {tab === 'merch' && view === 'list' && (() => {
              const featuredMerch = merch.filter(m => !m.isDraft && (m.featured ?? true))
              const hiddenMerch = merch.filter(m => !m.isDraft && !(m.featured ?? true))
              const draftMerch = merch.filter(m => Boolean(m.isDraft))
              const orderedMerch = [...featuredMerch, ...hiddenMerch, ...draftMerch]
              const normalizedMerchQuery = merchManageQuery.trim().toLowerCase()
              const filteredMerch = normalizedMerchQuery
                ? orderedMerch.filter(m => {
                    const cats = resolveMerchCategories(m, activeMerchCategories).join(' ')
                    const hay = `${m.name} ${m.price} ${m.editionLabel} ${cats} ${m.description} ${m.isDraft ? 'draft' : ''}`.toLowerCase()
                    return hay.includes(normalizedMerchQuery)
                  })
                : orderedMerch

              return (
                <div>
                  <p className="mb-3 text-[12px] text-[#6e6e73]">
                    Change a <span className="font-semibold text-[#1d1d1f]">#</span> number and press Enter to swap positions (e.g. 1 → 2 swaps #1 and #2). Hidden items stay unnumbered until set to On Display.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearInlineDeleteConfirms()
                      resetMerchForm()
                      setView('form')
                    }}
                    className="group/add mb-3 flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed border-[#a288c7]/75 bg-[#f2eef8]/75 px-4 py-3.5 text-[14px] font-bold text-[#6f5894] transition hover:border-[#a288c7] hover:bg-[#a288c7] hover:text-white"
                  >
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-[#a288c7] text-white transition group-hover/add:bg-white group-hover/add:text-[#a288c7]">
                      <PlusIcon className="h-4 w-4" />
                    </span>
                    <span>Add New Merch</span>
                  </button>

                  {orderedMerch.length > 0 && (
                    <div className="relative mb-3">
                      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6e6e73]" />
                      <input
                        type="search"
                        value={merchManageQuery}
                        onChange={e => setMerchManageQuery(e.target.value)}
                        placeholder={`Search ${orderedMerch.length} merch items by name, type, or price...`}
                        aria-label="Search merch"
                        className="h-10 w-full rounded-full border border-[#1d1d1f]/10 bg-[#f5f5f7] pr-20 pl-10 text-[16px] text-[#1d1d1f] transition placeholder:text-[#6e6e73] focus:border-[#a288c7] focus:bg-white focus:outline-none sm:text-[13.5px]"
                      />
                      {merchManageQuery && (
                        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-[#6e6e73] tabular-nums">
                            {filteredMerch.length}/{orderedMerch.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMerchManageQuery('')}
                            aria-label="Clear merch search"
                            className="grid h-6 w-6 cursor-pointer place-items-center rounded-full bg-[#e8e8ed] text-[#1d1d1f] transition hover:bg-[#d2d2d7]"
                          >
                            <XIcon className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {filteredMerch.length === 0 ? (
                    <div className="rounded-2xl bg-[#f5f5f7] px-4 py-7 text-center">
                      <p className="text-[13.5px] font-semibold text-[#1d1d1f]">
                        {normalizedMerchQuery
                          ? `No merch matches "${merchManageQuery.trim()}"`
                          : 'No merch items yet.'}
                      </p>
                      {normalizedMerchQuery && (
                        <button
                          type="button"
                          onClick={() => setMerchManageQuery('')}
                          className="mt-2.5 inline-flex h-8 cursor-pointer items-center rounded-full bg-white px-3.5 text-[12px] font-semibold text-[#6f5894] ring-1 ring-[#1d1d1f]/10 transition hover:bg-[#f2eef8]"
                        >
                          Clear search
                        </button>
                      )}
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {filteredMerch.map(m => {
                        const isDraft = Boolean(m.isDraft)
                        const isFeatured = !isDraft && (m.featured ?? true)
                        const featuredIdx = isFeatured ? featuredMerch.findIndex(f => f.id === m.id) : -1
                        const confirmingThis = confirmDeleteMerchId === m.id

                        return (
                          <li
                            key={m.id}
                            className={`flex items-center justify-between gap-2.5 rounded-2xl p-3 ${
                              isDraft
                                ? 'border border-dashed border-[#1d1d1f]/18 bg-[#faf9fc]'
                                : 'bg-[#f5f5f7]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              {isFeatured ? (
                                <OrderNumberInput
                                  value={featuredIdx + 1}
                                  max={featuredMerch.length}
                                  label={m.name}
                                  onCommit={nextOrder => void handleMerchOrderChange(m, nextOrder)}
                                />
                              ) : (
                                <span
                                  title={
                                    isDraft
                                      ? 'Draft — hidden from public visitors until published'
                                      : 'Hidden — toggle On Display to assign a position'
                                  }
                                  className={`grid h-[30px] w-[52px] shrink-0 place-items-center rounded-xl border border-dashed text-[10.5px] font-bold tracking-wider uppercase select-none ${
                                    isDraft
                                      ? 'border-[#1d1d1f]/25 bg-white text-[#1d1d1f]'
                                      : 'border-[#1d1d1f]/12 text-[#6e6e73]/60'
                                  }`}
                                >
                                  {isDraft ? 'DRAFT' : '—'}
                                </span>
                              )}
                              <img
                                src={m.imageUrl}
                                alt=""
                                className={`h-12 w-12 shrink-0 rounded-xl object-cover ${isDraft ? 'opacity-70 grayscale-[35%]' : ''}`}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="truncate text-[14px] font-semibold text-[#1d1d1f]">
                                    {m.name}
                                  </p>
                                  {isDraft && (
                                    <span className="shrink-0 rounded-full border border-[#1d1d1f]/15 bg-[#1d1d1f] px-2 py-0.5 text-[9.5px] font-bold tracking-wider text-white uppercase">
                                      Draft
                                    </span>
                                  )}
                                </div>
                                <p className="text-[12px] text-[#6e6e73]">{m.price}</p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {confirmingThis ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteMerchId(null)
                                      void handleDeleteMerch(m.id)
                                    }}
                                    className="inline-flex h-9 cursor-pointer items-center rounded-full bg-red-600 px-3 text-[11.5px] font-bold text-white transition hover:bg-red-700 active:scale-95"
                                  >
                                    Delete?
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMerchId(null)}
                                    className="h-9 cursor-pointer rounded-full px-2 text-[11.5px] font-semibold text-[#6e6e73] transition hover:text-[#1d1d1f]"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleMerchDraft(m)}
                                    className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full text-[11px] font-semibold not-italic whitespace-nowrap transition sm:w-[92px] ${
                                      isDraft
                                        ? 'bg-[#1d1d1f] text-white hover:bg-[#a288c7]'
                                        : 'bg-white text-[#6e6e73] hover:text-[#1d1d1f]'
                                    }`}
                                    title={isDraft ? 'Publish draft so visitors can see it' : 'Move to Draft (hide from public)'}
                                  >
                                    {isDraft ? (
                                      <EyeIcon className="h-3.5 w-3.5 shrink-0" />
                                    ) : (
                                      <EyeOffIcon className="h-3.5 w-3.5 shrink-0" />
                                    )}
                                    <span className="hidden sm:inline">{isDraft ? 'Publish' : 'Draft'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDraft}
                                    onClick={() => void handleToggleMerchHome(m)}
                                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-full text-[11px] font-semibold not-italic whitespace-nowrap transition sm:w-[104px] ${
                                      isDraft
                                        ? 'cursor-not-allowed bg-white/60 text-[#6e6e73]/40'
                                        : isFeatured
                                          ? 'cursor-pointer bg-[#a288c7] text-white'
                                          : 'cursor-pointer bg-white text-[#6e6e73] hover:text-[#1d1d1f]'
                                    }`}
                                    title={isDraft ? 'Publish draft first to feature on Home' : 'Toggle On Display visibility'}
                                  >
                                    <HomeIcon className="h-3.5 w-3.5 shrink-0" />
                                    <span className="hidden sm:inline">{isFeatured ? 'On Display' : 'Hidden'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteMerchId(null)
                                      startEditMerch(m)
                                    }}
                                    aria-label={`Edit ${m.name}`}
                                    title="Edit merch"
                                    className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894]"
                                  >
                                    <PencilIcon className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMerchId(m.id)}
                                    aria-label={`Delete ${m.name}`}
                                    title="Delete merch"
                                    className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2Icon className="h-4 w-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )
            })()}

            {/* GALLERY ADD / EDIT FORM (Full-Screen Framing + Live Popup/Carousel/Collection Preview) */}
            {tab === 'gallery' && view === 'form' && (
              <GalleryArtworkStudio
                editingItem={editingGalleryItem}
                formId="admin-modal-gallery-form"
                inlineActions
                saving={gallerySaving}
                setSaving={setGallerySaving}
                onSave={async payload => {
                  setErrorMsg(null)
                  setStatusMsg(null)
                  if (editingGalleryItem && onUpdateGalleryItem) {
                    await onUpdateGalleryItem(editingGalleryItem.id, payload)
                    setStatusMsg(`Saved framing & details for "${payload.title}".`)
                  } else if (onCreateGalleryItem) {
                    await onCreateGalleryItem(payload)
                    setStatusMsg(`Published "${payload.title}" to Gallery.`)
                  }
                  setEditingGalleryItem(null)
                  setView('list')
                }}
                onDelete={
                  editingGalleryItem && /^\d+$/.test(editingGalleryItem.id) && onDeleteGalleryItem
                    ? async () => {
                        setErrorMsg(null)
                        setStatusMsg(null)
                        const removedTitle = editingGalleryItem.title
                        await onDeleteGalleryItem(editingGalleryItem.id)
                        setStatusMsg(`Deleted "${removedTitle}" from Gallery.`)
                        setEditingGalleryItem(null)
                        setView('list')
                      }
                    : undefined
                }
                onCancel={() => {
                  setEditingGalleryItem(null)
                  setView('list')
                }}
              />
            )}

            {/* GALLERY MANAGE LIST */}
            {tab === 'gallery' && view === 'list' && (() => {
              const isPlaceholderGallery = galleryItems.length === 0
              const visibleGallery = isPlaceholderGallery
                ? DEFAULT_GALLERY_PLACEHOLDERS
                : galleryItems
              const bentoPreview = computeGalleryBentoLayout(visibleGallery)

              const nextCardSize = (cur: GalleryCardSize): GalleryCardSize =>
                cur === 'auto' ? 'wide' : cur === 'wide' ? 'compact' : 'auto'

              const nextFrameTone = (cur: GalleryFrameTone): GalleryFrameTone =>
                cur === 'auto' ? 'white' : cur === 'white' ? 'black' : 'auto'

              const handleQuickCycleSize = async (item: GalleryItem) => {
                if (!onUpdateGalleryItem || gallerySaving) return
                const current = normalizeCardSize(item.cardSize)
                const next = nextCardSize(current)
                setErrorMsg(null)
                setStatusMsg(null)
                setGallerySaving(true)
                try {
                  const framing = getGalleryFraming(item)
                  await onUpdateGalleryItem(item.id, {
                    title: item.title,
                    artist: item.artist,
                    artistUrl: item.artistUrl || '',
                    description: item.description || '',
                    imageUrl: item.imageUrl,
                    imageFit: framing.imageFit,
                    focusX: framing.focusX,
                    focusY: framing.focusY,
                    imageScale: framing.imageScale,
                    cardSize: next,
                    frameTone: normalizeFrameTone(item.frameTone),
                  })
                  setStatusMsg(
                    `"${item.title}" set to ${next === 'auto' ? 'Auto' : next === 'wide' ? 'Wide' : 'Compact'}.`
                  )
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Could not update card size.')
                } finally {
                  setGallerySaving(false)
                }
              }

              const handleQuickCycleFrame = async (item: GalleryItem) => {
                if (!onUpdateGalleryItem || gallerySaving) return
                const current = normalizeFrameTone(item.frameTone)
                const next = nextFrameTone(current)
                setErrorMsg(null)
                setStatusMsg(null)
                setGallerySaving(true)
                try {
                  const framing = getGalleryFraming(item)
                  await onUpdateGalleryItem(item.id, {
                    title: item.title,
                    artist: item.artist,
                    artistUrl: item.artistUrl || '',
                    description: item.description || '',
                    imageUrl: item.imageUrl,
                    imageFit: framing.imageFit,
                    focusX: framing.focusX,
                    focusY: framing.focusY,
                    imageScale: framing.imageScale,
                    cardSize: normalizeCardSize(item.cardSize),
                    frameTone: next,
                  })
                  setStatusMsg(
                    `"${item.title}" carousel frame set to ${next === 'auto' ? 'Auto' : next === 'white' ? 'Pearl White' : 'Obsidian Black'}.`
                  )
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : 'Could not update carousel frame.')
                } finally {
                  setGallerySaving(false)
                }
              }

              const savedGalleryItems = visibleGallery.filter(g => /^\d+$/.test(g.id))

              return (
                <div>
                  <p className="mb-3 text-[12px] text-[#6e6e73]">
                    {onReorderGallery && savedGalleryItems.length > 0 ? (
                      <>
                        Change a <span className="font-semibold text-[#1d1d1f]">#</span> number to arrange Bento rows &amp; marquee order, or tap <span className="font-semibold text-[#1d1d1f]">Auto / Wide / Compact</span> to mix layouts.
                      </>
                    ) : (
                      <>
                        Tap any card to upload/reframe or tap <span className="font-semibold text-[#1d1d1f]">Auto / Wide / Compact</span> to mix layouts — Compact cards always keep their true 1/3 Polaroid size.
                      </>
                    )}
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null)
                      setStatusMsg(null)
                      setEditingGalleryItem(null)
                      setView('form')
                    }}
                    className="mb-4 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#1d1d1f] text-[13.5px] font-semibold text-white transition hover:bg-[#a288c7] active:scale-[0.99]"
                  >
                    <PlusIcon className="h-4 w-4" />
                    <span>Add New Fan Art</span>
                  </button>

                  {/* Live Validated Bento Row Map (shows exact 6-col desktop rows in real time) */}
                  {bentoPreview.rows.length > 0 && (
                    <div className="mb-4 rounded-2xl border border-[#1d1d1f]/8 bg-[#faf9fc] p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold tracking-[0.08em] text-[#6f5894] uppercase">
                          Collection Grid Preview
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                          <CheckCircle2Icon className="h-3 w-3" />
                          <span>{bentoPreview.isValid ? 'Layout Ready' : 'Auto-Balanced'}</span>
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {bentoPreview.rows.map((row, rIdx) => {
                          const freeSpan =
                            row.freeCols === 4
                              ? 'col-span-4'
                              : row.freeCols === 2
                                ? 'col-span-2'
                                : ''
                          return (
                            <div key={rIdx} className="grid grid-cols-6 gap-1.5">
                              {row.slots.map(slot => {
                                const colSpan =
                                  slot.span === 4
                                    ? 'col-span-4'
                                    : slot.span === 3
                                      ? 'col-span-3'
                                      : 'col-span-2'
                                const sizePref = normalizeCardSize(slot.item.cardSize)
                                return (
                                  <m.button
                                    key={slot.item.id}
                                    layout="position"
                                    transition={{ layout: { duration: 0.42, ease: [0.22, 1, 0.36, 1] } }}
                                    type="button"
                                    title={`${slot.item.title} (${sizePref}) — tap to edit`}
                                    onClick={() => {
                                      setErrorMsg(null)
                                      setStatusMsg(null)
                                      setConfirmDeleteGalleryId(null)
                                      setEditingGalleryItem(slot.item)
                                      setView('form')
                                    }}
                                    className={`${colSpan} flex h-7 cursor-pointer items-center justify-between gap-1.5 overflow-hidden rounded-lg border px-2 text-left text-[10.5px] font-bold transition hover:brightness-95 ${
                                      slot.resolvedKind === 'wide'
                                        ? 'border-[#1d1d1f]/15 bg-[#a288c7] text-white'
                                        : 'border-[#a288c7]/40 bg-white text-[#5f448a]'
                                    }`}
                                  >
                                    <span className="truncate">{slot.item.title}</span>
                                    <span className="shrink-0 text-[9px] uppercase opacity-80">
                                      {sizePref === 'auto' ? 'Auto' : sizePref === 'wide' ? 'W' : 'C'}
                                    </span>
                                  </m.button>
                                )
                              })}
                              {freeSpan && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setErrorMsg(null)
                                    setStatusMsg(null)
                                    setEditingGalleryItem(null)
                                    setView('form')
                                  }}
                                  title="Open gallery space — tap to add another fan art"
                                  className={`${freeSpan} flex h-7 cursor-pointer items-center justify-center rounded-lg border border-dashed border-[#a288c7]/45 bg-white/55 text-[10px] font-semibold text-[#8a77a8] transition hover:border-[#a288c7] hover:bg-white hover:text-[#5f448a]`}
                                >
                                  + Open Space
                                </button>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {isPlaceholderGallery && (
                    <div className="mb-3 flex items-center gap-2 rounded-2xl bg-[#f3eef9] px-3.5 py-2.5 text-[12px] font-medium text-[#5f448a]">
                      <SparklesIcon className="h-4 w-4 shrink-0 text-[#a288c7]" />
                      <span>
                        Showing curated Starlight Archive cards — edit any piece or add community fan art to update the live gallery.
                      </span>
                    </div>
                  )}

                  <ul className="space-y-2.5">
                    {visibleGallery.map(item => {
                      const framing = getGalleryFraming(item)
                      const cardSize = normalizeCardSize(item.cardSize)
                      const frameTone = normalizeFrameTone(item.frameTone)
                      const isSaved = /^\d+$/.test(item.id)
                      const savedIdx = isSaved ? savedGalleryItems.findIndex(g => g.id === item.id) : -1
                      const confirmingThis = confirmDeleteGalleryId === item.id
                      return (
                        <li
                          key={item.id}
                          onClick={() => {
                            setErrorMsg(null)
                            setStatusMsg(null)
                            setConfirmDeleteGalleryId(null)
                            setEditingGalleryItem(item)
                            setView('form')
                          }}
                          className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#1d1d1f]/[0.07] bg-[#fbfbfd] p-2.5 transition hover:border-[#a288c7]/50 hover:bg-white active:scale-[0.995]"
                        >
                          {isSaved && onReorderGallery && savedIdx >= 0 && (
                            <div className="shrink-0" onClick={e => e.stopPropagation()}>
                              <OrderNumberInput
                                value={savedIdx + 1}
                                max={savedGalleryItems.length}
                                label={item.title}
                                disabled={gallerySaving}
                                onCommit={nextOrder => void handleGalleryOrderChange(item, nextOrder)}
                              />
                            </div>
                          )}

                          <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-[#1d1d1f]/10 bg-[#16151a]">
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              style={getGalleryImageStyle(item)}
                              className="h-full w-full"
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13.5px] font-semibold text-[#1d1d1f]">
                              {item.title}
                            </p>
                            <p className="truncate text-[11.5px] font-medium text-[#6f5894]">
                              Art by {item.artist}
                            </p>
                            <div
                              className="mt-1 flex flex-wrap items-center gap-1.5"
                              onClick={e => e.stopPropagation()}
                            >
                              {isSaved && onUpdateGalleryItem ? (
                                <button
                                  type="button"
                                  disabled={gallerySaving}
                                  onClick={() => void handleQuickCycleSize(item)}
                                  title="Tap to switch card size: Auto → Wide → Compact"
                                  className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10px] font-bold transition active:scale-95 ${
                                    cardSize === 'wide'
                                      ? 'bg-[#1d1d1f] text-white hover:bg-[#a288c7]'
                                      : cardSize === 'compact'
                                        ? 'bg-[#a288c7] text-white hover:bg-[#1d1d1f]'
                                        : 'bg-[#f2eef8] text-[#6f5894] hover:bg-[#1d1d1f] hover:text-white'
                                  }`}
                                >
                                  {cardSize === 'auto'
                                    ? 'Size: Auto'
                                    : cardSize === 'wide'
                                      ? 'Size: Wide'
                                      : 'Size: Compact'}
                                </button>
                              ) : (
                                <span className="rounded-full bg-[#f2eef8] px-2 py-0.5 text-[10px] font-bold text-[#6f5894]">
                                  {cardSize === 'auto' ? 'Auto' : cardSize === 'wide' ? 'Wide' : 'Compact'}
                                </span>
                              )}
                              {isSaved && onUpdateGalleryItem && (
                                <button
                                  type="button"
                                  disabled={gallerySaving}
                                  onClick={() => void handleQuickCycleFrame(item)}
                                  title="Tap to switch carousel Polaroid frame: Auto → White → Black"
                                  className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10px] font-bold transition active:scale-95 ${
                                    frameTone === 'black'
                                      ? 'bg-[#161321] text-[#d7b4ff] ring-1 ring-[#a288c7]/50 hover:bg-[#2a233d]'
                                      : frameTone === 'white'
                                        ? 'bg-white text-[#1d1d1f] ring-1 ring-[#1d1d1f]/18 hover:bg-[#f2eef8]'
                                        : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#1d1d1f] hover:text-white'
                                  }`}
                                >
                                  {frameTone === 'auto'
                                    ? 'Frame: Auto'
                                    : frameTone === 'white'
                                      ? 'Frame: White'
                                      : 'Frame: Black'}
                                </button>
                              )}
                              <span className="rounded-full bg-[#f5f5f7] px-2 py-0.5 text-[10px] font-semibold text-[#6e6e73]">
                                {framing.imageFit === 'contain' ? 'Whole Art' : 'Fill Frame'}
                              </span>
                              {!isSaved && (
                                <span className="rounded-full bg-[#f3eef9] px-2 py-0.5 text-[10px] font-semibold text-[#6f5894]">
                                  Starter
                                </span>
                              )}
                            </div>
                          </div>

                          <div
                            className="flex shrink-0 items-center gap-1.5"
                            onClick={e => e.stopPropagation()}
                          >
                            {confirmingThis && isSaved && onDeleteGalleryItem ? (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setErrorMsg(null)
                                    setStatusMsg(null)
                                    setConfirmDeleteGalleryId(null)
                                    try {
                                      await onDeleteGalleryItem(item.id)
                                      setStatusMsg(`Deleted "${item.title}" from Gallery.`)
                                    } catch (err) {
                                      setErrorMsg(
                                        err instanceof Error ? err.message : 'Could not delete fan art.'
                                      )
                                    }
                                  }}
                                  className="inline-flex h-9 cursor-pointer items-center rounded-full bg-red-600 px-3 text-[11.5px] font-bold text-white transition hover:bg-red-700"
                                >
                                  Delete?
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteGalleryId(null)}
                                  className="h-9 cursor-pointer rounded-full px-2 text-[11.5px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f]"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setErrorMsg(null)
                                    setStatusMsg(null)
                                    setConfirmDeleteGalleryId(null)
                                    setEditingGalleryItem(item)
                                    setView('form')
                                  }}
                                  aria-label={`Edit ${item.title}`}
                                  title="Edit photo & framing"
                                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 text-[11.5px] font-bold text-[#1d1d1f] ring-1 ring-[#1d1d1f]/10 transition hover:bg-[#1d1d1f] hover:text-white"
                                >
                                  <PencilIcon className="h-3.5 w-3.5" />
                                  <span className="hidden sm:inline">Edit</span>
                                </button>
                                {isSaved && onDeleteGalleryItem && (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteGalleryId(item.id)}
                                    aria-label={`Delete ${item.title}`}
                                    title="Delete fan art"
                                    className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white text-[#6e6e73] ring-1 ring-[#1d1d1f]/10 transition hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2Icon className="h-4 w-4" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })()}

            {/* CUSTOMIZE HUB (Apple iOS Settings Grouped Menu) */}
            {tab === 'copy' && copyPage === 'menu' && (
              <div className="space-y-5">
                <div>
                  <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-[0.08em] text-[#6e6e73] uppercase">
                    Hero &amp; Story
                  </p>
                  <div className="divide-y divide-[#1d1d1f]/[0.07] overflow-hidden rounded-[20px] border border-[#1d1d1f]/[0.08] bg-white">
                    {(
                      [
                        {
                          id: 'hero',
                          title: 'Hero Stage',
                          subtitle: 'Model PNG, TAeOH & VTUBER, PC / iPad / Mobile sizes',
                          Icon: LayersIcon,
                        },
                        {
                          id: 'intro',
                          title: 'Intro & Bio',
                          subtitle: 'Roles, lavender headline & Thai / English story',
                          Icon: TypeIcon,
                        },
                        {
                          id: 'letter',
                          title: 'Note Letter',
                          subtitle: 'Starlight calling card greeting & rotating notes',
                          Icon: MailIcon,
                        },
                      ] as const
                    ).map(row => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => {
                          setCopySection(row.id)
                          setCopyPage('detail')
                        }}
                        className="flex min-h-[60px] w-full cursor-pointer items-center gap-3.5 px-4 py-3 text-left transition hover:bg-[#faf9fc] active:bg-[#f2eef8]/70"
                      >
                        <span className="grid h-9.5 w-9.5 shrink-0 place-items-center rounded-xl bg-[#f2eef8] text-[#6f5894]">
                          <row.Icon className="h-4.5 w-4.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-semibold text-[#1d1d1f]">
                            {row.title}
                          </span>
                          <span className="block truncate text-[12px] text-[#6e6e73]">
                            {row.subtitle}
                          </span>
                        </span>
                        <ChevronRightIcon className="h-4.5 w-4.5 shrink-0 text-[#c7c7cc]" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-[0.08em] text-[#6e6e73] uppercase">
                    Sections &amp; Schedule
                  </p>
                  <div className="divide-y divide-[#1d1d1f]/[0.07] overflow-hidden rounded-[20px] border border-[#1d1d1f]/[0.08] bg-white">
                    {(
                      [
                        {
                          id: 'schedule',
                          title: 'Live Schedule',
                          subtitle: 'Stream calendar dates, titles & subtitle',
                          Icon: CalendarIcon,
                        },
                        {
                          id: 'songs',
                          title: 'Songs Headings',
                          subtitle: 'Featured Home & Songs Archive titles',
                          Icon: Music2Icon,
                        },
                        {
                          id: 'merch',
                          title: 'Merch Text & Banner',
                          subtitle: 'Page intro text, headings & drop alert link',
                          Icon: ShoppingBagIcon,
                        },
                        {
                          id: 'gallery',
                          title: 'Fan Art Gallery',
                          subtitle: 'Gallery page heading & Polaroid archive subtitle',
                          Icon: ImageIcon,
                        },
                      ] as const
                    ).map(row => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => {
                          setCopySection(row.id)
                          setCopyPage('detail')
                        }}
                        className="flex min-h-[60px] w-full cursor-pointer items-center gap-3.5 px-4 py-3 text-left transition hover:bg-[#faf9fc] active:bg-[#f2eef8]/70"
                      >
                        <span className="grid h-9.5 w-9.5 shrink-0 place-items-center rounded-xl bg-[#f2eef8] text-[#6f5894]">
                          <row.Icon className="h-4.5 w-4.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-semibold text-[#1d1d1f]">
                            {row.title}
                          </span>
                          <span className="block truncate text-[12px] text-[#6e6e73]">
                            {row.subtitle}
                          </span>
                        </span>
                        <ChevronRightIcon className="h-4.5 w-4.5 shrink-0 text-[#c7c7cc]" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-[0.08em] text-[#6e6e73] uppercase">
                    On-Page Controls
                  </p>
                  <div className="overflow-hidden rounded-[20px] border border-[#1d1d1f]/[0.08] bg-white">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={editMode}
                      onClick={() => {
                        onToggleEditMode()
                        if (!editMode) requestClose()
                      }}
                      className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3.5 px-4 py-3 text-left transition hover:bg-[#faf9fc]"
                    >
                      <span className="flex min-w-0 items-center gap-3.5">
                        <span className="grid h-9.5 w-9.5 shrink-0 place-items-center rounded-xl bg-[#f2eef8] text-[#6f5894]">
                          <PencilIcon className="h-4.5 w-4.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[14px] font-semibold text-[#1d1d1f]">
                            Visual Edit Mode
                          </span>
                          <span className="block truncate text-[12px] text-[#6e6e73]">
                            Show quick heading edit pills directly on the page
                          </span>
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                          editMode ? 'bg-[#a288c7]' : 'bg-[#d8d8de]'
                        }`}
                      >
                        <span
                          className={`h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                            editMode ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* CUSTOMIZE DETAIL PAGE */}
            {tab === 'copy' && copyPage === 'detail' && (
              <form id="taeoh-copy-form" onSubmit={handleSaveSiteCopy} className="space-y-5">

                {/* DEDICATED PAGE 1: HERO STAGE (Per-Device PC / iPad / Mobile Layout + Shared Titles & Model PNG) */}
                {copySection === 'hero' && (() => {
                  const allLayouts = parseHeroLayouts(copyDraft)
                  const activeLayout = allLayouts[stageViewport]
                  const currentDevice = detectHeroViewport()
                  const deviceLabel =
                    stageViewport === 'desktop'
                      ? 'PC'
                      : stageViewport === 'tablet'
                        ? 'iPad / Tablet'
                        : 'Mobile'
                  const modelScale = Math.min(1.8, Math.max(0.6, activeLayout.imageScale))
                  const modelX = activeLayout.imageOffsetX
                  const modelY = activeLayout.imageOffsetY
                  const modelLayer = activeLayout.imageLayer
                  const w1Scale = Math.min(1.8, Math.max(0.5, activeLayout.word1Scale))
                  const w2Scale = Math.min(1.8, Math.max(0.5, activeLayout.word2Scale))
                  const w2Text = (copyDraft.heroLastName || 'VTUBER').trim()
                  const hasPositionOffset = modelX !== 0 || modelY !== 0

                  return (
                    <div className="space-y-4">
                      {/* Apple Segmented Responsive Device Switcher */}
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#f5f5f7] p-1">
                          {(
                            [
                              { id: 'desktop', label: 'PC', Icon: MonitorIcon },
                              { id: 'tablet', label: 'iPad / Tablet', Icon: TabletIcon },
                              { id: 'mobile', label: 'Mobile', Icon: SmartphoneIcon },
                            ] as const
                          ).map(vp => {
                            const active = stageViewport === vp.id
                            const customized = isHeroLayoutCustomized(allLayouts[vp.id])
                            const isCurrent = currentDevice === vp.id
                            return (
                              <button
                                key={vp.id}
                                type="button"
                                onClick={() => setStageViewport(vp.id)}
                                className={`relative inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-[12px] font-semibold transition ${
                                  active
                                    ? 'bg-white text-[#1d1d1f] shadow-xs'
                                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                                }`}
                              >
                                <vp.Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#6f5894]' : ''}`} />
                                <span className="truncate">{vp.label}</span>
                                {customized && (
                                  <span
                                    title="Custom layout saved"
                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a288c7]"
                                  />
                                )}
                                {isCurrent && !active && (
                                  <span className="sr-only">(current device)</span>
                                )}
                              </button>
                            )
                          })}
                        </div>
                        <p className="px-1 text-[11px] text-[#6e6e73]">
                          Size, layer &amp; position apply to{' '}
                          <span className="font-semibold text-[#6f5894]">{deviceLabel} only</span>
                          {stageViewport === currentDevice ? ' (this device)' : ''} — other screen sizes stay untouched.
                        </p>
                      </div>

                      {/* Adaptive Live Stage Preview Card (PC Editorial / Tablet Polaroid / Mobile Polaroid) */}
                      {stageViewport === 'desktop' ? (
                        <div className="relative h-[142px] overflow-hidden rounded-[22px] border border-[#1d1d1f]/[0.07] bg-[#f5f5f7] px-5 select-none">
                          <span className="absolute top-2.5 right-3 z-20 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                            PC Preview
                          </span>

                          <span
                            className="pointer-events-none absolute top-4 left-5 uppercase transition-[font-size] duration-100"
                            style={{
                              zIndex: modelLayer === 'back' ? 12 : 2,
                              fontFamily: "'Cinzel', 'Kanit', Georgia, serif",
                              fontWeight: 900,
                              color: '#a288c7',
                              fontSize: `${Math.round(38 * w1Scale)}px`,
                              lineHeight: 0.95,
                              letterSpacing: '0.04em',
                              textShadow: '2px 2px 0 #16151a',
                            }}
                          >
                            {copyDraft.heroFirstName || 'TAeOH'}
                          </span>

                          <img
                            src={copyDraft.heroImageUrl || DEFAULT_SITE_COPY.heroImageUrl}
                            alt="PC hero model preview"
                            className="pointer-events-none absolute bottom-0 left-1/2 h-[128px] w-auto max-w-none origin-bottom object-contain transition-transform duration-100"
                            style={{
                              zIndex: modelLayer === 'back' ? 4 : 8,
                              transform: `translate3d(calc(-50% + ${Math.round(modelX * 0.25)}px), ${Math.round(modelY * 0.25)}px, 0) scale(${modelScale})`,
                            }}
                          />

                          <span
                            className="pointer-events-none absolute right-5 bottom-4 uppercase transition-[font-size] duration-100"
                            style={{
                              zIndex: modelLayer === 'back' ? 12 : 10,
                              fontFamily: "'Barlow Condensed', 'Anton', 'Kanit', sans-serif",
                              fontWeight: 800,
                              fontStyle: 'italic',
                              fontSize: `${Math.round(30 * w2Scale)}px`,
                              lineHeight: 0.9,
                              letterSpacing: '0.03em',
                              textShadow: '1.5px 1.5px 0 #a288c7',
                            }}
                          >
                            <span
                              style={{
                                fontFamily: "'Cinzel', Georgia, serif",
                                fontStyle: 'normal',
                                fontWeight: 900,
                                color: '#a288c7',
                                textShadow: '1.5px 1.5px 0 #16151a',
                              }}
                            >
                              {w2Text.slice(0, 1)}
                            </span>
                            <span className="text-[#1d1d1f]">{w2Text.slice(1)}</span>
                          </span>
                        </div>
                      ) : stageViewport === 'tablet' ? (
                        <div className="relative flex items-center justify-center rounded-[22px] border border-[#1d1d1f]/[0.07] bg-[#f5f5f7] p-3.5 select-none">
                          <span className="absolute top-2.5 right-3 z-20 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                            Tablet Preview
                          </span>
                          <div className="relative h-[132px] w-[206px] overflow-hidden rounded-[14px] border-2 border-[#16151a] bg-[#16151a] p-[5px] pb-[18px] shadow-[4px_4px_0_#a288c7]">
                            <div
                              className="relative h-full w-full overflow-hidden rounded-[9px]"
                              style={{
                                background:
                                  'linear-gradient(184deg, #ccbbea 0%, #b49edb 36%, #9479c4 72%, #7055a0 100%)',
                              }}
                            >
                              <span
                                className="pointer-events-none absolute top-2 left-2.5 uppercase transition-[font-size] duration-100"
                                style={{
                                  zIndex: modelLayer === 'back' ? 12 : 2,
                                  fontFamily: "'Cinzel', 'Kanit', Georgia, serif",
                                  fontWeight: 900,
                                  color: '#ffffff',
                                  fontSize: `${Math.round(24 * w1Scale)}px`,
                                  lineHeight: 0.92,
                                  textShadow: '1.5px 1.5px 0 #16151a',
                                }}
                              >
                                {copyDraft.heroFirstName || 'TAeOH'}
                              </span>
                              <img
                                src={copyDraft.heroImageUrl || DEFAULT_SITE_COPY.heroImageUrl}
                                alt="Tablet hero model preview"
                                className="pointer-events-none absolute bottom-0 left-[28%] h-[96px] w-auto max-w-none origin-bottom object-contain transition-transform duration-100"
                                style={{
                                  zIndex: modelLayer === 'back' ? 4 : 8,
                                  transform: `translate3d(calc(-50% + ${Math.round(modelX * 0.25)}px), ${Math.round(modelY * 0.25)}px, 0) scale(${modelScale})`,
                                }}
                              />
                              <span
                                className="pointer-events-none absolute right-2.5 bottom-2 uppercase transition-[font-size] duration-100"
                                style={{
                                  zIndex: modelLayer === 'back' ? 12 : 10,
                                  fontFamily: "'Barlow Condensed', 'Anton', 'Kanit', sans-serif",
                                  fontWeight: 800,
                                  fontStyle: 'italic',
                                  fontSize: `${Math.round(20 * w2Scale)}px`,
                                  lineHeight: 0.9,
                                  textShadow: '1.5px 1.5px 0 #5a4280',
                                }}
                              >
                                <span
                                  style={{
                                    fontFamily: "'Cinzel', Georgia, serif",
                                    fontStyle: 'normal',
                                    fontWeight: 900,
                                    color: '#dcd0f6',
                                  }}
                                >
                                  {w2Text.slice(0, 1)}
                                </span>
                                <span className="text-white">{w2Text.slice(1)}</span>
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="relative flex items-center justify-center rounded-[22px] border border-[#1d1d1f]/[0.07] bg-[#f5f5f7] p-3 select-none">
                          <span className="absolute top-2.5 right-3 z-20 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                            Mobile Preview
                          </span>
                          <div className="relative h-[166px] w-[124px] overflow-hidden rounded-[14px] border-2 border-[#16151a] bg-[#16151a] p-[5px] pb-[22px] shadow-[4px_4px_0_#a288c7]">
                            <div
                              className="relative h-full w-full overflow-hidden rounded-[9px]"
                              style={{
                                background:
                                  'linear-gradient(184deg, #ccbbea 0%, #b49edb 36%, #9479c4 72%, #7055a0 100%)',
                              }}
                            >
                              <span
                                className="pointer-events-none absolute inset-x-0 top-2.5 text-center uppercase transition-[font-size] duration-100"
                                style={{
                                  zIndex: modelLayer === 'back' ? 12 : 2,
                                  fontFamily: "'Cinzel', 'Kanit', Georgia, serif",
                                  fontWeight: 900,
                                  color: '#ffffff',
                                  fontSize: `${Math.round(22 * w1Scale)}px`,
                                  lineHeight: 0.92,
                                  textShadow: '1.5px 1.5px 0 #16151a',
                                }}
                              >
                                {copyDraft.heroFirstName || 'TAeOH'}
                              </span>
                              <img
                                src={copyDraft.heroImageUrl || DEFAULT_SITE_COPY.heroImageUrl}
                                alt="Mobile hero model preview"
                                className="pointer-events-none absolute bottom-0 left-1/2 h-[116px] w-auto max-w-none origin-bottom object-contain transition-transform duration-100"
                                style={{
                                  zIndex: modelLayer === 'back' ? 4 : 8,
                                  transform: `translate3d(calc(-50% + ${Math.round(modelX * 0.28)}px), ${Math.round(modelY * 0.28)}px, 0) scale(${modelScale})`,
                                }}
                              />
                              <span
                                className="pointer-events-none absolute right-2 bottom-2 uppercase transition-[font-size] duration-100"
                                style={{
                                  zIndex: modelLayer === 'back' ? 12 : 10,
                                  fontFamily: "'Barlow Condensed', 'Anton', 'Kanit', sans-serif",
                                  fontWeight: 800,
                                  fontStyle: 'italic',
                                  fontSize: `${Math.round(18 * w2Scale)}px`,
                                  lineHeight: 0.9,
                                  textShadow: '1.5px 1.5px 0 #7b5ea8',
                                }}
                              >
                                <span
                                  style={{
                                    fontFamily: "'Cinzel', Georgia, serif",
                                    fontStyle: 'normal',
                                    fontWeight: 900,
                                    color: '#cbb3f2',
                                  }}
                                >
                                  {w2Text.slice(0, 1)}
                                </span>
                                <span className="text-white">{w2Text.slice(1)}</span>
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Apple Inset Group 1: Hero Titles (Shared Text + Per-Device Font Size) */}
                      <div>
                        <div className="mb-1.5 flex items-center justify-between px-1">
                          <p className="text-[11px] font-semibold tracking-[0.08em] text-[#6e6e73] uppercase">
                            Hero Titles &amp; Font Size
                          </p>
                          <span className="rounded-full bg-[#f2eef8] px-2 py-0.5 text-[10px] font-semibold text-[#6f5894]">
                            Size: {deviceLabel} only
                          </span>
                        </div>
                        <div className="divide-y divide-[#1d1d1f]/[0.07] overflow-hidden rounded-[20px] border border-[#1d1d1f]/[0.08] bg-[#fbfbfd]">
                          {(
                            [
                              {
                                label: 'Top Name',
                                textKey: 'heroFirstName' as const,
                                scaleField: 'word1Scale' as const,
                                textVal: copyDraft.heroFirstName,
                                scaleVal: w1Scale,
                                placeholder: 'TAeOH',
                              },
                              {
                                label: 'Subtitle',
                                textKey: 'heroLastName' as const,
                                scaleField: 'word2Scale' as const,
                                textVal: copyDraft.heroLastName,
                                scaleVal: w2Scale,
                                placeholder: 'VTUBER',
                              },
                            ] as const
                          ).map(item => {
                            const pct = Math.round(item.scaleVal * 100)
                            const isDefault = pct === 100
                            return (
                              <div key={item.textKey} className="space-y-2.5 bg-white px-4 py-3.5">
                                <div className="flex items-center gap-3">
                                  <span className="w-[74px] shrink-0 text-[12.5px] font-medium text-[#6e6e73]">
                                    {item.label}
                                  </span>
                                  <input
                                    required
                                    value={item.textVal}
                                    placeholder={item.placeholder}
                                    onChange={e =>
                                      setCopyDraft(p => ({ ...p, [item.textKey]: e.target.value }))
                                    }
                                    className="h-9 min-w-0 flex-1 rounded-xl border border-[#1d1d1f]/10 bg-[#f5f5f7] px-3 text-[14px] font-semibold text-[#1d1d1f] transition focus:border-[#a288c7] focus:bg-white focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={isDefault}
                                    onClick={() => updateStageDeviceLayout({ [item.scaleField]: 1 })}
                                    title={isDefault ? 'Default size (100%)' : 'Click to reset to 100%'}
                                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums transition ${
                                      isDefault
                                        ? 'bg-[#f5f5f7] text-[#6e6e73]'
                                        : 'cursor-pointer bg-[#a288c7] text-white hover:bg-[#8d72b5]'
                                    }`}
                                  >
                                    {pct}%
                                  </button>
                                </div>
                                <div className="flex items-center gap-2.5 pl-0 sm:pl-[86px]">
                                  <button
                                    type="button"
                                    aria-label={`Decrease ${item.label} font size for ${deviceLabel}`}
                                    onClick={() =>
                                      updateStageDeviceLayout({
                                        [item.scaleField]:
                                          Math.round(Math.max(0.5, item.scaleVal - 0.05) * 100) / 100,
                                      })
                                    }
                                    className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894] active:scale-95"
                                  >
                                    <MinusIcon className="h-4 w-4" />
                                  </button>
                                  <input
                                    type="range"
                                    min={0.5}
                                    max={1.8}
                                    step={0.02}
                                    value={item.scaleVal}
                                    onChange={e =>
                                      updateStageDeviceLayout({
                                        [item.scaleField]: parseFloat(e.target.value),
                                      })
                                    }
                                    aria-label={`${item.label} font size (${deviceLabel})`}
                                    className="apple-slider min-w-0 flex-1"
                                  />
                                  <button
                                    type="button"
                                    aria-label={`Increase ${item.label} font size for ${deviceLabel}`}
                                    onClick={() =>
                                      updateStageDeviceLayout({
                                        [item.scaleField]:
                                          Math.round(Math.min(1.8, item.scaleVal + 0.05) * 100) / 100,
                                      })
                                    }
                                    className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894] active:scale-95"
                                  >
                                    <PlusIcon className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>

                      {/* Apple Inset Group 2: Shared Model Cut-Out + Per-Device Size, Layer & Position */}
                      <div>
                        <div className="mb-1.5 flex items-center justify-between px-1">
                          <p className="text-[11px] font-semibold tracking-[0.08em] text-[#6e6e73] uppercase">
                            VTuber Model
                          </p>
                          <span className="rounded-full bg-[#f2eef8] px-2 py-0.5 text-[10px] font-semibold text-[#6f5894]">
                            Layout: {deviceLabel} only
                          </span>
                        </div>
                        <div className="divide-y divide-[#1d1d1f]/[0.07] overflow-hidden rounded-[20px] border border-[#1d1d1f]/[0.08] bg-white">
                          <div className="p-4">
                            <PhotoUploader
                              label="Model Cut-Out (Auto-WebP <= 350 KB)"
                              aspect="portrait"
                              preserveTransparency
                              value={copyDraft.heroImageUrl || DEFAULT_SITE_COPY.heroImageUrl}
                              onChange={url =>
                                setCopyDraft(p => ({
                                  ...p,
                                  heroImageUrl: url || DEFAULT_SITE_COPY.heroImageUrl,
                                }))
                              }
                            />
                          </div>

                          {/* Model Size Row */}
                          <div className="space-y-2 px-4 py-3.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[13px] font-medium text-[#1d1d1f]">
                                Model Size ({deviceLabel})
                              </span>
                              <button
                                type="button"
                                disabled={Math.round(modelScale * 100) === 100}
                                onClick={() => updateStageDeviceLayout({ imageScale: 1 })}
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums transition ${
                                  Math.round(modelScale * 100) === 100
                                    ? 'bg-[#f5f5f7] text-[#6e6e73]'
                                    : 'cursor-pointer bg-[#a288c7] text-white hover:bg-[#8d72b5]'
                                }`}
                              >
                                {Math.round(modelScale * 100)}%
                              </button>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                aria-label="Decrease model size"
                                onClick={() =>
                                  updateStageDeviceLayout({
                                    imageScale: Math.round(Math.max(0.6, modelScale - 0.05) * 100) / 100,
                                  })
                                }
                                className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#f2eef8] active:scale-95"
                              >
                                <MinusIcon className="h-4 w-4" />
                              </button>
                              <input
                                type="range"
                                min={0.6}
                                max={1.8}
                                step={0.02}
                                value={modelScale}
                                onChange={e =>
                                  updateStageDeviceLayout({ imageScale: parseFloat(e.target.value) })
                                }
                                aria-label={`Model size (${deviceLabel})`}
                                className="apple-slider min-w-0 flex-1"
                              />
                              <button
                                type="button"
                                aria-label="Increase model size"
                                onClick={() =>
                                  updateStageDeviceLayout({
                                    imageScale: Math.round(Math.min(1.8, modelScale + 0.05) * 100) / 100,
                                  })
                                }
                                className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#f2eef8] active:scale-95"
                              >
                                <PlusIcon className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          {/* Depth Layer Row */}
                          <div className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="flex items-center gap-2">
                              <LayersIcon className="h-4 w-4 text-[#a288c7]" />
                              <span className="text-[13px] font-medium text-[#1d1d1f]">Layer Order</span>
                            </div>
                            <div className="inline-flex rounded-full bg-[#f5f5f7] p-0.5">
                              {(
                                [
                                  { id: 'front', label: 'In Front' },
                                  { id: 'back', label: 'Behind Text' },
                                ] as const
                              ).map(opt => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => updateStageDeviceLayout({ imageLayer: opt.id })}
                                  className={`cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                                    modelLayer === opt.id
                                      ? 'bg-white text-[#1d1d1f] shadow-xs'
                                      : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Collapsible Fine-Tune Position (Progressive Disclosure) */}
                          <div>
                            <button
                              type="button"
                              onClick={() => setShowStagePosition(v => !v)}
                              className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left transition hover:bg-[#fbfbfd]"
                            >
                              <span className="text-[13px] font-medium text-[#1d1d1f]">
                                Fine-tune Position ({deviceLabel})
                              </span>
                              <span className="inline-flex items-center gap-2">
                                {hasPositionOffset && (
                                  <span className="rounded-full bg-[#f2eef8] px-2 py-0.5 text-[10.5px] font-semibold text-[#6f5894] tabular-nums">
                                    {modelX}, {modelY}px
                                  </span>
                                )}
                                <ChevronDownIcon
                                  className={`h-4 w-4 text-[#6e6e73] transition-transform duration-200 ${
                                    showStagePosition ? 'rotate-180' : ''
                                  }`}
                                />
                              </span>
                            </button>

                            {showStagePosition && (
                              <div className="space-y-3 border-t border-[#1d1d1f]/[0.06] bg-[#fbfbfd] px-4 py-3.5">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <div className="mb-1 flex items-center justify-between text-[11.5px] font-medium">
                                      <span className="text-[#6e6e73]">Left ↔ Right</span>
                                      <span className="font-semibold text-[#1d1d1f] tabular-nums">
                                        {modelX}px
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={-180}
                                      max={180}
                                      step={2}
                                      value={modelX}
                                      onChange={e =>
                                        updateStageDeviceLayout({
                                          imageOffsetX: parseInt(e.target.value, 10) || 0,
                                        })
                                      }
                                      className="apple-slider w-full"
                                    />
                                  </div>
                                  <div>
                                    <div className="mb-1 flex items-center justify-between text-[11.5px] font-medium">
                                      <span className="text-[#6e6e73]">Up ↕ Down</span>
                                      <span className="font-semibold text-[#1d1d1f] tabular-nums">
                                        {modelY}px
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={-180}
                                      max={180}
                                      step={2}
                                      value={modelY}
                                      onChange={e =>
                                        updateStageDeviceLayout({
                                          imageOffsetY: parseInt(e.target.value, 10) || 0,
                                        })
                                      }
                                      className="apple-slider w-full"
                                    />
                                  </div>
                                </div>
                                {hasPositionOffset && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateStageDeviceLayout({ imageOffsetX: 0, imageOffsetY: 0 })
                                    }
                                    className="cursor-pointer text-[11.5px] font-semibold text-[#6f5894] hover:underline"
                                  >
                                    Center model on {deviceLabel} (0, 0)
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })()}

                {/* DEDICATED PAGE 2: INTRO & BIO (Roles, Editorial Headline & Story) */}
                {copySection === 'intro' && (() => {
                  const roles = copyDraft.heroRoles
                    .split('/')
                    .map(r => r.trim())
                    .filter(Boolean)
                  const [primaryRole, ...secondaryRoles] = roles
                  const trimmedDesc = copyDraft.heroDescription.trim()
                  const bilingualMatch = trimmedDesc.match(
                    /^([\u0E00-\u0E7F][^\n]*?[?？])\s+([A-Za-z].+)$/s
                  )

                  return (
                    <div className="space-y-4">
                      {/* Live Editorial Intro Preview Card */}
                      <div className="relative rounded-[22px] border border-[#1d1d1f]/[0.07] bg-[#f5f5f7] p-4 sm:p-5">
                        <span className="absolute top-3 right-3.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6e6e73] uppercase">
                          Live Preview
                        </span>

                        {roles.length > 0 && (
                          <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[#1d1d1f]/12 pb-2.5 pr-24 font-mono text-[10px] font-semibold tracking-[0.1em] uppercase">
                            {primaryRole && (
                              <span className="inline-flex -skew-x-10 items-center gap-1 rounded-[3px] bg-[#16151a] px-2 py-0.5 text-white shadow-[2px_2px_0_#a288c7]">
                                <span className="skew-x-10 text-[#cbb3f2]">✦</span>
                                <span className="skew-x-10">{primaryRole}</span>
                              </span>
                            )}
                            {secondaryRoles.length > 0 && (
                              <span className="text-[#5a4280]">
                                {secondaryRoles.join(' / ')}
                              </span>
                            )}
                          </div>
                        )}

                        <p
                          className="m-0 text-[24px] leading-[1.06] font-extrabold tracking-[-0.02em] sm:text-[28px]"
                          style={{ fontFamily: "'Playfair Display', 'Kanit', Georgia, serif" }}
                        >
                          <span className="block text-[#16151a]">
                            {copyDraft.heroHeadlineLine1 || 'Songs sung under'}
                          </span>
                          <span className="block text-[#5f448a] italic">
                            {copyDraft.heroHeadlineLine2 || 'lavender skies.'}
                          </span>
                        </p>

                        <div
                          className="mt-3 text-[13px] leading-relaxed"
                          style={{ fontFamily: "'Kanit', ui-sans-serif, sans-serif" }}
                        >
                          {bilingualMatch ? (
                            <>
                              <p className="font-medium text-[#16151a]">{bilingualMatch[1]}</p>
                              <p className="mt-1 text-[#3d3a46]">{bilingualMatch[2]}</p>
                            </>
                          ) : (
                            <p className="text-[#3d3a46]">{copyDraft.heroDescription}</p>
                          )}
                        </div>
                      </div>

                      {/* Apple Inset Group 1: Editorial Headline */}
                      <div>
                        <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-[0.08em] text-[#6e6e73] uppercase">
                          Headline
                        </p>
                        <div className="divide-y divide-[#1d1d1f]/[0.07] overflow-hidden rounded-[20px] border border-[#1d1d1f]/[0.08] bg-white">
                          <label className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                            <span className="w-[104px] shrink-0 text-[12.5px] font-medium text-[#6e6e73]">
                              Line 1 <span className="text-[11px] opacity-75">(Dark)</span>
                            </span>
                            <input
                              required
                              value={copyDraft.heroHeadlineLine1}
                              placeholder="Songs sung under"
                              onChange={e =>
                                setCopyDraft(p => ({ ...p, heroHeadlineLine1: e.target.value }))
                              }
                              className="h-9 min-w-0 flex-1 rounded-xl border border-transparent bg-[#f5f5f7] px-3 text-[14px] font-medium text-[#1d1d1f] transition focus:border-[#a288c7] focus:bg-white focus:outline-none"
                            />
                          </label>
                          <label className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                            <span className="w-[104px] shrink-0 text-[12.5px] font-medium text-[#6f5894]">
                              Line 2 <span className="text-[11px] italic opacity-85">(Italic)</span>
                            </span>
                            <input
                              required
                              value={copyDraft.heroHeadlineLine2}
                              placeholder="lavender skies."
                              onChange={e =>
                                setCopyDraft(p => ({ ...p, heroHeadlineLine2: e.target.value }))
                              }
                              className="h-9 min-w-0 flex-1 rounded-xl border border-transparent bg-[#f5f5f7] px-3 text-[14px] font-medium text-[#5f448a] italic transition focus:border-[#a288c7] focus:bg-white focus:outline-none"
                            />
                          </label>
                        </div>
                      </div>

                      {/* Apple Inset Group 2: Bio / Story */}
                      <div>
                        <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-[0.08em] text-[#6e6e73] uppercase">
                          Bio &amp; Story
                        </p>
                        <div className="overflow-hidden rounded-[20px] border border-[#1d1d1f]/[0.08] bg-white p-3.5">
                          <textarea
                            required
                            rows={3}
                            value={copyDraft.heroDescription}
                            onChange={e =>
                              setCopyDraft(p => ({ ...p, heroDescription: e.target.value }))
                            }
                            placeholder="คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? Explore covers, Thai adaptations..."
                            className="w-full resize-none rounded-xl border border-transparent bg-[#f5f5f7] p-3 text-[14px] leading-relaxed text-[#1d1d1f] transition focus:border-[#a288c7] focus:bg-white focus:outline-none"
                          />
                          <p className="mt-2 px-1 text-[11px] text-[#6e6e73]">
                            A Thai line ending with <span className="font-semibold text-[#1d1d1f]">?</span> followed by English automatically styles as bold lead + subtitle.
                          </p>
                        </div>
                      </div>

                      {/* Apple Inset Group 3: Role Tags */}
                      <div>
                        <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-[0.08em] text-[#6e6e73] uppercase">
                          Role Badges
                        </p>
                        <div className="overflow-hidden rounded-[20px] border border-[#1d1d1f]/[0.08] bg-white p-3.5">
                          <input
                            required
                            value={copyDraft.heroRoles}
                            placeholder="VTUBER / VOCALIST / STORYTELLER"
                            onChange={e =>
                              setCopyDraft(p => ({ ...p, heroRoles: e.target.value }))
                            }
                            className="h-10 w-full rounded-xl border border-transparent bg-[#f5f5f7] px-3.5 text-[13.5px] font-semibold tracking-[0.04em] text-[#1d1d1f] uppercase transition focus:border-[#a288c7] focus:bg-white focus:outline-none"
                          />
                          <p className="mt-2 px-1 text-[11px] text-[#6e6e73]">
                            Separate roles with <span className="font-semibold text-[#1d1d1f]">/</span> — the first role becomes the highlighted <span className="font-semibold text-[#6f5894]">✦ badge</span>.
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                })()}

                {copySection === 'letter' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Note Header</label>
                        <input
                          required
                          value={copyDraft.letterEyebrow}
                          onChange={e => setCopyDraft(p => ({ ...p, letterEyebrow: e.target.value }))}
                          className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Greeting</label>
                        <input
                          required
                          value={copyDraft.letterGreeting}
                          onChange={e => setCopyDraft(p => ({ ...p, letterGreeting: e.target.value }))}
                          className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Note 01</label>
                      <textarea
                        required
                        rows={2}
                        value={copyDraft.letterMessage1}
                        onChange={e => setCopyDraft(p => ({ ...p, letterMessage1: e.target.value }))}
                        className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-3.5 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Note 02</label>
                      <textarea
                        required
                        rows={2}
                        value={copyDraft.letterMessage2}
                        onChange={e => setCopyDraft(p => ({ ...p, letterMessage2: e.target.value }))}
                        className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-3.5 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Note 03</label>
                      <textarea
                        required
                        rows={2}
                        value={copyDraft.letterMessage3}
                        onChange={e => setCopyDraft(p => ({ ...p, letterMessage3: e.target.value }))}
                        className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-3.5 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {copySection === 'schedule' && (() => {
                  const scheduleEvents = parseScheduleEvents(copyDraft.scheduleEventsJson)

                  const upsertEvent = () => {
                    if (!eventDate || !eventTitle.trim()) return
                    const nextEvent: ScheduleEvent = {
                      id: editingEventId ?? `evt-${Date.now()}`,
                      date: eventDate,
                      time: eventTime.trim() || '21:00',
                      title: eventTitle.trim(),
                      category: eventCategory,
                      platform: eventPlatform,
                    }
                    const nextList = editingEventId
                      ? scheduleEvents.map(ev => (ev.id === editingEventId ? nextEvent : ev))
                      : [...scheduleEvents, nextEvent]
                    nextList.sort(
                      (a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')
                    )
                    setCopyDraft(p => ({ ...p, scheduleEventsJson: JSON.stringify(nextList) }))
                    setEditingEventId(null)
                    setEventTitle('')
                  }

                  const removeEvent = (id: string) => {
                    const nextList = scheduleEvents.filter(ev => ev.id !== id)
                    setCopyDraft(p => ({ ...p, scheduleEventsJson: JSON.stringify(nextList) }))
                    if (editingEventId === id) {
                      setEditingEventId(null)
                      setEventTitle('')
                    }
                  }

                  const startEditEvent = (ev: ScheduleEvent) => {
                    setEditingEventId(ev.id)
                    setEventDate(ev.date)
                    setEventTime(ev.time)
                    setEventTitle(ev.title)
                    setEventCategory(ev.category)
                    setEventPlatform(ev.platform)
                  }

                  return (
                    <div className="space-y-4">
                      {/* Add / Edit Live Stream Box */}
                      <div className="space-y-3 rounded-2xl border border-[#1d1d1f]/10 bg-[#f5f5f7] p-4">
                        <div className="flex items-center justify-between">
                          <p className="text-[12.5px] font-bold text-[#1d1d1f]">
                            {editingEventId ? 'Edit Scheduled Stream' : 'Add Live Date & Game'}
                          </p>
                          {editingEventId && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEventId(null)
                                setEventTitle('')
                              }}
                              className="text-[11.5px] font-semibold text-[#6f5894] hover:underline"
                            >
                              Cancel Edit
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_120px]">
                          <div>
                            <label className="mb-1 block text-[11.5px] font-medium text-[#6e6e73]">
                              Date <span className="font-normal">(DD / MM / YYYY)</span>
                            </label>
                            <TypedDateInput
                              value={eventDate}
                              onChange={setEventDate}
                              allowEmpty={false}
                              compact
                              guideEmpty="Type DD / MM / YYYY or pick from calendar"
                              guideValidPrefix="Stream date:"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11.5px] font-medium text-[#6e6e73]">
                              Time <span className="font-normal">(24h)</span>
                            </label>
                            <input
                              type="text"
                              value={eventTime}
                              onChange={e => setEventTime(e.target.value)}
                              placeholder="21:00"
                              className="h-10 w-full rounded-2xl border border-[#d2d2d7] bg-white px-3 text-[13px] tabular-nums focus:border-[#a288c7] focus:outline-none"
                            />
                            <p className="mt-1 text-[11px] text-[#6e6e73]">e.g. 21:00</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="mb-1 block text-[11.5px] font-medium text-[#6e6e73]">Type</label>
                            <select
                              value={eventCategory}
                              onChange={e => setEventCategory(e.target.value as StreamCategory)}
                              className="h-10 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 text-[13px] focus:border-[#a288c7] focus:outline-none"
                            >
                              <option value="Game">Game</option>
                              <option value="Singing">Singing</option>
                              <option value="Collab">Collab</option>
                              <option value="Chatting">Chatting</option>
                              <option value="Special">Special</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-[11.5px] font-medium text-[#6e6e73]">Platform</label>
                            <select
                              value={eventPlatform}
                              onChange={e => setEventPlatform(e.target.value as 'YouTube' | 'Twitch')}
                              className="h-10 w-full rounded-xl border border-[#d2d2d7] bg-white px-3 text-[13px] focus:border-[#a288c7] focus:outline-none"
                            >
                              <option value="YouTube">YouTube</option>
                              <option value="Twitch">Twitch</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-[11.5px] font-medium text-[#6e6e73]">
                            Game / Stream Title
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={eventTitle}
                              onChange={e => setEventTitle(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  upsertEvent()
                                }
                              }}
                              placeholder="e.g. Persona 3 Reload part 6"
                              className="h-10 min-w-0 flex-1 rounded-xl border border-[#d2d2d7] bg-white px-3 text-[13px] focus:border-[#a288c7] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={upsertEvent}
                              disabled={!eventTitle.trim() || !eventDate}
                              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[#a288c7] px-3.5 text-[12px] font-semibold text-white transition hover:bg-[#8d72b5] disabled:opacity-40"
                            >
                              <PlusIcon className="h-3.5 w-3.5" />
                              {editingEventId ? 'Update' : 'Add'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Scheduled Streams List */}
                      <div>
                        <p className="mb-2 text-[12px] font-semibold text-[#6e6e73]">
                          Scheduled Streams ({scheduleEvents.length}) — click Save Site Text below to publish
                        </p>
                        {scheduleEvents.length === 0 ? (
                          <p className="rounded-2xl bg-[#f5f5f7] px-4 py-4 text-center text-[12.5px] text-[#6e6e73]">
                            No live dates scheduled yet. Add one above!
                          </p>
                        ) : (
                          <ul className="max-h-48 space-y-2 overflow-y-auto pr-1">
                            {scheduleEvents.map(ev => (
                              <li
                                key={ev.id}
                                className="flex items-center justify-between gap-2 rounded-2xl bg-[#f5f5f7] px-3.5 py-2.5"
                              >
                                <div className="min-w-0">
                                  <p className="text-[11px] font-semibold text-[#6f5894] tabular-nums">
                                    {ev.date} · {ev.time} · {ev.category} ({ev.platform})
                                  </p>
                                  <p className="truncate text-[13px] font-semibold text-[#1d1d1f]">
                                    {ev.title}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEditEvent(ev)}
                                    title="Edit stream"
                                    className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894]"
                                  >
                                    <PencilIcon className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removeEvent(ev.id)}
                                    title="Remove stream"
                                    className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                                  >
                                    <Trash2Icon className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Schedule Heading</label>
                          <input
                            required
                            value={copyDraft.scheduleTitle}
                            onChange={e => setCopyDraft(p => ({ ...p, scheduleTitle: e.target.value }))}
                            className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Schedule Subtitle</label>
                          <input
                            required
                            value={copyDraft.scheduleSubtitle}
                            onChange={e => setCopyDraft(p => ({ ...p, scheduleSubtitle: e.target.value }))}
                            className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  )
                })()}

                {copySection === 'songs' && (
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Home Songs Heading</label>
                      <input
                        required
                        value={copyDraft.homeSongsTitle}
                        onChange={e => setCopyDraft(p => ({ ...p, homeSongsTitle: e.target.value }))}
                        className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Songs Page Heading</label>
                      <input
                        required
                        value={copyDraft.pageSongsTitle}
                        onChange={e => setCopyDraft(p => ({ ...p, pageSongsTitle: e.target.value }))}
                        className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {copySection === 'merch' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Home Merch Heading</label>
                        <input
                          required
                          value={copyDraft.homeMerchTitle}
                          onChange={e => setCopyDraft(p => ({ ...p, homeMerchTitle: e.target.value }))}
                          className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Merch Page Heading</label>
                        <input
                          required
                          value={copyDraft.pageMerchTitle}
                          onChange={e => setCopyDraft(p => ({ ...p, pageMerchTitle: e.target.value }))}
                          className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                        Merch Page Intro Text
                      </label>
                      <textarea
                        required
                        rows={3}
                        value={copyDraft.merchPageSubtitle}
                        onChange={e => setCopyDraft(p => ({ ...p, merchPageSubtitle: e.target.value }))}
                        placeholder={DEFAULT_SITE_COPY.merchPageSubtitle}
                        className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-3.5 text-[16px] leading-relaxed focus:border-[#a288c7] focus:bg-white focus:outline-none sm:text-[14px]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Drop Alert Title</label>
                      <input
                        required
                        value={copyDraft.dropAlertTitle}
                        onChange={e => setCopyDraft(p => ({ ...p, dropAlertTitle: e.target.value }))}
                        className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Drop Alert Subtitle</label>
                        <input
                          required
                          value={copyDraft.dropAlertSubtitle}
                          onChange={e => setCopyDraft(p => ({ ...p, dropAlertSubtitle: e.target.value }))}
                          className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Drop Button Label</label>
                        <input
                          required
                          value={copyDraft.dropAlertButton}
                          onChange={e => setCopyDraft(p => ({ ...p, dropAlertButton: e.target.value }))}
                          className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                        Drop Alerts CTA Link <span className="font-normal text-[#6e6e73]">(e.g. X/Twitter or Form URL)</span>
                      </label>
                      <input
                        type="url"
                        value={copyDraft.dropAlertUrl}
                        onChange={e => setCopyDraft(p => ({ ...p, dropAlertUrl: e.target.value }))}
                        placeholder={DEFAULT_SITE_COPY.dropAlertUrl}
                        className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[16px] focus:border-[#a288c7] focus:bg-white focus:outline-none sm:text-[14px]"
                      />
                    </div>
                  </div>
                )}

                {copySection === 'gallery' && (
                  <div className="space-y-4">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                        Gallery Page Heading
                      </label>
                      <input
                        required
                        value={copyDraft.galleryPageTitle}
                        onChange={e => setCopyDraft(p => ({ ...p, galleryPageTitle: e.target.value }))}
                        placeholder={DEFAULT_SITE_COPY.galleryPageTitle}
                        className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[16px] focus:border-[#a288c7] focus:bg-white focus:outline-none sm:text-[14px]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                        Gallery Page Subtitle
                      </label>
                      <textarea
                        required
                        rows={3}
                        value={copyDraft.galleryPageSubtitle}
                        onChange={e => setCopyDraft(p => ({ ...p, galleryPageSubtitle: e.target.value }))}
                        placeholder={DEFAULT_SITE_COPY.galleryPageSubtitle}
                        className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-3.5 text-[16px] leading-relaxed focus:border-[#a288c7] focus:bg-white focus:outline-none sm:text-[14px]"
                      />
                    </div>
                  </div>
                )}

              </form>
            )}
          </div>
        )}
        </div>

        {/* Fixed Non-Scrolling Apple Bottom Save Bar for Customize Pages */}
        {isLoggedIn && tab === 'copy' && copyPage === 'detail' && (
          <div className="shrink-0 space-y-2 border-t border-[#1d1d1f]/[0.08] bg-white px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-7 sm:pb-5">
            <button
              type="submit"
              form="taeoh-copy-form"
              disabled={loading || !hasCopyChanges}
              className={`inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-[14.5px] font-semibold transition active:scale-[0.99] disabled:cursor-default ${
                hasCopyChanges
                  ? 'bg-[#a288c7] text-white shadow-sm hover:bg-[#8d72b5]'
                  : 'bg-[#f5f5f7] text-[#6e6e73]'
              }`}
            >
              <SaveIcon className="h-4 w-4" />
              {loading ? 'Saving...' : hasCopyChanges ? 'Save Changes' : 'All Changes Saved'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleLoadPreviousCopy}
                disabled={!previousCopy && !hasCopyChanges}
                className="inline-flex h-9.5 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#f5f5f7] px-3 text-[12px] font-semibold text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894] disabled:cursor-default disabled:opacity-40"
              >
                <HistoryIcon className="h-3.5 w-3.5" />
                {hasCopyChanges ? 'Discard Draft' : 'Load Previous'}
              </button>
              <button
                type="button"
                onClick={handleResetAllToDefault}
                className="inline-flex h-9.5 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#f5f5f7] px-3 text-[12px] font-semibold text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
              >
                <RotateCcwIcon className="h-3.5 w-3.5" />
                Reset All
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
