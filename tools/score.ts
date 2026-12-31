/** Scores the recorded readings against what each paper was written to say. No AI is called. Run: npm run score   (after npm run record and npm run record -- --held) */
import { readFileSync, writeFileSync } from 'node:fs'
import { fingerprint, type Recorded } from '../src/lib/recorded.ts'
import { checkShipment, type Ask, type Changes } from '../src/lib/table.ts'
import { needsFixing } from '../src/lib/compare.ts'
import { groupFoods, linesOf, pairKey, plain, slug, type NameBook } from '../src/lib/matching.ts'
import { matchQuestion } from '../src/lib/prompt.ts'
import { valueOf } from '../src/lib/reading.ts'
import type { Shipment } from '../src/lib/paper.ts'
import { shipments as specs, type Paper as Spec } from './shipments.ts'

const load = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'))
const answers: Recorded = { ...load('../src/data/recorded.json'), ...load('./held-answers.json') }
const ask: Ask = async (task, question, about) => {
  const found = answers[fingerprint(task, question)]
  if (!found) throw new Error(`Not recorded: ${about}. Run npm run record (and npm run record -- --held).`)
  return found.answer as never
}
const verbose = process.argv.includes('--all')

async function run(name: string, group: Shipment[]) {
  const t = { papers: new Set<string>(), fields: 0, fieldsRight: 0, planted: 0, found: 0, falseAlarms: 0, joins: 0, joined: 0, askedOk: 0, wrong: 0, tricky: 0, trickyAsked: 0, extra: 0, clean: 0, cleanOk: 0 }
  for (const s of group) for (const [round] of s.rounds.entries()) {
    const spec = specs.find((x) => x.slug === s.slug)!
    const written = [...spec.papers, ...(spec.later ?? []).flat()]
    const tricky = (a: string, b: string) => (spec.mustAsk ?? []).some(([x, y]) => pairKey(x, y) === pairKey(a, b))
    const { table } = await checkShipment(s, round, ask)
    // 1. every number the AI pointed at, against what was printed
    for (const { paper, read } of table) {
      if (t.papers.has(paper.id)) continue
      t.papers.add(paper.id)
      const p: Spec = written.find((x) => x.id === paper.id)!
      const field = (label: string, ids: number[], want: number | undefined) => {
        const got = valueOf(paper, ids), n = got.state === 'ok' ? got.n : got.state === 'none' ? undefined : 'unreadable'
        t.fields++
        if (n === want) t.fieldsRight++
        else console.log(`  reading  ${paper.id} ${label}: printed ${want ?? 'nothing'}, got ${n ?? 'nothing'}`)
      }
      if (read.lines.length !== p.rows.length) console.log(`  reading  ${paper.id}: ${p.rows.length} rows printed, ${read.lines.length} read`)
      p.rows.forEach((r, i) => {
        const l = read.lines[i]
        if (!l) { t.fields += 6; return }
        for (const [k, w] of [['qty', r.qty], ['pack', r.pack], ['price', r.price], ['amount', r.amount], ['net', r.net], ['gross', r.gross]] as const) field(`${r.name} ${k}`, l[k], w)
      })
      for (const k of ['totalPackages', 'totalNet', 'totalGross', 'totalAmount'] as const) field(k, read[k], p[k])
    }
    // 2. names: every line against the first line of the same food
    const lines = linesOf(table)
    const match = await ask('match', matchQuestion(lines), 'names')
    const foods = groupFoods(lines, match, {})
    const foodOf = new Map(lines.map((l) => { const p = written.find((x) => x.id === l.paper.id)!; return [l.id, p.rows[Number(l.id.split('-')[1]) - 1]?.food ?? '?'] }))
    for (const l of lines) {
      const anchor = lines.find((x) => foodOf.get(x.id) === foodOf.get(l.id))!
      const home = foods.find((f) => f.lines.includes(l) || f.waiting.includes(l))!
      if (anchor === l) continue
      const asked = home.waiting.includes(l), together = home.lines.includes(anchor)
      if (tricky(anchor.name, l.name)) { t.tricky++; if (asked || !together) t.trickyAsked++; else console.log(`  NAMES    ${s.slug}: joined "${anchor.name}" and "${l.name}" without asking`) }
      else if (plain(anchor.name) !== plain(l.name)) {
        t.joins++
        if (together && !asked) t.joined++
        else if (together) { t.askedOk++; console.log(`  asked    ${s.slug}: "${anchor.name}" = "${l.name}"? (${home.questions.find((q) => plain(q.b) === plain(l.name))?.why})`) }
        else { t.extra++; console.log(`  apart    ${s.slug}: "${anchor.name}" and "${l.name}"`) }
      }
    }
    for (const f of foods) for (const l of f.lines) if (foodOf.get(l.id) !== foodOf.get(f.lines[0].id)) { t.wrong++; console.log(`  NAMES    ${s.slug}: joined "${f.name}" with "${l.name}", a different food`) }
    // 3. planted differences, once the ordinary name questions are answered
    const book: NameBook = {}
    for (const f of foods) for (const q of f.questions) if (!tricky(q.a, q.b)) book[pairKey(q.a, q.b)] = lines.some((a) => a.name === q.a && lines.some((b) => b.name === q.b && foodOf.get(a.id) === foodOf.get(b.id)))
    const { result } = await checkShipment(s, round, ask, {}, book)
    const nameOf = (food: string) => slug(lines.find((l) => foodOf.get(l.id) === food)?.name ?? food)
    const want = spec.expect[round].map((id) => { const [k, food] = id.split(':'); return food && k !== 'total' ? `${k}:${nameOf(food)}` : id })
    // a tricky pair kept apart shows up as "not on this paper", which is right
    const trickyFoods = (spec.mustAsk ?? []).flat().map(slug)
    const got = result.checks.filter(needsFixing).map((c) => c.id).filter((id) => !(id.startsWith('missing:') && trickyFoods.includes(id.slice(8))))
    const missed = want.filter((id) => !got.includes(id)), extra = got.filter((id) => !want.includes(id))
    t.planted += want.length; t.found += want.length - missed.length; t.falseAlarms += extra.length
    if (!want.length) { t.clean++; if (!extra.length) t.cleanOk++ }
    if (missed.length || extra.length) console.log(`  CHECKS   ${s.slug} round ${round + 1}: missed [${missed}] false alarms [${extra}]`)
    if (verbose) { console.log(`\n${s.slug} round ${round + 1}`); for (const c of result.checks.filter((c) => c.status !== 'match')) console.log(`  ${c.status.padEnd(8)} ${c.title}: ${c.says}${c.money ? ` US$${c.money}` : ''}`); console.log(`  match: ${result.checks.filter((c) => c.status === 'match').length}`); for (const q of result.questions) console.log(`  ? ${q.a} = ${q.b}: ${q.why}`) }
  }
  console.log(`\n${name}: ${t.papers.size} papers. Fields read right ${t.fieldsRight}/${t.fields}. Planted differences found ${t.found}/${t.planted}, false alarms ${t.falseAlarms}, clean shipments passed ${t.cleanOk}/${t.clean}.`)
  console.log(`Names that differ but are the same food: joined ${t.joined}/${t.joins}, asked ${t.askedOk}, kept apart ${t.extra}. Lookalikes asked or kept apart ${t.trickyAsked}/${t.tricky}. Wrongly joined ${t.wrong + t.tricky - t.trickyAsked}.\n`)
  const { papers, ...rest } = t
  return { ...rest, papers: papers.size }
}

