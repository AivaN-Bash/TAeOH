import { memo, useEffect, useState, type CSSProperties } from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Maximize2Icon,
  RotateCcwIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { PhotoUploader } from '@/components/PhotoUploader'
import { cn } from '@/lib/utils'
import type { GalleryImageFit, GalleryItem, GalleryItemPayload } from '@/types'

export function getGalleryFraming(item?: {
  imageFit?: GalleryImageFit
  focusX?: number
  focusY?: number
  imageScale?: number
}) {
  const imageFit: GalleryImageFit = item?.imageFit === 'contain' ? 'contain' : 'cover'
  const rawX = typeof item?.focusX === 'number' && Number.isFinite(item.focusX) ? item.focusX : 50
  const rawY = typeof item?.focusY === 'number' && Number.isFinite(item.focusY) ? item.focusY : 20
  const rawScale =
    typeof item?.imageScale === 'number' && Number.isFinite(item.imageScale) ? item.imageScale : 100
  return {
    imageFit,
    focusX: Math.max(0, Math.min(100, Math.round(rawX))),
    focusY: Math.max(0, Math.min(100, Math.round(rawY))),
    imageScale: Math.max(100, Math.min(160, Math.round(rawScale))),
  }
}

export function getGalleryImageStyle(
  item?: {
    imageFit?: GalleryImageFit
    focusX?: number
    focusY?: number
    imageScale?: number
  },
  forceCover = false
): CSSProperties {
  const { imageFit, focusX, focusY, imageScale } = getGalleryFraming(item)
  const fit = forceCover ? 'cover' : imageFit
  const pos = `${focusX}% ${focusY}%`
  return {
    objectFit: fit,
    objectPosition: pos,
    ...(imageScale > 100
      ? {
          transform: `scale(${(imageScale / 100).toFixed(2)})`,
          transformOrigin: pos,
        }
      : {}),
  }
}

interface GalleryArtworkStudioProps {
  /** Null when creating a brand new artwork */
  editingItem: GalleryItem | null
  /** Form id for external sticky footer submit button */
  formId?: string
  /** Optional inline footer rendering (when embedded directly inside AdminModal) */
  inlineActions?: boolean
  onSave: (payload: GalleryItemPayload) => Promise<void>
  onDelete?: () => Promise<void>
  onCancel: () => void
  saving: boolean
  setSaving: (v: boolean) => void
}

