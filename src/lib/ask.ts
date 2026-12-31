import 'server-only'
import { AiError, askAi, model, runner, tasks, type AnswerTo, type Task } from './ai'
import { db } from './db'
import { fingerprint, recorded, type Recorded } from './recorded'

export type Step = { task: Task; about: string; source: 'recorded' | 'saved' | 'live'; by: string; ms: number; on: string; answer: unknown }
const dailyLimit = () => Number(process.env.AI_DAILY_LIMIT) || 15
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date())

/** 2026-12-30 becomes December 30, 2026. */
export const longDay = (day: string) => new Intl.DateTimeFormat('en-CA', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(day))

/** A recorded answer first, then a saved one. Only a new question goes to the live AI, up to the daily limit. */
export async function askOnce<T extends Task>(task: T, question: string, about: string): Promise<Step & { answer: AnswerTo<T> }> {
  const known = recorded(task, question)
  const good = known && tasks[task].schema.safeParse(known.answer)
  if (good?.success) return { ...known, about, source: 'recorded', answer: good.data as AnswerTo<T> }
  if (runner() === 'none') throw new AiError('No live AI is set up')

  const key = [runner(), model(), fingerprint(task, question)].join(':')
  const [row] = await db()<{ answer: Recorded[string] }[]>`select answer from ai_answers where key = ${key}`
  const saved = row && tasks[task].schema.safeParse(row.answer.answer)
  if (saved?.success) return { ...row.answer, about, source: 'saved', answer: saved.data as AnswerTo<T> }

  // One statement, so two visitors at the same moment can't both take the last call.
  const [allowed] = await db()`
    insert into ai_days (day, calls) values (${today()}, 1)
    on conflict (day) do update set calls = ai_days.calls + 1 where ai_days.calls < ${dailyLimit()}
    returning calls`
  if (!allowed) throw new AiError('The AI has reached its limit for today')

  const start = Date.now()
  const answer = await askAi(task, question)
  const step = { task, about, by: `${runner()} ${model()}`, ms: Date.now() - start, on: today(), answer }
  await db()`insert into ai_answers (key, answer) values (${key}, ${db().json(step as never)}) on conflict do nothing`
  return { ...step, source: 'live' }
}
