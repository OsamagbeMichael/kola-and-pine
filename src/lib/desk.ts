import 'server-only'
import { cookies } from 'next/headers'
import { db } from './db'
import { pairKey, type NameBook } from './matching'
import { ownSchema, type Own } from './own'
import type { Changes } from './table'

export const COOKIE = 'kola-desk'
export type Desk = { id: string | null; own: Own | null; rounds: Record<string, number>; changes: Changes; book: NameBook; aside: Record<string, string[]>; emails: Record<string, { round: number; body: string }[]> }
const empty = (): Desk => ({ id: null, own: null, rounds: {}, changes: {}, book: {}, aside: {}, emails: {} })

/** What this visitor has done. Without a visit yet there is nothing to look up, so the page opens even with no database. */
export async function loadDesk(): Promise<Desk> {
  const id = (await cookies()).get(COOKIE)?.value
  const desk = empty()
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return desk
  const sql = db()
  const [[row], rounds, changes, book, aside, emails] = await Promise.all([
    sql<{ own: unknown }[]>`select own from desks where id = ${id}`,
    sql<{ shipment: string; round: number }[]>`select shipment, round from progress where desk_id = ${id}`,
    sql<{ paper: string; word: number; body: string }[]>`select paper, word, body from changes where desk_id = ${id}`,
    sql<{ a: string; b: string; same: boolean }[]>`select a, b, same from name_book where desk_id = ${id}`,
    sql<{ shipment: string; checkId: string }[]>`select shipment, check_id "checkId" from set_aside where desk_id = ${id}`,
    sql<{ shipment: string; round: number; body: string }[]>`select shipment, round, body from emails where desk_id = ${id} order by round`,
  ])
  if (!row) return desk
  desk.id = id
  desk.own = ownSchema.safeParse(row.own).data ?? null
  for (const r of rounds) desk.rounds[r.shipment] = r.round
  for (const c of changes) (desk.changes[c.paper] ??= {})[c.word] = c.body
  for (const n of book) desk.book[pairKey(n.a, n.b)] = n.same
  for (const s of aside) (desk.aside[s.shipment] ??= []).push(s.checkId)
  for (const e of emails) (desk.emails[e.shipment] ??= []).push({ round: e.round, body: e.body })
  return desk
}
