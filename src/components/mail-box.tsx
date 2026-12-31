'use client'

import { useState, useTransition } from 'react'
import { approveMail, draftMail, type Draft } from '@/app/actions'
import type { View } from '@/lib/view'

/** The email waits for Tunde. Only an approved one brings the corrected paper. */
export function MailBox({ view, count, asking, busy, onCorrected }: { view: View; count: number; asking: boolean; busy: boolean; onCorrected: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [waiting, start] = useTransition()

  if (view.mailed) return (
    <section className="px-3">
      <h2 className="text-lg font-bold">Email approved</h2>
      <p className="mt-1">This is a demo, so it wasn’t sent.</p>
      <details className="mt-1"><summary className="min-h-11 py-2 font-semibold underline underline-offset-3">Read it</summary><p className="text-sm whitespace-pre-line">{view.mailed}</p></details>
      {view.more && <button type="button" className="btn btn-main mt-3" disabled={busy} onClick={onCorrected}>{busy ? 'Checking' : 'Open the corrected papers'}</button>}
    </section>
  )
  if (!count) return null
  if (!draft) return (
    <section className="px-3">
      <button type="button" className="btn btn-main w-full" disabled={waiting} onClick={() => start(async () => {
        const got = await draftMail(view.slug)
        setError(got.error ?? '')
        if (got.draft) { setDraft(got.draft); setBody(got.draft.body) }
      })}>{waiting ? 'Writing the email' : 'Write to the supplier'}</button>
      {asking && <p className="mt-2 text-sm text-soft">Answer the name questions first, or the email won’t mention those foods.</p>}
      {error && <p role="alert" className="mt-2 font-semibold text-red">{error}</p>}
    </section>
  )
  return (
    <form className="px-3" onSubmit={(e) => { e.preventDefault(); start(async () => setError((await approveMail(view.slug, body)).error ?? '')) }}>
      <h2 className="text-lg leading-snug font-bold">{draft.subject}</h2>
      <label className="mt-2 block font-semibold">
        Email to {view.supplier}
        <textarea className="field mt-1 block text-[0.95rem] leading-normal font-normal" rows={15} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <p className="mt-2 text-sm text-soft">{draft.by}{draft.note && ` ${draft.note}`}</p>
      <button className="btn btn-main mt-3" disabled={waiting}>{waiting ? 'Saving' : 'Approve the email'}</button>
      {error && <p role="alert" className="mt-2 font-semibold text-red">{error}</p>}
    </form>
  )
}
