/** Draws every sample paper, photographs it, and reads the words back with this Mac's text reader. Needs macOS. Run: npm run papers */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { toWords, type Paper as Read, type Shipment as Ready } from '../src/lib/paper.ts'
import { shipments as all, type Look, type Paper, type Shipment, type Unit } from './shipments.ts'

const W = 1000, H = 880
const stock = { order: '#ffffff', invoice: '#fbf0ae', packing: '#d3ebcd', lading: '#cbe1f2' }
const fonts: Record<Look, string> = {
  desk: "500 21px 'Archivo'", ledger: "20px 'Helvetica Neue'", typed: "21px 'Courier New'", boxed: "21px 'Times New Roman'",
  french: "20px 'Gill Sans'", dots: "19px 'Menlo'", form: "19px 'Arial'",
}
const en = (n: number, d = 0) => n.toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d })
const fr = (n: number, d = 0) => en(n, d).replace(/,/g, ' ').replace('.', ',')
const plural = (u: Unit, look: Look) => ({ kg: 'kg', ctn: look === 'typed' ? 'CTNS' : look === 'french' ? 'cartons' : 'ctn', bag: look === 'typed' ? 'BAGS' : look === 'french' ? 'sacs' : 'bags' })[u]
const one = (u: Unit, look: Look) => ({ kg: 'kg', ctn: look === 'french' ? 'carton' : 'ctn', bag: look === 'french' ? 'sac' : 'bag' })[u]

const title = (p: Paper) => p.kind === 'order' ? 'Purchase order' : p.kind === 'lading' ? 'Bill of lading' :
  p.kind === 'invoice' ? { french: 'Facture commerciale', typed: 'COMMERCIAL INVOICE' }[p.look as string] ?? 'Commercial invoice' : { french: 'Liste de colisage', typed: 'PACKING LIST' }[p.look as string] ?? 'Packing list'

function table(p: Paper) {
  const f = p.look === 'french' ? fr : en
  const L = p.look === 'french'
  let head: string[], rows: string[][], foot: string[][]
  if (p.kind === 'packing') {
    head = L ? ['Désignation', 'Colis', 'Net / colis', 'Net kg', 'Brut kg'] : p.look === 'typed' ? ['DESCRIPTION', 'PACKAGES', 'KG EACH', 'NET KG', 'GROSS KG'] : ['Contents', 'Packages', 'Net each', 'Net weight', 'Gross weight']
    rows = p.rows.map((r) => [r.name, `${f(r.qty!)} ${plural(r.unit!, p.look)}`, `${f(r.pack!)} kg`, f(r.net!), f(r.gross!, 1)])
    foot = [[L ? 'Total' : p.look === 'typed' ? 'TOTAL' : 'Total', f(p.totalPackages!), '', f(p.totalNet!), f(p.totalGross!, 1)]]
  } else {
    head = p.look === 'desk' ? ['Item', 'Quantity', 'Pack size', 'Unit price', 'Amount US$'] : L ? ['Désignation', 'Quantité', 'Cond.', 'P.U. US$', 'Montant US$']
      : p.look === 'typed' ? ['DESCRIPTION', 'QTY', 'KG EACH', 'PRICE US$', 'TOTAL US$'] : p.look === 'dots' ? ['Goods', 'Qty', 'Size', 'Rate US$', 'Value US$'] : ['Description of goods', 'Quantity', 'Packed in', 'Rate US$', 'Amount US$']
    rows = p.rows.map((r) => [r.name, `${f(r.qty!)} ${plural(r.unit!, p.look)}`, `${f(r.pack!)} kg`, `${f(r.price!, 2)} /${one(r.per!, p.look)}`, f(r.amount!, 2)])
    foot = [[L ? 'Total à payer' : p.kind === 'order' ? 'Order total' : p.look === 'typed' ? 'TOTAL DUE' : 'Total due', '', '', '', f(p.totalAmount!, 2)]]
  }
  const tr = (cells: string[], tag: string) => `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`
  return `<table><thead>${tr(head, 'th')}</thead><tbody>${rows.map((r) => tr(r, 'td')).join('')}</tbody><tfoot>${foot.map((r) => tr(r, 'td')).join('')}</tfoot></table>`
}

