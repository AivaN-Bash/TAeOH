import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2Icon,
  HistoryIcon,
  HomeIcon,
  LockIcon,
  LogOutIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  SaveIcon,
  SparklesIcon,
  Trash2Icon,
  TypeIcon,
  XIcon,
} from 'lucide-react'
import { TaeohLogo } from '@/components/TaeohLogo'
import { PhotoUploader } from '@/components/PhotoUploader'
import { TypedDateInput } from '@/components/TypedDateInput'
import {
  DEFAULT_SITE_COPY,
  parseScheduleEvents,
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
import type { MerchCategory, MerchItem, MerchStatus, Song, SongCategory } from '@/types'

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
  merchCategories?: string[]
  onSaveMerchCategories?: (nextCategories: string[], deletedCategory?: string) => Promise<number>
  siteCopy: SiteCopy
  onSiteCopyChange: (next: SiteCopy) => void
  editMode: boolean
  onToggleEditMode: () => void
  initialTab: 'songs' | 'merch' | 'copy' | null
  onClearInitialTab: () => void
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
  onCommit,
}: {
  value: number
  max: number
  label: string
  onCommit: (nextOrder: number) => void
}) {
  const [draft, setDraft] = useState(String(value))
  const [lastProp, setLastProp] = useState(value)

  if (value !== lastProp) {
    setLastProp(value)
    setDraft(String(value))
  }

  const commit = () => {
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
      className="flex shrink-0 items-center gap-0.5 rounded-xl border border-[#1d1d1f]/12 bg-white px-2 py-1 text-[11px] font-semibold text-[#6e6e73] transition focus-within:border-[#a288c7] focus-within:text-[#6f5894]"
      title={`Swap position for ${label} (1–${max})`}
    >
      <span className="select-none">#</span>
      <input
        type="number"
        min={1}
        max={Math.max(1, max)}
        aria-label={`Display order for ${label}`}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            setDraft(String(value))
            e.currentTarget.blur()
          }
        }}
        className="w-8 bg-transparent text-center text-[12px] font-bold text-[#1d1d1f] tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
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
  merchCategories: propMerchCategories,
  onSaveMerchCategories,
  siteCopy,
  onSiteCopyChange,
  editMode,
  onToggleEditMode,
  initialTab,
  onClearInitialTab,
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
  const [tab, setTab] = useState<'songs' | 'merch' | 'copy'>('songs')
  const [copySection, setCopySection] = useState<SiteCopySection>('hero')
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
  const [confirmDelete, setConfirmDelete] = useState(false)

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
      if (initialTab) {
        setTab(initialTab)
        if (initialTab !== 'copy') setView('list')
        onClearInitialTab()
      }
      if (initialCopySection) {
        setTab('copy')
        setCopySection(initialCopySection)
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
      featured: merchShowOnHome,
      ...(parsedOrder && parsedOrder >= 1 && parsedOrder <= 9999 ? { displayOrder: parsedOrder } : {}),
    }

    setLoading(true)
    try {
      if (editingMerchId !== null) {
        const updated = await updateMerch(editingMerchId, payload)
        onLocalMerchUpdate(updated)
        if (parsedOrder) void onCatalogUpdated()
        setStatusMsg('Merch updated — live for all visitors!')
      } else {
        const created = await createMerch(payload)
        onLocalMerchAdd(created)
        if (parsedOrder) void onCatalogUpdated()
        setStatusMsg('Merch published — live for all visitors!')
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
    if (Object.keys(payload).length === 0) {
      setStatusMsg('No changes to save.')
      return
    }

    const previous = { ...siteCopy }
    snapshotPreviousCopy(previous)
    onSiteCopyChange({ ...copyDraft })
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

  const handleResetCopySection = () => {
    const keysBySection: Record<SiteCopySection, (keyof SiteCopy)[]> = {
      hero: [
        'heroFirstName',
        'heroLastName',
        'heroWord1Scale',
        'heroWord2Scale',
        'heroRoles',
        'heroHeadlineLine1',
        'heroHeadlineLine2',
        'heroDescription',
      ],
      letter: ['letterEyebrow', 'letterGreeting', 'letterStamp', 'letterMessage1', 'letterMessage2', 'letterMessage3'],
      schedule: ['scheduleTitle', 'scheduleSubtitle', 'scheduleEventsJson'],
      songs: ['homeSongsTitle', 'pageSongsTitle'],
      merch: ['homeMerchTitle', 'pageMerchTitle', 'merchPageSubtitle', 'dropAlertTitle', 'dropAlertSubtitle', 'dropAlertButton'],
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

  const isEditing = (tab === 'songs' && editingSongId !== null) || (tab === 'merch' && editingMerchId !== null)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="TAeOH Studio"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="relative max-h-[92svh] w-full max-w-[560px] overflow-y-auto rounded-t-[28px] bg-white p-6 pb-[max(24px,env(safe-area-inset-bottom))] text-[#1d1d1f] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.4)] sm:max-h-[90vh] sm:rounded-[28px] sm:p-8">
        {/* Clean Apple Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <TaeohLogo size={34} />
            <div>
              <h2 className="text-[19px] font-semibold tracking-tight text-[#1d1d1f]">
                TAeOH Studio
              </h2>
              <p className="text-[12px] text-[#6e6e73]">
                {dataSource === 'api' ? 'Connected to Live Database' : 'Local Preview'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isLoggedIn && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onToggleEditMode()
                    if (!editMode) onClose()
                  }}
                  title="Visual Edit Mode — click any section on the page to edit its text"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                    editMode
                      ? 'bg-[#a288c7] text-white shadow-sm'
                      : 'bg-[#f2eef8] text-[#6f5894] hover:bg-[#a288c7] hover:text-white'
                  }`}
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{editMode ? 'Edit Mode On' : 'Edit Mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#f5f5f7] px-3.5 text-xs font-medium text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                >
                  <LogOutIcon className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-9 w-9 place-items-center rounded-full bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#e8e8ed]"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div className="mt-5 flex items-center gap-2 rounded-2xl bg-[#f2eef8] px-4 py-3 text-[13px] font-medium text-[#6f5894]">
            <CheckCircle2Icon className="h-4 w-4 shrink-0 text-[#a288c7]" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mt-5 rounded-2xl bg-red-50 px-4 py-3 text-[13px] font-medium text-red-600">
            {errorMsg}
          </div>
        )}

        {!isLoggedIn ? (
          <form onSubmit={handleLogin} className="mt-7 space-y-5">
            <p className="text-[14px] leading-relaxed text-[#6e6e73]">
              Sign in to upload, edit, crop &amp; rotate cover photos, or manage what appears on the Home page.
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
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#a288c7] text-[15px] font-semibold text-white transition hover:bg-[#8d72b5] disabled:opacity-50"
            >
              <LockIcon className="h-4 w-4" />
              {loading ? 'Signing In...' : 'Continue'}
            </button>
          </form>
        ) : (
          <div className="mt-6">
            {/* Apple Segmented Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-full bg-[#f5f5f7] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab('songs')
                    setEditingMerchId(null)
                    setView('list')
                  }}
                  className={`rounded-full px-5 py-1.5 text-[13px] font-semibold transition ${
                    tab === 'songs' ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73]'
                  }`}
                >
                  Songs ({songs.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('merch')
                    setEditingSongId(null)
                    setView('list')
                  }}
                  className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition ${
                    tab === 'merch' ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73]'
                  }`}
                >
                  Merch ({merch.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('copy')
                    setEditingSongId(null)
                    setEditingMerchId(null)
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition ${
                    tab === 'copy' ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73]'
                  }`}
                >
                  <TypeIcon className="h-3.5 w-3.5" />
                  Site Text
                </button>
              </div>
            </div>

            {/* Form Navigation Banner (Add New or Edit Existing) */}
            {tab !== 'copy' && view === 'form' && (
              <div className="mt-5 flex items-center justify-between rounded-2xl bg-[#f2eef8] px-4 py-2.5 text-xs font-semibold text-[#6f5894]">
                <span>
                  {isEditing
                    ? `Editing existing ${tab === 'songs' ? 'song' : 'merch item'}`
                    : `Adding new ${tab === 'songs' ? 'song' : 'merch item'}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    resetSongForm()
                    resetMerchForm()
                    setView('list')
                  }}
                  className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#1d1d1f] hover:bg-[#f5f5f7]"
                >
                  {isEditing ? 'Cancel Edit' : 'Back to List'}
                </button>
              </div>
            )}

            {/* SONG ADD / EDIT FORM */}
            {tab === 'songs' && view === 'form' && (
              <form onSubmit={handleSaveSong} className="mt-5 space-y-5">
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

              return (
                <div className="mt-5">
                  <p className="mb-3 text-[12px] text-[#6e6e73]">
                    Change a <span className="font-semibold text-[#1d1d1f]">#</span> number and press Enter to swap positions (e.g. 2 → 5 swaps #2 and #5). Hidden songs stay unnumbered until set to On Display.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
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
                  <ul className="space-y-2.5">
                    {orderedSongs.map(s => {
                      const featuredIdx = s.featured ? featuredSongs.findIndex(f => f.id === s.id) : -1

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
                            <button
                              type="button"
                              onClick={() => void handleToggleSongHome(s)}
                              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-full text-[11px] font-semibold not-italic whitespace-nowrap transition sm:w-[108px] ${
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
                              onClick={() => startEditSong(s)}
                              aria-label={`Edit ${s.title}`}
                              title="Edit song"
                              className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894]"
                            >
                              <PencilIcon className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteSong(s.id)}
                              aria-label={`Delete ${s.title}`}
                              title="Delete song"
                              className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2Icon className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })()}

            {/* MERCH ADD / EDIT FORM */}
            {tab === 'merch' && view === 'form' && (
              <form onSubmit={handleSaveMerch} className="mt-5 space-y-5">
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
                  aria-checked={merchShowOnHome}
                  onClick={() => setMerchShowOnHome(v => !v)}
                  className="flex w-full items-center justify-between rounded-2xl bg-[#f5f5f7] px-4 py-3 text-left"
                >
                  <div>
                    <p className="text-[13px] font-semibold text-[#1d1d1f]">Show on Home page</p>
                    <p className="text-[11px] text-[#6e6e73]">Turn off to show only on the Merch page</p>
                  </div>
                  <span
                    className={`inline-flex h-7 w-12 items-center rounded-full p-0.5 transition ${
                      merchShowOnHome ? 'bg-[#a288c7]' : 'bg-[#d2d2d7]'
                    }`}
                  >
                    <span
                      className={`h-6 w-6 rounded-full bg-white shadow transition ${
                        merchShowOnHome ? 'translate-x-5' : 'translate-x-0'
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
                  {loading ? 'Saving...' : editingMerchId !== null ? 'Save Changes' : 'Publish Merch'}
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
              const featuredMerch = merch.filter(m => m.featured ?? true)
              const hiddenMerch = merch.filter(m => !(m.featured ?? true))
              const orderedMerch = [...featuredMerch, ...hiddenMerch]

              return (
                <div className="mt-5">
                  <p className="mb-3 text-[12px] text-[#6e6e73]">
                    Change a <span className="font-semibold text-[#1d1d1f]">#</span> number and press Enter to swap positions (e.g. 1 → 2 swaps #1 and #2). Hidden items stay unnumbered until set to On Display.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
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
                  <ul className="space-y-2.5">
                    {orderedMerch.map(m => {
                      const isFeatured = m.featured ?? true
                      const featuredIdx = isFeatured ? featuredMerch.findIndex(f => f.id === m.id) : -1

                      return (
                        <li
                          key={m.id}
                          className="flex items-center justify-between gap-2.5 rounded-2xl bg-[#f5f5f7] p-3"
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
                                title="Hidden — toggle On Display to assign a position"
                                className="grid h-[30px] w-[52px] shrink-0 place-items-center rounded-xl border border-dashed border-[#1d1d1f]/12 text-[11px] font-medium text-[#6e6e73]/60 select-none"
                              >
                                —
                              </span>
                            )}
                            <img src={m.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-semibold text-[#1d1d1f]">
                                {m.name}
                              </p>
                              <p className="text-[12px] text-[#6e6e73]">{m.price}</p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleMerchHome(m)}
                              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-full text-[11px] font-semibold not-italic whitespace-nowrap transition sm:w-[108px] ${
                                isFeatured
                                  ? 'bg-[#a288c7] text-white'
                                  : 'bg-white text-[#6e6e73] hover:text-[#1d1d1f]'
                              }`}
                              title="Toggle On Display visibility"
                            >
                              <HomeIcon className="h-3.5 w-3.5 shrink-0" />
                              <span className="hidden sm:inline">{isFeatured ? 'On Display' : 'Hidden'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditMerch(m)}
                              aria-label={`Edit ${m.name}`}
                              title="Edit merch"
                              className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894]"
                            >
                              <PencilIcon className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMerch(m.id)}
                              aria-label={`Delete ${m.name}`}
                              title="Delete merch"
                              className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2Icon className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })()}

            {/* SITE TEXT EDITOR */}
            {tab === 'copy' && (
              <form onSubmit={handleSaveSiteCopy} className="mt-5 space-y-5">
                {/* Clean Section Picker */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'hero', label: 'Hero' },
                        { id: 'letter', label: 'Note Letter' },
                        { id: 'schedule', label: 'Schedule' },
                        { id: 'songs', label: 'Songs' },
                        { id: 'merch', label: 'Merch' },
                      ] as const
                    ).map(sec => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setCopySection(sec.id)}
                        className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                          copySection === sec.id
                            ? 'bg-[#a288c7] text-white'
                            : 'bg-[#f5f5f7] text-[#6e6e73] hover:text-[#1d1d1f]'
                        }`}
                      >
                        {sec.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleResetCopySection}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-[#6e6e73] transition hover:bg-[#f5f5f7] hover:text-[#1d1d1f]"
                  >
                    <RotateCcwIcon className="h-3 w-3" />
                    Reset Section
                  </button>
                </div>

                {copySection === 'hero' && (
                  <div className="space-y-4">
                    {/* Center VTuber Model (Transparent PNG + Crop / Zoom / Move X·Y) */}
                    <div className="space-y-3 rounded-2xl border border-[#1d1d1f]/10 bg-[#fbfbfd] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[13.5px] font-bold text-[#1d1d1f]">
                            Center VTuber Model (Transparent PNG)
                          </p>
                          <p className="text-[11.5px] text-[#6e6e73]">
                            PNG transparency is preserved automatically — crop, zoom, or fine-tune stage X/Y position.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCopyDraft(p => ({
                              ...p,
                              heroImageUrl: DEFAULT_SITE_COPY.heroImageUrl,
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
                            }))
                          }
                          className="rounded-full bg-[#f2eef8] px-3 py-1 text-[11px] font-semibold text-[#6f5894] transition hover:bg-[#a288c7] hover:text-white"
                        >
                          Reset Default Model
                        </button>
                      </div>

                      <PhotoUploader
                        label="Model Cut-Out Image"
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

                      <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-3">
                        <div className="rounded-xl border border-[#1d1d1f]/10 bg-white px-3 py-2">
                          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
                            <span className="text-[#1d1d1f]">Stage Zoom</span>
                            <span className="text-[#6f5894] tabular-nums">
                              {(parseFloat(copyDraft.heroImageScale || '1') || 1).toFixed(2)}x
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.6}
                            max={1.8}
                            step={0.02}
                            value={parseFloat(copyDraft.heroImageScale || '1') || 1}
                            onChange={e =>
                              setCopyDraft(p => ({ ...p, heroImageScale: e.target.value }))
                            }
                            className="w-full accent-[#a288c7]"
                          />
                        </div>

                        <div className="rounded-xl border border-[#1d1d1f]/10 bg-white px-3 py-2">
                          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
                            <span className="text-[#1d1d1f]">Move X (Left ↔ Right)</span>
                            <span className="text-[#6f5894] tabular-nums">
                              {parseInt(copyDraft.heroImageOffsetX || '0', 10) || 0}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={2}
                            value={parseInt(copyDraft.heroImageOffsetX || '0', 10) || 0}
                            onChange={e =>
                              setCopyDraft(p => ({ ...p, heroImageOffsetX: e.target.value }))
                            }
                            className="w-full accent-[#a288c7]"
                          />
                        </div>

                        <div className="rounded-xl border border-[#1d1d1f]/10 bg-white px-3 py-2">
                          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
                            <span className="text-[#1d1d1f]">Move Y (Up ↕ Down)</span>
                            <span className="text-[#6f5894] tabular-nums">
                              {parseInt(copyDraft.heroImageOffsetY || '0', 10) || 0}px
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={2}
                            value={parseInt(copyDraft.heroImageOffsetY || '0', 10) || 0}
                            onChange={e =>
                              setCopyDraft(p => ({ ...p, heroImageOffsetY: e.target.value }))
                            }
                            className="w-full accent-[#a288c7]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-2 rounded-2xl border border-[#1d1d1f]/10 bg-[#fbfbfd] p-3">
                        <label className="block text-[12.5px] font-semibold text-[#1d1d1f]">
                          Display Name (Top)
                        </label>
                        <input
                          required
                          value={copyDraft.heroFirstName}
                          onChange={e => setCopyDraft(p => ({ ...p, heroFirstName: e.target.value }))}
                          className="h-10 w-full rounded-xl border border-[#d2d2d7] bg-white px-3.5 text-[14px] focus:border-[#a288c7] focus:outline-none"
                        />
                        {(() => {
                          const scale = Math.min(
                            1.8,
                            Math.max(0.5, parseFloat(copyDraft.heroWord1Scale || '1') || 1)
                          )
                          const pct = Math.round(scale * 100)
                          return (
                            <div className="pt-0.5">
                              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
                                <span className="text-[#6e6e73]">Font Size</span>
                                <button
                                  type="button"
                                  disabled={pct === 100}
                                  onClick={() => setCopyDraft(p => ({ ...p, heroWord1Scale: '1' }))}
                                  title={pct === 100 ? 'Default (100%)' : 'Reset to 100%'}
                                  className="text-[#6f5894] tabular-nums transition hover:underline disabled:cursor-default disabled:text-[#6e6e73] disabled:no-underline"
                                >
                                  {pct}%{pct !== 100 ? ' · Reset' : ''}
                                </button>
                              </div>
                              <input
                                type="range"
                                min={0.5}
                                max={1.8}
                                step={0.02}
                                value={scale}
                                onChange={e =>
                                  setCopyDraft(p => ({ ...p, heroWord1Scale: e.target.value }))
                                }
                                aria-label="Display Name font size"
                                className="w-full cursor-pointer accent-[#a288c7]"
                              />
                            </div>
                          )
                        })()}
                      </div>

                      <div className="space-y-2 rounded-2xl border border-[#1d1d1f]/10 bg-[#fbfbfd] p-3">
                        <label className="block text-[12.5px] font-semibold text-[#1d1d1f]">
                          Display Subtitle
                        </label>
                        <input
                          required
                          value={copyDraft.heroLastName}
                          onChange={e => setCopyDraft(p => ({ ...p, heroLastName: e.target.value }))}
                          className="h-10 w-full rounded-xl border border-[#d2d2d7] bg-white px-3.5 text-[14px] focus:border-[#a288c7] focus:outline-none"
                        />
                        {(() => {
                          const scale = Math.min(
                            1.8,
                            Math.max(0.5, parseFloat(copyDraft.heroWord2Scale || '1') || 1)
                          )
                          const pct = Math.round(scale * 100)
                          return (
                            <div className="pt-0.5">
                              <div className="mb-1 flex items-center justify-between text-[11px] font-semibold">
                                <span className="text-[#6e6e73]">Font Size</span>
                                <button
                                  type="button"
                                  disabled={pct === 100}
                                  onClick={() => setCopyDraft(p => ({ ...p, heroWord2Scale: '1' }))}
                                  title={pct === 100 ? 'Default (100%)' : 'Reset to 100%'}
                                  className="text-[#6f5894] tabular-nums transition hover:underline disabled:cursor-default disabled:text-[#6e6e73] disabled:no-underline"
                                >
                                  {pct}%{pct !== 100 ? ' · Reset' : ''}
                                </button>
                              </div>
                              <input
                                type="range"
                                min={0.5}
                                max={1.8}
                                step={0.02}
                                value={scale}
                                onChange={e =>
                                  setCopyDraft(p => ({ ...p, heroWord2Scale: e.target.value }))
                                }
                                aria-label="Display Subtitle font size"
                                className="w-full cursor-pointer accent-[#a288c7]"
                              />
                            </div>
                          )
                        })()}
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                        Roles <span className="font-normal text-[#6e6e73]">(separated by /)</span>
                      </label>
                      <input
                        required
                        value={copyDraft.heroRoles}
                        onChange={e => setCopyDraft(p => ({ ...p, heroRoles: e.target.value }))}
                        className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Headline Line 1</label>
                        <input
                          required
                          value={copyDraft.heroHeadlineLine1}
                          onChange={e => setCopyDraft(p => ({ ...p, heroHeadlineLine1: e.target.value }))}
                          className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Headline Line 2</label>
                        <input
                          required
                          value={copyDraft.heroHeadlineLine2}
                          onChange={e => setCopyDraft(p => ({ ...p, heroHeadlineLine2: e.target.value }))}
                          className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Bio / Intro Description</label>
                      <textarea
                        required
                        rows={3}
                        value={copyDraft.heroDescription}
                        onChange={e => setCopyDraft(p => ({ ...p, heroDescription: e.target.value }))}
                        className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                )}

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
                      <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">Merch Page Subtitle</label>
                      <textarea
                        required
                        rows={2}
                        value={copyDraft.merchPageSubtitle}
                        onChange={e => setCopyDraft(p => ({ ...p, merchPageSubtitle: e.target.value }))}
                        className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-3.5 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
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
                  </div>
                )}

                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1d1d1f] text-[14px] font-semibold text-white transition hover:bg-[#a288c7] disabled:opacity-50"
                  >
                    <SaveIcon className="h-4 w-4" />
                    {loading ? 'Saving...' : 'Save Site Text'}
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleLoadPreviousCopy}
                      disabled={!previousCopy && JSON.stringify(copyDraft) === JSON.stringify(siteCopy)}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#f5f5f7] px-3 text-[12px] font-semibold text-[#1d1d1f] transition hover:bg-[#f2eef8] hover:text-[#6f5894] disabled:opacity-40"
                    >
                      <HistoryIcon className="h-3.5 w-3.5" />
                      Load Previous
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAllToDefault}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#f5f5f7] px-3 text-[12px] font-semibold text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                    >
                      <RotateCcwIcon className="h-3.5 w-3.5" />
                      Reset All to Default
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
