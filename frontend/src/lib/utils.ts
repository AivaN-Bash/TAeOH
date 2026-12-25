import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Defense-in-depth URL sanitizer for DB / localStorage-sourced hrefs.
 * Allows only https://, http://, mailto:, or safe single-slash /paths (blocks javascript:, data:, vbscript:, //evil).
 */
export function safeExternalHref(raw: string | undefined | null, fallback = ''): string {
  if (typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed) return fallback
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.includes('\\')) {
    return trimmed
  }
  try {
    const parsed = new URL(trimmed)
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.href
    }
  } catch {
    // Reject malformed URLs
  }
  return fallback
}
