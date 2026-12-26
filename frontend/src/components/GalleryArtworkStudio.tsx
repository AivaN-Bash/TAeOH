import {
  memo,
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ImagePlusIcon,
  LinkIcon,
  Maximize2Icon,
  MoveIcon,
  RotateCcwIcon,
  RotateCwIcon,
  SparklesIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
  ZoomInIcon,
} from 'lucide-react'
import { fetchXPostMeta, isXPostUrl, type XPostPhoto } from '@/lib/api'
import { normalizeCardSize, normalizeFrameTone } from '@/lib/galleryLayout'
import { optimizeUploadedImageFile, rotateImageSrc90 } from '@/lib/imageUtils'
import { cn } from '@/lib/utils'
import type {
  GalleryCardSize,
  GalleryFrameTone,
  GalleryImageFit,
  GalleryItem,
  GalleryItemPayload,
} from '@/types'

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
  if (fit === 'contain') {
    return {
      objectFit: 'contain',
      objectPosition: '50% 50%',
    }
  }
  const pos = `${focusX}% ${focusY}%`
  return {
    objectFit: 'cover',
    objectPosition: pos,
    ...(imageScale > 100
      ? {
          transform: `scale(${(imageScale / 100).toFixed(2)})`,
          transformOrigin: pos,
        }
      : {}),
  }
}

