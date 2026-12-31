'use client'

import { useState, useTransition } from 'react'
import { saveOwn } from '@/app/actions'
import type { Own } from '@/lib/own'

type Row = { name: string; qty: string; kg: string; price: string }
const blank: Row = { name: '', qty: '', kg: '', price: '' }
const example: Record<'order' | 'invoice', Row[]> = {
  order: [{ name: 'Plantain chips', qty: '80', kg: '6', price: '24.00' }, { name: 'Shea butter', qty: '40', kg: '10', price: '58.00' }],
  invoice: [{ name: 'Fried plantain crisps', qty: '80', kg: '6', price: '24.00' }, { name: 'Shea butter', qty: '45', kg: '10', price: '58.00' }],
}
const columns = [['name', 'Product'], ['qty', 'Cartons'], ['kg', 'Kg each'], ['price', 'Price US$']] as const

export function OwnLines({ own }: { own: Own | null }) {
  const [rows, setRows] = useState(() => own
    ? { order: own.order.map(asText), invoice: own.invoice.map(asText) }
    : example)
  const [error, setError] = useState('')
  const [busy, start] = useTransition()
  const set = (paper: 'order' | 'invoice', i: number, key: keyof Row, value: string) => setRows((r) => ({ ...r, [paper]: r[paper].map((x, n) => (n === i ? { ...x, [key]: value } : x)) }))
  const send = () => start(async () => {
    const ready = (list: Row[]) => list.filter((r) => r.name.trim()).map((r) => ({ name: r.name.trim(), qty: Number(r.qty), kg: Number(r.kg), price: Number(r.price) }))
    setError((await saveOwn({ order: ready(rows.order), invoice: ready(rows.invoice) })).error ?? '')
  })
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }}>
      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
        {(['order', 'invoice'] as const).map((paper) => (
          <fieldset key={paper} className="min-w-0">
            <legend className="text-xl font-bold">{paper === 'order' ? 'Your order' : 'Their invoice'}</legend>
            <div className="mt-2 hidden grid-cols-[1fr_5rem_5rem_6rem] gap-2 text-sm font-semibold sm:grid" aria-hidden>{columns.map(([key, label]) => <span key={key}>{label}</span>)}</div>
            {rows[paper].map((row, i) => (
              <div key={i} className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-[1fr_5rem_5rem_6rem]">
                {columns.map(([key, label]) => (
                  <label key={key} className={`text-sm ${key === 'name' ? 'col-span-3 sm:col-span-1' : ''}`}>
                    <span className="sm:sr-only">{label}<span className="sr-only">, line {i + 1}</span></span>
                    <input className="field" value={row[key]} maxLength={key === 'name' ? 40 : 9} inputMode={key === 'name' ? 'text' : 'decimal'} autoComplete="off" onChange={(e) => set(paper, i, key, e.target.value)} />
                  </label>
                ))}
              </div>
            ))}
            {rows[paper].length < 4 && <button type="button" className="link mt-1" onClick={() => setRows((r) => ({ ...r, [paper]: [...r[paper], blank] }))}>Add a line</button>}
          </fieldset>
        ))}
      </div>
      <button className="btn btn-main mt-5" disabled={busy}>{busy ? 'Matching the names' : 'Compare the two papers'}</button>
      {error && <p role="alert" className="mt-2 font-semibold text-red">{error}</p>}
    </form>
  )
}
const asText = (r: Own['order'][number]): Row => ({ name: r.name, qty: String(r.qty), kg: String(r.kg), price: r.price.toFixed(2) })
