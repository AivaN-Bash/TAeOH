import type { GalleryCardSize } from '@/types'

export type BentoSpan = 2 | 3 | 4 | 6

export interface BentoSlot<T> {
  item: T
  /** Column span out of a 6-column md+ grid (every row is guaranteed to sum to 6) */
  span: BentoSpan
  /** Resolved Tailwind responsive span class (static literals for Tailwind v4 scanner) */
  spanClass: string
  rowIndex: number
  resolvedKind: 'wide' | 'compact'
}

export interface BentoLayoutResult<T> {
  slots: BentoSlot<T>[]
  rows: BentoSlot<T>[][]
  /** Runtime invariant check: true iff every row sums to exactly 6 columns and every item is placed once */
  isValid: boolean
}

const SPAN_CLASS: Record<BentoSpan, string> = {
  2: 'md:col-span-2',
  3: 'md:col-span-3',
  4: 'md:col-span-4',
  6: 'md:col-span-6',
}

export function normalizeCardSize(raw?: string | null): GalleryCardSize {
  if (raw === 'wide' || raw === 'compact') return raw
  return 'auto'
}

/**
 * Self-healing 6-column Bento Grid Layout Engine (LCM(1, 2, 3) = 6).
 *
 * Guarantees for ANY item count N >= 1 and ANY mix of 'auto' | 'wide' | 'compact':
 * 1. Exact item order is preserved (no jumping cards).
 * 2. Every single md+ row sums to EXACTLY 6 columns — zero trailing gaps or broken shelves:
 *    - Wide + Compact       => 4 + 2  (2:1 editorial Bento)
 *    - Compact + Wide       => 2 + 4  (1:2 alternating Bento)
 *    - Wide + Wide          => 3 + 3  (symmetrical 50/50 wide duo)
 *    - 3 × Compact          => 2 + 2 + 2 (crisp 3-up Polaroid trio)
 *    - 2 × Compact          => 3 + 3  (balanced 50/50 pair; 4×Compact splits cleanly into 2×2)
 *    - Wide + 2×Compact     => [6] + [3 + 3] (keeps compact portraits paired instead of stretching one solo)
 *    - Solo final item      => 6 (full-width feature banner)
 * 3. 'auto' cards dynamically alternate and complement adjacent manual choices for natural visual variety.
 */
export function computeGalleryBentoLayout<T extends { cardSize?: GalleryCardSize }>(
  items: readonly T[]
): BentoLayoutResult<T> {
  const n = items.length
  if (n === 0) return { slots: [], rows: [], isValid: true }

  const rawPref = (idx: number): GalleryCardSize => normalizeCardSize(items[idx]?.cardSize)

  const rows: BentoSlot<T>[][] = []
  const slots: BentoSlot<T>[] = []
  let i = 0
  let rowIndex = 0
  let prevRowStartedWith: 'wide' | 'compact' | null = null

  const pushRow = (entries: Array<{ idx: number; span: BentoSpan; kind: 'wide' | 'compact' }>) => {
    const row: BentoSlot<T>[] = entries.map(e => ({
      item: items[e.idx],
      span: e.span,
      spanClass: SPAN_CLASS[e.span],
      rowIndex,
      resolvedKind: e.kind,
    }))
    rows.push(row)
    slots.push(...row)
    prevRowStartedWith = entries[0]?.kind ?? null
    rowIndex += 1
  }

  while (i < n) {
    const rem = n - i
    const p0 = rawPref(i)

    // Choose leading kind for this row (if 'auto', alternate from previous row for visual variety)
    const k0: 'wide' | 'compact' =
      p0 === 'auto' ? (prevRowStartedWith === 'wide' ? 'compact' : 'wide') : p0

    // Case 1: Single remaining item -> full-width feature row (6/6)
    if (rem === 1) {
      pushRow([{ idx: i, span: 6, kind: k0 }])
      i += 1
      continue
    }

    const p1 = rawPref(i + 1)
    // If the second item is 'auto', complement k0 to keep alternating 2:1 / 1:2 Bento variety
    const k1: 'wide' | 'compact' = p1 === 'auto' ? (k0 === 'wide' ? 'compact' : 'wide') : p1

    // Case 2: Leading item is WIDE
    if (k0 === 'wide') {
      // Lookahead: [W, C, C] with 3 remaining -> give Wide the full 6-col hero row so the 2 Compact cards stay paired [3, 3]
      if (rem === 3 && p1 === 'compact' && rawPref(i + 2) === 'compact') {
        pushRow([{ idx: i, span: 6, kind: 'wide' }])
        i += 1
        continue
      }

      if (k1 === 'compact') {
        pushRow([
          { idx: i, span: 4, kind: 'wide' },
          { idx: i + 1, span: 2, kind: 'compact' },
        ])
      } else {
        // Two Wide items side by side -> symmetrical 50/50 wide duo
        pushRow([
          { idx: i, span: 3, kind: 'wide' },
          { idx: i + 1, span: 3, kind: 'wide' },
        ])
      }
      i += 2
      continue
    }

    // Case 3: Leading item is COMPACT
    if (k1 === 'wide') {
      pushRow([
        { idx: i, span: 2, kind: 'compact' },
        { idx: i + 1, span: 4, kind: 'wide' },
      ])
      i += 2
      continue
    }

    // Both i and i+1 are COMPACT
    if (rem >= 3) {
      const p2 = rawPref(i + 2)
      // If 3rd is explicit 'compact' OR ('auto' when partnering two explicit compacts), consider 3-up trio
      const k2: 'wide' | 'compact' = p2 === 'wide' ? 'wide' : 'compact'

      if (k2 === 'compact') {
        // Lookahead: if exactly 4 remaining and all 4 would be compact, split into symmetrical 2×2 ([3,3] + [3,3])
        // instead of [2,2,2] + a stretched lone compact card
        const p3 = rem === 4 ? rawPref(i + 3) : null
        if (rem === 4 && p3 !== 'wide') {
          pushRow([
            { idx: i, span: 3, kind: 'compact' },
            { idx: i + 1, span: 3, kind: 'compact' },
          ])
          i += 2
          continue
        }

        pushRow([
          { idx: i, span: 2, kind: 'compact' },
          { idx: i + 1, span: 2, kind: 'compact' },
          { idx: i + 2, span: 2, kind: 'compact' },
        ])
        i += 3
        continue
      }
    }

    // Two Compact items (either final 2 or followed by a Wide card) -> balanced 50/50 pair
    pushRow([
      { idx: i, span: 3, kind: 'compact' },
      { idx: i + 1, span: 3, kind: 'compact' },
    ])
    i += 2
  }

  const isValid =
    slots.length === n && rows.every(row => row.reduce((sum, s) => sum + s.span, 0) === 6)

  return { slots, rows, isValid }
}
