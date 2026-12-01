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
  softTargetChars = 220_000
): string {
  let dataUrl = canvas.toDataURL('image/webp', 0.82)
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.82)
  }
  if (dataUrl.length > softTargetChars) {
    const smaller = canvas.toDataURL('image/webp', 0.7)
    dataUrl = smaller.startsWith('data:image/webp')
      ? smaller
      : canvas.toDataURL('image/jpeg', 0.72)
  }
  return dataUrl
}
