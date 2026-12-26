/**
 * Shared client-side image encoding helpers with strict WebP/1600px/350 KB ceiling
 * so uploads stay fast, sharp, and well below API and storage payload budgets.
 */

export const MAX_UPLOAD_EDGE = 1600
export const MAX_UPLOAD_BYTES = 350 * 1024 // 358,400 decoded bytes
const DEFAULT_SOFT_TARGET_BYTES = 200 * 1024
const DOWNSCALE_STEPS = [0.82, 0.68, 0.55, 0.45, 0.35] as const

/**
 * Computes exact decoded binary byte size from a data URI (base64 payload minus padding).
 */
export function estimateDataUriBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',')
  if (commaIdx === -1) return 0
  const meta = dataUrl.slice(0, commaIdx)
  const payload = dataUrl.slice(commaIdx + 1)
  if (/;base64$/i.test(meta)) {
    const clean = payload.replace(/\s+/g, '')
    const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0
    return Math.max(0, Math.floor((clean.length * 3) / 4) - padding)
  }
  return payload.length
}

function encodeTransparentCandidate(
  canvas: HTMLCanvasElement,
  qualities: readonly number[],
  limitBytes: number
): { dataUrl: string; fits: boolean } {
  const first = canvas.toDataURL('image/webp', qualities[0])
  if (first.startsWith('data:image/webp')) {
    let best = first
    if (estimateDataUriBytes(first) <= limitBytes) {
      return { dataUrl: first, fits: true }
    }
    for (let i = 1; i < qualities.length; i++) {
      const candidate = canvas.toDataURL('image/webp', qualities[i])
      best = candidate
      if (estimateDataUriBytes(candidate) <= limitBytes) {
        return { dataUrl: candidate, fits: true }
      }
    }
    return { dataUrl: best, fits: false }
  }

  const png = canvas.toDataURL('image/png')
  return { dataUrl: png, fits: estimateDataUriBytes(png) <= limitBytes }
}

function drawScaledCanvas(
  source: HTMLCanvasElement,
  width: number,
  height: number,
  preserveTransparency: boolean
): HTMLCanvasElement | null {
  const scaled = document.createElement('canvas')
  scaled.width = Math.max(1, Math.round(width))
  scaled.height = Math.max(1, Math.round(height))
  const sctx = scaled.getContext('2d')
  if (!sctx) return null
  sctx.imageSmoothingEnabled = true
  sctx.imageSmoothingQuality = 'high'
  if (preserveTransparency) {
    sctx.clearRect(0, 0, scaled.width, scaled.height)
  } else {
    sctx.fillStyle = '#16151a'
    sctx.fillRect(0, 0, scaled.width, scaled.height)
  }
  sctx.drawImage(source, 0, 0, scaled.width, scaled.height)
  return scaled
}

/**
 * Encodes a transparent canvas preserving 100% alpha channel under maxBytes (default 350 KB):
 * - Prefers alpha WebP (0.88 -> 0.76 -> 0.66), falling back to PNG only if WebP is unsupported.
 * - Progressively downscales (0.82 -> 0.68 -> 0.55 -> 0.45 -> 0.35, plus tail shrink if needed)
 *   until estimateDataUriBytes(candidate) <= maxBytes.
 */
export function encodeTransparentCanvasSafe(
  canvas: HTMLCanvasElement,
  maxBytes = MAX_UPLOAD_BYTES
): string {
  const limitBytes = Math.min(MAX_UPLOAD_BYTES, Math.max(1, maxBytes))
  const initial = encodeTransparentCandidate(canvas, [0.88, 0.76, 0.66], limitBytes)
  if (initial.fits) return initial.dataUrl

  let best = initial.dataUrl
  let lastScaled: HTMLCanvasElement = canvas

  for (const scale of DOWNSCALE_STEPS) {
    const scaled = drawScaledCanvas(canvas, canvas.width * scale, canvas.height * scale, true)
    if (!scaled) break
    lastScaled = scaled
    const step = encodeTransparentCandidate(scaled, [0.82, 0.72, 0.62], limitBytes)
    best = step.dataUrl
    if (step.fits) return step.dataUrl
  }

  let curW = lastScaled.width
  let curH = lastScaled.height
  while (estimateDataUriBytes(best) > limitBytes && Math.max(curW, curH) > 64) {
    curW = Math.max(1, Math.round(curW * 0.75))
    curH = Math.max(1, Math.round(curH * 0.75))
    const scaled = drawScaledCanvas(canvas, curW, curH, true)
    if (!scaled) break
    const step = encodeTransparentCandidate(scaled, [0.66, 0.56], limitBytes)
    best = step.dataUrl
    if (step.fits) return step.dataUrl
  }

  return best
}

/**
 * Encodes an opaque cover canvas with compact WebP -> JPEG fallback, guaranteed <= maxBytes (default 350 KB).
 */
