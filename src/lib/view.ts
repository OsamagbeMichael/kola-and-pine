import 'server-only'
import data from '@/data/shipments.json'
import { askOnce, longDay, type Step } from './ask'
import { needsFixing, type Check, type Result } from './compare'
import type { Desk } from './desk'
import { matchWithoutAi, ownPapers } from './own'
import type { Paper, Shipment } from './paper'
import type { Read } from './reading'
import { checkShipment, type Ask } from './table'
import { linesOf } from './matching'

export const shipments = data as Shipment[]

export async function openShipment(slug: string, desk: Desk) {
  const own = slug === 'own' && desk.own ? ownPapers(desk.own) : null
  const shipment = own?.shipment ?? shipments.find((s) => s.slug === slug)
  if (!shipment) return null
  const round = Math.min(desk.rounds[slug] ?? 0, shipment.rounds.length - 1)
  const steps: Step[] = []
  let withoutAi = false
  const ask: Ask = async (task, question, about) => {
    if (own && task === 'read') return own.reads[about] as never
    try {
      const step = await askOnce(task, question, about)
      steps.push(step)
      return step.answer
    } catch (error) {
      if (!own || task !== 'match') throw error
      console.error('names not matched', error instanceof Error ? error.message : error)
      withoutAi = true
      return matchWithoutAi(linesOf(own.shipment.rounds[0].map((paper) => ({ paper, read: own.reads[paper.id] })))) as never
    }
  }
  const { table, result } = await checkShipment(shipment, round, ask, desk.changes, desk.book)
  return { shipment, round, table, result, steps, withoutAi, aside: desk.aside[slug] ?? [] }
}

export type SheetView = Paper & { numbers: number[][]; changed: number[]; fresh: boolean }
export type StepView = { what: string; who: string; when: string; said: string }
export type View = {
  slug: string; contact: string; supplier: string; round: number; more: boolean; sheets: SheetView[]
  checks: Check[]; questions: Result['questions']; aside: string[]; mailed: string | null; steps: StepView[]; withoutAi: boolean
}
export const numbersOf = (read: Read) => [...read.lines.flatMap((l) => [l.qty, l.pack, l.price, l.amount, l.net, l.gross]), read.totalPackages, read.totalNet, read.totalGross, read.totalAmount].filter((n) => n.length)

const who = (s: Step) => `took ${(s.ms / 1000).toFixed(1)} seconds`
const when = (s: Step) => ({ recorded: `Recorded on ${longDay(s.on)}`, saved: `Asked on ${longDay(s.on)}`, live: 'Asked just now' })[s.source]

export async function viewOf(slug: string, desk: Desk): Promise<View | null> {
  const open = await openShipment(slug, desk)
  if (!open) return null
  const { shipment, round, table, result, steps, aside, withoutAi } = open
  return {
    slug, contact: shipment.contact, supplier: shipment.supplier, round, more: round < shipment.rounds.length - 1,
    sheets: table.map(({ paper, read }) => ({ ...paper, numbers: numbersOf(read), changed: Object.keys(desk.changes[paper.id] ?? {}).map(Number), fresh: round > 0 && shipment.rounds[round].some((p) => p.id === paper.id) })),
    checks: result.checks, questions: result.questions, aside, withoutAi,
    mailed: desk.emails[slug]?.find((e) => e.round === round)?.body ?? null,
    steps: steps.map((s) => {
      const t = table.find((x) => x.paper.id === s.about)
      const foods = s.task === 'match' ? (s.answer as { foods: { lines: { sure: boolean }[] }[] }).foods : []
      const doubts = foods.flatMap((f) => f.lines).filter((l) => !l.sure).length
      return {
        what: t ? `Read the ${{ order: 'order', invoice: 'invoice', packing: 'packing list', lading: 'bill of lading' }[t.paper.kind]}` : 'Matched the names', who: who(s), when: when(s),
        said: t ? `Pointed at ${t.read.lines.length ? `${t.read.lines.length} products and ` : ''}${numbersOf(t.read).length} numbers` : `Found ${foods.length} foods, ${doubts ? `and wasn't sure about ${doubts} name${doubts > 1 ? 's' : ''}` : 'with no doubts'}`,
      }
    }).sort((a, b) => Number(a.what.startsWith('Matched')) - Number(b.what.startsWith('Matched'))),
  }
}

/** One line for each crate mark. */
export async function marks(desk: Desk) {
  return Promise.all(shipments.map(async (s) => {
    const open = (await openShipment(s.slug, desk))!
    const left = open.result.checks.filter((c) => needsFixing(c) && !open.aside.includes(c.id)).length
    const look = open.result.questions.length + open.result.checks.filter((c) => c.status === 'unclear').length
    return { slug: s.slug, mark: s.mark, from: s.from, says: left ? `${left} differ${left > 1 ? '' : 's'}` : look ? `${look} to look at` : 'All match' }
  }))
}
