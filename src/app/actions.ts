'use server'

import { revalidatePath } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { z } from 'zod'
import { askOnce, longDay } from '@/lib/ask'
import { db } from '@/lib/db'
import { COOKIE, loadDesk } from '@/lib/desk'
import { mailProblems, plainMail } from '@/lib/mail'
import { pair } from '@/lib/matching'
import { ownSchema, type Own } from '@/lib/own'
import { mailFor } from '@/lib/table'
import { numbersOf, openShipment, shipments } from '@/lib/view'

type Result = { error?: string }
const BUSY = 'Something went wrong on our side. Try again.'

// Kept in memory: fine for one server. With several, move it to Postgres.
const starts = new Map<string, number[]>()

/** A desk is made the first time a visitor changes something, not when they only look. */
async function deskId(): Promise<string | null> {
  const desk = await loadDesk()
  if (desk.id) return desk.id
  const who = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
  const recent = (starts.get(who) ?? []).filter((t) => t > Date.now() - 3_600_000)
  if (recent.length >= 20) return null
  if (starts.size > 5000) starts.clear()
  starts.set(who, [...recent, Date.now()])
  await db()`delete from desks where created_at < now() - interval '7 days'`
  await db()`delete from ai_answers where created_at < now() - interval '30 days'`
  const [row] = await db()<{ id: string }[]>`insert into desks default values returning id`
  ;(await cookies()).set(COOKIE, row.id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 604_800 })
  return row.id
}

async function change(work: (id: string) => Promise<Result | void>): Promise<Result> {
  try {
    const id = await deskId()
    if (!id) return { error: 'You have started this a lot. Try again in an hour.' }
    const result = await work(id)
    revalidatePath('/')
    return result ?? {}
  } catch (error) {
    console.error('not saved', error)
    return { error: BUSY }
  }
}

const slugs = [...shipments.map((s) => s.slug), 'own']
const slugSchema = z.string().refine((s) => slugs.includes(s))

/** The visitor changes one number on one paper. An empty text puts the printed number back. */
export async function changeNumber(slug: string, paperId: string, ids: number[], text: string): Promise<Result> {
  const input = z.object({ slug: slugSchema, paperId: z.string().max(40), ids: z.array(z.number().int().nonnegative()).min(1).max(8), text: z.string().trim().max(20) }).safeParse({ slug, paperId, ids, text })
  if (!input.success) return { error: 'Keep it under 20 characters.' }
  const open = await openShipment(slug, await loadDesk())
  const sheet = open?.table.find((t) => t.paper.id === paperId)
  if (!sheet) return { error: 'That paper is no longer on the table.' }
  // only the numbers can change. A changed name would need the AI to read again.
  if (!numbersOf(sheet.read).some((n) => n.join() === ids.join())) return { error: 'Only the numbers on a paper can be changed.' }
  return change(async (id) => {
    await db().begin(async (sql) => {
      await sql`delete from changes where desk_id = ${id} and paper = ${paperId} and word in ${sql(ids)}`
      if (!input.data.text) return
      const [{ count }] = await sql<{ count: number }[]>`select count(*)::int from changes where desk_id = ${id}`
      if (count > 150) return
      await sql`insert into changes ${sql(ids.map((word, i) => ({ desk_id: id, paper: paperId, word, body: i ? '' : input.data.text })))}`
    })
  })
}

/** Tunde's answer to "is this the same food?", kept for every shipment. */
export async function answerName(a: string, b: string, same: boolean): Promise<Result> {
  if (a.length > 80 || b.length > 80 || typeof same !== 'boolean') return { error: BUSY }
  const [x, y] = pair(a, b)
  if (!x || !y || x === y) return {}
  return change(async (id) => {
    await db()`insert into name_book (desk_id, a, b, same) values (${id}, ${x}, ${y}, ${same}) on conflict (desk_id, a, b) do update set same = ${same}`
  })
}

export async function setAside(slug: string, checkId: string, aside: boolean): Promise<Result> {
  if (!slugSchema.safeParse(slug).success || checkId.length > 120) return { error: BUSY }
  return change(async (id) => {
    if (aside) await db()`insert into set_aside (desk_id, shipment, check_id) values (${id}, ${slug}, ${checkId}) on conflict do nothing`
    else await db()`delete from set_aside where desk_id = ${id} and shipment = ${slug} and check_id = ${checkId}`
  })
}