export const GalleryArtworkStudio = memo(function GalleryArtworkStudio({
  editingItem,
  formId = 'gallery-admin-form',
  inlineActions = false,
  onSave,
  onDelete,
  onCancel,
  saving,
  setSaving,
}: GalleryArtworkStudioProps) {
  const initFraming = getGalleryFraming(editingItem ?? undefined)

  const [draftTitle, setDraftTitle] = useState(editingItem?.title ?? '')
  const [draftArtist, setDraftArtist] = useState(editingItem?.artist ?? '')
  const [draftArtistUrl, setDraftArtistUrl] = useState(editingItem?.artistUrl ?? '')
  const [draftDescription, setDraftDescription] = useState(editingItem?.description ?? '')
  const [draftImageUrl, setDraftImageUrl] = useState(editingItem?.imageUrl ?? '')
  const [draftImageFit, setDraftImageFit] = useState<GalleryImageFit>(initFraming.imageFit)
  const [draftFocusX, setDraftFocusX] = useState(initFraming.focusX)
  const [draftFocusY, setDraftFocusY] = useState(initFraming.focusY)
  const [draftScale, setDraftScale] = useState(initFraming.imageScale)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const [previewMode, setPreviewMode] = useState<'carousel' | 'collection' | 'popup'>('popup')
  const [previewTone, setPreviewTone] = useState<'white' | 'black'>('white')
  const [previewSlot, setPreviewSlot] = useState<'wide' | 'compact'>('wide')

  useEffect(() => {
    const f = getGalleryFraming(editingItem ?? undefined)
    setDraftTitle(editingItem?.title ?? '')
    setDraftArtist(editingItem?.artist ?? '')
    setDraftArtistUrl(editingItem?.artistUrl ?? '')
    setDraftDescription(editingItem?.description ?? '')
    setDraftImageUrl(editingItem?.imageUrl ?? '')
    setDraftImageFit(f.imageFit)
    setDraftFocusX(f.focusX)
    setDraftFocusY(f.focusY)
    setDraftScale(f.imageScale)
    setFormError(null)
    setConfirmDelete(false)
  }, [editingItem])

  const isRealSavedItem = Boolean(editingItem && /^\d+$/.test(editingItem.id))

  const liveFraming = {
    imageFit: draftImageFit,
    focusX: draftFocusX,
    focusY: draftFocusY,
    imageScale: draftScale,
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    const title = draftTitle.trim()
    const artist = draftArtist.trim()
    const artistUrl = draftArtistUrl.trim()
    const description = draftDescription.trim()
    const imageUrl = draftImageUrl.trim()

    if (!title) {
      setFormError('Please enter a title for this fan art.')
      return
    }
    if (!artist) {
      setFormError('Please enter who drew this fan art (artist name or @handle).')
      return
    }
    if (!imageUrl) {
      setFormError('Please upload a photo or paste an image URL.')
      return
    }
    if (artistUrl && !/^https?:\/\/\S+$/.test(artistUrl)) {
      setFormError('Artist link must start with https:// or http:// (or leave blank).')
      return
    }

    setSaving(true)
    setFormError(null)
    try {
      await onSave({
        title,
        artist,
        artistUrl,
        description,
        imageUrl,
        imageFit: draftImageFit,
        focusX: draftFocusX,
        focusY: draftFocusY,
        imageScale: draftScale,
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save artwork. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteClick = async () => {
    if (!onDelete || saving) return
    setSaving(true)
    setFormError(null)
    try {
      await onDelete()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not delete artwork.')
    } finally {
      setSaving(false)
    }
  }

  const resetFraming = () => {
    setDraftImageFit('cover')
    setDraftFocusX(50)
    setDraftFocusY(20)
    setDraftScale(100)
  }

  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        inlineActions ? 'gap-5' : 'overflow-y-auto overscroll-contain lg:flex-row lg:overflow-hidden'
      )}
    >
      {/* LIVE PREVIEW PANEL (Popup Full-Bleed, Hanging Carousel Polaroid, Static Collection Grid) */}
      <div
        className={cn(
          'flex shrink-0 flex-col bg-[#f6f4fa]',
          inlineActions
            ? 'rounded-2xl border border-[#1d1d1f]/10 p-4'
            : 'border-b border-[#1d1d1f]/10 p-4 sm:p-5 lg:w-[410px] lg:border-r lg:border-b-0'
        )}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-[0.12em] text-[#6f5894] uppercase">
            Live Preview
          </span>
          <div className="inline-flex rounded-full bg-white p-0.5 shadow-xs ring-1 ring-[#1d1d1f]/10">
            {(
              [
                { id: 'popup', label: 'Popup' },
                { id: 'carousel', label: 'Carousel' },
                { id: 'collection', label: 'Collection' },
              ] as const
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewMode(tab.id)}
                className={cn(
                  'cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-bold transition',
                  previewMode === tab.id
                    ? 'bg-[#1d1d1f] text-white shadow-xs'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. Popup / Full-Bleed Clicked Lightbox Preview */}
        {previewMode === 'popup' && (
          <div className="relative flex min-h-[290px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[#161221] p-3.5 sm:min-h-[320px]">
            <div className="flex w-full max-w-[348px] flex-col overflow-hidden rounded-[20px] border-2 border-[#1d1d1f] bg-white p-2.5 pb-3 text-left shadow-[5px_5px_0px_#a288c7]">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[13px] bg-[#16151a]">
                {draftImageUrl.trim() ? (
                  <img
                    src={draftImageUrl}
                    alt="Popup preview"
                    style={getGalleryImageStyle(liveFraming)}
                    className="h-full w-full"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center text-[11px] font-medium text-white/50">
                    No image yet
                  </div>
                )}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 right-2 flex items-center gap-1"
                >
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-[#16151a]/80 text-white">
                    <Maximize2Icon className="h-3 w-3" />
                  </span>
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-[#16151a]/80 text-white">
                    <XIcon className="h-3 w-3" />
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-[#16151a]/75 text-white"
                >
                  <ChevronLeftIcon className="h-3.5 w-3.5" />
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-[#16151a]/75 text-white"
                >
                  <ChevronRightIcon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="mt-2.5 px-0.5">
                <p className="truncate text-[14px] leading-snug font-bold text-[#1d1d1f]">
                  {draftTitle.trim() || 'Artwork Title'}
                </p>
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#f2eef8] px-2.5 py-0.5 text-[10.5px] font-bold text-[#6f5894]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#a288c7]" aria-hidden="true" />
                  <span className="truncate">Illustrated by {draftArtist.trim() || '@artist'}</span>
                </span>
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#5c5c64]">
                  {draftDescription.trim() ||
                    'Fan art shared in the TAeOH Starlight Polaroid collection.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 2. Hanging Carousel Polaroid 600 Preview */}
        {previewMode === 'carousel' && (
          <div className="gallery-exhibition-wall relative flex min-h-[290px] flex-1 flex-col items-center justify-start overflow-hidden rounded-[20px] border border-[#1d1d1f]/12 pt-[22px] pb-7 sm:min-h-[320px]">
            <div
              aria-hidden="true"
              className="gallery-wire-rail pointer-events-none absolute inset-x-0 top-[26px] z-[1] h-[2.5px]"
            />
            <div className="relative z-[2] flex w-[184px] flex-col items-center sm:w-[204px]">
              <span aria-hidden="true" className="relative z-10 flex flex-col items-center">
                <span className="gallery-clip-slider block h-[10px] w-[7px] rounded-[2.5px]" />
                <span className="-mt-[1px] block h-[5px] w-[5px] rounded-full border border-[#3a334c] bg-[#f4f0fa]" />
              </span>
              <span
                className="flex w-full flex-col items-center"
                style={{ transform: 'rotate(-1.2deg)', transformOrigin: '50% 0%' }}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="-mt-[1px] h-[20px] w-[86px] overflow-visible"
                >
                  <line
                    x1="50"
                    y1="0"
                    x2="32"
                    y2="100"
                    stroke="rgba(46,38,66,0.56)"
                    strokeWidth="1.2"
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    x1="50"
                    y1="0"
                    x2="68"
                    y2="100"
                    stroke="rgba(46,38,66,0.56)"
                    strokeWidth="1.2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <span
                  aria-hidden="true"
                  className="relative z-10 -mt-[2px] -mb-[7px] flex flex-col items-center"
                >
                  <span className="gallery-clip-bar block h-[4px] w-[38px] rounded-full" />
                  <span className="gallery-clip-jaw -mt-[1px] flex h-[9px] w-[20px] items-center justify-center rounded-b-[3px]">
                    <span className="block h-[1px] w-[9px] rounded-full bg-white/45" />
                  </span>
                </span>
                <span
                  className={cn(
                    'gallery-hang-card flex w-full flex-col rounded-[5px] p-2.5 pb-3.5',
                    previewTone === 'black' ? 'gallery-hang-card--black' : 'gallery-hang-card--white'
                  )}
                >
                  <span
                    className={cn(
                      'block w-full rounded-[3px] p-[1.5px]',
                      previewTone === 'black' ? 'bg-white/14' : 'bg-[#1c1926]'
                    )}
                  >
                    <span className="gallery-polaroid-photo relative block aspect-square w-full overflow-hidden rounded-[1.5px] bg-[#14121b]">
                      {draftImageUrl.trim() ? (
                        <img
                          src={draftImageUrl}
                          alt="Carousel preview"
                          style={getGalleryImageStyle(liveFraming, true)}
                          className="absolute inset-0 h-full w-full"
                        />
                      ) : (
                        <span className="grid h-full w-full place-items-center text-[11px] font-medium text-white/50">
                          No image yet
                        </span>
                      )}
                      <span
                        aria-hidden="true"
                        className="gallery-polaroid-glare pointer-events-none absolute inset-0 opacity-70"
                      />
                    </span>
                  </span>
                  <span className="mt-2.5 flex flex-col items-center px-1 text-center">
                    <span
                      className={cn(
                        'block w-full truncate text-[12.5px] leading-snug font-semibold tracking-[-0.015em]',
                        previewTone === 'black' ? 'text-[#f6f4fb]' : 'text-[#1b1824]'
                      )}
                    >
                      {draftTitle.trim() || 'Artwork Title'}
                    </span>
                    <span
                      className={cn(
                        'mt-0.5 block w-full truncate text-[11px] font-medium',
                        previewTone === 'black' ? 'text-[#c9b7e6]' : 'text-[#6c5f85]'
                      )}
                    >
                      {draftArtist.trim() || '@artist_handle'}
                    </span>
                  </span>
                </span>
              </span>
            </div>
          </div>
        )}

        {/* 3. Static Bento Collection Card Preview */}
        {previewMode === 'collection' && (
          <div className="relative flex min-h-[290px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[#a288c7] p-4 sm:min-h-[320px] sm:p-5">
            <div
              className={cn(
                'flex w-full flex-col overflow-hidden rounded-[20px] border-2 border-[#1d1d1f] bg-white p-2.5 pb-3.5 text-left shadow-[5px_5px_0px_#1d1d1f]',
                previewSlot === 'compact' ? 'max-w-[238px]' : 'max-w-[340px]'
              )}
            >
              <div
                className={cn(
                  'relative w-full shrink-0 overflow-hidden rounded-[12px] border border-[#1d1d1f]/10 bg-[#16151a]',
                  previewSlot === 'compact' ? 'aspect-[4/3]' : 'aspect-[16/9]'
                )}
              >
                {draftImageUrl.trim() ? (
                  <img
                    src={draftImageUrl}
                    alt="Collection preview"
                    style={getGalleryImageStyle(liveFraming, true)}
                    className="absolute inset-0 h-full w-full"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center text-[11px] font-medium text-white/50">
                    No image yet
                  </div>
                )}
              </div>
              <div className="mt-3 flex flex-col px-0.5">
                <p className="truncate text-[14.5px] leading-snug font-bold tracking-[-0.015em] text-[#1d1d1f]">
                  {draftTitle.trim() || 'Artwork Title'}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[#6f5894]">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a288c7]" aria-hidden="true" />
                  <span className="truncate">Art by {draftArtist.trim() || '@artist_handle'}</span>
                </p>
                <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#5c5c64]">
                  {draftDescription.trim() ||
                    'Fan art shared in the TAeOH Starlight Polaroid collection.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Secondary Preview Variant Toggle */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#6e6e73]">
            {previewMode === 'popup'
              ? draftImageFit === 'cover'
                ? 'Full-bleed clicked popup'
                : 'Uncropped clicked popup'
              : previewMode === 'carousel'
                ? 'Square 1:1 hanging preview'
                : 'Static Bento card preview'}
          </span>
          {previewMode === 'carousel' && (
            <div className="inline-flex rounded-full bg-white p-0.5 ring-1 ring-[#1d1d1f]/10">
              <button
                type="button"
                onClick={() => setPreviewTone('white')}
                className={cn(
                  'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                  previewTone === 'white'
                    ? 'bg-[#a288c7] text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                )}
              >
                White
              </button>
              <button
                type="button"
                onClick={() => setPreviewTone('black')}
                className={cn(
                  'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                  previewTone === 'black'
                    ? 'bg-[#1d1d1f] text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                )}
              >
                Black
              </button>
            </div>
          )}
          {previewMode === 'collection' && (
            <div className="inline-flex rounded-full bg-white p-0.5 ring-1 ring-[#1d1d1f]/10">
              <button
                type="button"
                onClick={() => setPreviewSlot('wide')}
                className={cn(
                  'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                  previewSlot === 'wide'
                    ? 'bg-[#a288c7] text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                )}
              >
                Wide
              </button>
              <button
                type="button"
                onClick={() => setPreviewSlot('compact')}
                className={cn(
                  'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                  previewSlot === 'compact'
                    ? 'bg-[#a288c7] text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                )}
              >
                Compact
              </button>
            </div>
          )}
          {previewMode === 'popup' && (
            <div className="inline-flex rounded-full bg-white p-0.5 ring-1 ring-[#1d1d1f]/10">
              <button
                type="button"
                onClick={() => setDraftImageFit('cover')}
                className={cn(
                  'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                  draftImageFit === 'cover'
                    ? 'bg-[#a288c7] text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                )}
              >
                Fill Full
              </button>
              <button
                type="button"
                onClick={() => setDraftImageFit('contain')}
                className={cn(
                  'cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition',
                  draftImageFit === 'contain'
                    ? 'bg-[#1d1d1f] text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                )}
              >
                Fit Whole
              </button>
            </div>
          )}
        </div>
      </div>

      {/* EDIT FORM COLUMN */}
      <form
        id={formId}
        onSubmit={handleSubmit}
        className={cn(
          'min-h-0 flex-1 space-y-4',
          inlineActions ? '' : 'px-5 py-4 sm:px-6 sm:py-5 lg:overflow-y-auto lg:overscroll-contain'
        )}
      >
        {editingItem && !isRealSavedItem && (
          <div className="flex items-center gap-2 rounded-xl bg-[#f3eef9] px-3.5 py-2.5 text-[12px] font-semibold text-[#5f448a]">
            <SparklesIcon className="h-4 w-4 shrink-0 text-[#a288c7]" />
            <span>Saving publishes this artwork directly to the live Fan Art Gallery.</span>
          </div>
        )}

        {formError && (
          <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-red-600">
            {formError}
          </div>
        )}

        <PhotoUploader
          label="1. Upload Artwork (PC / Mobile Photo)"
          value={draftImageUrl}
          onChange={setDraftImageUrl}
          aspect="16/10"
          preserveAspect
        />

        <div>
          <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
            Or Paste Image URL
          </label>
          {draftImageUrl.startsWith('data:image/') ? (
            <div className="flex h-11 items-center justify-between gap-2 rounded-xl border border-[#a288c7]/40 bg-[#f6f3fb] px-3.5 text-[12.5px]">
              <span className="truncate font-semibold text-[#5f448a]">
                Photo uploaded from device · Ready to publish
              </span>
              <button
                type="button"
                onClick={() => setDraftImageUrl('')}
                className="shrink-0 cursor-pointer rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#1d1d1f] ring-1 ring-[#1d1d1f]/10 transition hover:bg-[#1d1d1f] hover:text-white"
              >
                Use URL instead
              </button>
            </div>
          ) : (
            <input
              type="text"
              value={draftImageUrl}
              onChange={e => setDraftImageUrl(e.target.value)}
              placeholder="https://... or /images/Body.jpg"
              className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
            />
          )}
        </div>

        {/* Apple-Clean Framing & Full-Bleed Adjuster */}
        <div className="space-y-3 rounded-2xl border border-[#1d1d1f]/10 bg-[#faf9fc] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-[#1d1d1f]">
              2. Popup & Frame Position
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDraftFocusX(50)
                  setDraftFocusY(15)
                }}
                className="cursor-pointer rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#6e6e73] ring-1 ring-[#1d1d1f]/10 transition hover:text-[#1d1d1f]"
              >
                Top
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftFocusX(50)
                  setDraftFocusY(50)
                }}
                className="cursor-pointer rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#6e6e73] ring-1 ring-[#1d1d1f]/10 transition hover:text-[#1d1d1f]"
              >
                Center
              </button>
              <button
                type="button"
                onClick={resetFraming}
                title="Reset framing"
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#6f5894] ring-1 ring-[#1d1d1f]/10 transition hover:bg-[#1d1d1f] hover:text-white"
              >
                <RotateCcwIcon className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Popup Display Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white p-1 ring-1 ring-[#1d1d1f]/10">
            <button
              type="button"
              onClick={() => setDraftImageFit('cover')}
              className={cn(
                'h-9 cursor-pointer rounded-lg text-[12px] font-bold transition',
                draftImageFit === 'cover'
                  ? 'bg-[#1d1d1f] text-white shadow-xs'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f]'
              )}
            >
              Fill Frame (Full)
            </button>
            <button
              type="button"
              onClick={() => setDraftImageFit('contain')}
              className={cn(
                'h-9 cursor-pointer rounded-lg text-[12px] font-bold transition',
                draftImageFit === 'contain'
                  ? 'bg-[#1d1d1f] text-white shadow-xs'
                  : 'text-[#6e6e73] hover:text-[#1d1d1f]'
              )}
            >
              Fit Whole Art
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#6e6e73]">
                <span>Left / Right</span>
                <span className="font-mono text-[#1d1d1f] tabular-nums">{draftFocusX}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={draftFocusX}
                onChange={e => setDraftFocusX(Number(e.target.value))}
                className="apple-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#6e6e73]">
                <span>Up / Down</span>
                <span className="font-mono text-[#1d1d1f] tabular-nums">{draftFocusY}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={draftFocusY}
                onChange={e => setDraftFocusY(Number(e.target.value))}
                className="apple-slider w-full"
              />
            </label>

            <label className="block">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#6e6e73]">
                <span>Zoom</span>
                <span className="font-mono text-[#1d1d1f] tabular-nums">{draftScale}%</span>
              </div>
              <input
                type="range"
                min={100}
                max={160}
                step={2}
                value={draftScale}
                onChange={e => setDraftScale(Number(e.target.value))}
                className="apple-slider w-full"
              />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
              3. Artwork Title <span className="text-[#a288c7]">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={200}
              value={draftTitle}
              onChange={e => setDraftTitle(e.target.value)}
              placeholder="e.g. Under Lavender Skies"
              className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
              Drawn By (Artist) <span className="text-[#a288c7]">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={draftArtist}
              onChange={e => setDraftArtist(e.target.value)}
              placeholder="e.g. @artist_handle"
              className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
            Artist Link <span className="font-normal text-[#6e6e73]">(Optional — X, IG, Pixiv)</span>
          </label>
          <input
            type="url"
            maxLength={1000}
            value={draftArtistUrl}
            onChange={e => setDraftArtistUrl(e.target.value)}
            placeholder="https://x.com/artist_handle"
            className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
            Description / Story About This Fan Art
          </label>
          <textarea
            rows={3}
            maxLength={1500}
            value={draftDescription}
            onChange={e => setDraftDescription(e.target.value)}
            placeholder="Share a note about the fan art, special occasion, or message for the artist..."
            className="w-full resize-y rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
          />
        </div>

        {inlineActions && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1d1d1f]/10 pt-4">
            {isRealSavedItem && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDeleteClick()}
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 text-[12px] font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    <Trash2Icon className="h-3.5 w-3.5" />
                    <span>Confirm Delete</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDelete(false)}
                    className="h-10 cursor-pointer rounded-full px-3 text-[12px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 text-[12px] font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  <Trash2Icon className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )
            ) : (
              <span />
            )}

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onCancel}
                className="h-10 cursor-pointer rounded-full border border-[#d2d2d7] bg-white px-4 text-[12.5px] font-semibold text-[#1d1d1f] transition hover:bg-[#f5f5f7] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-6 text-[12.5px] font-bold text-white shadow-[3px_3px_0px_#a288c7] transition hover:bg-[#a288c7] disabled:opacity-50"
              >
                <span>{saving ? 'Saving…' : editingItem ? 'Save Changes' : 'Publish Artwork'}</span>
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  )
})