/** Change each number on each paper, one at a time, and see whether the code notices. */
async function oneAtATime(group: Shipment[]) {
  let tried = 0, caught = 0
  const slipped: Record<string, number> = {}
  for (const s of group) {
    const book: NameBook = {}
    const start = await checkShipment(s, 0, ask)
    for (const q of start.result.questions) book[pairKey(q.a, q.b)] = true
    const before = await checkShipment(s, 0, ask, {}, book)
    const state = (r: typeof before) => JSON.stringify(r.result.checks.filter((c) => c.status !== 'match').map((c) => [c.id, c.says, c.cells.map((x) => x.shown)]).sort())
    const base = state(before)
    for (const { paper, read } of before.table) {
      const spots = [...read.lines.flatMap((l) => (['qty', 'pack', 'price', 'amount', 'net', 'gross'] as const).map((k) => [k, l[k]] as const)), ...(['totalPackages', 'totalNet', 'totalGross', 'totalAmount'] as const).map((k) => [k, read[k]] as const)]
      for (const [k, ids] of spots) {
        if (!ids.length) continue
        // the first digit moves by one: 480 becomes 580
        const word = paper.words[ids[0]].t, i = word.search(/\d/)
        const changed = word.slice(0, i) + ((Number(word[i]) % 9) + 1) + word.slice(i + 1)
        const changes: Changes = { [paper.id]: { [ids[0]]: changed } }
        tried++
        if (state(await checkShipment(s, 0, ask, changes, book)) !== base) caught++
        else { if (verbose) console.log(`  slipped  ${paper.id} ${k}: ${paper.words[ids[0]].t} to ${changed}`); slipped[`${s.slug} ${paper.kind} ${k}`] = (slipped[`${s.slug} ${paper.kind} ${k}`] ?? 0) + 1 }
      }
    }
  }
  console.log(`One number changed at a time: ${caught}/${tried} noticed. Slipped: ${JSON.stringify(slipped)}`)
  return { tried, caught, slipped }
}

const demo = load('../src/data/shipments.json') as Shipment[], held = load('./held-back.json') as Shipment[]
const a = await run('Demo shipments (used while writing the prompts)', demo)
if (process.argv.includes('--demo')) process.exit()
const h = await run('First blind set (two weak spots in the code were fixed after seeing it)', held.filter((s) => s.slug.startsWith('h')))
const j = await run('Second blind set (nothing was changed after seeing it)', held.filter((s) => s.slug.startsWith('j')))
const m = await oneAtATime([...demo, ...held])
writeFileSync(new URL('../src/data/score.json', import.meta.url), `${JSON.stringify({ on: new Date().toISOString().slice(0, 10), by: Object.values(answers)[0].by, demo: a, first: h, blind: j, changed: m }, null, 1)}\n`)
