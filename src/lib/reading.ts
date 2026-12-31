import { z } from 'zod'
import { readNumber } from './numbers.ts'
import type { Paper, Word } from './paper.ts'

const ids = z.array(z.number().int())
/** What the AI gives back for one paper: the numbers of the words it means. Never a figure. */
export const readSchema = z.object({
  lines: z.array(z.object({
    name: ids, qty: ids, qtyIn: z.enum(['packages', 'kg']), pack: ids, price: ids, pricePer: z.enum(['package', 'kg']), amount: ids, net: ids, gross: ids,
  })),
  totalPackages: ids, totalNet: ids, totalGross: ids, totalAmount: ids, container: ids,
})
export type Read = z.infer<typeof readSchema>
export type ReadLine = Read['lines'][number]

const NUMBERS = ['qty', 'pack', 'price', 'amount', 'net', 'gross'] as const
const TOTALS = ['totalPackages', 'totalNet', 'totalGross', 'totalAmount'] as const

/** The AI's pointing, checked. A number must be one to three neighbours in one row, on words that exist, and used once. */
export function cleanRead(read: Read, words: Word[]): Read {
  const used = new Set<number>()
  const real = (list: number[]) => [...new Set(list)].filter((i) => i >= 0 && i < words.length).sort((a, b) => a - b)
  const number = (list: number[]) => {
    const found = real(list)
    const ok = found.length > 0 && found.length <= 3 && found.every((id, n) => n === 0 || id === found[n - 1] + 1)
      && found.every((id) => words[id].row === words[found[0]].row) && !found.some((id) => used.has(id))
    if (!ok) return []
    found.forEach((id) => used.add(id))
    return found
  }
  const lines = read.lines.map((line) => {
    const clean = { ...line, name: real(line.name) }
    for (const key of NUMBERS) clean[key] = number(line[key])
    return clean
  }).filter((line) => line.name.length)
  const totals = Object.fromEntries(TOTALS.map((key) => [key, number(read[key])])) as Pick<Read, (typeof TOTALS)[number]>
  return { lines, ...totals, container: real(read.container) }
}

export const textOf = (words: Word[], list: number[]) => list.map((i) => words[i].t).join(' ')

export type Value = { state: 'ok'; n: number; ids: number[] } | { state: 'none' } | { state: 'bad'; ids: number[]; text: string }
/** Code reads the words the AI pointed at. */
export function valueOf(paper: Paper, list: number[]): Value {
  if (!list.length) return { state: 'none' }
  const text = textOf(paper.words, list)
  // the text reader's own doubt counts: it once read a faint 58 as 9, and said it wasn't sure
  const n = list.some((i) => paper.words[i].weak) ? null : readNumber(text)
  return n === null ? { state: 'bad', ids: list, text } : { state: 'ok', n, ids: list }
}
