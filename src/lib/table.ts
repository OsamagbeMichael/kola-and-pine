import type { AnswerTo, Task } from './ai.ts'
import { compare, needsFixing, type OnTable, type Result } from './compare.ts'
import { askForMail } from './mail.ts'
import { linesOf, type NameBook } from './matching.ts'
import { papersAt, type Shipment } from './paper.ts'
import { matchQuestion, readQuestion } from './prompt.ts'
import { cleanRead } from './reading.ts'

export type Ask = <T extends Task>(task: T, question: string, about: string) => Promise<AnswerTo<T>>
export type Changes = Record<string, Record<number, string>>

/** The whole job for one shipment: read each paper, match the names, compare. `ask` may use a recorded answer. */
export async function checkShipment(shipment: Shipment, round: number, ask: Ask, changes: Changes = {}, book: NameBook = {}): Promise<{ table: OnTable[]; result: Result }> {
  // The AI reads the paper as it arrived. A visitor's change comes after, so no new reading is needed.
  const table = await Promise.all(papersAt(shipment, round).map(async (paper): Promise<OnTable> => {
    const read = cleanRead(await ask('read', readQuestion(paper), paper.id), paper.words)
    const mine = changes[paper.id] ?? {}
    return { paper: { ...paper, words: paper.words.map((w, i) => (mine[i] === undefined ? w : { ...w, t: mine[i], weak: false })) }, read }
  }))
  const lines = linesOf(table)
  const match = await ask('match', matchQuestion(lines), `${shipment.slug} names`)
  return { table, result: compare(table, match, book) }
}

export const mailFor = (shipment: Shipment, table: OnTable[], result: Result, aside: string[] = []) => {
  const checks = result.checks.filter((c) => needsFixing(c) && !aside.includes(c.id))
  return { checks, question: askForMail(shipment, table.map((t) => t.paper), checks) }
}
