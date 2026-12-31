/** A paper is a picture plus the words found on it. Everything the app shows or compares comes from those words. */
export const KINDS = ['order', 'invoice', 'packing', 'lading'] as const
export type Kind = (typeof KINDS)[number]
export type Word = { t: string; x: number; y: number; w: number; h: number; row: number; /** the reader was unsure */ weak?: boolean }
export type Paper = { id: string; kind: Kind; no: string; image: string | null; ratio: number; words: Word[] }
export type Shipment = {
  slug: string; mark: string; from: string; to: string; supplier: string; contact: string; email: string
  /** papers[0] is what arrived first. Each later entry holds corrected papers, which replace the same kind. */
  rounds: Paper[][]
}
export const paperName: Record<Kind, string> = { order: 'order', invoice: 'invoice', packing: 'packing list', lading: 'bill of lading' }

/** The papers on the table after `round` corrections: the newest of each kind. */
export function papersAt(shipment: Shipment, round: number): Paper[] {
  const all = shipment.rounds.slice(0, round + 1).flat()
  return KINDS.flatMap((kind) => all.findLast((p) => p.kind === kind) ?? [])
}

export type RawWord = { t: string; s: number; c: number; slope: number; x: number; y: number; w: number; h: number }

/** Puts loose words back into rows, straightening a crooked scan first. */
export function toWords(raw: RawWord[]): Word[] {
  if (!raw.length) return []
  const slopes = raw.filter((w) => w.w > 0.03).map((w) => w.slope).sort((a, b) => a - b)
  const slope = slopes[Math.floor(slopes.length / 2)] ?? 0
  const placed = raw.map((w) => ({ ...w, level: w.y + w.h / 2 + slope * (w.x + w.w / 2) })).sort((a, b) => a.level - b.level)
  const heights = placed.map((w) => w.h).sort((a, b) => a - b)
  const gap = heights[Math.floor(heights.length / 2)] * 0.6
  let row = 0, last = placed[0].level
  const rows = placed.map((w) => {
    if (w.level - last > gap) row++
    last = w.level
    return { ...w, row }
  })
  const short = (n: number) => Math.round(n * 1e4) / 1e4
  return rows.sort((a, b) => a.row - b.row || a.x - b.x)
    .map(({ t, x, y, w, h, row, c }) => ({ t, x: short(x), y: short(y), w: short(w), h: short(h), row, ...(c < 0.5 ? { weak: true } : {}) }))
}

/** What the AI sees: the words, row by row, each with its number. A bar marks a wide gap, so columns stay visible. */
export function asText(words: Word[]) {
  const rows: string[] = []
  words.forEach((word, i) => {
    const before = words[i - 1]
    const fresh = !before || before.row !== word.row
    if (fresh) rows.push('')
    const wide = !fresh && word.x - (before.x + before.w) > 0.02
    rows[rows.length - 1] += `${fresh ? '' : wide ? ' | ' : ' '}[${i}]${word.t.replace(/[<>[\]]/g, ' ')}`
  })
  return rows.join('\n')
}
