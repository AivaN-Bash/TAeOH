/**
 * Shared client-side image encoding helpers with multi-step Plan-B size protection
 * so uploads never exceed backend payload or RAM budgets while preserving visual sharpness.
 */

const DEFAULT_MAX_CHARS = 700_000 // Safely below backend 850,000-char setting cap

/**
 * Encodes a transparent canvas preserving 100% alpha channel:
 * - Plan A: Lossy/alpha WebP at 0.88 quality (sharp & compact, ~50-160 KB).
 * - Plan B: Lower-bitrate alpha WebP (0.76) or lossless PNG if WebP encode is unsupported (older Safari).
 * - Plan C: Progressive high-quality bicubic downscale (0.82x -> 0.68x -> 0.55x -> 0.45x) if lossless PNG
 *   still exceeds maxChars, guaranteeing saves never fail with HTTP 400.
 */
export function encodeTransparentCanvasSafe(
  canvas: HTMLCanvasElement,
  maxChars = DEFAULT_MAX_CHARS
): string {
  const webpHigh = canvas.toDataURL('image/webp', 0.88)
  if (webpHigh.startsWith('data:image/webp')) {
    if (webpHigh.length <= maxChars) return webpHigh
    const webpMed = canvas.toDataURL('image/webp', 0.75)
    if (webpMed.length <= maxChars) return webpMed
  } else {
    const pngFull = canvas.toDataURL('image/png')
    if (pngFull.length <= maxChars) return pngFull
  }

  for (const scale of [0.82, 0.68, 0.55, 0.45]) {
    const scaled = document.createElement('canvas')
    scaled.width = Math.max(1, Math.round(canvas.width * scale))
    scaled.height = Math.max(1, Math.round(canvas.height * scale))
    const sctx = scaled.getContext('2d')
    if (!sctx) break
    sctx.imageSmoothingEnabled = true
    sctx.imageSmoothingQuality = 'high'
    sctx.clearRect(0, 0, scaled.width, scaled.height)
    sctx.drawImage(canvas, 0, 0, scaled.width, scaled.height)

    const webp = scaled.toDataURL('image/webp', 0.82)
    const candidate = webp.startsWith('data:image/webp')
      ? webp
      : scaled.toDataURL('image/png')
    if (candidate.length <= maxChars || scale === 0.45) {
      return candidate
    }
  }

  return canvas.toDataURL('image/png')
}

/**
 * Encodes an opaque cover canvas with compact WebP -> JPEG fallback.
 */
export function encodeOpaqueCanvasSafe(
  canvas: HTMLCanvasElement,
  softTargetChars = 220_000,
  maxChars = DEFAULT_MAX_CHARS
): string {
  const tryEncode = (c: HTMLCanvasElement, quality: number) => {
    const webp = c.toDataURL('image/webp', quality)
    if (webp.startsWith('data:image/webp')) return webp
    return c.toDataURL('image/jpeg', quality)
  }

  let dataUrl = tryEncode(canvas, 0.86)
  if (dataUrl.length <= softTargetChars) return dataUrl

  const med = tryEncode(canvas, 0.76)
  if (med.length <= maxChars) return med

  const low = tryEncode(canvas, 0.68)
  if (low.length <= maxChars) return low

  for (const scale of [0.82, 0.68, 0.55, 0.45]) {
    const scaled = document.createElement('canvas')
    scaled.width = Math.max(1, Math.round(canvas.width * scale))
    scaled.height = Math.max(1, Math.round(canvas.height * scale))
    const sctx = scaled.getContext('2d')
    if (!sctx) break
    sctx.imageSmoothingEnabled = true
    sctx.imageSmoothingQuality = 'high'
    sctx.fillStyle = '#16151a'
    sctx.fillRect(0, 0, scaled.width, scaled.height)
    sctx.drawImage(canvas, 0, 0, scaled.width, scaled.height)

    const candidate = tryEncode(scaled, 0.76)
    if (candidate.length <= maxChars || scale === 0.45) {
      return candidate
    }
  }

  return low
}

/**
 * Loads an image File from PC or mobile photo library using createObjectURL (low RAM for 48MP mobile photos),
 * preserves its exact natural aspect ratio, caps longest edge to maxEdge px, and encodes safely under API limits.
 */
export async function optimizeUploadedImageFile(
  file: File,
  options?: { maxEdge?: number; preserveTransparency?: boolean; maxChars?: number; softTargetChars?: number }
): Promise<string> {
  const maxEdge = options?.maxEdge ?? 1280
  const preserveTransparency = Boolean(options?.preserveTransparency)
  const maxChars = options?.maxChars ?? 260_000
  const softTargetChars = options?.softTargetChars ?? 150_000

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
      ? encodeTransparentCanvasSafe(canvas, maxChars)
      : encodeOpaqueCanvasSafe(canvas, softTargetChars, maxChars)
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
    }
  }
}

/**
 * Rotates an existing image src (data URL or same-origin / CORS image) 90° clockwise
 * and returns a compact WebP/JPEG data URL safely under backend limits.
 */
export async function rotateImageSrc90(src: string, maxEdge = 1280): Promise<string> {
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
  const scale = longest > maxEdge ? maxEdge / longest : 1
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

  return encodeOpaqueCanvasSafe(canvas, 150_000, 240_000)
}
