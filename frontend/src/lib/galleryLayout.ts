import type { GalleryCardSize } from '@/types'

export type BentoSpan = 2 | 3 | 4 | 6
export type BentoRowTemplate = 'none' | '6' | '4+2' | '2+4' | '3+3' | '2+2+2'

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
  /** Runtime invariant check: true iff every row sums to 6 and every item appears once */
  isValid: boolean
  /** True if smart auto-flow re-paired a card to prevent stretching a Compact or crushing a Wide */
  autoRebalanced: boolean
}

const SPAN_CLASS: Record<BentoSpan, string> = {
  2: 'md:col-span-2',
  3: 'md:col-span-3',
  4: 'md:col-span-4',
  6: 'md:col-span-6',
}

const TEMPLATES: readonly BentoRowTemplate[] = ['none', '6', '4+2', '2+4', '3+3', '2+2+2']

export function normalizeCardSize(raw?: string | null): GalleryCardSize {
  if (raw === 'wide' || raw === 'compact') return raw
  return 'auto'
}

interface RowChoice {
  len: 1 | 2 | 3
  template: Exclude<BentoRowTemplate, 'none'>
  spans: readonly BentoSpan[]
  kinds: readonly ('wide' | 'compact')[]
  cost: number
}

function getRowChoices(prefs: readonly GalleryCardSize[], start: number, total: number): RowChoice[] {
  const rem = total - start
  const choices: RowChoice[] = []
  const p0 = prefs[start]

  // 1-item full-width banner [6]
  const soloCost = p0 === 'wide' ? 1 : p0 === 'auto' ? 8 : 1000
  choices.push({
    len: 1,
    template: '6',
    spans: [6],
    kinds: [p0 === 'compact' ? 'compact' : 'wide'],
    cost: soloCost,
  })

  if (rem >= 2) {
    const p1 = prefs[start + 1]

    // 2:1 Bento [4, 2]
    const cost42 =
      (p0 === 'wide' ? 0 : p0 === 'auto' ? 1 : 60) +
      (p1 === 'compact' ? 0 : p1 === 'auto' ? 1 : 60)
    choices.push({
      len: 2,
      template: '4+2',
      spans: [4, 2],
      kinds: ['wide', 'compact'],
      cost: cost42,
    })

    // 1:2 Bento [2, 4]
    const cost24 =
      (p0 === 'compact' ? 0 : p0 === 'auto' ? 1 : 60) +
      (p1 === 'wide' ? 0 : p1 === 'auto' ? 1 : 60)
    choices.push({
      len: 2,
      template: '2+4',
      spans: [2, 4],
      kinds: ['compact', 'wide'],
      cost: cost24,
    })

    // Symmetrical 50/50 duo [3, 3]
    let cost33 = 12 // auto + auto prefers alternating 4+2 / 2+4
    if (p0 === 'wide' && p1 === 'wide') cost33 = 3
    else if (p0 === 'compact' && p1 === 'compact') cost33 = 4
    else if (
      (p0 === 'wide' && p1 === 'auto') ||
      (p0 === 'auto' && p1 === 'wide') ||
      (p0 === 'compact' && p1 === 'auto') ||
      (p0 === 'auto' && p1 === 'compact')
    ) {
      cost33 = 7
    } else if ((p0 === 'wide' && p1 === 'compact') || (p0 === 'compact' && p1 === 'wide')) {
      cost33 = 14
    }
    choices.push({
      len: 2,
      template: '3+3',
      spans: [3, 3],
      kinds: [p0 === 'compact' ? 'compact' : 'wide', p1 === 'compact' ? 'compact' : 'wide'],
      cost: cost33,
    })
  }

  if (rem >= 3) {
    const p1 = prefs[start + 1]
    const p2 = prefs[start + 2]
    // 3-up Polaroid trio [2, 2, 2]
    const tileCost = (p: GalleryCardSize) => (p === 'compact' ? 0 : p === 'auto' ? 2 : 75)
    choices.push({
      len: 3,
      template: '2+2+2',
      spans: [2, 2, 2],
      kinds: ['compact', 'compact', 'compact'],
      cost: tileCost(p0) + tileCost(p1) + tileCost(p2),
    })
  }

  return choices
}

interface SolvedPlan<T> {
  totalCost: number
  rows: BentoSlot<T>[][]
  slots: BentoSlot<T>[]
}

/**
 * Finds the globally optimal, variety-alternating 6-column row partition for a sequence of items
 * in O(N) time via dynamic programming.
 */
