import { createHash } from 'node:crypto'
import answers from '../data/recorded.json' with { type: 'json' }
import { tasks, type Task } from './ai.ts'

export type Recorded = Record<string, { task: Task; about: string; by: string; ms: number; on: string; answer: unknown }>
/** The same rules and the same question always give the same fingerprint. Change the prompt, and old answers no longer count. */
export const fingerprint = (task: Task, question: string) => createHash('sha256').update(`${tasks[task].system}\n${question}`).digest('hex').slice(0, 24)
export const recorded = (task: Task, question: string) => (answers as Recorded)[fingerprint(task, question)]