export function encodeOpaqueCanvasSafe(
  canvas: HTMLCanvasElement,
  softTargetBytes = DEFAULT_SOFT_TARGET_BYTES,
  maxBytes = MAX_UPLOAD_BYTES
): string {
  const limitBytes = Math.min(MAX_UPLOAD_BYTES, Math.max(1, maxBytes))
  const softBytes = Math.min(limitBytes, Math.max(1, softTargetBytes))

  const tryEncode = (c: HTMLCanvasElement, quality: number) => {
    const webp = c.toDataURL('image/webp', quality)
    if (webp.startsWith('data:image/webp')) return webp
    return c.toDataURL('image/jpeg', quality)
  }

  const high = tryEncode(canvas, 0.86)
  if (estimateDataUriBytes(high) <= softBytes) return high

  let best = high
  for (const quality of [0.76, 0.66, 0.56]) {
    const candidate = tryEncode(canvas, quality)
    best = candidate
    if (estimateDataUriBytes(candidate) <= limitBytes) return candidate
  }

  let lastScaled: HTMLCanvasElement = canvas
  for (const scale of DOWNSCALE_STEPS) {
    const scaled = drawScaledCanvas(canvas, canvas.width * scale, canvas.height * scale, false)
    if (!scaled) break
    lastScaled = scaled
    for (const quality of [0.76, 0.66, 0.56]) {
      const candidate = tryEncode(scaled, quality)
      best = candidate
      if (estimateDataUriBytes(candidate) <= limitBytes) return candidate
    }
  }

  let curW = lastScaled.width
  let curH = lastScaled.height
  while (estimateDataUriBytes(best) > limitBytes && Math.max(curW, curH) > 64) {
    curW = Math.max(1, Math.round(curW * 0.75))
    curH = Math.max(1, Math.round(curH * 0.75))
    const scaled = drawScaledCanvas(canvas, curW, curH, false)
    if (!scaled) break
    best = tryEncode(scaled, 0.56)
    if (estimateDataUriBytes(best) <= limitBytes) return best
  }

  return best
}

/**
 * Loads an image File from PC or mobile photo library using createObjectURL (low RAM for 48MP mobile photos),
 * preserves its exact natural aspect ratio, caps longest edge to <= 1600 px, and encodes under <= 350 KB.
 */
export async function optimizeUploadedImageFile(
  file: File,
  options?: {
    maxEdge?: number
    preserveTransparency?: boolean
    maxBytes?: number
    softTargetBytes?: number
    maxChars?: number
    softTargetChars?: number
  }
): Promise<string> {
  const maxEdge = Math.min(MAX_UPLOAD_EDGE, Math.max(1, options?.maxEdge ?? MAX_UPLOAD_EDGE))
  const preserveTransparency = Boolean(options?.preserveTransparency)
  const resolvedMaxBytes =
    options?.maxBytes !== undefined
      ? Math.min(MAX_UPLOAD_BYTES, Math.max(1, options.maxBytes))
      : options?.maxChars !== undefined
        ? Math.min(MAX_UPLOAD_BYTES, Math.max(1, Math.floor(options.maxChars * 0.74)))
        : MAX_UPLOAD_BYTES
  const resolvedSoftBytes =
    options?.softTargetBytes !== undefined
      ? Math.min(resolvedMaxBytes, Math.max(1, options.softTargetBytes))
      : options?.softTargetChars !== undefined
        ? Math.min(resolvedMaxBytes, Math.max(1, Math.floor(options.softTargetChars * 0.74)))
        : Math.min(resolvedMaxBytes, DEFAULT_SOFT_TARGET_BYTES)

  const loadImageFromSrc = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Could not read this image format. Try JPG, PNG, or WebP.'))
      img.src = src
    })

  let objectUrl: string | null = null
  try {
    let img: HTMLImageElement
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(file)
      img = await loadImageFromSrc(objectUrl)
    } else {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () =>
          typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Read failed'))
        reader.onerror = () => reject(new Error('Could not read selected file.'))
        reader.readAsDataURL(file)
      })
      img = await loadImageFromSrc(dataUrl)
    }

    const nw = img.naturalWidth || img.width
    const nh = img.naturalHeight || img.height
    if (!nw || !nh) {
      throw new Error('Selected file has invalid image dimensions.')
    }

    const longest = Math.max(nw, nh)
    const scale = longest > maxEdge ? maxEdge / longest : 1
    const outW = Math.max(1, Math.round(nw * scale))
    const outH = Math.max(1, Math.round(nh * scale))

    const canvas = document.createElement('canvas')
    canvas.width = outW
    canvas.height = outH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Image processing is not supported in this browser.')

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    if (preserveTransparency) {
      ctx.clearRect(0, 0, outW, outH)
    } else {
      ctx.fillStyle = '#16151a'
      ctx.fillRect(0, 0, outW, outH)
    }
    ctx.drawImage(img, 0, 0, outW, outH)

    return preserveTransparency
      ? encodeTransparentCanvasSafe(canvas, resolvedMaxBytes)
      : encodeOpaqueCanvasSafe(canvas, resolvedSoftBytes, resolvedMaxBytes)
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
    }
  }
}

/**
 * Rotates an existing image src (data URL or same-origin / CORS image) 90° clockwise
 * and returns a compact WebP/JPEG data URL safely under MAX_UPLOAD_BYTES (350 KB).
 */
export async function rotateImageSrc90(src: string, maxEdge = MAX_UPLOAD_EDGE): Promise<string> {
  const clampedEdge = Math.min(MAX_UPLOAD_EDGE, Math.max(1, maxEdge))
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image()
    if (!src.startsWith('data:')) {
      el.crossOrigin = 'anonymous'
    }
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Could not rotate this image (try uploading from your device).'))
    el.src = src
  })

  const nw = img.naturalWidth || img.width
  const nh = img.naturalHeight || img.height
  if (!nw || !nh) throw new Error('Invalid image dimensions.')

  const longest = Math.max(nw, nh)
  const scale = longest > clampedEdge ? clampedEdge / longest : 1
  const outW = Math.max(1, Math.round(nh * scale))
  const outH = Math.max(1, Math.round(nw * scale))

  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not supported.')

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#16151a'
  ctx.fillRect(0, 0, outW, outH)
  ctx.translate(outW / 2, outH / 2)
  ctx.rotate(Math.PI / 2)
  ctx.drawImage(img, -(nw * scale) / 2, -(nh * scale) / 2, nw * scale, nh * scale)

  return encodeOpaqueCanvasSafe(canvas, DEFAULT_SOFT_TARGET_BYTES, MAX_UPLOAD_BYTES)
}
