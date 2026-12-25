import type { GalleryCardSize, GalleryFrameTone } from '@/types'

export type BentoSpan = 2 | 3 | 4

export interface BentoSlot<T> {
  item: T
  /** Column span out of a 6-column md+ grid (2 = Compact 1/3, 3 = Paired Wide 1/2, 4 = Wide 2/3) */
  span: BentoSpan
  /** Resolved Tailwind responsive span class (static literals for Tailwind v4 scanner) */
  spanClass: string
  rowIndex: number
  resolvedKind: 'wide' | 'compact'
}

export interface BentoRow<T> {
  slots: BentoSlot<T>[]
  usedCols: number
  freeCols: number
}

export interface BentoLayoutResult<T> {
  slots: BentoSlot<T>[]
  rows: BentoRow<T>[]
  /** True iff every row uses between 1 and 6 columns and every item obeys its explicit Compact/Wide size */
  isValid: boolean
}

const SPAN_CLASS: Record<BentoSpan, string> = {
  2: 'md:col-span-2',
  3: 'md:col-span-3',
  4: 'md:col-span-4',
}

export function normalizeCardSize(raw?: string | null): GalleryCardSize {
  if (raw === 'wide' || raw === 'compact') return raw
  return 'auto'
}

export function normalizeFrameTone(raw?: string | null): GalleryFrameTone {
  if (raw === 'white' || raw === 'black') return raw
  return 'auto'
}

/**
 * Resolves Hanging Carousel Polaroid cardstock tones ('white' | 'black').
 * Explicit 'white' / 'black' choices are always honored, while 'auto' smartly alternates
 * against its previous neighbor so Pearl-White and Obsidian-Black frames stay visually balanced.
 */
export function resolveCarouselFrameTones<T extends { frameTone?: GalleryFrameTone }>(
  items: readonly T[]
): Array<'white' | 'black'> {
  const out: Array<'white' | 'black'> = []
  let prev: 'white' | 'black' | null = null
  for (const item of items) {
    const pref = normalizeFrameTone(item?.frameTone)
    const resolved: 'white' | 'black' =
      pref === 'auto' ? (prev === 'white' ? 'black' : 'white') : pref
    out.push(resolved)
    prev = resolved
  }
  return out
}

/**
 * Natural 6-Column Polaroid Bento Grid Engine (md:grid-cols-6, mobile single column).
 *
 * Design principles:
 * 1. Exact item order is ALWAYS preserved — cards never jump unpredictably.
 * 2. Strict size honesty (NEVER stretches any card to a distorted full-width 6-col banner):
 *    - 'compact' is ALWAYS a true 1/3 Polaroid tile (span 2) — even as the last card on a row
 *      (leaving calm, natural open gallery wall space beside it).
 *    - 'wide' is a 2/3 feature card (span 4), or pairs cleanly 50/50 (span 3 + span 3) when two
 *      explicit Wide cards sit side-by-side.
 *    - 'auto' smartly alternates Wide (4) and Compact (2) to complement its neighbors and create
 *      rich editorial variety across rows ([4,2] -> [2,4] -> [4,2], or [2,2,2] with Compacts).
 */
