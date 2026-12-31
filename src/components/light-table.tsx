'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import type { Check } from '@/lib/compare'
import type { SheetView } from '@/lib/view'
import { paperName } from '@/lib/paper'

export const stock = { order: '#ffffff', invoice: '#fbf0ae', packing: '#d3ebcd', lading: '#cbe1f2' }
export const capital = (s: string) => s[0].toUpperCase() + s.slice(1)
export type Spot = { sheet: SheetView; ids: number[] }
const pct = (n: number) => `${n * 100}%`

/** The box around a few words that stand next to each other. */
function box(sheet: SheetView, ids: number[]) {
  const words = ids.map((i) => sheet.words[i])
  const x = Math.min(...words.map((w) => w.x)), y = Math.min(...words.map((w) => w.y))
  return { x, y, w: Math.max(...words.map((w) => w.x + w.w)) - x, h: Math.max(...words.map((w) => w.y + w.h)) - y }
}

/** The picture (or typed lines), the visitor's changes on top, and a button on every number. */
function Face({ sheet, marked = [], bad, live, onPick }: { sheet: SheetView; marked?: number[][]; bad?: boolean; live: number[][]; onPick: (spot: Spot) => void }) {
  const boxes = [...live, ...marked.filter((m) => !live.some((l) => l.join() === m.join()))]
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {sheet.image && <img src={sheet.image} alt="" draggable={false} />}
      {sheet.words.map((w, i) => {
        const changed = sheet.changed.includes(i)
        if (sheet.image && !changed) return null
        return (
          <span key={i} aria-hidden className={`typed ${changed ? 'patch' : ''} ${!sheet.image && w.row === 0 ? 'font-bold' : ''}`}
            style={{ left: pct(w.x - (changed ? 0.004 : 0)), top: pct(w.y - (changed ? 0.004 : 0)), minWidth: pct(w.w + (changed ? 0.008 : 0)), height: pct(w.h + (changed ? 0.008 : 0)), fontSize: `calc(var(--p) * ${sheet.image ? Math.min(0.024, w.h * 0.85) : 0.022})` }}>
            {w.t}
          </span>
        )
      })}
      {boxes.map((ids) => {
        const b = box(sheet, ids), on = marked.some((m) => m.join() === ids.join())
        const text = ids.map((i) => sheet.words[i].t).join(' ').trim()
        const style = { left: pct(b.x - 0.006), top: pct(b.y - 0.007), width: pct(b.w + 0.012), height: pct(b.h + 0.014) }
        const mark = on ? (bad ? 'bad' : 'ok') : undefined
        return sheet.numbers.some((n) => n.join() === ids.join())
          ? <button key={ids.join()} type="button" className="num" data-mark={mark} style={style} onClick={() => onPick({ sheet, ids })} aria-label={`${capital(paperName[sheet.kind])}: ${text}. Change this number`} />
          : <span key={ids.join()} className="num" data-mark={mark} style={{ ...style, pointerEvents: 'none' }} />
      })}
    </>
  )
}

/** Four papers slide into a stack, then open so the same line sits on one wire. */
export function LightTable({ sheets, check, played, onPlayed, onPick }: { sheets: SheetView[]; check: Check; played: boolean; onPlayed: () => void; onPick: (spot: Spot) => void }) {
  const [phase, setPhase] = useState<'apart' | 'stack' | 'lined'>(played ? 'lined' : 'apart')
  useEffect(() => {
    if (phase === 'lined') onPlayed()
  }, [phase, onPlayed])
  useEffect(() => {
    if (played) return // coming back from a whole paper: no second show
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const timers = still ? [setTimeout(() => setPhase('lined'), 0)] : [setTimeout(() => setPhase('stack'), 650), setTimeout(() => setPhase('lined'), 1100)]
    return () => timers.forEach(clearTimeout)
  }, [played])

  const bad = check.status === 'differ' || check.status === 'missing'
  const rows = sheets.map((sheet, i) => {
    const cell = check.cells.find((c) => c.kind === sheet.kind)
    const spots = cell?.spots.filter((s) => s.length) ?? []
    const boxes = spots.map((s) => box(sheet, s))
    const use = !cell ? 'idle' : spots.length ? 'used' : 'gone'
    const cx = boxes.length ? boxes[0].x + boxes[0].w / 2 : 0.42
    const cy = boxes.length ? boxes.reduce((n, b) => n + b.y + b.h / 2, 0) / boxes.length : 0.09
    return { sheet, i, cell, spots, use, style: { '--i': i, '--cx': cx, '--cy': cy, '--stock': stock[sheet.kind] } as CSSProperties }
  })
  const inCheck = rows.filter((r) => r.cell).map((r) => r.i)

  return (
    <div className="stage-box">
      <div className="stage" data-phase={phase} style={sheets.length < 4 ? { height: `calc(var(--slot) * ${sheets.length} - var(--gap))` } : undefined}>
        {inCheck.length > 1 && <div className="wire" data-bad={bad} style={{ '--from': inCheck[0], '--to': inCheck.at(-1) } as CSSProperties} />}
        {rows.map(({ sheet, i, cell, spots, use, style }) => (
          <div key={sheet.kind} style={{ display: 'contents' }}>
            <div className="sheet" data-use={use} style={style}>
              <div className="face"><Face key={sheet.id} sheet={sheet} live={spots} marked={spots} bad={bad} onPick={onPick} /></div>
            </div>
            <div className="label" style={{ '--i': i } as CSSProperties}>
              <span className="min-w-0 max-md:truncate"><b>{capital(paperName[sheet.kind])}</b>{cell?.name && <span className="text-sm md:line-clamp-2 md:block"><span className="md:hidden">: </span>{cell.name}</span>}</span>
              <span className={`shrink-0 text-sm ${cell ? 'font-semibold' : 'text-soft'}`}>{!cell ? 'Not in this check' : use === 'gone' ? '' : cell.shown}</span>
            </div>
            {use === 'gone' && <div className="hole" style={{ '--i': i } as CSSProperties}>{cell!.shown}</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

/** One whole paper. Every number on it can be changed. */
export function OpenPaper({ sheet, onPick }: { sheet: SheetView; onPick: (spot: Spot) => void }) {
  return (
    <div className="stage-box">
      <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={`The whole ${paperName[sheet.kind]}`}>
        <div className="paper-open" style={{ '--stock': stock[sheet.kind] } as CSSProperties}>
          <Face sheet={sheet} live={sheet.numbers} onPick={onPick} />
          <p className="sr-only">{sheet.words.map((w) => w.t).join(' ')}</p>
        </div>
      </div>
    </div>
  )
}
