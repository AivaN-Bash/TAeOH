import { useRef, useState } from 'react'
import { CheckCircle2Icon, HomeIcon, ImagePlusIcon, LockIcon, LogOutIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { TaeohLogo } from '@/components/TaeohLogo'
import {
  createMerch,
  createSong,
  deleteMerch,
  deleteSong,
  loginAdmin,
  setStoredToken,
  toggleMerchFeatured,
  toggleSongFeatured,
} from '@/lib/api'
import type { MerchItem, Song, SongCategory } from '@/types'

interface AdminModalProps {
  open: boolean
  onClose: () => void
  songs: Song[]
  merch: MerchItem[]
  isLoggedIn: boolean
  onAuthChange: (loggedIn: boolean) => void
  onCatalogUpdated: () => Promise<void>
  onLocalSongAdd: (song: Song) => void
  onLocalSongDelete: (id: number) => void
  onLocalSongToggleHome: (id: number, featured: boolean) => void
  onLocalMerchAdd: (item: MerchItem) => void
  onLocalMerchDelete: (id: number) => void
  onLocalMerchToggleHome: (id: number, featured: boolean) => void
  dataSource: 'api' | 'local'
}

/** Extracts a YouTube Video ID from a full URL or raw ID */
function extractYoutubeId(input: string): string {
  const trimmed = input.trim()
  const match = trimmed.match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/)([a-zA-Z0-9_-]{11})/)
  return match ? match[1] : trimmed
}

/** Compresses a dropped/selected image file to a lightweight JPEG Data URL for direct DB storage */
function compressImageFile(file: File, maxWidth = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read image file'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image file'))
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(reader.result as string)
          return
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

interface PhotoDropzoneProps {
  value: string
  onChange: (dataUrl: string) => void
  label: string
}

function PhotoDropzone({ value, onChange, label }: PhotoDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [processing, setProcessing] = useState(false)

  const handleFile = async (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return
    setProcessing(true)
    try {
      const compressed = await compressImageFile(file)
      onChange(compressed)
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div>
      <label className="mb-2 block text-[13px] font-medium text-[#1d1d1f]">{label}</label>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => void handleFile(e.target.files?.[0])}
      />

      {value ? (
        <div className="group relative overflow-hidden rounded-2xl border border-[#1d1d1f]/10 bg-[#f5f5f7]">
          <img src={value} alt="Preview" className="h-44 w-full object-cover" />
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/40 opacity-0 backdrop-blur-[2px] transition group-hover:opacity-100">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#1d1d1f] shadow hover:bg-[#f5f5f7]"
            >
              Change Photo
            </button>
            <button
              type="button"
              onClick={() => onChange('')}
              className="rounded-full bg-black/70 px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={e => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => {
            e.preventDefault()
            setDragging(false)
            void handleFile(e.dataTransfer.files?.[0])
          }}
          className={`flex h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 text-center transition ${
            dragging
              ? 'border-[#af52de] bg-[#af52de]/8'
              : 'border-[#1d1d1f]/15 bg-[#f5f5f7]/70 hover:border-[#af52de]/60 hover:bg-[#f5f5f7]'
          }`}
        >
          <div className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#af52de] shadow-sm">
            <ImagePlusIcon className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-[#1d1d1f]">
            {processing ? 'Preparing photo...' : 'Drop a photo here, or click to choose'}
          </p>
          <p className="text-xs text-[#6e6e73]">PNG, JPG, or WebP from your device</p>
        </button>
      )}
    </div>
  )
}