export function computeGalleryBentoLayout<T extends { cardSize?: GalleryCardSize }>(
  items: readonly T[]
): BentoLayoutResult<T> {
  const n = items.length
  if (n === 0) return { slots: [], rows: [], isValid: true }

  const pref = (idx: number): GalleryCardSize => normalizeCardSize(items[idx]?.cardSize)

  const rows: BentoRow<T>[] = []
  const slots: BentoSlot<T>[] = []
  let i = 0
  let rowIndex = 0
  let prevRowStartedWith: 'wide' | 'compact' | null = null

  const pushRow = (entries: Array<{ idx: number; span: BentoSpan; kind: 'wide' | 'compact' }>) => {
    const rowSlots: BentoSlot<T>[] = entries.map(e => ({
      item: items[e.idx],
      span: e.span,
      spanClass: SPAN_CLASS[e.span],
      rowIndex,
      resolvedKind: e.kind,
    }))
    const usedCols = entries.reduce((sum, e) => sum + e.span, 0)
    rows.push({ slots: rowSlots, usedCols, freeCols: Math.max(0, 6 - usedCols) })
    slots.push(...rowSlots)
    prevRowStartedWith = entries[0]?.kind ?? null
    rowIndex += 1
  }

  while (i < n) {
    const rem = n - i
    const p0 = pref(i)

    // Decide leading card's role:
    // - Explicit 'compact' -> always Compact (2)
    // - Explicit 'wide'    -> always Wide (4, or 3 if paired with next Wide)
    // - 'auto'             -> alternates from previous row for editorial variety
    const k0: 'wide' | 'compact' =
      p0 === 'auto' ? (prevRowStartedWith === 'wide' ? 'compact' : 'wide') : p0

    // Case 1: Only 1 card left on the final row -> NEVER stretch to 6;
    // explicit Wide stays Wide (4), while Compact & Auto stay a crisp Compact Polaroid (2) with calm open space
    if (rem === 1) {
      const soloKind: 'wide' | 'compact' = p0 === 'wide' ? 'wide' : 'compact'
      pushRow([{ idx: i, span: soloKind === 'wide' ? 4 : 2, kind: soloKind }])
      i += 1
      continue
    }

    const p1 = pref(i + 1)

    // Case 2: Leading card is WIDE
    if (k0 === 'wide') {
      // If 2nd card is Compact or Auto -> classic 2:1 editorial Bento [4, 2]
      if (p1 === 'compact' || p1 === 'auto') {
        pushRow([
          { idx: i, span: 4, kind: 'wide' },
          { idx: i + 1, span: 2, kind: 'compact' },
        ])
        i += 2
        continue
      }

      // Both 1st and 2nd are explicit WIDE -> symmetrical 50/50 wide duo [3, 3]
      pushRow([
        { idx: i, span: 3, kind: 'wide' },
        { idx: i + 1, span: 3, kind: 'wide' },
      ])
      i += 2
      continue
    }

    // Case 3: Leading card is COMPACT (span 2)
    // If 2nd card is Wide, OR 2nd is Auto (unless 3 items remain and 3rd is Compact -> form a 3-up trio,
    // without stranding a 4th explicit Wide card alone on the next row!)
    const wouldLeaveSoloWide = rem === 4 && pref(i + 3) === 'wide'
    const shouldFormAutoTrio =
      p1 === 'auto' && rem >= 3 && pref(i + 2) === 'compact' && !wouldLeaveSoloWide

    if (p1 === 'wide' || (p1 === 'auto' && !shouldFormAutoTrio)) {
      pushRow([
        { idx: i, span: 2, kind: 'compact' },
        { idx: i + 1, span: 4, kind: 'wide' },
      ])
      i += 2
      continue
    }

    // Leading is Compact and 2nd is Compact (or Auto forming a trio with a 3rd Compact)
    if (rem >= 3 && pref(i + 2) !== 'wide') {
      // Crisp 3-up Polaroid trio [2, 2, 2]
      pushRow([
        { idx: i, span: 2, kind: 'compact' },
        { idx: i + 1, span: 2, kind: 'compact' },
        { idx: i + 2, span: 2, kind: 'compact' },
      ])
      i += 3
      continue
    }

    // Two Compact Polaroids on the row [2, 2] + calm 2-col open space (never stretched!)
    pushRow([
      { idx: i, span: 2, kind: 'compact' },
      { idx: i + 1, span: 2, kind: 'compact' },
    ])
    i += 2
  }

  const isValid =
    slots.length === n &&
    rows.every(r => r.usedCols >= 2 && r.usedCols <= 6) &&
    slots.every(s => {
      const p = normalizeCardSize(s.item.cardSize)
      if (p === 'compact') return s.span === 2
      if (p === 'wide') return s.span === 4 || s.span === 3
      return true
    })

  return { slots, rows, isValid }
}
