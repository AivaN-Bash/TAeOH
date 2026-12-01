import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  CheckIcon,
  CropIcon,
  ImagePlusIcon,
  MoveIcon,
  RotateCcwIcon,
  RotateCwIcon,
  ZoomInIcon,
} from 'lucide-react'
import { encodeOpaqueCanvasSafe, encodeTransparentCanvasSafe } from '@/lib/imageUtils'

interface PhotoUploaderProps {
  value: string
  onChange: (dataUrl: string) => void
  label: string
  aspect?: '16/10' | '16/9' | 'portrait'
  preserveTransparency?: boolean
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
}: PhotoUploaderProps) {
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

  const handleFile = (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        openEditorWithSrc(reader.result)
      }
    }
    reader.readAsDataURL(file)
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
    <div>
      <label className="mb-2 block text-[13px] font-medium text-[#1d1d1f]">{label}</label>
      <input
        ref={inputRef}
        type="file"
        accept={preserveTransparency ? 'image/png,image/webp,image/*' : 'image/*'}
        className="hidden"
        onChange={e => {
          handleFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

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
            handleFile(e.dataTransfer.files?.[0])
          }}
          className={`overflow-hidden rounded-2xl border transition ${
            draggingFile ? 'border-[#a288c7] ring-2 ring-[#a288c7]/40' : 'border-[#1d1d1f]/10'
          } bg-[#f5f5f7]`}
        >
          <div style={preserveTransparency ? CHECKERBOARD_STYLE : undefined} className="flex justify-center">
            <img
              src={value}
              alt="Selected preview"
              className={`${aspectClass} ${preserveTransparency ? 'object-contain' : 'w-full object-cover'}`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => openEditorWithSrc(value)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f2eef8] px-3.5 py-1.5 text-xs font-semibold text-[#6f5894] transition hover:bg-[#a288c7] hover:text-white"
            >
              <CropIcon className="h-3.5 w-3.5" />
              Crop / Move X·Y
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-full bg-[#f5f5f7] px-3.5 py-1.5 text-xs font-semibold text-[#1d1d1f] transition hover:bg-[#e8e8ed]"
              >
                <ImagePlusIcon className="h-3.5 w-3.5 text-[#a288c7]" />
                Drop / Change
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="rounded-full bg-[#f5f5f7] px-3.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={e => {
            e.preventDefault()
            setDraggingFile(true)
          }}
          onDragLeave={() => setDraggingFile(false)}
          onDrop={e => {
            e.preventDefault()
            setDraggingFile(false)
            handleFile(e.dataTransfer.files?.[0])
          }}
          className={`flex h-40 w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 text-center transition ${
            draggingFile
              ? 'border-[#a288c7] bg-[#a288c7]/8'
              : 'border-[#1d1d1f]/15 bg-[#f5f5f7]/70 hover:border-[#a288c7]/60 hover:bg-[#f5f5f7]'
          }`}
        >
          <div className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#a288c7] shadow-sm">
            <ImagePlusIcon className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-[#1d1d1f]">
            {preserveTransparency ? 'Drop transparent PNG / WebP here, or click' : 'Drop a photo here, or click to choose'}
          </p>
          <p className="text-xs text-[#6e6e73]">
            {preserveTransparency
              ? 'Background stays 100% transparent · Crop, zoom & move X/Y'
              : 'You can crop, zoom & rotate before saving'}
          </p>
        </button>
      )}
    </div>
  )
}
