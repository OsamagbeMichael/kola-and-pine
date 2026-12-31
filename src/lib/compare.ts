import { groupFoods, linesOf, slug, type Match, type NameBook, type NamedLine, type Question } from './matching.ts'
import { near, show, usd } from './numbers.ts'
import { paperName, type Kind, type Paper } from './paper.ts'
import { textOf, valueOf, type Read, type Value } from './reading.ts'

export type Status = 'differ' | 'missing' | 'unclear' | 'ask' | 'match'
/** One paper's side of a check: what it says, and exactly where it says it. */
export type Cell = { kind: Kind; spots: number[][]; shown: string; name?: string; state: 'ok' | 'none' | 'bad' | 'ask' }
export type Check = { id: string; title: string; status: Status; cells: Cell[]; says: string; money?: number; gap?: [number, number] }
export type Result = { checks: Check[]; questions: (Question & { food: string })[] }
export type OnTable = { paper: Paper; read: Read }

/** Scales on a dock never agree to the gram. Half a percent of gross weight is not a difference. */
export const GROSS_SLACK = 0.005

const the = (kind: Kind) => `the ${paperName[kind]}`
const The = (kind: Kind) => `The ${paperName[kind]}`
const list = (kinds: Kind[]) => { const n = kinds.map(the); return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` }
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)
const sum = (ns: number[]) => Math.round(ns.reduce((a, b) => a + b, 0) * 100) / 100
const verb = (kinds: Kind[], one: string, many: string) => (kinds.length > 1 ? many : one)

/** The word this paper uses for its packages, looked up in the row itself. */
function noun(line: NamedLine) {
  if (!line.paper.image) return 'carton' // the visitor's own form asks for cartons
  const row = line.paper.words.filter((w) => w.row === line.paper.words[line.line.name[0]].row).map((w) => w.t).join(' ')
  return /\b(bags?|sacs?)\b/i.test(row) ? 'bag' : /ctn|carton/i.test(row) ? 'carton' : 'package'
}
const many = (n: number, word: string) => `${show(n)} ${word}${n === 1 ? '' : 's'}`

type Amounts = { kind: Kind; spots: number[][]; packs: number | null; kg: number | null; bad: string | null; name: string; inKg: boolean }

/** Adds up one paper's lines for one food. A packing list may split a food over two lots. */
function amounts(kind: Kind, lines: NamedLine[]): Amounts {
  const got = lines.map((l) => {
    const qty = valueOf(l.paper, l.line.qty), pack = valueOf(l.paper, l.line.pack), net = valueOf(l.paper, l.line.net)
    const each = pack.state === 'ok' ? pack.n : null
    const n = qty.state === 'ok' ? qty.n : null
    return {
      packs: n === null ? null : l.line.qtyIn === 'packages' ? n : null,
      kg: n === null ? null : l.line.qtyIn === 'kg' ? n : each !== null ? n * each : net.state === 'ok' ? net.n : null,
      bad: qty.state === 'bad' ? qty.text : null, spot: l.line.qty,
    }
  })
  const total = (key: 'packs' | 'kg') => (got.every((g) => g[key] !== null) ? sum(got.map((g) => g[key]!)) : null)
  return { kind, spots: got.map((g) => g.spot).filter((s) => s.length), packs: total('packs'), kg: total('kg'), bad: got.find((g) => g.bad)?.bad ?? null, name: lines.map((l) => l.name).join(' + '), inKg: lines.every((l) => l.line.qtyIn === 'kg') }
}

const pricePerKg = (line: NamedLine) => {
  const price = valueOf(line.paper, line.line.price), pack = valueOf(line.paper, line.line.pack)
  if (price.state !== 'ok') return null
  return line.line.pricePer === 'kg' ? price.n : pack.state === 'ok' && pack.n > 0 ? price.n / pack.n : null
}
const firstOf = (lines: NamedLine[], kind: Kind) => lines.find((l) => l.kind === kind)

/** Every check on one shipment. No AI in here: it only gets which words are which, and which foods are the same. */
export function compare(table: OnTable[], match: Match, book: NameBook): Result {
  const checks: Check[] = []
  const on = (kind: Kind) => table.find((t) => t.paper.kind === kind)
  const foods = groupFoods(linesOf(table), match, book)
  // the papers that list foods line by line. A bill of lading usually doesn't.
  const listing = table.filter((t) => t.read.lines.length && t.paper.kind !== 'lading').map((t) => t.paper.kind)

  const unread = (id: string, title: string, line: NamedLine, v: Extract<Value, { state: 'bad' }>) => {
    checks.push({ id, title, status: 'unclear', cells: [numberCell(line.kind, v, String, line.name)], says: `The reader isn't sure about this number on ${the(line.kind)}, so it was not checked. Type what you see.` })
  }

  for (const food of foods) {
    const kinds = listing.filter((k) => food.lines.some((l) => l.kind === k))
    const waiting = new Set(food.waiting.map((l) => l.kind))
    const gone = listing.filter((k) => !kinds.includes(k) && !waiting.has(k))
    const sides = kinds.map((k) => amounts(k, food.lines.filter((l) => l.kind === k)))
    const word = noun(food.lines[0])
    const useKg = sides.some((s) => s.inKg)
    const n = (s: Amounts) => (useKg ? s.kg : s.packs)
    const unit = (x: number) => (useKg ? `${show(x)} kg` : many(x, word))
    const cells: Cell[] = listing.map((kind) => {
      const side = sides.find((s) => s.kind === kind)
      if (waiting.has(kind)) {
        const line = food.waiting.find((l) => l.kind === kind)!
        return { kind, spots: [line.line.qty], shown: 'Same food?', name: line.name, state: 'ask' }
      }
      if (!side) return { kind, spots: [], shown: 'Not on this paper', state: 'none' }
      if (side.bad) return { kind, spots: side.spots, shown: 'Can’t read this', name: side.name, state: 'bad' }
      const x = n(side)
      if (x === null) return { kind, spots: side.spots, shown: side.spots.length ? 'No weight per package' : 'No quantity', name: side.name, state: 'none' }
      const worked = useKg && !side.inKg && side.packs !== null ? ` (${many(side.packs, word)})` : ''
      return { kind, spots: side.spots, shown: unit(x) + worked, name: side.name, state: 'ok' }
    })

    // 1. how many
    const clear = sides.filter((s) => !s.bad && n(s) !== null)
    const values = clear.map((s) => n(s)!)
    const differs = values.some((v) => !near(v, values[0]))
    const price = firstOf(food.lines, 'invoice')
    const perKg = price ? pricePerKg(price) : null
    const each = price && price.line.pricePer === 'package' ? valueOf(price.paper, price.line.price) : null
    if (differs) {
      const get = (k: Kind) => clear.find((s) => s.kind === k)
      const inv = get('invoice'), pack = get('packing')
      let says: string, gap: [number, number]
      if (inv && pack && !near(n(inv)!, n(pack)!)) {
        gap = [n(inv)!, n(pack)!]
        const more = gap[0] - gap[1]
        says = more > 0 ? `The invoice charges for ${unit(more)} that ${!useKg && more === 1 ? "isn't" : "aren't"} on the packing list.` : `The packing list shows ${unit(-more)} more than the invoice charges for.`
      } else {
        const rest = clear.filter((s) => s.kind !== 'order')
        gap = [n(get('order')!)!, n(rest[0])!]
        const more = gap[1] - gap[0]
        says = `You ordered ${unit(gap[0])}. ${capital(list(rest.map((r) => r.kind)))} ${verb(rest.map((r) => r.kind), 'has', 'have')} ${unit(gap[1])}, ${unit(Math.abs(more))} ${more > 0 ? 'more' : 'fewer'}.`.replace(/kg fewer/, 'kg less')
      }
      const packKg = food.lines.map((l) => valueOf(l.paper, l.line.pack)).find((v) => v.state === 'ok')
      const unitPrice = useKg ? perKg : each?.state === 'ok' ? each.n : perKg !== null && packKg?.state === 'ok' ? perKg * packKg.n : null
      checks.push({ id: `quantity:${food.key}`, title: food.name, status: 'differ', cells, says, gap, money: unitPrice === null ? undefined : sum([Math.abs(gap[0] - gap[1]) * unitPrice]) })
    }
    if (gone.length) {
      checks.push({ id: `missing:${food.key}`, title: food.name, status: 'missing', cells,
        says: kinds.length === 1 && listing.length > 2 && !waiting.size ? `${food.name} is only on ${the(kinds[0])}.` : `${food.name} isn't on ${list(gone)}.` })
    }
    if (!differs) {
      const unread = cells.find((c) => c.state === 'bad')
      const noWeight = cells.find((c) => c.state === 'none' && c.spots.length)
      const unnumbered = cells.find((c) => c.state === 'none' && !c.spots.length && kinds.includes(c.kind))
      if (unread) checks.push({ id: `quantity:${food.key}`, title: food.name, status: 'unclear', cells, says: `The quantity on ${the(unread.kind)} can't be read. Look at it yourself.` })
      else if (noWeight || unnumbered) checks.push({ id: `quantity:${food.key}`, title: food.name, status: 'unclear', cells, says: `${The((noWeight ?? unnumbered)!.kind)} doesn't give enough to compare the quantity.` })
      else if (food.waiting.length) checks.push({ id: `quantity:${food.key}`, title: food.name, status: 'ask', cells, says: 'Waiting for your answer about the name.' })
      else if (values.length > 1) checks.push({ id: `quantity:${food.key}`, title: food.name, status: 'match', cells, says: `${unit(values[0])} on ${list(clear.map((s) => s.kind))}.` })
    }

    // 2. weight of one package
    const packs = kinds.flatMap((kind) => {
      const line = firstOf(food.lines, kind)!
      const v = valueOf(line.paper, line.line.pack)
      return v.state === 'none' ? [] : [{ kind, v, name: line.name }]
    })
    if (packs.length > 1) {
      const good = packs.flatMap((p) => (p.v.state === 'ok' ? [{ kind: p.kind, n: p.v.n }] : []))
      const odd = good.find((g) => !near(g.n, good[0].n))
      const bad = packs.find((p) => p.v.state === 'bad')
      checks.push({
        id: `pack:${food.key}`, title: `${food.name}: weight of one ${word}`, status: odd ? 'differ' : bad ? 'unclear' : 'match',
        cells: packs.map((p) => numberCell(p.kind, p.v, (x) => `${show(x)} kg`, p.name)), gap: odd ? [good[0].n, odd.n] : undefined,
        says: odd ? `${The(good[0].kind)} says ${show(good[0].n)} kg in one ${word}. ${The(odd.kind)} says ${show(odd.n)} kg.` : bad ? `The weight on ${the(bad.kind)} can't be read.` : `${show(good[0].n)} kg on ${list(good.map((g) => g.kind))}.`,
      })
    }

    // 3. the price you agreed
    const ordered = firstOf(food.lines, 'order')
    if (ordered && price) {
      const a = valueOf(ordered.paper, ordered.line.price), c = valueOf(price.paper, price.line.price)
      const sameWay = ordered.line.pricePer === price.line.pricePer
      const x = sameWay ? (a.state === 'ok' ? a.n : null) : pricePerKg(ordered), y = sameWay ? (c.state === 'ok' ? c.n : null) : pricePerKg(price)
      const kgEach = valueOf(ordered.paper, ordered.line.pack)
      const slack = sameWay ? 0.004 : 0.0051 // a price turned into kilograms may be rounded to the cent
      const per = sameWay && price.line.pricePer === 'package' ? word : 'kg'
      const priceCells = [numberCell('order', a, (v) => `${usd2(v)} a ${ordered.line.pricePer === 'kg' ? 'kg' : word}`, ordered.name), numberCell('invoice', c, (v) => `${usd2(v)} a ${price.line.pricePer === 'kg' ? 'kg' : word}`, price.name)]
      if (x !== null && y !== null) {
        const off = !near(x, y, slack)
        const inv = sides.find((s) => s.kind === 'invoice')
        const base = per === 'kg' ? inv?.kg : inv?.packs
        const turned = !sameWay && kgEach.state === 'ok' ? ` Your order's price works out to ${usd2(x)} a kg.` : ''
        checks.push({
          id: `price:${food.key}`, title: `${food.name}: price`, status: off ? 'differ' : 'match', cells: priceCells, gap: off ? [x, y] : undefined,
          says: off ? `The invoice charges ${usd2(Math.abs(y - x))} ${y > x ? 'more' : 'less'} a ${per} than your order.${turned}` : `The same price on the order and the invoice.${turned}`,
          money: off && base ? sum([Math.abs(y - x) * base]) : undefined,
        })
      } else if (a.state !== 'none' || c.state !== 'none') checks.push({ id: `price:${food.key}`, title: `${food.name}: price`, status: 'unclear', cells: priceCells, says: 'One of the two prices is missing or can’t be read.' })
    }

    // 4. sums inside one paper
    for (const kind of ['order', 'invoice'] as const) {
      for (const [i, line] of food.lines.filter((l) => l.kind === kind).entries()) {
        const qty = valueOf(line.paper, line.line.qty), p = valueOf(line.paper, line.line.price), total = valueOf(line.paper, line.line.amount), pack = valueOf(line.paper, line.line.pack)
        const smudged = [qty, p, total].find((v) => v.state === 'bad')
        if (smudged?.state === 'bad') unread(`sum${kind === 'order' ? '-order' : ''}:${food.key}${i ? `-${i + 1}` : ''}`, `${food.name}: line total`, line, smudged)
        if (qty.state !== 'ok' || p.state !== 'ok' || total.state !== 'ok') continue
        const each = pack.state === 'ok' ? pack.n : null
        const count = (line.line.qtyIn === 'kg') === (line.line.pricePer === 'kg') ? qty.n : line.line.qtyIn === 'kg' ? (each ? qty.n / each : null) : each ? qty.n * each : null
        if (count === null) continue
        const right = sum([count * p.n]), off = !near(right, total.n, 0.02)
        checks.push({
          id: `sum${kind === 'order' ? '-order' : ''}:${food.key}${i ? `-${i + 1}` : ''}`, title: `${food.name}: line total`, status: off ? 'differ' : 'match', gap: off ? [total.n, right] : undefined, money: off ? sum([Math.abs(total.n - right)]) : undefined,
          cells: [{ kind, spots: [total.ids], shown: usd2(total.n), name: line.name, state: 'ok' }],
          says: off ? `${The(kind)} says ${usd2(total.n)}. ${show(count)} × ${usd2(p.n)} is ${usd2(right)}.` : `${show(count)} × ${usd2(p.n)} is ${usd2(right)}.`,
        })
      }
    }
    for (const [i, line] of food.lines.filter((l) => l.kind === 'packing').entries()) {
      const qty = valueOf(line.paper, line.line.qty), pack = valueOf(line.paper, line.line.pack), net = valueOf(line.paper, line.line.net)
      if (net.state === 'bad') unread(`net:${food.key}${i ? `-${i + 1}` : ''}`, `${food.name}: net weight`, line, net)
      if (line.line.qtyIn !== 'packages' || qty.state !== 'ok' || pack.state !== 'ok' || net.state !== 'ok') continue
      const right = sum([qty.n * pack.n]), off = !near(right, net.n, 0.51)
      checks.push({
        id: `net:${food.key}${i ? `-${i + 1}` : ''}`, title: `${food.name}: net weight`, status: off ? 'differ' : 'match', gap: off ? [net.n, right] : undefined,
        cells: [{ kind: 'packing', spots: [net.ids], shown: `${show(net.n)} kg`, name: line.name, state: 'ok' }],
        says: off ? `The packing list says ${show(net.n)} kg. ${show(qty.n)} × ${show(pack.n)} kg is ${show(right)} kg.` : `${show(qty.n)} × ${show(pack.n)} kg is ${show(right)} kg.`,
      })
    }
  }

  // 5. totals inside one paper
  const added = (id: string, title: string, kind: Kind, field: 'amount' | 'net' | 'gross' | 'qty', total: number[], unit: (n: number) => string, slack: number) => {
    const t = on(kind)
    if (!t) return
    const stated = valueOf(t.paper, total)
    if (field === 'qty' && t.read.lines.some((l) => l.qtyIn === 'kg')) return
    const parts = t.read.lines.map((l) => valueOf(t.paper, l[field]))
    if (stated.state !== 'ok' || !parts.length || parts.some((p) => p.state !== 'ok')) {
      if (stated.state === 'bad') checks.push({ id, title, status: 'unclear', cells: [numberCell(kind, stated, unit)], says: `The total on ${the(kind)} can't be read.` })
      else if (stated.state === 'ok' && parts.some((p) => p.state === 'bad')) checks.push({ id, title, status: 'unclear', cells: [numberCell(kind, stated, unit)], says: 'One of its lines can’t be read, so the total was not checked.' })
      return
    }
    const right = sum(parts.map((p) => (p.state === 'ok' ? p.n : 0))), off = !near(right, stated.n, slack)
    checks.push({ id, title, status: off ? 'differ' : 'match', cells: [numberCell(kind, stated, unit)], gap: off ? [stated.n, right] : undefined, money: off && field === 'amount' ? sum([Math.abs(stated.n - right)]) : undefined,
      says: off ? `${The(kind)} says ${unit(stated.n)}. Its lines add up to ${unit(right)}.` : `The lines add up to ${unit(right)}.` })
  }
  const inv = on('invoice'), pk = on('packing'), bl = on('lading'), po = on('order')
  if (po) added('total:order', 'Order total', 'order', 'amount', po.read.totalAmount, usd2, 0.02)
  if (inv) added('total:invoice', 'Invoice total', 'invoice', 'amount', inv.read.totalAmount, usd2, 0.02)
  if (pk) {
    added('total:packages', 'Packing list: packages', 'packing', 'qty', pk.read.totalPackages, (n) => many(n, 'package'), 0.01)
    added('total:net', 'Packing list: net weight', 'packing', 'net', pk.read.totalNet, (n) => `${show(n)} kg`, 0.51)
    added('total:gross', 'Packing list: gross weight', 'packing', 'gross', pk.read.totalGross, (n) => `${show(n)} kg`, 0.51)
  }

  // 6. packing list against the bill of lading
  if (pk && bl) {
    const against = (id: string, title: string, a: number[], c: number[], unit: (n: number) => string, slack: (n: number) => number) => {
      const x = valueOf(pk.paper, a), y = valueOf(bl.paper, c)
      const cells = [numberCell('packing', x, unit), numberCell('lading', y, unit)]
      if (x.state === 'ok' && y.state === 'ok') {
        const gap = Math.abs(x.n - y.n), off = gap > slack(Math.max(x.n, y.n))
        checks.push({ id, title, status: off ? 'differ' : 'match', cells, gap: off ? [x.n, y.n] : undefined,
          says: off ? `The packing list and the bill of lading are ${unit(sum([gap]))} apart.` : gap > 0.01 ? `${unit(sum([gap]))} apart, which is within half a percent. Weights are often rounded.` : `${unit(x.n)} on both.` })
      } else checks.push({ id, title, status: x.state === 'bad' || y.state === 'bad' ? 'unclear' : 'missing', cells, says: x.state === 'bad' || y.state === 'bad' ? 'One of these can’t be read. Look at it yourself.' : `${capital(x.state === 'none' ? the('packing') : the('lading'))} doesn't show this.` })
    }
    against('packages', 'Total packages', pk.read.totalPackages, bl.read.totalPackages, (n) => many(n, 'package'), () => 0.01)
    against('gross', 'Gross weight', pk.read.totalGross, bl.read.totalGross, (n) => `${show(n)} kg`, (n) => n * GROSS_SLACK)
    const box = (t: OnTable) => textOf(t.paper.words, t.read.container).replace(/^container\s*/i, '')
    const a = box(pk), c = box(bl), bare = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
    const cells: Cell[] = ([['packing', a, pk], ['lading', c, bl]] as const).map(([kind, text, t]) => ({ kind, spots: text ? [t.read.container] : [], shown: text || 'Not on this paper', state: text ? 'ok' : 'none' }))
    // four letters and seven digits, everywhere in the world. A letter among the digits is a reading problem, not a difference.
    const clear = [a, c].every((s) => /^[A-Z]{4}\d{7}$/.test(bare(s)))
    checks.push(a && c && bare(a) !== bare(c) && !clear
      ? { id: 'container', title: 'Container number', status: 'unclear', cells, says: 'One of the container numbers was not read clearly. Look at both yourself.' }
      : a && c
      ? { id: 'container', title: 'Container number', status: bare(a) === bare(c) ? 'match' : 'differ', cells, says: bare(a) === bare(c) ? `${a} on both.` : `The packing list says ${a}. The bill of lading says ${c}.` }
      : { id: 'container', title: 'Container number', status: 'missing', cells, says: `The container number isn't on ${list([...(a ? [] : ['packing' as const]), ...(c ? [] : ['lading' as const])])}.` })
  }

  const order: Status[] = ['differ', 'missing', 'unclear', 'ask', 'match']
  return {
    checks: checks.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || (b.money ?? 0) - (a.money ?? 0)),
    questions: foods.flatMap((f) => f.questions.map((q) => ({ ...q, food: f.key }))),
  }
}

const usd2 = (n: number) => usd(n).replace(/^(US\$[\d,]+)$/, '$1.00')
function numberCell(kind: Kind, v: Value, unit: (n: number) => string, name?: string): Cell {
  if (v.state === 'none') return { kind, spots: [], shown: 'Not on this paper', name, state: 'none' }
  if (v.state === 'bad') return { kind, spots: [v.ids], shown: 'Can’t read this', name, state: 'bad' }
  return { kind, spots: [v.ids], shown: unit(v.n), name, state: 'ok' }
}
export const checkId = (kind: string, orderName: string) => `${kind}:${slug(orderName)}`
export const needsFixing = (c: Check) => c.status === 'differ' || c.status === 'missing'
