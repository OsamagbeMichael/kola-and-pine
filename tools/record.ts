/** Asks the AI everything the scripted walkthrough needs, once, and saves the answers. Only asks what is missing. Run: npm run record
 *  Add -- --held to also read the held-back shipments used for scoring (saved in tools/held-answers.json). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { askAi, model, runner, type AnswerTo, type Task } from '../src/lib/ai.ts'
import { fingerprint, type Recorded } from '../src/lib/recorded.ts'
import { checkShipment, mailFor, type Ask } from '../src/lib/table.ts'
import type { Shipment } from '../src/lib/paper.ts'
import type { NameBook } from '../src/lib/matching.ts'
import { pairKey } from '../src/lib/matching.ts'

const held = process.argv.includes('--held')
const path = (f: string) => new URL(f, import.meta.url)
const file = path(held ? './held-answers.json' : '../src/data/recorded.json')
const load = (f: URL) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {})
const known: Recorded = load(file)
const used: Recorded = {}
const shipments: Shipment[] = load(path(held ? './held-back.json' : '../src/data/shipments.json'))

let busy = 0
const waiting: (() => void)[] = []
const ask: Ask = async <T extends Task>(task: T, question: string, about: string) => {
  const key = fingerprint(task, question)
  if (!known[key]) {
    while (busy >= 8) await new Promise<void>((go) => waiting.push(go))
    busy++
    const start = Date.now()
    try {
      const answer = await askAi(task, question).catch(() => askAi(task, question))
      known[key] = { task, about, by: `${runner()} ${model()}`, ms: Date.now() - start, on: new Date().toISOString().slice(0, 10), answer }
      console.log(`${((Date.now() - start) / 1000).toFixed(1)} s  ${task}  ${about}`)
    } finally { busy--; waiting.shift()?.() }
  }
  used[key] = known[key]
  return known[key].answer as AnswerTo<T>
}

const save = () => writeFileSync(file, `${JSON.stringify(used, null, 1)}\n`)
try {
  await Promise.all(shipments.flatMap((s) => s.rounds.map(async (_, round) => {
    const first = await checkShipment(s, round, ask)
    if (held) return
    // the walkthrough: Tunde answers each name question the way the corrected papers later confirm, or the other way
    const answers: NameBook[] = first.result.questions.reduce<NameBook[]>((books, q) => books.flatMap((b) => [{ ...b, [pairKey(q.a, q.b)]: true }, { ...b, [pairKey(q.a, q.b)]: false }]), [{}])
    for (const book of answers) {
      const { table, result } = await checkShipment(s, round, ask, {}, book)
      const { checks, question } = mailFor(s, table, result)
      if (checks.length) await ask('mail', question, `${s.slug} email ${round + 1}`)
    }
  })))
} finally { save() }
console.log(`${Object.keys(used).length} answers saved`)