export type Draft = { subject: string; body: string; by: string; note?: string }
/** The AI writes, code checks. If the draft breaks a rule, or there is no AI, the plain letter is used. */
export async function draftMail(slug: string): Promise<{ draft?: Draft; error?: string }> {
  try {
    const open = slugSchema.safeParse(slug).success ? await openShipment(slug, await loadDesk()) : null
    if (!open) return { error: BUSY }
    const { checks, question } = mailFor(open.shipment, open.table, open.result, open.aside)
    if (!checks.length) return { error: 'There is nothing left to ask about.' }
    const plain = plainMail(open.shipment, open.table.map((t) => t.paper), checks)
    try {
      const step = await askOnce('mail', question, `${slug} email`)
      const problems = mailProblems(step.answer, question, checks)
      if (problems.length) return { draft: { ...plain, by: 'Written by code', note: `The AI's draft was thrown away because ${problems[0]}.` } }
      return { draft: { ...step.answer, by: `Written by AI, checked by code. ${{ recorded: `Recorded on ${longDay(step.on)}`, saved: 'Written earlier for the same question', live: 'Written just now' }[step.source]}.` } }
    } catch (error) {
      console.error('email not written', error instanceof Error ? error.message : error)
      return { draft: { ...plain, by: 'Written by code', note: 'The AI is not available right now, so this is the plain letter.' } }
    }
  } catch (error) {
    console.error('no draft', error)
    return { error: BUSY }
  }
}

export async function approveMail(slug: string, body: string): Promise<Result> {
  const text = body.trim()
  if (!text) return { error: 'The email is empty.' }
  if (text.length > 3000) return { error: 'Keep it under 3,000 characters.' }
  const open = slugSchema.safeParse(slug).success ? await openShipment(slug, await loadDesk()) : null
  if (!open) return { error: BUSY }
  return change(async (id) => {
    await db()`insert into emails (desk_id, shipment, round, body) values (${id}, ${slug}, ${open.round}, ${text}) on conflict do nothing`
  })
}

/** The supplier's corrected paper arrives, but only after an approved email asked for it. */
export async function openCorrected(slug: string): Promise<Result> {
  const shipment = shipments.find((s) => s.slug === slug)
  if (!shipment) return { error: BUSY }
  return change(async (id) => {
    const [row] = await db()<{ round: number }[]>`select coalesce((select round from progress where desk_id = ${id} and shipment = ${slug}), 0) round`
    if (row.round >= shipment.rounds.length - 1) return
    const [mail] = await db()`select 1 from emails where desk_id = ${id} and shipment = ${slug} and round = ${row.round}`
    if (!mail) return { error: 'Approve the email first.' }
    await db()`insert into progress (desk_id, shipment, round) values (${id}, ${slug}, ${row.round + 1}) on conflict (desk_id, shipment) do update set round = ${row.round + 1} where progress.round = ${row.round}`
  })
}

export async function saveOwn(own: Own): Promise<Result> {
  const input = ownSchema.safeParse(own)
  if (!input.success) return { error: 'Each line needs a product, and a number above zero in every box.' }
  return change(async (id) => {
    await db()`update desks set own = ${db().json(input.data)} where id = ${id}`
    await db()`delete from changes where desk_id = ${id} and paper like 'own-%'`
    await db()`delete from set_aside where desk_id = ${id} and shipment = 'own'`
    await db()`delete from emails where desk_id = ${id} and shipment = 'own'`
  })
}

export async function startAgain(slug: string): Promise<Result> {
  const shipment = shipments.find((s) => s.slug === slug)
  if (!shipment) return {}
  const papers = shipment.rounds.flat().map((p) => p.id)
  return change(async (id) => {
    await db().begin(async (sql) => {
      await sql`delete from progress where desk_id = ${id} and shipment = ${slug}`
      await sql`delete from emails where desk_id = ${id} and shipment = ${slug}`
      await sql`delete from set_aside where desk_id = ${id} and shipment = ${slug}`
      await sql`delete from changes where desk_id = ${id} and paper in ${sql(papers)}`
      await sql`delete from name_book where desk_id = ${id}`
    })
  })
}