function solveInOrder<T extends { cardSize?: GalleryCardSize }>(items: readonly T[]): SolvedPlan<T> {
  const n = items.length
  const prefs = items.map(item => normalizeCardSize(item.cardSize))
  const tCount = TEMPLATES.length

  // dp[i * tCount + prevT] = minimum cost to lay out items[i..n-1] given previous row template prevT
  const INF = 1e9
  const dp = new Float64Array((n + 1) * tCount).fill(INF)
  const pickChoice: Array<RowChoice | null> = new Array((n + 1) * tCount).fill(null)

  for (let t = 0; t < tCount; t++) {
    dp[n * tCount + t] = 0
  }

  const templateIdx = (tpl: BentoRowTemplate) => TEMPLATES.indexOf(tpl)

  for (let i = n - 1; i >= 0; i--) {
    const choices = getRowChoices(prefs, i, n)
    for (let prevT = 0; prevT < tCount; prevT++) {
      const prevTemplate = TEMPLATES[prevT]
      let bestCost = INF
      let bestChoice: RowChoice | null = null

      for (const ch of choices) {
        const nextT = templateIdx(ch.template)
        const nextCost = dp[(i + ch.len) * tCount + nextT]
        if (nextCost >= INF) continue

        // Variety penalty: discourage repeating the exact same row silhouette back-to-back
        let varietyPenalty = 0
        if (prevTemplate === ch.template) {
          varietyPenalty = ch.template === '3+3' ? 8 : 14
        } else if (prevTemplate === 'none' && ch.template === '2+4') {
          // Slight tie-breaker so all-auto galleries open with the classic 4+2 -> 2+4 rhythm
          varietyPenalty = 0.25
        }

        const total = ch.cost + varietyPenalty + nextCost
        if (total < bestCost) {
          bestCost = total
          bestChoice = ch
        }
      }

      dp[i * tCount + prevT] = bestCost
      pickChoice[i * tCount + prevT] = bestChoice
    }
  }

  const rows: BentoSlot<T>[][] = []
  const slots: BentoSlot<T>[] = []
  let i = 0
  let prevT = 0 // 'none'
  let rowIndex = 0

  while (i < n) {
    const ch = pickChoice[i * tCount + prevT]
    if (!ch) break
    const row: BentoSlot<T>[] = []
    for (let k = 0; k < ch.len; k++) {
      const span = ch.spans[k]
      const slot: BentoSlot<T> = {
        item: items[i + k],
        span,
        spanClass: SPAN_CLASS[span],
        rowIndex,
        resolvedKind: ch.kinds[k],
      }
      row.push(slot)
      slots.push(slot)
    }
    rows.push(row)
    i += ch.len
    prevT = templateIdx(ch.template)
    rowIndex += 1
  }

  return {
    totalCost: dp[0],
    rows,
    slots,
  }
}

function hasCardSizeViolation<T extends { cardSize?: GalleryCardSize }>(plan: SolvedPlan<T>): boolean {
  if (plan.slots.length <= 1) return false
  for (const s of plan.slots) {
    const pref = normalizeCardSize(s.item.cardSize)
    if (pref === 'compact' && s.span >= 4) return true
    if (pref === 'wide' && s.span === 2) return true
  }
  return false
}

/**
 * Optimal Variety-First 6-Column Bento Grid Solver (LCM(1, 2, 3) = 6).
 *
 * Guarantees for ANY item count N >= 1 and ANY mix of 'auto' | 'wide' | 'compact':
 * 1. Every desktop/tablet row sums to EXACTLY 6 columns — zero empty gaps.
 * 2. Respects explicit sizes strictly when N >= 2:
 *    - 'compact' is NEVER stretched to full width (span 6) or wide (span 4).
 *    - 'wide' is NEVER crushed into a 1/3 compact tile (span 2).
 * 3. Automatically chooses rich alternating variety across rows (4+2, 2+4, 2+2+2, 3+3, 6).
 * 4. If a user's exact ordering would force a violation (e.g. [Compact, Wide, Compact]),
 *    performs the smallest smart card relocation so every card honors its picked size cleanly.
 */
export function computeGalleryBentoLayout<T extends { cardSize?: GalleryCardSize }>(
  items: readonly T[]
): BentoLayoutResult<T> {
  const n = items.length
  if (n === 0) return { slots: [], rows: [], isValid: true, autoRebalanced: false }

  let best = solveInOrder(items)
  let autoRebalanced = false

  // If in-order packing violates an explicit Wide or Compact preference, find the closest minimal relocation
  if (n >= 2 && hasCardSizeViolation(best)) {
    let bestScore = best.totalCost

    // Pass 1: Try relocating any single item to a better slot (minimal movement)
    for (let from = 0; from < n; from++) {
      for (let to = 0; to < n; to++) {
        if (from === to) continue
        const candidate = items.slice()
        const [moved] = candidate.splice(from, 1)
        candidate.splice(to, 0, moved)
        const plan = solveInOrder(candidate)
        const moveTieBreak = Math.abs(from - to) * 0.05
        const score = plan.totalCost + moveTieBreak
        if (score < bestScore) {
          bestScore = score
          best = plan
          autoRebalanced = true
        }
      }
    }

    // Pass 2: If still violated on complex multi-group mixes (e.g. interleaved W/C/W/C/C/W),
    // group by explicit role while preserving internal order so every Wide pairs with a Compact cleanly
    if (hasCardSizeViolation(best)) {
      const wides = items.filter(it => normalizeCardSize(it.cardSize) === 'wide')
      const compacts = items.filter(it => normalizeCardSize(it.cardSize) === 'compact')
      const autos = items.filter(it => normalizeCardSize(it.cardSize) === 'auto')

      const groupedCandidates: T[][] = [
        [...wides, ...autos, ...compacts],
        [...compacts, ...autos, ...wides],
      ]

      // Interleaved pairing: alternate W+C pairs, then remaining W/A/C grouped cleanly
      const interleaved: T[] = []
      const wQ = [...wides]
      const cQ = [...compacts]
      const aQ = [...autos]
      let flip = false
      while (wQ.length > 0 && cQ.length > 0) {
        if (flip) {
          interleaved.push(cQ.shift()!, wQ.shift()!)
        } else {
          interleaved.push(wQ.shift()!, cQ.shift()!)
        }
        flip = !flip
      }
      interleaved.push(...wQ, ...aQ, ...cQ)
      groupedCandidates.push(interleaved)

      for (const candidate of groupedCandidates) {
        const plan = solveInOrder(candidate)
        if (plan.totalCost < bestScore) {
          bestScore = plan.totalCost
          best = plan
          autoRebalanced = true
        }
      }
    }
  }

  const isValid =
    best.slots.length === n && best.rows.every(row => row.reduce((sum, s) => sum + s.span, 0) === 6)

  return {
    slots: best.slots,
    rows: best.rows,
    isValid,
    autoRebalanced,
  }
}
