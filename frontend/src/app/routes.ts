import type { PageRoute } from '@/shared'

export const PAGE_ORDER: Record<PageRoute, number> = {
  home: 0,
  songs: 1,
  merch: 2,
  gallery: 3,
  'not-found': 4,
}

export const PAGE_TITLES: Record<PageRoute, string> = {
  home: 'TAeOH テオ — VTuber · Music, Live Schedule & Merch',
  songs: 'Songs & Covers — TAeOH テオ',
  merch: 'Merchandise — TAeOH テオ',
  gallery: 'Fan Art Gallery — TAeOH テオ',
  'not-found': 'Page Not Found — TAeOH テオ',
}

export interface ViewTransitionLike {
  finished: Promise<void>
  skipTransition?: () => void
}

export type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike
}

export function routeFromPath(pathname: string): PageRoute {
  const lower = pathname.toLowerCase()
  if (lower === '/' || lower === '' || lower === '/index.html') return 'home'
  if (lower === '/songs' || lower.startsWith('/songs/')) return 'songs'
  if (lower === '/merch' || lower.startsWith('/merch/')) return 'merch'
  if (lower === '/gallery' || lower.startsWith('/gallery/')) return 'gallery'
  return 'not-found'
}

export function sortByDisplayOrder<T extends { id: number; displayOrder?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const orderA = a.displayOrder && a.displayOrder > 0 ? a.displayOrder : a.id
    const orderB = b.displayOrder && b.displayOrder > 0 ? b.displayOrder : b.id
    return orderA - orderB || a.id - b.id
  })
}

export function swapFeaturedOrder<T extends { id: number; featured?: boolean; displayOrder?: number }>(
  items: T[],
  targetId: number,
  nextPos: number,
  defaultFeatured: boolean
): T[] {
  const sorted = sortByDisplayOrder(items)
  const featured = sorted.filter(item => item.featured ?? defaultFeatured)
  const hidden = sorted.filter(item => !(item.featured ?? defaultFeatured))
  const oldIdx = featured.findIndex(item => item.id === targetId)
  if (oldIdx < 0 || featured.length <= 1) return sorted

  const newIdx = Math.max(0, Math.min(featured.length - 1, nextPos - 1))
  const reordered = [...featured]
  if (newIdx !== oldIdx) {
    const temp = reordered[oldIdx]
    reordered[oldIdx] = reordered[newIdx]
    reordered[newIdx] = temp
  }

  return [
    ...reordered.map((item, idx) => ({ ...item, displayOrder: idx + 1 })),
    ...hidden.map(item => ({ ...item, displayOrder: 9999 })),
  ]
}