const importer = 'Kola &amp; Pine Imports<br>100 Example Street, Ottawa ON'
function body(p: Paper, s: Shipment) {
  const from = p.kind === 'order' ? `<b class="logo">KOLA &amp; PINE</b><br>Imports, 100 Example Street, Ottawa ON` : p.kind === 'lading' ? '<b>Example Ocean Line</b><br>Not negotiable copy' : `<b>${s.supplier}</b><br>${s.address}`
  const top = `<header><div>${from}</div><div class="r"><h1>${title(p)}</h1>No. ${p.no}<br>${p.date}</div></header>`
  if (p.kind === 'lading') return `${top}
    <div class="grid"><div><i>Shipper</i>${s.supplier}<br>${s.address}</div><div><i>Consignee</i>${importer}</div>
    <div><i>Port of loading</i>${s.from}</div><div><i>Port of discharge</i>${s.to}</div></div>
    <table><thead><tr><th>Marks</th><th>Packages</th><th>Goods, as declared by shipper</th><th>Gross weight</th></tr></thead>
    <tbody><tr><td class="mark">K&amp;P ${s.slug.replace(/^[hj]/, '18')}<br>${s.to.toUpperCase()}</td><td>${en(p.totalPackages!)}</td><td>${p.goods}</td><td>${en(p.totalGross!, 1)} kg</td></tr></tbody></table>
    <p class="big">Container ${p.container}</p>${p.note ? `<p class="note">${p.note}</p>` : ''}<p>Shipped on board in apparent good order. Weights and contents declared by the shipper, not checked by the carrier.</p>`
  const to = p.kind === 'order' ? `<i>Supplier</i>${s.supplier}<br>${s.address}` : `<i>${p.look === 'french' ? 'Client' : 'Sold to'}</i>${importer}`
  return `${top}<div class="to">${to}</div>${table(p)}
    ${p.container ? `<p class="big">${p.look === 'french' ? 'Conteneur' : 'Container'} ${p.container}</p>` : ''}
    <p>${p.kind === 'order' ? `Ship to ${s.to}. Please quote ${p.no} on every paper.` : p.look === 'french' ? 'Marchandises d’origine sénégalaise.' : `Your order ${s.papers[0].no}. ${p.kind === 'invoice' ? 'Payment 30 days after shipment.' : 'Packed for sea freight.'}`}</p>`
}

const wear: Record<string, string> = {
  scan: 'transform: rotate(.8deg) scale(.985); filter: blur(.45px) contrast(.82);',
  photo: 'transform: perspective(2600px) rotateY(5deg) rotateX(3deg) rotate(-.9deg) scale(.95); filter: blur(.6px) contrast(.62) brightness(1.08);',
  bad: 'transform: rotate(-1.5deg) scale(.96); filter: blur(1.15px) contrast(.55) brightness(1.1);',
}
const shade: Record<string, string> = {
  scan: 'linear-gradient(90deg, rgba(60,60,60,.16), transparent 5%)',
  photo: 'radial-gradient(120% 90% at 85% 100%, rgba(40,35,20,.38), transparent 62%)',
  bad: 'linear-gradient(90deg, transparent 63%, rgba(70,70,70,.2) 63.2%, rgba(70,70,70,.06) 64%, transparent 64.4%), linear-gradient(180deg, rgba(50,50,50,.24), transparent 12%, transparent 85%, rgba(50,50,50,.2))',
}
const rules: Record<Look, string> = {
  desk: 'th{border-bottom:3px solid #14342b} tfoot td{border-top:3px solid #14342b}', ledger: 'td,th{border-bottom:1px solid #777} th{background:rgba(0,0,0,.08)}',
  typed: 'thead tr,tfoot tr{outline:1.5px dashed #444}', boxed: 'td,th{border:1.5px solid #333}', french: 'th{border-bottom:2px solid #222} td{border-bottom:1px solid #aaa}',
  dots: 'td,th{border-bottom:2px dotted #666}', form: 'td,th{border:1.5px solid #234}',
}
const page = (p: Paper, s: Shipment) => `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;700&family=Big+Shoulders+Stencil:wght@800&display=block">
<style>*{box-sizing:border-box}html,body{margin:0;width:${W}px;height:${H}px;background:${stock[p.kind]};overflow:hidden}
main{position:absolute;inset:0;padding:64px 60px;font:${fonts[p.look]};line-height:1.45;color:#1c1c22;${p.wear ? wear[p.wear] : ''}}
.shade{position:absolute;inset:0;background:${p.wear ? shade[p.wear] : 'none'}}
header{display:flex;justify-content:space-between;gap:40px;margin-bottom:44px}.r{text-align:right}h1{font-size:1.75em;margin:0 0 6px;line-height:1.1;white-space:nowrap}
.logo{font:800 54px 'Big Shoulders Stencil';letter-spacing:.01em;color:#14342b;line-height:1.1}
i{display:block;font-style:normal;font-size:.78em;opacity:.8}.to{margin-bottom:40px}
table{width:100%;border-collapse:collapse;margin-bottom:34px}th,td{padding:15px 10px;text-align:right;white-space:nowrap}th{font-size:.86em}th:first-child,td:first-child{text-align:left}
tfoot td{font-weight:bold}.big{font-size:1.15em}.grid{display:grid;grid-template-columns:1fr 1fr;border:1.5px solid #234;margin-bottom:34px}.grid div{padding:14px;border:1px solid #234}
.mark{font:800 25px 'Big Shoulders Stencil'}.note{font-size:.95em;border:1.5px solid #234;padding:12px}${rules[p.look]}
${p.kind === 'lading' ? 'td:nth-child(3),th:nth-child(3){white-space:normal;text-align:left;width:46%}td{vertical-align:top}' : ''}</style>
<main>${body(p, s)}</main><div class="shade"></div>`