function isLikelyImageFile(file: File) {
  if (file.type && file.type.startsWith('image/')) return true
  return /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name)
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
  const fileInputId = useId()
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
  const [draftCardSize, setDraftCardSize] = useState<GalleryCardSize>(
    normalizeCardSize(editingItem?.cardSize)
  )
  const [draftFrameTone, setDraftFrameTone] = useState<GalleryFrameTone>(
    normalizeFrameTone(editingItem?.frameTone)
  )

  const [showUrlInput, setShowUrlInput] = useState(false)
  const [linkInput, setLinkInput] = useState(
    editingItem?.imageUrl &&
      !editingItem.imageUrl.startsWith('data:image/') &&
      !editingItem.imageUrl.startsWith('/api/media/')
      ? editingItem.imageUrl
      : ''
  )
  const [xFetching, setXFetching] = useState(false)
  const [xHint, setXHint] = useState<string | null>(null)
  const [xPhotos, setXPhotos] = useState<XPostPhoto[]>([])
  const [processingPhoto, setProcessingPhoto] = useState(false)
  const [uploadedName, setUploadedName] = useState<string | null>(null)
  const [draggingFile, setDraggingFile] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const lastFetchedXRef = useRef<string>('')

  const [previewMode, setPreviewMode] = useState<'popup' | 'carousel' | 'collection'>('popup')

  // Direct finger/mouse drag-to-frame on the Live Preview
  const [draggingFrame, setDraggingFrame] = useState(false)
  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
    w: number
    h: number
  } | null>(null)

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
    setDraftCardSize(normalizeCardSize(editingItem?.cardSize))
    setDraftFrameTone(normalizeFrameTone(editingItem?.frameTone))
    setShowUrlInput(false)
    setLinkInput(
      editingItem?.imageUrl &&
        !editingItem.imageUrl.startsWith('data:image/') &&
        !editingItem.imageUrl.startsWith('/api/media/')
        ? editingItem.imageUrl
        : ''
    )
    setXFetching(false)
    setXHint(null)
    setXPhotos([])
    lastFetchedXRef.current = ''
    setUploadedName(null)
    setFormError(null)
    setConfirmDelete(false)
  }, [editingItem])

  const isRealSavedItem = Boolean(editingItem && /^\d+$/.test(editingItem.id))
  const hasPhoto = Boolean(draftImageUrl.trim())
  const canDragCurrentPreview =
    hasPhoto && (previewMode !== 'popup' || draftImageFit === 'cover')
  const isDefaultFraming =
    draftImageFit === 'cover' && draftFocusX === 50 && draftFocusY === 20 && draftScale === 100

  const liveFraming = {
    imageFit: draftImageFit,
    focusX: draftFocusX,
    focusY: draftFocusY,
    imageScale: draftScale,
  }

  const handleFileSelected = async (file?: File) => {
    if (!file) return
    setFormError(null)
    if (!isLikelyImageFile(file)) {
      setFormError('Please pick a photo file (JPG, PNG, WebP, or GIF).')
      return
    }
    setProcessingPhoto(true)
    try {
      const optimized = await optimizeUploadedImageFile(file, {
        maxEdge: 1600,
      })
      setDraftImageUrl(optimized)
      setLinkInput('')
      setXHint(null)
      setXPhotos([])
      setUploadedName(file.name || 'Device photo')
      setShowUrlInput(false)
      // Reset framing cleanly for a newly uploaded photo
      setDraftFocusX(50)
      setDraftFocusY(20)
      setDraftScale(100)
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not read that photo. Please try JPG, PNG, or WebP.'
      )
    } finally {
      setProcessingPhoto(false)
    }
  }

  const handlePasteAnywhere = (e: ReactClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items
    if (items) {
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const pasted = item.getAsFile()
          if (pasted) {
            e.preventDefault()
            void handleFileSelected(pasted)
            return
          }
        }
      }
    }
    const target = e.target as HTMLElement | null
    const inTextField =
      target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    if (!inTextField) {
      const pastedText = e.clipboardData?.getData('text')?.trim() || ''
      if (isXPostUrl(pastedText)) {
        e.preventDefault()
        setShowUrlInput(true)
        handleLinkInputChange(pastedText)
      }
    }
  }

  const handleImportXPost = async (rawLink: string) => {
    const trimmed = rawLink.trim()
    if (!trimmed || !isXPostUrl(trimmed) || xFetching) return
    lastFetchedXRef.current = trimmed
    setXFetching(true)
    setFormError(null)
    setXHint(null)
    try {
      const meta = await fetchXPostMeta(trimmed)
      if (!meta.photos || meta.photos.length === 0) {
        setFormError('No image found in that X post.')
        return
      }
      const chosen = meta.photos[meta.selectedIndex] || meta.photos[0]
      setXPhotos(meta.photos)
      setDraftImageUrl(chosen.url)
      setUploadedName(null)
      setDraftFocusX(50)
      setDraftFocusY(20)
      setDraftScale(100)
      if (!draftTitle.trim() && meta.suggestedTitle) {
        setDraftTitle(meta.suggestedTitle)
      }
      if (!draftArtist.trim() && meta.artistDisplay) {
        setDraftArtist(meta.artistDisplay)
      }
      if (!draftArtistUrl.trim() && meta.postUrl) {
        setDraftArtistUrl(meta.postUrl)
      }
      if (!draftDescription.trim() && meta.text) {
        setDraftDescription(meta.text)
      }
      setXHint(
        meta.photos.length > 1
          ? `Imported ${meta.photos.length} photos from X (${meta.artistDisplay || 'artist'}) — tap any thumbnail below`
          : `Imported from X (${meta.artistDisplay || 'post'})`
      )
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not import that X link. Try uploading the image from your device.'
      )
    } finally {
      setXFetching(false)
    }
  }

  const handleLinkInputChange = (nextVal: string) => {
    setLinkInput(nextVal)
    setUploadedName(null)
    setXHint(null)
    const trimmed = nextVal.trim()
    if (!trimmed) {
      setXPhotos([])
      return
    }
    if (isXPostUrl(trimmed)) {
      if (trimmed !== lastFetchedXRef.current) {
        void handleImportXPost(trimmed)
      }
      return
    }
    setXPhotos([])
    setDraftImageUrl(trimmed)
  }

  const handleRotate90 = async () => {
    if (!hasPhoto || processingPhoto || saving) return
    setProcessingPhoto(true)
    setFormError(null)
    try {
      const rotated = await rotateImageSrc90(draftImageUrl)
      setDraftImageUrl(rotated)
      setDraftFocusX(50)
      setDraftFocusY(50)
      setDraftScale(100)
      setShowUrlInput(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not rotate this photo.')
    } finally {
      setProcessingPhoto(false)
    }
  }

  const handleResetFraming = () => {
    setDraftImageFit('cover')
    setDraftFocusX(50)
    setDraftFocusY(20)
    setDraftScale(100)
  }

  const startFrameDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!canDragCurrentPreview || processingPhoto) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const rect = e.currentTarget.getBoundingClientRect()
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: draftFocusX,
      originY: draftFocusY,
      w: Math.max(rect.width, 120),
      h: Math.max(rect.height, 120),
    }
    setDraggingFrame(true)
  }

  const moveFrameDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const dx = e.clientX - drag.startX
    const dy = e.clientY - drag.startY
    // Natural Apple Photos drag direction: dragging right reveals left edge (focusX decreases)
    const sensitivity = 115
    const nextX = Math.max(0, Math.min(100, Math.round(drag.originX - (dx / drag.w) * sensitivity)))
    const nextY = Math.max(0, Math.min(100, Math.round(drag.originY - (dy / drag.h) * sensitivity)))
    setDraftFocusX(nextX)
    setDraftFocusY(nextY)
  }

  const endFrameDrag = () => {
    dragRef.current = null
    setDraggingFrame(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving || processingPhoto || xFetching) return
    const title = draftTitle.trim()
    const artist = draftArtist.trim()
    const artistUrl = draftArtistUrl.trim()
    const description = draftDescription.trim()
    const imageUrl = draftImageUrl.trim()

    if (!imageUrl) {
      setFormError('Tap "Choose Photo" or paste an X post link to add an artwork first.')
      return
    }
    if (isXPostUrl(imageUrl)) {
      await handleImportXPost(imageUrl)
      return
    }
    if (!title) {
      setFormError('Please enter an artwork title.')
      return
    }
    if (!artist) {
      setFormError('Please enter who drew this fan art.')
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
        cardSize: draftCardSize,
        frameTone: draftFrameTone,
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

  const renderEmptyUploadStage = (compact = false) => (
    <label
      htmlFor={fileInputId}
      className={cn(
        'flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2 bg-[#1c1926] px-4 text-center text-white transition hover:bg-[#252034]',
        compact ? 'py-4' : 'py-6'
      )}
    >
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/12 text-[#d7c6f0]">
        <UploadIcon className="h-5 w-5" />
      </span>
      <span className="text-[13px] font-bold">Tap to Choose Photo</span>
      <span className="text-[11px] text-white/65">PC File or Mobile Photo Library</span>
    </label>
  )

  return (
    <div
      onPaste={handlePasteAnywhere}
      onDragOver={e => {
        e.preventDefault()
        setDraggingFile(true)
      }}
      onDragLeave={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDraggingFile(false)
        }
      }}
      onDrop={e => {
        e.preventDefault()
        setDraggingFile(false)
        void handleFileSelected(e.dataTransfer.files?.[0])
      }}
      className={cn(
        'relative flex min-h-0 flex-1 flex-col',
        inlineActions ? 'gap-5' : 'overflow-y-auto overscroll-contain lg:flex-row lg:overflow-hidden',
        draggingFile && 'ring-2 ring-inset ring-[#a288c7]'
      )}
    >
      {/* Hidden native file input — works across iOS Photo Library, Android Gallery, Windows, macOS */}
      <input
        id={fileInputId}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={e => {
          void handleFileSelected(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {/* PANEL 1: THE ONE INTERACTIVE LIVE PREVIEW (Drag photo directly + Zoom + Fill/Whole Art) */}
      <div
        className={cn(
          'flex shrink-0 flex-col bg-[#f6f4fa]',
          inlineActions
            ? 'rounded-2xl border border-[#1d1d1f]/10 p-4'
            : 'border-b border-[#1d1d1f]/10 p-4 sm:p-5 lg:w-[430px] lg:border-r lg:border-b-0'
        )}
      >
        {/* Preview Mode Tabs */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-[0.12em] text-[#6f5894] uppercase">
            Preview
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
                  'cursor-pointer rounded-full px-3 py-1 text-[11px] font-bold transition',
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

        {/* 1A. Popup Preview */}
        {previewMode === 'popup' && (
          <div className="relative flex min-h-[268px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[#161221] p-3.5 sm:min-h-[300px]">
            <div className="flex w-full max-w-[356px] flex-col overflow-hidden rounded-[20px] border-2 border-[#1d1d1f] bg-white p-2.5 pb-3 text-left shadow-[5px_5px_0px_#a288c7]">
              <div
                onPointerDown={startFrameDrag}
                onPointerMove={moveFrameDrag}
                onPointerUp={endFrameDrag}
                onPointerCancel={endFrameDrag}
                className={cn(
                  'relative aspect-[16/10] w-full overflow-hidden rounded-[13px] bg-[#16151a] select-none',
                  canDragCurrentPreview && (draggingFrame ? 'cursor-grabbing touch-none' : 'cursor-grab touch-none')
                )}
              >
                {hasPhoto ? (
                  <>
                    <img
                      src={draftImageUrl}
                      alt="Popup preview"
                      draggable={false}
                      style={getGalleryImageStyle(liveFraming)}
                      className="pointer-events-none h-full w-full select-none"
                    />
                    {canDragCurrentPreview && !draggingFrame && (
                      <span className="pointer-events-none absolute bottom-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#12101a]/75 px-2.5 py-1 text-[10.5px] font-semibold whitespace-nowrap text-white/95 backdrop-blur-xs">
                        <MoveIcon className="h-3 w-3 text-[#d5c2ef]" />
                        <span>Drag photo to move</span>
                      </span>
                    )}
                  </>
                ) : (
                  renderEmptyUploadStage()
                )}

                {processingPhoto && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-xs">
                    <span className="rounded-full bg-white px-3.5 py-1 text-[11.5px] font-bold text-[#1d1d1f]">
                      Updating photo…
                    </span>
                  </div>
                )}

                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 right-2 flex items-center gap-1"
                >
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-[#16151a]/75 text-white">
                    <Maximize2Icon className="h-3 w-3" />
                  </span>
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-[#16151a]/75 text-white">
                    <XIcon className="h-3 w-3" />
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-[#16151a]/70 text-white"
                >
                  <ChevronLeftIcon className="h-3.5 w-3.5" />
                </span>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-[#16151a]/70 text-white"
                >
                  <ChevronRightIcon className="h-3.5 w-3.5" />
                </span>
              </div>

              <div className="mt-2.5 px-0.5">
                <p className="truncate text-[14px] leading-snug font-bold text-[#1d1d1f]">
                  {draftTitle.trim() || 'Artwork Title'}
                </p>
                <span className="mt-1 inline-flex items-baseline gap-1.5 rounded-full border border-[#a288c7]/25 bg-[#f4f0fa] px-2.5 py-0.5">
                  <span className="gallery-artby-label shrink-0 text-[8.5px] text-[#575068]">Art by</span>
                  <span aria-hidden="true" className="h-1 w-1 shrink-0 -translate-y-[1.5px] rotate-45 bg-[#a288c7]" />
                  <span className="gallery-artist-name truncate text-[13.5px]">
                    {draftArtist.trim() || '@artist'}
                  </span>
                </span>
                {draftDescription.trim() && (
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#5c5c64]">
                    {draftDescription.trim()}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 1B. Hanging Carousel Polaroid 600 Preview */}
        {previewMode === 'carousel' && (
          <div className="gallery-exhibition-wall relative flex min-h-[268px] flex-1 flex-col items-center justify-start overflow-hidden rounded-[20px] border border-[#1d1d1f]/12 pt-[20px] pb-6 sm:min-h-[300px]">
            <div
              aria-hidden="true"
              className="gallery-wire-rail pointer-events-none absolute inset-x-0 top-[24px] z-[1] h-[2.5px]"
            />
            <div className="relative z-[2] flex w-[184px] flex-col items-center sm:w-[202px]">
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
                  className="-mt-[1px] h-[18px] w-[86px] overflow-visible"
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
                  <span
                    className={cn(
                      '-mt-[1px] flex h-[9px] w-[20px] items-center justify-center rounded-b-[3px]',
                      draftFrameTone === 'black' ? 'gallery-clip-jaw--light' : 'gallery-clip-jaw'
                    )}
                  >
                    <span
                      className={cn(
                        'block h-[1.25px] w-[9px] rounded-full',
                        draftFrameTone === 'black' ? 'bg-[#362c4d]/55' : 'bg-white/45'
                      )}
                    />
                  </span>
                </span>
                <span
                  className={cn(
                    'gallery-hang-card flex w-full flex-col rounded-[5px] p-2.5 pb-3.5 transition-colors duration-300',
                    draftFrameTone === 'black' ? 'gallery-hang-card--black' : 'gallery-hang-card--white'
                  )}
                >
                  <span
                    className={cn(
                      'block w-full rounded-[3px] p-[1.5px]',
                      draftFrameTone === 'black' ? 'bg-white/14' : 'bg-[#1c1926]'
                    )}
                  >
                    <span
                      onPointerDown={startFrameDrag}
                      onPointerMove={moveFrameDrag}
                      onPointerUp={endFrameDrag}
                      onPointerCancel={endFrameDrag}
                      className={cn(
                        'gallery-polaroid-photo relative block aspect-square w-full overflow-hidden rounded-[1.5px] bg-[#14121b] select-none',
                        hasPhoto && (draggingFrame ? 'cursor-grabbing touch-none' : 'cursor-grab touch-none')
                      )}
                    >
                      {hasPhoto ? (
                        <img
                          src={draftImageUrl}
                          alt="Carousel preview"
                          draggable={false}
                          style={getGalleryImageStyle(liveFraming, true)}
                          className="pointer-events-none absolute inset-0 h-full w-full select-none"
                        />
                      ) : (
                        renderEmptyUploadStage(true)
                      )}
                      <span
                        aria-hidden="true"
                        className="gallery-polaroid-glare pointer-events-none absolute inset-0 opacity-65"
                      />
                    </span>
                  </span>
                  <span className="mt-2.5 flex flex-col items-center px-1 text-center">
                    <span
                      className={cn(
                        'block w-full truncate text-[12.5px] leading-snug font-semibold tracking-[-0.015em]',
                        draftFrameTone === 'black' ? 'text-[#f6f4fb]' : 'text-[#1b1824]'
                      )}
                    >
                      {draftTitle.trim() || 'Artwork Title'}
                    </span>
                    <span
                      className={cn(
                        'mt-0.5 inline-block max-w-full truncate text-[13px]',
                        draftFrameTone === 'black' ? 'gallery-artist-name--dark' : 'gallery-artist-name'
                      )}
                    >
                      {draftArtist.trim() || '@artist'}
                    </span>
                  </span>
                </span>
              </span>
            </div>
          </div>
        )}

        {/* 1C. Static Collection Card Preview (Reflects Real Saved Auto / Wide / Compact Card Size) */}
        {previewMode === 'collection' && (
          <div className="relative flex min-h-[268px] flex-1 items-center justify-center overflow-hidden rounded-[20px] bg-[#a288c7] p-4 sm:min-h-[300px]">
            <div
              className={cn(
                'flex w-full flex-col overflow-hidden rounded-[20px] border-2 border-[#1d1d1f] bg-white p-2.5 pb-3.5 text-left shadow-[5px_5px_0px_#1d1d1f] transition-[max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
                draftCardSize === 'compact' ? 'max-w-[234px]' : 'max-w-[344px]'
              )}
            >
              <div
                onPointerDown={startFrameDrag}
                onPointerMove={moveFrameDrag}
                onPointerUp={endFrameDrag}
                onPointerCancel={endFrameDrag}
                className={cn(
                  'relative w-full shrink-0 overflow-hidden rounded-[12px] border border-[#1d1d1f]/10 bg-[#16151a] select-none',
                  draftCardSize === 'compact' ? 'aspect-[4/3]' : 'aspect-[16/9]',
                  hasPhoto && (draggingFrame ? 'cursor-grabbing touch-none' : 'cursor-grab touch-none')
                )}
              >
                {hasPhoto ? (
                  <>
                    <img
                      src={draftImageUrl}
                      alt="Collection preview"
                      draggable={false}
                      style={getGalleryImageStyle(liveFraming, true)}
                      className="pointer-events-none absolute inset-0 h-full w-full select-none"
                    />
                    {!draggingFrame && (
                      <span className="pointer-events-none absolute bottom-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#12101a]/75 px-2.5 py-1 text-[10.5px] font-semibold whitespace-nowrap text-white/95 backdrop-blur-xs">
                        <MoveIcon className="h-3 w-3 text-[#d5c2ef]" />
                        <span>Drag photo to move</span>
                      </span>
                    )}
                  </>
                ) : (
                  renderEmptyUploadStage(true)
                )}
              </div>
              <div className="mt-3 flex flex-col px-0.5">
                <p className="truncate text-[14.5px] leading-snug font-bold tracking-[-0.015em] text-[#1d1d1f]">
                  {draftTitle.trim() || 'Artwork Title'}
                </p>
                <p className="mt-1 flex min-w-0 items-baseline gap-1.5">
                  <span className="gallery-artby-label shrink-0 text-[9px] text-[#575068]">Art by</span>
                  <span aria-hidden="true" className="h-1 w-1 shrink-0 -translate-y-[1.5px] rotate-45 bg-[#a288c7]" />
                  <span className="gallery-artist-name min-w-0 truncate text-[14.5px]">
                    {draftArtist.trim() || '@artist'}
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ONE Clean Apple Framing Bar right beneath the Live Preview (zero duplicate controls!) */}
        <div className="mt-3 space-y-2.5">
          {previewMode === 'popup' ? (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1 ring-1 ring-[#1d1d1f]/10">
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
                Fill Frame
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
                Show Whole Art
              </button>
            </div>
          ) : previewMode === 'collection' ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 ring-1 ring-[#1d1d1f]/10">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'wide', label: 'Wide' },
                    { id: 'compact', label: 'Compact' },
                  ] as const
                ).map(opt => {
                  const active = draftCardSize === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftCardSize(opt.id)}
                      className={cn(
                        'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[12px] font-bold transition',
                        active
                          ? 'bg-[#1d1d1f] text-white shadow-xs'
                          : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                      )}
                    >
                      {opt.id === 'auto' && (
                        <SparklesIcon
                          className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-[#c4b1e1]' : 'text-[#a288c7]')}
                        />
                      )}
                      {opt.id === 'wide' && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'inline-block h-2.5 w-4.5 rounded-[3px] border-[1.5px]',
                            active ? 'border-white bg-white/25' : 'border-current'
                          )}
                        />
                      )}
                      {opt.id === 'compact' && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'inline-block h-2.5 w-2.5 rounded-[3px] border-[1.5px]',
                            active ? 'border-white bg-white/25' : 'border-current'
                          )}
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
              <p className="px-1 text-[11px] font-medium text-[#6e6e73]">
                {draftCardSize === 'auto'
                  ? 'Auto — alternates Wide & Compact naturally for editorial variety.'
                  : draftCardSize === 'wide'
                    ? 'Wide — 2/3 showcase card (or 50/50 when paired with another Wide).'
                    : 'Compact — true 1/3 Polaroid tile (stays compact even on the last row).'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-white p-1 ring-1 ring-[#1d1d1f]/10">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'white', label: 'White' },
                    { id: 'black', label: 'Black' },
                  ] as const
                ).map(opt => {
                  const active = draftFrameTone === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftFrameTone(opt.id)}
                      className={cn(
                        'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[12px] font-bold transition',
                        active
                          ? 'bg-[#1d1d1f] text-white shadow-xs'
                          : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                      )}
                    >
                      {opt.id === 'auto' && (
                        <SparklesIcon
                          className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-[#c4b1e1]' : 'text-[#a288c7]')}
                        />
                      )}
                      {opt.id === 'white' && (
                        <span
                          aria-hidden="true"
                          className="inline-block h-3 w-3 rounded-[3px] border border-[#1d1d1f]/35 bg-white shadow-2xs"
                        />
                      )}
                      {opt.id === 'black' && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            'inline-block h-3 w-3 rounded-[3px] border bg-[#161321]',
                            active ? 'border-white/55' : 'border-[#1d1d1f]/30'
                          )}
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
              <p className="px-1 text-[11px] font-medium text-[#6e6e73]">
                {draftFrameTone === 'auto'
                  ? 'Auto — alternates Pearl White & Obsidian Black Polaroids on the carousel (Collection stays white).'
                  : draftFrameTone === 'white'
                    ? 'Pearl White — crisp daylight prism-ink glow on the hanging carousel.'
                    : 'Obsidian Black — luminous twilight starlight glow on the hanging carousel.'}
              </p>
            </div>
          )}

          {/* Single Zoom + Rotate + Reset Row (Hidden when Popup is in Show Whole Art mode so nothing feels broken!) */}
          {hasPhoto && (
            canDragCurrentPreview ? (
              <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-[#1d1d1f]/8">
                <ZoomInIcon className="h-4 w-4 shrink-0 text-[#6e6e73]" />
                <input
                  type="range"
                  min={100}
                  max={160}
                  step={2}
                  value={draftScale}
                  onChange={e => setDraftScale(Number(e.target.value))}
                  aria-label="Zoom artwork"
                  className="apple-slider flex-1"
                />
                <span className="w-9 text-right font-mono text-[11px] font-bold text-[#1d1d1f] tabular-nums">
                  {draftScale}%
                </span>
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => void handleRotate90()}
                  title="Rotate photo 90°"
                  aria-label="Rotate photo 90 degrees"
                  className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#a288c7] hover:text-white active:scale-95 disabled:opacity-40"
                >
                  <RotateCwIcon className="h-3.5 w-3.5" />
                </button>
                {!isDefaultFraming && (
                  <button
                    type="button"
                    onClick={handleResetFraming}
                    title="Reset framing"
                    aria-label="Reset framing"
                    className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full bg-[#f5f5f7] text-[#6f5894] transition hover:bg-[#1d1d1f] hover:text-white active:scale-95"
                  >
                    <RotateCcwIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-[11.5px] font-medium text-[#6e6e73] ring-1 ring-[#1d1d1f]/8">
                <span>Shows the full artwork without cropping</span>
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => void handleRotate90()}
                  title="Rotate photo 90°"
                  className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#f5f5f7] px-2.5 text-[11px] font-bold text-[#1d1d1f] transition hover:bg-[#a288c7] hover:text-white"
                >
                  <RotateCwIcon className="h-3 w-3" />
                  <span>Rotate</span>
                </button>
              </div>
            )
          )}
        </div>
      </div>

      {/* PANEL 2: EFFORTLESS 3-STEP FORM (Zero duplicate preview — all fields visible immediately!) */}
      <form
        id={formId}
        noValidate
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

        {/* Step 1: Compact 1-Tap Photo Picker + X Post Auto-Import */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-bold text-[#1d1d1f]">1. Photo</span>
            <button
              type="button"
              onClick={() => setShowUrlInput(v => !v)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#f3eef9] px-2.5 py-1 text-[11px] font-bold text-[#6f5894] transition hover:bg-[#1d1d1f] hover:text-white"
            >
              <LinkIcon className="h-3 w-3" />
              <span>{showUrlInput ? 'Hide X / Link box' : 'Import from X / Link'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#1d1d1f]/10 bg-[#faf9fc] p-2.5">
            {hasPhoto && (
              <div className="relative h-11 w-14 shrink-0 overflow-hidden rounded-xl border border-[#1d1d1f]/10 bg-[#16151a]">
                <img
                  src={draftImageUrl}
                  alt="Thumbnail"
                  style={getGalleryImageStyle(liveFraming, true)}
                  className="h-full w-full"
                />
              </div>
            )}

            <label
              htmlFor={fileInputId}
              className={cn(
                'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1d1d1f] px-4 text-[13px] font-bold text-white shadow-xs transition hover:bg-[#a288c7] active:scale-[0.98]',
                hasPhoto ? 'flex-1 sm:flex-initial' : 'w-full'
              )}
            >
              {hasPhoto ? <UploadIcon className="h-4 w-4" /> : <ImagePlusIcon className="h-4 w-4 text-[#d5c2ef]" />}
              <span>
                {processingPhoto
                  ? 'Loading photo…'
                  : hasPhoto
                    ? 'Change Photo (PC / Mobile)'
                    : 'Choose Photo (PC / Mobile)'}
              </span>
            </label>

            {hasPhoto && (
              <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                <span className="hidden truncate text-[12px] font-medium text-[#6e6e73] sm:inline">
                  {uploadedName ? `Uploaded: ${uploadedName}` : 'Drag preview left to adjust'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDraftImageUrl('')
                    setLinkInput('')
                    setXHint(null)
                    setXPhotos([])
                    setUploadedName(null)
                    setShowUrlInput(false)
                  }}
                  className="ml-auto h-9 cursor-pointer rounded-xl px-3 text-[12px] font-semibold text-red-600 transition hover:bg-red-50"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          {showUrlInput && (
            <div className="space-y-2 rounded-2xl border border-[#1d1d1f]/10 bg-[#faf9fc] p-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={linkInput}
                  onChange={e => handleLinkInputChange(e.target.value)}
                  placeholder="Paste X post link (https://x.com/.../status/...) or direct image URL"
                  className="h-10 min-w-0 flex-1 rounded-xl border border-[#d2d2d7] bg-white px-3.5 text-[13.5px] text-[#1d1d1f] focus:border-[#a288c7] focus:outline-none"
                />
                {isXPostUrl(linkInput) && (
                  <button
                    type="button"
                    disabled={xFetching}
                    onClick={() => void handleImportXPost(linkInput)}
                    className="h-10 shrink-0 cursor-pointer rounded-xl bg-[#1d1d1f] px-3.5 text-[12px] font-bold text-white transition hover:bg-[#a288c7] disabled:opacity-50"
                  >
                    {xFetching ? 'Fetching…' : 'Fetch X'}
                  </button>
                )}
              </div>

              {xFetching && (
                <p className="text-[11.5px] font-semibold text-[#6f5894]">
                  Fetching fan art &amp; artist credit from X…
                </p>
              )}

              {xHint && !xFetching && (
                <p className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#5f448a]">
                  <SparklesIcon className="h-3.5 w-3.5 shrink-0 text-[#a288c7]" />
                  <span>{xHint}</span>
                </p>
              )}

              {/* Multi-photo X post picker (1-tap choose between photos 1–4) */}
              {xPhotos.length > 1 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {xPhotos.map((photo, idx) => {
                    const active = draftImageUrl === photo.url
                    return (
                      <button
                        key={photo.url}
                        type="button"
                        onClick={() => {
                          setDraftImageUrl(photo.url)
                          setDraftFocusX(50)
                          setDraftFocusY(20)
                          setDraftScale(100)
                        }}
                        className={cn(
                          'relative h-14 w-14 cursor-pointer overflow-hidden rounded-xl border-2 bg-[#16151a] transition',
                          active
                            ? 'border-[#1d1d1f] ring-2 ring-[#a288c7]'
                            : 'border-transparent opacity-75 hover:opacity-100'
                        )}
                        title={`Use photo ${idx + 1} from X post`}
                      >
                        <img
                          src={photo.url}
                          alt={`X post photo ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Step 2: Title & Artist (Immediately visible without scrolling!) */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[12.5px] font-bold text-[#1d1d1f]">
              2. Artwork Title <span className="text-[#a288c7]">*</span>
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
            <label className="mb-1.5 block text-[12.5px] font-bold text-[#1d1d1f]">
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

        {/* Step 3: Optional Note & Artist Link */}
        <div>
          <label className="mb-1.5 block text-[12.5px] font-bold text-[#1d1d1f]">
            3. Story / Note <span className="font-normal text-[#6e6e73]">(Optional)</span>
          </label>
          <textarea
            rows={3}
            maxLength={1500}
            value={draftDescription}
            onChange={e => setDraftDescription(e.target.value)}
            placeholder="Add a short note or thank-you message for the artist..."
            className="w-full resize-y rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[12.5px] font-bold text-[#1d1d1f]">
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
                disabled={saving || processingPhoto || xFetching}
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
