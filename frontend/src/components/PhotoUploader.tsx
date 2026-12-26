import { useEffect, useId, useRef, useState } from 'react'
import type { ClipboardEvent as ReactClipboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import {
  CheckIcon,
  CropIcon,
  ImagePlusIcon,
  MoveIcon,
  RotateCcwIcon,
  RotateCwIcon,
  UploadIcon,
  ZoomInIcon,
} from 'lucide-react'
import {
  encodeOpaqueCanvasSafe,
  encodeTransparentCanvasSafe,
  estimateDataUriBytes,
  optimizeUploadedImageFile,
} from '@/lib/imageUtils'

interface PhotoUploaderProps {
  value: string
  onChange: (dataUrl: string) => void
  label: string
  aspect?: '16/10' | '16/9' | 'portrait'
  preserveTransparency?: boolean
  /**
   * When true (ideal for Fan Art Gallery), uploading from PC or mobile immediately optimizes
   * and preserves the artwork's full original aspect ratio without forcing a 16:10 crop.
   * Users can still click "Crop / Rotate" anytime if they want to crop.
   */
  preserveAspect?: boolean
}

const CHECKERBOARD_STYLE = {
  backgroundColor: '#f8f7fb',
  backgroundImage:
    'linear-gradient(45deg, #e7e3f1 25%, transparent 25%), linear-gradient(-45deg, #e7e3f1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e7e3f1 75%), linear-gradient(-45deg, transparent 75%, #e7e3f1 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
} as const

/**
 * Apple-minimal Photo Uploader with built-in Crop (drag to pan + X/Y sliders + zoom) & 90° Rotate.
 * Supports opaque WebP/JPEG cover exports AND 100% alpha-preserving transparent PNG/WebP cut-outs.
 */
export function PhotoUploader({
  value,
  onChange,
  label,
  aspect = '16/10',
  preserveTransparency = false,
  preserveAspect = false,
}: PhotoUploaderProps) {
  const inputId = useId()
  const outputWidth = aspect === '16/9' ? 1120 : aspect === 'portrait' ? 1120 : 960
  const outputHeight = aspect === '16/9' ? 630 : aspect === 'portrait' ? 1240 : 600
  const aspectClass =
    aspect === '16/9'
      ? 'aspect-video'
      : aspect === 'portrait'
        ? 'aspect-[14/15] max-h-[340px]'
        : 'aspect-[16/10]'
  const aspectLabel = aspect === '16/9' ? '16:9' : aspect === 'portrait' ? 'Portrait Cut-Out' : '16:10'
  const minZoom = preserveTransparency ? 0.4 : 1
  const maxZoom = preserveTransparency ? 3.5 : 3

  const inputRef = useRef<HTMLInputElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  const [draggingFile, setDraggingFile] = useState(false)
  const [editingSrc, setEditingSrc] = useState<string | null>(null)
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null)
  const [processingFile, setProcessingFile] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadedName, setUploadedName] = useState<string | null>(null)

  // Crop / transform state
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0) // 0, 90, 180, 270
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [panning, setPanning] = useState(false)
  const panStartRef = useRef({ px: 0, py: 0, ox: 0, oy: 0 })
  const prevValueBeforeEditRef = useRef<string>(value)
  const lastExternalValueRef = useRef<string>(value)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (lastExternalValueRef.current !== '' && value === '' && editingSrc) {
      setEditingSrc(null)
    }
    lastExternalValueRef.current = value
  }, [value, editingSrc])

  const openEditorWithSrc = (src: string) => {
    prevValueBeforeEditRef.current = value
    setZoom(1)
    setRotation(0)
    setOffset({ x: 0, y: 0 })
    setNaturalSize(null)
    setEditingSrc(src)
  }

  useEffect(() => {
    if (!editingSrc) return
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      imgRef.current = img
      const nw = img.naturalWidth || img.width
      const nh = img.naturalHeight || img.height
      setNaturalSize({ w: nw, h: nh })
      // If a tall full-body standing PNG is loaded into portrait mode, auto-frame upper body nicely
      if (preserveTransparency && nh > nw * 2.1) {
        setZoom(1.85)
        setOffset({ x: 0, y: 115 })
      }
    }
    img.onerror = () => {
      setEditingSrc(null)
      inputRef.current?.click()
    }
    img.src = editingSrc
  }, [editingSrc, preserveTransparency])

  const isLikelyImageFile = (file: File) => {
    if (file.type && file.type.startsWith('image/')) return true
    return /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name)
  }

  const handleFile = async (file?: File) => {
    if (!file) return
    setUploadError(null)
    if (!isLikelyImageFile(file)) {
      setUploadError('Please select an image file (JPG, PNG, WebP, or GIF).')
      return
    }
    setUploadedName(file.name || 'Uploaded photo')

    if (preserveAspect) {
      setProcessingFile(true)
      try {
        const optimized = await optimizeUploadedImageFile(file, {
          maxEdge: 1600,
          preserveTransparency,
        })
        setEditingSrc(null)
        onChange(optimized)
      } catch (err) {
        setUploadError(
          err instanceof Error
            ? err.message
            : 'Could not open this photo. Please try a JPG, PNG, or WebP image.'
        )
      } finally {
        setProcessingFile(false)
      }
      return
    }

    // For fixed-aspect uploaders (Songs/Merch/Hero), optimize huge 48MP mobile photos first
    // so the inline cropper stays smooth and low-memory on phones & tablets.
    setProcessingFile(true)
    try {
      const optimized = await optimizeUploadedImageFile(file, {
        maxEdge: 1600,
        preserveTransparency,
      })
      openEditorWithSrc(optimized)
    } catch {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          openEditorWithSrc(reader.result)
        }
      }
      reader.onerror = () => {
        setUploadError('Could not read the selected photo. Please try JPG, PNG, or WebP.')
      }
      reader.readAsDataURL(file)
    } finally {
      setProcessingFile(false)
    }
  }

  const handlePaste = (e: ReactClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const pasted = item.getAsFile()
        if (pasted) {
          e.preventDefault()
          void handleFile(pasted)
          return
        }
      }
    }
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setPanning(true)
    panStartRef.current = { px: e.clientX, py: e.clientY, ox: offset.x, oy: offset.y }
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panning) return
    const dx = e.clientX - panStartRef.current.px
    const dy = e.clientY - panStartRef.current.py
    setOffset({ x: Math.round(panStartRef.current.ox + dx), y: Math.round(panStartRef.current.oy + dy) })
  }

  const handlePointerUp = () => setPanning(false)

  const computeBaseScale = (stageW: number, stageH: number, effW: number, effH: number) => {
    return preserveTransparency
      ? Math.min(stageW / effW, stageH / effH)
      : Math.max(stageW / effW, stageH / effH)
  }

  const renderCroppedDataUrl = () => {
    const img = imgRef.current
    const stage = stageRef.current
    if (!img || !stage || !naturalSize) return null

    const stageRect = stage.getBoundingClientRect()
    const stageW = stageRect.width || 480
    const stageH = stageRect.height || 300

    const canvas = document.createElement('canvas')
    canvas.width = outputWidth
    canvas.height = outputHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    if (preserveTransparency) {
      ctx.clearRect(0, 0, outputWidth, outputHeight)
    } else {
      ctx.fillStyle = '#1d1d1f'
      ctx.fillRect(0, 0, outputWidth, outputHeight)
    }

    const isRotated90 = Math.abs(rotation) % 180 === 90
    const effW = isRotated90 ? naturalSize.h : naturalSize.w
    const effH = isRotated90 ? naturalSize.w : naturalSize.h
    const baseScale = computeBaseScale(stageW, stageH, effW, effH)

    const ratioX = outputWidth / stageW
    const ratioY = outputHeight / stageH

    ctx.save()
    ctx.translate(outputWidth / 2 + offset.x * ratioX, outputHeight / 2 + offset.y * ratioY)
    ctx.rotate((rotation * Math.PI) / 180)
    const drawW = naturalSize.w * baseScale * zoom * ratioX
    const drawH = naturalSize.h * baseScale * zoom * ratioY
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
    ctx.restore()

    return preserveTransparency
      ? encodeTransparentCanvasSafe(canvas)
      : encodeOpaqueCanvasSafe(canvas)
  }

  // Auto-sync live cropped photo so submitting the parent form works even if user didn't click "Use Photo" yet
  useEffect(() => {
    if (!editingSrc || !naturalSize) return
    const timer = window.setTimeout(() => {
      const dataUrl = renderCroppedDataUrl()
      if (dataUrl) onChange(dataUrl)
    }, 180)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingSrc, naturalSize, zoom, rotation, offset.x, offset.y])

  const applyCrop = () => {
    setSaving(true)
    try {
      const dataUrl = renderCroppedDataUrl()
      if (dataUrl) {
        onChange(dataUrl)
      }
      setEditingSrc(null)
    } finally {
      setSaving(false)
    }
  }

  // Compute preview base size so preview matches canvas export 1:1
  const previewStyle = (() => {
    if (!naturalSize || !stageRef.current) {
      return {
        transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${zoom})`,
      }
    }
    const stageW = stageRef.current.clientWidth || 480
    const stageH = stageRef.current.clientHeight || 300
    const isRotated90 = Math.abs(rotation) % 180 === 90
    const effW = isRotated90 ? naturalSize.h : naturalSize.w
    const effH = isRotated90 ? naturalSize.w : naturalSize.h
    const baseScale = computeBaseScale(stageW, stageH, effW, effH)

    return {
      width: `${naturalSize.w * baseScale}px`,
      height: `${naturalSize.h * baseScale}px`,
      maxWidth: 'none',
      transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${zoom})`,
    }
  })()

  return (
    <div onPaste={handlePaste}>
      <p className="mb-2 block text-[13px] font-bold text-[#1d1d1f]">{label}</p>
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={preserveTransparency ? 'image/png,image/webp,image/*' : 'image/*'}
        className="sr-only"
        onChange={e => {
          void handleFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {uploadError && (
        <div className="mb-2.5 rounded-xl bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-600">
          {uploadError}
        </div>
      )}

      {/* Inline Apple Crop, Zoom & Move X/Y Studio */}
      {editingSrc ? (
        <div className="space-y-3 rounded-2xl border border-[#1d1d1f]/12 bg-[#f5f5f7] p-3.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-[#1d1d1f]">
              Drag or use sliders to crop &amp; position ({aspectLabel})
            </span>
            <button
              type="button"
              onClick={() => {
                setZoom(1)
                setRotation(0)
                setOffset({ x: 0, y: 0 })
              }}
              className="font-medium text-[#a288c7] hover:underline"
            >
              Reset
            </button>
          </div>

          {/* Interactive Crop Window */}
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={preserveTransparency ? CHECKERBOARD_STYLE : undefined}
            className={`relative mx-auto flex ${aspectClass} w-full cursor-grab touch-none items-center justify-center overflow-hidden rounded-xl ${
              preserveTransparency ? 'border border-[#1d1d1f]/12' : 'bg-[#1d1d1f]'
            } select-none active:cursor-grabbing`}
          >
            <img
              src={editingSrc}
              alt="Crop preview"
              draggable={false}
              style={previewStyle}
              className="pointer-events-none select-none"
            />
            {/* Subtle Apple rule-of-thirds crop guides */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 border ${
                preserveTransparency ? 'border-[#6f5894]/25' : 'border-white/25'
              }`}
            >
              <span className={preserveTransparency ? 'border-r border-b border-[#6f5894]/15' : 'border-r border-b border-white/15'} />
              <span className={preserveTransparency ? 'border-r border-b border-[#6f5894]/15' : 'border-r border-b border-white/15'} />
              <span className={preserveTransparency ? 'border-b border-[#6f5894]/15' : 'border-b border-white/15'} />
              <span className={preserveTransparency ? 'border-r border-b border-[#6f5894]/15' : 'border-r border-b border-white/15'} />
              <span className={preserveTransparency ? 'border-r border-b border-[#6f5894]/15' : 'border-r border-b border-white/15'} />
              <span className={preserveTransparency ? 'border-b border-[#6f5894]/15' : 'border-b border-white/15'} />
              <span className={preserveTransparency ? 'border-r border-[#6f5894]/15' : 'border-r border-white/15'} />
              <span className={preserveTransparency ? 'border-r border-[#6f5894]/15' : 'border-r border-white/15'} />
              <span />
            </div>
          </div>

          {/* Zoom + Rotate Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex min-w-[160px] flex-1 items-center gap-2 rounded-full bg-white px-3.5 py-2">
              <ZoomInIcon className="h-4 w-4 shrink-0 text-[#6e6e73]" />
              <input
                type="range"
                min={minZoom}
                max={maxZoom}
                step={0.05}
                value={zoom}
                onChange={e => setZoom(parseFloat(e.target.value))}
                aria-label="Zoom photo"
                className="w-full accent-[#a288c7]"
              />
              <span className="w-10 text-right text-[11px] font-semibold text-[#6e6e73] tabular-nums">
                {zoom.toFixed(2)}x
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRotation(r => (r - 90 + 360) % 360)}
                title="Rotate Left 90°"
                className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#1d1d1f] shadow-sm transition hover:bg-[#f2eef8] hover:text-[#6f5894]"
              >
                <RotateCcwIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation(r => (r + 90) % 360)}
                title="Rotate Right 90°"
                className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#1d1d1f] shadow-sm transition hover:bg-[#f2eef8] hover:text-[#6f5894]"
              >
                <RotateCwIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Fine X & Y Position Sliders */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5">
              <MoveIcon className="h-3.5 w-3.5 shrink-0 text-[#6e6e73]" />
              <span className="text-[11px] font-semibold text-[#1d1d1f]">X</span>
              <input
                type="range"
                min={-260}
                max={260}
                step={1}
                value={offset.x}
                onChange={e => setOffset(prev => ({ ...prev, x: parseInt(e.target.value, 10) }))}
                aria-label="Move X horizontal"
                className="w-full accent-[#a288c7]"
              />
              <span className="w-9 text-right text-[11px] font-semibold text-[#6e6e73] tabular-nums">
                {offset.x}
              </span>
            </div>
            <div className="flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5">
              <MoveIcon className="h-3.5 w-3.5 shrink-0 text-[#6e6e73]" />
              <span className="text-[11px] font-semibold text-[#1d1d1f]">Y</span>
              <input
                type="range"
                min={-360}
                max={360}
                step={1}
                value={offset.y}
                onChange={e => setOffset(prev => ({ ...prev, y: parseInt(e.target.value, 10) }))}
                aria-label="Move Y vertical"
                className="w-full accent-[#a288c7]"
              />
              <span className="w-9 text-right text-[11px] font-semibold text-[#6e6e73] tabular-nums">
                {offset.y}
              </span>
            </div>
          </div>

          {/* Cancel / Apply Buttons */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onChange(prevValueBeforeEditRef.current)
                setEditingSrc(null)
              }}
              className="h-9 rounded-full bg-white px-4 text-xs font-semibold text-[#6e6e73] hover:text-[#1d1d1f]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || !naturalSize}
              onClick={applyCrop}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#a288c7] px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#8d72b5] disabled:opacity-50"
            >
              <CheckIcon className="h-3.5 w-3.5" />
              {saving ? 'Applying...' : preserveTransparency ? 'Use Transparent PNG' : 'Use Photo'}
            </button>
          </div>
        </div>
      ) : value ? (
        <div
          onDragOver={e => {
            e.preventDefault()
            setDraggingFile(true)
          }}
          onDragLeave={() => setDraggingFile(false)}
          onDrop={e => {
            e.preventDefault()
            setDraggingFile(false)
            void handleFile(e.dataTransfer.files?.[0])
          }}
          className={`overflow-hidden rounded-2xl border transition ${
            draggingFile ? 'border-[#a288c7] ring-2 ring-[#a288c7]/40' : 'border-[#1d1d1f]/10'
          } bg-[#f5f5f7]`}
        >
          <div
            style={preserveTransparency ? CHECKERBOARD_STYLE : undefined}
            className="relative flex justify-center bg-[#16151a]"
          >
            <img
              src={value}
              alt="Selected preview"
              className={`${aspectClass} ${
                preserveTransparency || preserveAspect ? 'w-full object-contain' : 'w-full object-cover'
              }`}
            />
            {processingFile && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-xs">
                <span className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-[#1d1d1f] shadow-md">
                  Optimizing photo…
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3.5 py-2.5">
            <label
              htmlFor={inputId}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#a288c7] active:scale-95"
            >
              <UploadIcon className="h-3.5 w-3.5" />
              <span>{processingFile ? 'Loading…' : 'Upload from Device'}</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditorWithSrc(value)}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[#f2eef8] px-3.5 text-xs font-semibold text-[#6f5894] transition hover:bg-[#a288c7] hover:text-white active:scale-95"
              >
                <CropIcon className="h-3.5 w-3.5" />
                <span>Crop / Rotate</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setUploadedName(null)
                  setUploadError(null)
                  onChange('')
                }}
                className="h-9 cursor-pointer rounded-full bg-[#f5f5f7] px-3.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 active:scale-95"
              >
                Remove
              </button>
            </div>
          </div>
          {uploadedName && value.startsWith('data:image/') && (() => {
            const kb = Math.max(1, Math.round(estimateDataUriBytes(value) / 1024))
            const fmt = value.startsWith('data:image/webp')
              ? 'WebP'
              : value.startsWith('data:image/png')
                ? 'PNG'
                : 'JPEG'
            return (
              <div className="flex items-center justify-between gap-2 border-t border-[#1d1d1f]/6 bg-[#faf9fc] px-3.5 py-1.5 text-[11px] font-medium text-[#6f5894]">
                <span className="truncate">
                  Uploaded: <span className="font-semibold text-[#1d1d1f]">{uploadedName}</span>
                </span>
                <span className="shrink-0 rounded-full bg-[#f2eef8] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[#6f5894]">
                  {kb} KB {fmt}
                </span>
              </div>
            )
          })()}
        </div>
      ) : (
        <label
          htmlFor={inputId}
          onDragOver={e => {
            e.preventDefault()
            setDraggingFile(true)
          }}
          onDragLeave={() => setDraggingFile(false)}
          onDrop={e => {
            e.preventDefault()
            setDraggingFile(false)
            void handleFile(e.dataTransfer.files?.[0])
          }}
          className={`flex min-h-[168px] w-full cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed px-5 py-6 text-center transition ${
            draggingFile
              ? 'border-[#a288c7] bg-[#f3eef9]'
              : 'border-[#1d1d1f]/18 bg-[#faf9fc] hover:border-[#a288c7] hover:bg-[#f5f1fb]'
          }`}
        >
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-[#a288c7] shadow-sm ring-1 ring-[#1d1d1f]/8">
            {processingFile ? (
              <ImagePlusIcon className="h-5.5 w-5.5 animate-pulse" />
            ) : (
              <UploadIcon className="h-5.5 w-5.5" />
            )}
          </div>
          <div>
            <p className="text-[14px] font-bold text-[#1d1d1f]">
              {processingFile
                ? 'Optimizing your photo…'
                : preserveTransparency
                  ? 'Upload Transparent PNG / WebP'
                  : 'Upload from PC or Mobile Photos'}
            </p>
            <p className="mt-0.5 text-[12px] text-[#6e6e73]">
              {preserveTransparency
                ? 'Pick from device or drop here · Keeps transparent background'
                : 'Choose from Photo Library or Files · Drag & drop · Or paste (Ctrl+V)'}
            </p>
          </div>
          <span className="mt-0.5 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#1d1d1f] px-4 text-[12px] font-bold text-white shadow-xs">
            <ImagePlusIcon className="h-3.5 w-3.5 text-[#c4b1e1]" />
            <span>Choose Photo / File</span>
          </span>
        </label>
      )}
    </div>
  )
}