export function AdminModal({
  open,
  onClose,
  songs,
  merch,
  isLoggedIn,
  onAuthChange,
  onCatalogUpdated,
  onLocalSongAdd,
  onLocalSongDelete,
  onLocalSongToggleHome,
  onLocalMerchAdd,
  onLocalMerchDelete,
  onLocalMerchToggleHome,
  dataSource,
}: AdminModalProps) {
  const [tab, setTab] = useState<'songs' | 'merch'>('songs')
  const [view, setView] = useState<'add' | 'list'>('add')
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

  // Merch form state
  const [merchName, setMerchName] = useState('')
  const [editionLabel, setEditionLabel] = useState('LIMITED EDITION')
  const [merchDesc, setMerchDesc] = useState('')
  const [price, setPrice] = useState('฿290 THB')
  const [merchImageUrl, setMerchImageUrl] = useState('')
  const [googleFormUrl, setGoogleFormUrl] = useState('')
  const [merchShowOnHome, setMerchShowOnHome] = useState(true)

  if (!open) return null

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
    } catch {
      setErrorMsg('Wrong username or password. Please try again.')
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

  const handleAddSong = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setStatusMsg(null)

    const finalCover = coverUrl || '/images/Song_1.jpg'
    const cleanYoutubeId = extractYoutubeId(youtubeInput)
    const cats: SongCategory[] = selectedCategories.length > 0 ? selectedCategories : ['cover']

    setLoading(true)
    try {
      await createSong({
        title,
        artist,
        duration,
        youtubeId: cleanYoutubeId,
        coverUrl: finalCover,
        categories: cats,
        releaseYear: new Date().getFullYear(),
        featured: songShowOnHome,
      })
      await onCatalogUpdated()
      setStatusMsg('Song published!')
      setTitle('')
      setYoutubeInput('')
      setCoverUrl('')
    } catch {
      onLocalSongAdd({
        id: Date.now(),
        title,
        artist,
        duration,
        youtubeId: cleanYoutubeId,
        coverUrl: finalCover,
        categories: cats,
        releaseYear: new Date().getFullYear(),
        featured: songShowOnHome,
      })
      setStatusMsg('Song added to preview.')
      setTitle('')
      setYoutubeInput('')
      setCoverUrl('')
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteSong = async (id: number) => {
    try {
      await deleteSong(id)
      await onCatalogUpdated()
    } catch {
      onLocalSongDelete(id)
    }
  }

  const handleToggleSongHome = async (song: Song) => {
    const next = !song.featured
    setErrorMsg(null)
    setStatusMsg(null)
    onLocalSongToggleHome(song.id, next)
    try {
      await toggleSongFeatured(song.id, next)
      await onCatalogUpdated()
      setStatusMsg(next ? 'Pinned to Home — live for all visitors!' : 'Hidden from Home — live for all visitors!')
    } catch {
      onLocalSongToggleHome(song.id, !next)
      setErrorMsg('Could not save to database. Please sign in again or wait a moment for the API to wake up.')
    }
  }

  const handleAddMerch = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setStatusMsg(null)

    const finalImg = merchImageUrl || '/images/Merch_1.jpg'
    setLoading(true)
    try {
      await createMerch({
        name: merchName,
        editionLabel,
        description: merchDesc,
        price,
        status: 'PRE_ORDER',
        imageUrl: finalImg,
        googleFormUrl,
        featured: merchShowOnHome,
      })
      await onCatalogUpdated()
      setStatusMsg('Merch item published!')
      setMerchName('')
      setMerchDesc('')
      setMerchImageUrl('')
      setGoogleFormUrl('')
    } catch {
      onLocalMerchAdd({
        id: Date.now(),
        name: merchName,
        editionLabel,
        description: merchDesc,
        price,
        status: 'PRE_ORDER',
        imageUrl: finalImg,
        googleFormUrl,
        featured: merchShowOnHome,
      })
      setStatusMsg('Merch item added to preview.')
      setMerchName('')
      setMerchDesc('')
      setMerchImageUrl('')
      setGoogleFormUrl('')
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteMerch = async (id: number) => {
    try {
      await deleteMerch(id)
      await onCatalogUpdated()
    } catch {
      onLocalMerchDelete(id)
    }
  }

  const handleToggleMerchHome = async (item: MerchItem) => {
    const next = !(item.featured ?? true)
    setErrorMsg(null)
    setStatusMsg(null)
    onLocalMerchToggleHome(item.id, next)
    try {
      await toggleMerchFeatured(item.id, next)
      await onCatalogUpdated()
      setStatusMsg(next ? 'Merch pinned to Home — live for all visitors!' : 'Merch hidden from Home — live for all visitors!')
    } catch {
      onLocalMerchToggleHome(item.id, !next)
      setErrorMsg('Could not save to database. Please sign in again or wait a moment for the API to wake up.')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="TAeOH Studio"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-md sm:items-center sm:p-4"
    >
      <div className="relative max-h-[92svh] w-full max-w-[540px] overflow-y-auto rounded-t-[28px] bg-white p-6 text-[#1d1d1f] shadow-[0_32px_90px_-20px_rgba(0,0,0,0.4)] sm:max-h-[90vh] sm:rounded-[28px] sm:p-8">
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
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#f5f5f7] px-3.5 text-xs font-medium text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
              >
                <LogOutIcon className="h-3.5 w-3.5" />
                Sign Out
              </button>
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
          <div className="mt-5 flex items-center gap-2 rounded-2xl bg-[#f3e8ff] px-4 py-3 text-[13px] font-medium text-[#6b21a8]">
            <CheckCircle2Icon className="h-4 w-4 shrink-0 text-[#af52de]" />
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
              Sign in to upload new songs, drop cover photos from your device, or update merch links.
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
                className="h-12 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[15px] transition focus:border-[#af52de] focus:bg-white focus:outline-none"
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
                className="h-12 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[15px] transition focus:border-[#af52de] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#af52de] text-[15px] font-semibold text-white transition hover:bg-[#9b42ca] disabled:opacity-50"
            >
              <LockIcon className="h-4 w-4" />
              {loading ? 'Signing In...' : 'Continue'}
            </button>
          </form>
        ) : (
          <div className="mt-6">
            {/* Apple Segmented Controls */}
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex rounded-full bg-[#f5f5f7] p-1">
                <button
                  type="button"
                  onClick={() => setTab('songs')}
                  className={`rounded-full px-5 py-1.5 text-[13px] font-semibold transition ${
                    tab === 'songs' ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73]'
                  }`}
                >
                  Songs ({songs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('merch')}
                  className={`rounded-full px-5 py-1.5 text-[13px] font-semibold transition ${
                    tab === 'merch' ? 'bg-white text-[#1d1d1f] shadow-sm' : 'text-[#6e6e73]'
                  }`}
                >
                  Merch ({merch.length})
                </button>
              </div>

              <div className="inline-flex rounded-full bg-[#f5f5f7] p-1">
                <button
                  type="button"
                  onClick={() => setView('add')}
                  className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                    view === 'add' ? 'bg-[#1d1d1f] text-white' : 'text-[#6e6e73]'
                  }`}
                >
                  + Add
                </button>
                <button
                  type="button"
                  onClick={() => setView('list')}
                  className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition ${
                    view === 'list' ? 'bg-[#1d1d1f] text-white' : 'text-[#6e6e73]'
                  }`}
                >
                  Manage
                </button>
              </div>
            </div>

            {tab === 'songs' && view === 'add' && (
              <form onSubmit={handleAddSong} className="mt-6 space-y-5">
                <PhotoDropzone
                  label="Cover Photo"
                  value={coverUrl}
                  onChange={setCoverUrl}
                />

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    Song Name
                  </label>
                  <input
                    required
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    placeholder="e.g. Apple (Thai Ver.)"
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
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
                      className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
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
                      className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    YouTube Link
                  </label>
                  <input
                    required
                    value={youtubeInput}
                    onChange={e => setYoutubeInput(e.target.value)}
                    placeholder="Paste YouTube URL or Video ID"
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
                  />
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
                            ? 'bg-[#af52de] text-white'
                            : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed]'
                        }`}
                      >
                        {cat === 'taeoh' ? 'TAeOH' : cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Show on Home iOS toggle */}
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
                      songShowOnHome ? 'bg-[#af52de]' : 'bg-[#d2d2d7]'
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
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1d1d1f] text-[14px] font-semibold text-white transition hover:bg-[#af52de] disabled:opacity-50"
                >
                  <PlusIcon className="h-4 w-4" />
                  {loading ? 'Saving...' : 'Publish Song'}
                </button>
              </form>
            )}

            {tab === 'songs' && view === 'list' && (
              <ul className="mt-6 space-y-2.5">
                {songs.map(s => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-[#f5f5f7] p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img src={s.coverUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-[#1d1d1f]">{s.title}</p>
                        <p className="text-[12px] text-[#6e6e73]">
                          {s.artist} · {s.duration}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleSongHome(s)}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition ${
                          s.featured
                            ? 'bg-[#af52de] text-white'
                            : 'bg-white text-[#6e6e73] hover:text-[#1d1d1f]'
                        }`}
                        title="Toggle visibility on Home page"
                      >
                        <HomeIcon className="h-3.5 w-3.5" />
                        <span>{s.featured ? 'On Home' : 'Hidden'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSong(s.id)}
                        aria-label={`Delete ${s.title}`}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {tab === 'merch' && view === 'add' && (
              <form onSubmit={handleAddMerch} className="mt-6 space-y-5">
                <PhotoDropzone
                  label="Product Photo"
                  value={merchImageUrl}
                  onChange={setMerchImageUrl}
                />

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                    Product Name
                  </label>
                  <input
                    required
                    value={merchName}
                    onChange={e => setMerchName(e.target.value)}
                    placeholder="e.g. TAeOH Acrylic Stand"
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                      Price
                    </label>
                    <input
                      required
                      value={price}
                      onChange={e => setPrice(e.target.value)}
                      className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-medium text-[#1d1d1f]">
                      Badge Label
                    </label>
                    <input
                      required
                      value={editionLabel}
                      onChange={e => setEditionLabel(e.target.value)}
                      className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
                    />
                  </div>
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
                    className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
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
                    className="w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] p-4 text-[14px] focus:border-[#af52de] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Show on Home iOS toggle */}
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
                      merchShowOnHome ? 'bg-[#af52de]' : 'bg-[#d2d2d7]'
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
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#1d1d1f] text-[14px] font-semibold text-white transition hover:bg-[#af52de] disabled:opacity-50"
                >
                  <PlusIcon className="h-4 w-4" />
                  {loading ? 'Saving...' : 'Publish Merch'}
                </button>
              </form>
            )}

            {tab === 'merch' && view === 'list' && (
              <ul className="mt-6 space-y-2.5">
                {merch.map(m => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-[#f5f5f7] p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img src={m.imageUrl} alt="" className="h-12 w-12 rounded-xl object-cover" />
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-[#1d1d1f]">{m.name}</p>
                        <p className="text-[12px] text-[#6e6e73]">{m.price}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleMerchHome(m)}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition ${
                          m.featured ?? true
                            ? 'bg-[#af52de] text-white'
                            : 'bg-white text-[#6e6e73] hover:text-[#1d1d1f]'
                        }`}
                        title="Toggle visibility on Home page"
                      >
                        <HomeIcon className="h-3.5 w-3.5" />
                        <span>{m.featured ?? true ? 'On Home' : 'Hidden'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMerch(m.id)}
                        aria-label={`Delete ${m.name}`}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#6e6e73] transition hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
