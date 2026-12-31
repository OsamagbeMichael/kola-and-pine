import { z } from 'zod'
import type { Kind, Paper } from './paper.ts'
import { textOf, type Read, type ReadLine } from './reading.ts'

/** Which lines are the same food. A line is called by its paper and place: order-1, invoice-3. */
export const matchSchema = z.object({
  foods: z.array(z.object({ lines: z.array(z.object({ id: z.string(), sure: z.boolean(), why: z.string() })) })),
})
export type Match = z.infer<typeof matchSchema>

export type NamedLine = { id: string; kind: Kind; name: string; line: ReadLine; paper: Paper }
export const linesOf = (papers: { paper: Paper; read: Read }[]): NamedLine[] => papers.flatMap(({ paper, read }) =>
  read.lines.map((line, i) => ({ id: `${paper.kind}-${i + 1}`, kind: paper.kind, name: textOf(paper.words, line.name), line, paper })))

export const plain = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
export const slug = (name: string) => plain(name).replace(/ /g, '-')
/** Tunde's answers. The key is both names in ABC order, so it doesn't matter which paper came first. */
export type NameBook = Record<string, boolean>
export const pair = (a: string, b: string) => [plain(a), plain(b)].sort() as [string, string]
export const pairKey = (a: string, b: string) => pair(a, b).join(' = ')

export type Question = { a: string; b: string; why: string; kindA: Kind; kindB: Kind; idsA: number[]; idsB: number[] }
export type Food = { key: string; name: string; lines: NamedLine[]; waiting: NamedLine[]; questions: Question[] }

/**
 * Turns the AI's answer into foods. The AI only suggests:
 * a line it wasn't sure about waits for Tunde, a line it forgot stands alone, and nothing can be used twice.
 */
export function groupFoods(all: NamedLine[], match: Match, book: NameBook): Food[] {
  const left = new Map(all.map((l) => [l.id, l]))
  const foods: Food[] = []
  const add = (lines: NamedLine[]): Food => {
    const food = { key: slug(lines[0].name), name: lines[0].name, lines, waiting: [], questions: [] }
    while (foods.some((f) => f.key === food.key)) food.key += '-b'
    foods.push(food)
    return food
  }
  for (const suggested of match.foods) {
    const found = suggested.lines.flatMap((s) => {
      const line = left.get(s.id)
      left.delete(s.id)
      return line ? [{ ...s, line }] : []
    }).sort((a, b) => all.indexOf(a.line) - all.indexOf(b.line))
    if (!found.length) continue
    const [first, ...rest] = found
    const food = add([first.line])
    // a doubt about the first line is really a doubt about joining the others to it
    const doubtful = !first.sure && rest.every((r) => r.sure) && rest.length === 1
    for (const other of rest) {
      const same = plain(first.line.name) === plain(other.line.name) ? true : book[pairKey(first.line.name, other.line.name)]
      if (same ?? (other.sure && !doubtful)) food.lines.push(other.line)
      else if (same === false) {
        const twin = foods.find((f) => f !== food && plain(f.name) === plain(other.line.name))
        if (twin) twin.lines.push(other.line); else add([other.line])
      } else {
        food.waiting.push(other.line)
        const known = food.questions.some((q) => plain(q.b) === plain(other.line.name))
        if (!known) food.questions.push({ a: first.line.name, b: other.line.name, why: other.why || first.why, kindA: first.line.kind, kindB: other.line.kind, idsA: first.line.line.name, idsB: other.line.line.name })
      }
    }
  }
  for (const line of left.values()) add([line])
  return foods
}
