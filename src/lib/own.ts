import { z } from 'zod'
import type { Match } from './matching.ts'
import { plain, type NamedLine } from './matching.ts'
import type { Paper, Shipment, Word } from './paper.ts'
import type { Read } from './reading.ts'

const row = z.object({ name: z.string().trim().min(1).max(40), qty: z.number().positive().max(99999), kg: z.number().positive().max(9999), price: z.number().positive().max(99999) })
/** The visitor's own order and invoice: up to four lines each. */
export const ownSchema = z.object({ order: z.array(row).min(1).max(4), invoice: z.array(row).min(1).max(4) })
export type Own = z.infer<typeof ownSchema>

/** Typed lines need no reader: code places the words and knows which is which. */
export function ownPapers(own: Own): { shipment: Shipment; reads: Record<string, Read> } {
  const reads: Record<string, Read> = {}
  const make = (kind: 'order' | 'invoice'): Paper => {
    const words: Word[] = []
    const put = (text: string, x: number, line: number) => text.split(/\s+/).map((t) => {
      words.push({ t, x, y: 0.1 + line * 0.085, w: Math.min(0.4, t.length * 0.0125), h: 0.034, row: line })
      x += t.length * 0.0125 + 0.012
      return words.length - 1
    })
    put(kind === 'order' ? 'Your order' : 'Their invoice', 0.06, 0)
    for (const [t, x] of [['Product', 0.06], ['Cartons', 0.5], ['Kg each', 0.65], ['Price US$', 0.8]] as const) put(t, x, 2)
    const lines = own[kind].map((r, i) => ({
      name: put(r.name, 0.06, 3 + i), qty: put(String(r.qty), 0.5, 3 + i), qtyIn: 'packages' as const, pack: put(String(r.kg), 0.65, 3 + i),
      price: put(r.price.toFixed(2), 0.8, 3 + i), pricePer: 'package' as const, amount: [], net: [], gross: [],
    }))
    const id = `own-${kind}`
    reads[id] = { lines, totalPackages: [], totalNet: [], totalGross: [], totalAmount: [], container: [] }
    return { id, kind, no: kind === 'order' ? 'your order' : 'your invoice', image: null, ratio: 0.88, words }
  }
  return { shipment: { slug: 'own', mark: 'Your papers', from: '', to: '', supplier: 'your supplier', contact: 'there', email: '', rounds: [[make('order'), make('invoice')]] }, reads }
}

/** No AI today: equal names are joined by code, and every other pair is a question for the visitor. */
export function matchWithoutAi(lines: NamedLine[]): Match {
  const left = lines.filter((l) => l.kind === 'invoice')
  const take = (test: (l: NamedLine) => boolean) => { const i = left.findIndex(test); return i < 0 ? [] : left.splice(i, 1) }
  const orders = lines.filter((l) => l.kind === 'order').map((o) => ({ o, same: take((l) => plain(l.name) === plain(o.name)) }))
  const foods = orders.map(({ o, same }) => {
    const other = same.length ? same : take(() => true)
    return { lines: [{ id: o.id, sure: true, why: '' }, ...other.map((l) => ({ id: l.id, sure: same.length > 0, why: 'The AI is not available, so this one is yours to decide' }))] }
  })
  return { foods: [...foods, ...left.map((l) => ({ lines: [{ id: l.id, sure: true, why: '' }] }))] }
}