const tmp = fileURLToPath(new URL('./tmp/', import.meta.url))
const pub = fileURLToPath(new URL('../public/papers/', import.meta.url))
mkdirSync(tmp, { recursive: true })
// npm run papers -- j   draws only the shipments whose name starts with j, and keeps the others
const only = process.argv[2] ?? ''
const shipments = all.filter((s) => s.slug.startsWith(only))
const jobs = shipments.flatMap((s) => [...s.papers, ...(s.later ?? []).flat()].map((p) => ({ p, s })))
const browser = await chromium.launch()
const queue = [...jobs]
await Promise.all(Array.from({ length: 6 }, async () => {
  const tab = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5 })
  for (let job = queue.shift(); job; job = queue.shift()) {
    await tab.setContent(page(job.p, job.s), { waitUntil: 'networkidle' })
    await tab.evaluate(() => document.fonts.ready)
    await tab.screenshot({ path: `${tmp}${job.p.id}.jpg`, type: 'jpeg', quality: job.p.wear === 'bad' ? 35 : 74 })
  }
}))
await browser.close()

// read them in two halves
const names = jobs.map((j) => `${tmp}${j.p.id}.jpg`)
const parts = [0, 1].map((n) => names.filter((_, i) => i % 2 === n))
const found = Object.assign({}, ...parts.map((part) => JSON.parse(execFileSync('swift', [fileURLToPath(new URL('./read.swift', import.meta.url)), ...part], { maxBuffer: 1e8 }).toString())))

const ready = (s: Shipment): Ready => ({
  slug: s.slug, mark: s.mark, from: s.from, to: s.to, supplier: s.supplier, contact: s.contact, email: s.email,
  rounds: [s.papers, ...(s.later ?? [])].map((papers) => papers.map((p): Read =>
    ({ id: p.id, kind: p.kind, no: p.no, image: s.demo ? `/papers/${p.id}.jpg` : null, ratio: H / W, words: toWords(found[`${p.id}.jpg`]) }))),
})
const save = (file: string, demo: boolean) => {
  const url = new URL(file, import.meta.url)
  const old: Ready[] = existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : []
  const fresh = shipments.filter((s) => s.demo === demo).map(ready)
  writeFileSync(url, JSON.stringify(all.filter((s) => s.demo === demo).flatMap((s) => fresh.find((f) => f.slug === s.slug) ?? old.find((o) => o.slug === s.slug) ?? [])))
}
save('../src/data/shipments.json', true)
save('./held-back.json', false)
for (const { p, s } of jobs) if (s.demo) renameSync(`${tmp}${p.id}.jpg`, `${pub}${p.id}.jpg`)

console.log(`${jobs.length} papers drawn and read`)
