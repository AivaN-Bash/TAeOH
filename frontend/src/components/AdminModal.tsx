import { useState } from 'react'
import { LockIcon, LogOutIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { createMerch, createSong, deleteMerch, deleteSong, loginAdmin, setStoredToken } from '@/lib/api'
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
  onLocalMerchAdd: (item: MerchItem) => void
  onLocalMerchDelete: (id: number) => void
  dataSource: 'api' | 'local'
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
  onLocalMerchAdd,
  onLocalMerchDelete,
  dataSource,
}: AdminModalProps) {
  const [tab, setTab] = useState<'songs' | 'merch'>('songs')
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Song form state
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('TAeOH')
  const [duration, setDuration] = useState('3:45')
  const [youtubeId, setYoutubeId] = useState('')
  const [coverUrl, setCoverUrl] = useState('/images/Song_1.jpg')
  const [selectedCategories, setSelectedCategories] = useState<SongCategory[]>(['cover', 'taeoh'])

  // Merch form state
  const [merchName, setMerchName] = useState('')
  const [editionLabel, setEditionLabel] = useState('DROP 03 / LIMITED')
  const [merchDesc, setMerchDesc] = useState('')
  const [price, setPrice] = useState('฿390 THB')
  const [merchImageUrl, setMerchImageUrl] = useState('/images/Merch_1.jpg')
  const [googleFormUrl, setGoogleFormUrl] = useState('https://docs.google.com/forms/d/e/your-form-id/viewform')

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
      setStatusMsg('Authenticated via Spring Boot JWT.')
      setPassword('')
    } catch {
      if (dataSource === 'local' && username === 'admin' && password === 'taeoh2026') {
        onAuthChange(true)
        setStatusMsg('Offline Demo Mode unlocked (Spring Boot API not detected locally).')
      } else {
        setErrorMsg(
          'Login failed. Ensure Spring Boot backend is running (or use admin / taeoh2026 in offline demo mode).'
        )
      }
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    setStoredToken(null)
    onAuthChange(false)
    setStatusMsg('Signed out.')
  }

  const handleAddSong = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setStatusMsg(null)
    setLoading(true)
    const cats: SongCategory[] = selectedCategories.length > 0 ? selectedCategories : ['cover']
    try {
      await createSong({
        title,
        artist,
        duration,
        youtubeId,
        coverUrl,
        categories: cats,
        releaseYear: new Date().getFullYear(),
      })
      await onCatalogUpdated()
      setStatusMsg('Song saved to Supabase via Spring Boot API.')
    } catch {
      onLocalSongAdd({
        id: Date.now(),
        title,
        artist,
        duration,
        youtubeId,
        coverUrl,
        categories: cats,
        releaseYear: new Date().getFullYear(),
      })
      setStatusMsg('Song added to local session preview (connect Spring Boot API to persist to Supabase).')
    } finally {
      setTitle('')
      setYoutubeId('')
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

  const handleAddMerch = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setStatusMsg(null)
    setLoading(true)
    try {
      await createMerch({
        name: merchName,
        editionLabel,
        description: merchDesc,
        price,
        status: 'PRE_ORDER',
        imageUrl: merchImageUrl,
        googleFormUrl,
      })
      await onCatalogUpdated()
      setStatusMsg('Merch item saved to Supabase via Spring Boot API.')
    } catch {
      onLocalMerchAdd({
        id: Date.now(),
        name: merchName,
        editionLabel,
        description: merchDesc,
        price,
        status: 'PRE_ORDER',
        imageUrl: merchImageUrl,
        googleFormUrl,
      })
      setStatusMsg('Merch item added to local session preview.')
    } finally {
      setMerchName('')
      setMerchDesc('')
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="TAeOH JWT Admin Studio"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#1d1d1f]/75 p-4 backdrop-blur-md"
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#1d1d1f]/15 bg-[#f5f5f7] p-6 text-[#1d1d1f] shadow-2xl sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#1d1d1f]/10 pb-5">
          <div>
            <p className="font-mono-tech text-[11px] tracking-[0.2em] text-[#af52de] uppercase">
              JWT ADMIN STUDIO · {dataSource === 'api' ? 'CONNECTED TO SPRING BOOT' : 'DEMO FALLBACK'}
            </p>
            <h2 className="font-display mt-1 text-2xl font-extrabold uppercase">
              Manage Songs &amp; Merch
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {isLoggedIn && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#1d1d1f]/15 bg-white px-3.5 py-2 text-[11px] font-bold tracking-wider uppercase hover:border-red-500 hover:text-red-600"
              >
                <LogOutIcon className="h-3.5 w-3.5" />
                Sign Out
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin studio"
              className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#1d1d1f] hover:bg-[#ede6f5]"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-xl border border-[#af52de]/30 bg-[#ede6f5] px-4 py-3 text-xs font-medium text-[#5a1c80]">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        {!isLoggedIn ? (
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <p className="text-sm text-[#6e6e73]">
              Sign in with your Spring Boot JWT admin credentials to add songs, edit tracks, or update
              merchandise Google Form links.
            </p>
            <div>
              <label className="font-mono-tech mb-1.5 block text-[11px] tracking-wider uppercase">
                Username
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#1d1d1f]/15 bg-white px-4 text-sm focus:border-[#af52de] focus:outline-none"
              />
            </div>
            <div>
              <label className="font-mono-tech mb-1.5 block text-[11px] tracking-wider uppercase">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter admin password (demo: taeoh2026)"
                className="h-11 w-full rounded-xl border border-[#1d1d1f]/15 bg-white px-4 text-sm focus:border-[#af52de] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#1d1d1f] text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-[#af52de] disabled:opacity-50"
            >
              <LockIcon className="h-3.5 w-3.5" />
              {loading ? 'Signing In...' : 'Authenticate with JWT'}
            </button>
          </form>
        ) : (
          <div className="mt-6">
            <div className="mb-6 flex gap-2">
              <button
                type="button"
                onClick={() => setTab('songs')}
                className={`rounded-full px-4 py-2 text-xs font-bold tracking-wider uppercase ${
                  tab === 'songs' ? 'bg-[#af52de] text-white' : 'bg-white text-[#1d1d1f]'
                }`}
              >
                Songs ({songs.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('merch')}
                className={`rounded-full px-4 py-2 text-xs font-bold tracking-wider uppercase ${
                  tab === 'merch' ? 'bg-[#af52de] text-white' : 'bg-white text-[#1d1d1f]'
                }`}
              >
                Merch ({merch.length})
              </button>
            </div>

            {tab === 'songs' ? (
              <div className="space-y-6">
                <form onSubmit={handleAddSong} className="grid grid-cols-1 gap-3 rounded-2xl bg-white p-5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Song Title</label>
                    <input
                      required
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      placeholder="〖歌ってみた〗New Song Title"
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Artist</label>
                    <input
                      required
                      value={artist}
                      onChange={e => setArtist(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Duration</label>
                    <input
                      required
                      value={duration}
                      onChange={e => setDuration(e.target.value)}
                      placeholder="3:45"
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">YouTube Video ID</label>
                    <input
                      required
                      value={youtubeId}
                      onChange={e => setYoutubeId(e.target.value)}
                      placeholder="UqPC4L_EG2M"
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Cover Image Path / URL</label>
                    <input
                      required
                      value={coverUrl}
                      onChange={e => setCoverUrl(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-mono-tech mb-1.5 block text-[10px] uppercase">Categories</label>
                    <div className="flex flex-wrap gap-2">
                      {(['taeoh', 'cover', 'collab', 'original'] as SongCategory[]).map(cat => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategory(cat)}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
                            selectedCategories.includes(cat)
                              ? 'bg-[#1d1d1f] text-white'
                              : 'bg-[#f5f5f7] text-[#6e6e73]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#af52de] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#933ec0] sm:col-span-2"
                  >
                    <PlusIcon className="h-4 w-4" />
                    Add Song
                  </button>
                </form>

                <ul className="space-y-2">
                  {songs.map(s => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <img src={s.coverUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{s.title}</p>
                          <p className="font-mono-tech text-[11px] text-[#6e6e73]">
                            {s.artist} · {s.duration}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSong(s.id)}
                        aria-label={`Delete ${s.title}`}
                        className="rounded-lg p-2 text-[#6e6e73] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="space-y-6">
                <form onSubmit={handleAddMerch} className="grid grid-cols-1 gap-3 rounded-2xl bg-white p-5 sm:grid-cols-2">
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Merch Name</label>
                    <input
                      required
                      value={merchName}
                      onChange={e => setMerchName(e.target.value)}
                      placeholder="TAeOH Acrylic Stand"
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Price</label>
                    <input
                      required
                      value={price}
                      onChange={e => setPrice(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Edition Label</label>
                    <input
                      required
                      value={editionLabel}
                      onChange={e => setEditionLabel(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Image Path / URL</label>
                    <input
                      required
                      value={merchImageUrl}
                      onChange={e => setMerchImageUrl(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Google Form Order URL</label>
                    <input
                      required
                      type="url"
                      value={googleFormUrl}
                      onChange={e => setGoogleFormUrl(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#1d1d1f]/15 px-3 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-mono-tech mb-1 block text-[10px] uppercase">Description</label>
                    <textarea
                      required
                      rows={2}
                      value={merchDesc}
                      onChange={e => setMerchDesc(e.target.value)}
                      className="w-full rounded-lg border border-[#1d1d1f]/15 p-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#af52de] text-xs font-bold tracking-wider text-white uppercase hover:bg-[#933ec0] sm:col-span-2"
                  >
                    <PlusIcon className="h-4 w-4" />
                    Add Merch Item
                  </button>
                </form>

                <ul className="space-y-2">
                  {merch.map(m => (
                    <li
                      key={m.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <img src={m.imageUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{m.name}</p>
                          <p className="font-mono-tech text-[11px] text-[#6e6e73]">{m.price}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMerch(m.id)}
                        aria-label={`Delete ${m.name}`}
                        className="rounded-lg p-2 text-[#6e6e73] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
