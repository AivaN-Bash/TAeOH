import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import {
  CheckIcon,
  CropIcon,
  ImagePlusIcon,
  RotateCcwIcon,
  RotateCwIcon,
  ZoomInIcon,
} from 'lucide-react'

interface PhotoUploaderProps {
  value: string
  onChange: (dataUrl: string) => void
  label: string
  aspect?: '16/10' | '16/9'
}

/**
 * Apple-minimal Photo Uploader with built-in Crop (drag to pan + zoom) & 90° Rotate.
 * Exports a crisp JPEG Data URL ready for direct Neon PostgreSQL storage.
 */
export function PhotoUploader({ value, onChange, label, aspect = '16/10' }: PhotoUploaderProps) {
  const outputWidth = aspect === '16/9' ? 1120 : 960
  const outputHeight = aspect === '16/9' ? 630 : 600
  const aspectClass = aspect === '16/9' ? 'aspect-video' : 'aspect-[16/10]'
  const aspectLabel = aspect === '16/9' ? '16:9' : '16:10'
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
  const [saving, setSaving] = useState(false)

  const openEditorWithSrc = (src: string) => {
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
      setNaturalSize({ w: img.naturalWidth || img.width, h: img.naturalHeight || img.height })
    }
    img.onerror = () => {
      // External thumbnail blocked CORS canvas read — close crop studio and open file picker cleanly
      setEditingSrc(null)
      inputRef.current?.click()
    }
    img.src = editingSrc
  }, [editingSrc])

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
    setOffset({ x: panStartRef.current.ox + dx, y: panStartRef.current.oy + dy })
  }

  const handlePointerUp = () => setPanning(false)

  const applyCrop = () => {
    const img = imgRef.current
    const stage = stageRef.current
    if (!img || !stage || !naturalSize) return

    setSaving(true)
    try {
      const stageRect = stage.getBoundingClientRect()
      const stageW = stageRect.width || 480
      const stageH = stageRect.height || 300

      const canvas = document.createElement('canvas')
      canvas.width = outputWidth
      canvas.height = outputHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.fillStyle = '#1d1d1f'
      ctx.fillRect(0, 0, outputWidth, outputHeight)

      // Compute cover scale for the rotated image inside the stage
      const isRotated90 = Math.abs(rotation) % 180 === 90
      const effW = isRotated90 ? naturalSize.h : naturalSize.w
      const effH = isRotated90 ? naturalSize.w : naturalSize.h
      const baseScale = Math.max(stageW / effW, stageH / effH)

      const ratioX = outputWidth / stageW
      const ratioY = outputHeight / stageH

      ctx.save()
      ctx.translate(outputWidth / 2 + offset.x * ratioX, outputHeight / 2 + offset.y * ratioY)
      ctx.rotate((rotation * Math.PI) / 180)
      const drawW = naturalSize.w * baseScale * zoom * ratioX
      const drawH = naturalSize.h * baseScale * zoom * ratioY
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
      ctx.restore()

      // Prefer compact WebP (~50% smaller in RAM/DB than JPEG), falling back to JPEG if unsupported
      let dataUrl = canvas.toDataURL('image/webp', 0.82)
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.82)
      }
      if (dataUrl.length > 220_000) {
        const smaller = canvas.toDataURL('image/webp', 0.7)
        dataUrl = smaller.startsWith('data:image/webp')
          ? smaller
          : canvas.toDataURL('image/jpeg', 0.72)
      }
      onChange(dataUrl)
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
    const baseScale = Math.max(stageW / effW, stageH / effH)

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
        accept="image/*"
        className="hidden"
        onChange={e => {
          handleFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {/* Inline Apple Crop & Rotate Studio */}
      {editingSrc ? (
        <div className="space-y-3 rounded-2xl border border-[#1d1d1f]/12 bg-[#f5f5f7] p-3.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-[#1d1d1f]">Drag photo to adjust crop ({aspectLabel})</span>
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
            className={`relative flex ${aspectClass} w-full cursor-grab touch-none items-center justify-center overflow-hidden rounded-xl bg-[#1d1d1f] select-none active:cursor-grabbing`}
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
              className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 border border-white/25"
            >
              <span className="border-r border-b border-white/15" />
              <span className="border-r border-b border-white/15" />
              <span className="border-b border-white/15" />
              <span className="border-r border-b border-white/15" />
              <span className="border-r border-b border-white/15" />
              <span className="border-b border-white/15" />
              <span className="border-r border-white/15" />
              <span className="border-r border-white/15" />
              <span />
            </div>
          </div>

          {/* Zoom + Rotate Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex min-w-[160px] flex-1 items-center gap-2 rounded-full bg-white px-3.5 py-2">
              <ZoomInIcon className="h-4 w-4 shrink-0 text-[#6e6e73]" />
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={e => setZoom(parseFloat(e.target.value))}
                aria-label="Zoom photo"
                className="w-full accent-[#a288c7]"
              />
              <span className="w-8 text-right text-[11px] font-semibold text-[#6e6e73] tabular-nums">
                {zoom.toFixed(1)}x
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

          {/* Cancel / Apply Buttons */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditingSrc(null)}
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
              {saving ? 'Applying...' : 'Use Photo'}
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
          <img src={value} alt="Selected preview" className={`${aspectClass} w-full object-cover`} />
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => openEditorWithSrc(value)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#f2eef8] px-3.5 py-1.5 text-xs font-semibold text-[#6f5894] transition hover:bg-[#a288c7] hover:text-white"
            >
              <CropIcon className="h-3.5 w-3.5" />
              Crop / Rotate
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
            Drop a photo here, or click to choose
          </p>
          <p className="text-xs text-[#6e6e73]">You can crop, zoom &amp; rotate before saving</p>
        </button>
      )}
    </div>
  )
}
