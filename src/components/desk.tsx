'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { answerName, changeNumber, openCorrected, setAside, startAgain } from '@/app/actions'
import type { Check } from '@/lib/compare'
import { gapPercent, usd } from '@/lib/numbers'
import { paperName } from '@/lib/paper'
import type { View } from '@/lib/view'
import { capital, LightTable, OpenPaper, type Spot } from './light-table'
import { MailBox } from './mail-box'

const fixing = (c: Check) => c.status === 'differ' || c.status === 'missing'
const same = (a: number[], b: number[]) => a.join() === b.join()

export function Desk({ view }: { view: View }) {
  const { checks, questions, aside, sheets, slug } = view
  const [picked, setPicked] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null) // a whole paper, by kind
  const [edit, setEdit] = useState<Spot | null>(null)
  const [note, setNote] = useState('')
  const [busy, start] = useTransition()
  const [touched, setTouched] = useState<{ kind: string; ids: number[] } | null>(null)
  const [played, setPlayed] = useState(false)
  const onPlayed = useCallback(() => setPlayed(true), [])
  const input = useRef<HTMLInputElement>(null)

  const fix = checks.filter((c) => fixing(c) && !aside.includes(c.id))
  const left = checks.filter((c) => fixing(c) && aside.includes(c.id))
  const unclear = checks.filter((c) => c.status === 'unclear')
  const asks = checks.filter((c) => c.status === 'ask')
  const match = checks.filter((c) => c.status === 'match')
  // after a number was changed, show the first check that uses it
  const after = touched && checks.find((c) => c.cells.some((cell) => cell.kind === touched.kind && cell.spots.some((s) => same(s, touched.ids))))
  const check = checks.find((c) => c.id === picked) ?? after ?? fix[0] ?? asks[0] ?? unclear[0] ?? match[0]
  const question = check && questions.find((q) => check.id.endsWith(`:${q.food}`))
  const percent = check?.gap ? gapPercent(...check.gap) : null
  const sheet = sheets.find((s) => s.kind === open)

  // a number nobody could read, if it is one the visitor can type over
  const smudge = check?.cells.flatMap((c) => c.state === 'bad' ? sheets.filter((s) => s.kind === c.kind).flatMap((on) => c.spots.filter((ids) => on.numbers.some((n) => same(n, ids))).map((ids) => ({ sheet: on, ids }))) : [])[0]

  const act = (work: () => Promise<{ error?: string }>, then?: () => void) => start(async () => {
    const { error } = await work()
    setNote(error ?? '')
    if (!error) then?.()
  })
  const show = (id: string) => { setPicked(id); setOpen(null); setEdit(null); setNote('') }
  useEffect(() => { if (edit) input.current?.select() }, [edit])

  const save = (text: string) => {
    if (!edit) return
    const { sheet: on, ids } = edit
    act(() => changeNumber(slug, on.id, ids, text), () => { setEdit(null); setOpen(null); setPicked(null); setTouched({ kind: on.kind, ids }) })
  }
  const row = (c: Check) => (
    <li key={c.id}>
      <button type="button" onClick={() => show(c.id)} aria-pressed={!sheet && c.id === check?.id}
        className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-pine/10 aria-pressed:bg-pine aria-pressed:text-cream">
        <span className="font-semibold">{c.title}</span>
        {c.money !== undefined && <span className={`shrink-0 font-bold ${!sheet && c.id === check?.id ? 'text-gold' : 'text-red'}`}>{usd(c.money)}</span>}
      </button>
    </li>
  )
  const group = (title: string, items: Check[]) => items.length > 0 && (
    <section><h2 className="shout px-3 text-3xl">{title}</h2><ul className="mt-1">{items.map(row)}</ul></section>
  )
  if (!check) return <p className="text-lg">No line on these papers could be compared.</p>

  return (
    <div className="bg-gold"><div className="mx-auto grid max-w-[106rem] lg:grid-cols-[minmax(0,1fr)_25rem]">
      <section aria-label="The papers" className="min-w-0 px-4 pt-6 pb-10 sm:px-8 lg:pt-8 lg:pl-12">
        <div aria-live="polite" className="flex min-h-28 flex-col justify-end md:min-h-32">
          <h1 className="shout text-4xl md:text-5xl xl:text-6xl">{sheet ? `Pick any number on the ${paperName[sheet.kind]} to change it` : question && check.status === 'ask' ? `Is “${question.b}” the same food as “${question.a}”?` : check.says.replaceAll("'", '’')}</h1>
        </div>
        <div className="mt-5 mb-6 flex flex-wrap gap-x-1 gap-y-1" role="group" aria-label="What to look at">
          {[null, ...sheets].map((s) => (
            <button key={s?.kind ?? 'all'} type="button" aria-pressed={open === (s?.kind ?? null)} onClick={() => { setOpen(s?.kind ?? null); setEdit(null) }}
              className="min-h-11 px-3 font-semibold hover:bg-pine/15 aria-pressed:bg-pine aria-pressed:text-cream">
              {s ? `${capital(paperName[s.kind])}${s.fresh ? ' (corrected)' : ''}` : 'Side by side'}
            </button>
          ))}
        </div>

        {sheet ? <OpenPaper sheet={sheet} onPick={setEdit} /> : <LightTable sheets={sheets} check={check} played={played} onPlayed={onPlayed} onPick={setEdit} />}

        <div className="mt-5 min-h-24">
          {edit ? (
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const text = input.current?.value.trim(); if (text) save(text) }} onKeyDown={(e) => { if (e.key === 'Escape') setEdit(null) }}>
              <label className="font-semibold">
                New number on the {paperName[edit.sheet.kind]}
                <input key={`${edit.sheet.id}${edit.ids}`} ref={input} name="number" maxLength={20} required autoComplete="off" inputMode="decimal" defaultValue={edit.ids.map((i) => edit.sheet.words[i].t).join(' ').trim()} className="field mt-1 block max-w-56" />
              </label>
              <button className="btn btn-main" disabled={busy}>{busy ? 'Checking' : 'Check again'}</button>
              {edit.ids.some((i) => edit.sheet.changed.includes(i)) && <button type="button" className="btn" disabled={busy} onClick={() => save('')}>Put the printed number back</button>}
              <button type="button" className="link px-2" onClick={() => setEdit(null)}>Cancel</button>
            </form>
          ) : !sheet && question && check.status === 'ask' ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="w-full text-soft">{question.why}.</p>
              <button type="button" className="btn btn-main" disabled={busy} onClick={() => act(() => answerName(question.a, question.b, true))}>Same food</button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(() => answerName(question.a, question.b, false))}>Different food</button>
            </div>
          ) : !sheet && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              {smudge
                ? <button type="button" className="btn btn-main" onClick={() => setEdit(smudge)}>Type the number</button>
                : <p className="text-soft">Change any marked number to test the check.</p>}
              {percent !== null && <p className="font-semibold">{percent}% apart</p>}
              {fixing(check) && <button type="button" className="link" disabled={busy} onClick={() => act(() => setAside(slug, check.id, !aside.includes(check.id)))}>{aside.includes(check.id) ? 'Put this back on the list' : 'Accept this difference'}</button>}
            </div>
          )}
          {note && <p role="alert" className="mt-3 font-semibold text-red">{note}</p>}
        </div>
      </section>

      <div className="flex flex-col gap-7 bg-cream px-1 pt-8 pb-12 sm:px-5 lg:px-6">
        {group('Doesn’t agree', fix)}
        {group('Needs your answer', asks)}
        {group('Can’t be read', unclear)}
        {!fix.length && !asks.length && <h2 className="shout px-3 text-3xl">{unclear.length ? 'Everything that could be read agrees' : 'Nothing left to fix'}</h2>}
        {group('Accepted', left)}
        <details>
          <summary className="min-h-11 px-3 py-2 font-bold hover:bg-pine/10">{match.length} checks agree</summary>
          <ul className="mt-1 max-h-80 overflow-y-auto">{match.map(row)}</ul>
        </details>
        <MailBox key={`${slug}${view.round}${fix.map((c) => c.id + c.says)}`} view={view} count={fix.length} asking={asks.length > 0} busy={busy}
          onCorrected={() => act(() => openCorrected(slug), () => { setPicked(null); setTouched(null) })} />
        {slug !== 'own' && <button type="button" className="link self-start px-3" disabled={busy} onClick={() => act(() => startAgain(slug), () => { setPicked(null); setTouched(null); setEdit(null) })}>Start this shipment again</button>}
      </div>
    </div></div>
  )
}
