import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import { mailSchema } from './mail.ts'
import { matchSchema } from './matching.ts'
import { mailPrompt, matchPrompt, readPrompt } from './prompt.ts'
import { readSchema } from './reading.ts'

export const tasks = {
  read: { system: readPrompt, schema: readSchema },
  match: { system: matchPrompt, schema: matchSchema },
  mail: { system: mailPrompt, schema: mailSchema },
}
export type Task = keyof typeof tasks
export type AnswerTo<T extends Task> = z.infer<(typeof tasks)[T]['schema']>
export class AiError extends Error {}

/** Claude Code uses this Mac's own sign-in, so a finished site never touches it. */
export const runner = () => (process.env.AI_RUNNER === 'claude-code' && process.env.NODE_ENV === 'production' ? 'none' : process.env.AI_RUNNER || 'none')
export const model = () => process.env.AI_MODEL || { groq: 'openai/gpt-oss-120b', 'claude-code': 'sonnet', api: 'claude-opus-5-6' }[runner()] || ''

/** AI_RUNNER picks who answers. The prompt, the answer's shape and the checks stay the same. */
export async function askAi<T extends Task>(task: T, question: string): Promise<AnswerTo<T>> {
  const raw = await (runner() === 'groq' ? groq(task, question)
    : runner() === 'claude-code' ? claudeCode(task, question)
      : runner() === 'api' ? api(task, question) : Promise.reject(new AiError('No live AI is set up')))
  const answer = tasks[task].schema.safeParse(raw)
  if (!answer.success) throw new AiError('The AI gave an answer in the wrong shape')
  return answer.data as AnswerTo<T>
}

const jsonSchema = (task: Task) => {
  // Groq's strict mode takes a smaller set of schema words than zod writes.
  const schema = z.toJSONSchema(tasks[task].schema, { target: 'draft-7', override: ({ jsonSchema }) => { delete jsonSchema.minimum; delete jsonSchema.maximum } })
  delete schema.$schema
  return schema
}

/** An open model on Groq's free plan. If it says it is busy, wait once, then give up. */
async function groq(task: Task, user: string, retry = true): Promise<unknown> {
  let response: Response
  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.GROQ_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: model(), messages: [{ role: 'system', content: tasks[task].system }, { role: 'user', content: user }],
        reasoning_effort: 'medium', max_completion_tokens: 3000,
        response_format: { type: 'json_schema', json_schema: { name: task, strict: true, schema: jsonSchema(task) } },
      }),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new AiError('Groq could not be reached')
  }
  const wait = Number(response.headers.get('retry-after'))
  if (response.status === 429 && retry && wait > 0 && wait <= 15) {
    await new Promise((done) => setTimeout(done, wait * 1000))
    return groq(task, user, false)
  }
  const reply = await response.json().catch(() => null)
  if (!response.ok) throw new AiError(`Groq failed (${response.status}): ${String(reply?.error?.message ?? 'no reason given').slice(0, 200)}`)
  try {
    return JSON.parse(reply.choices[0].message.content)
  } catch {
    throw new AiError('Groq gave no usable answer')
  }
}

async function api(task: Task, user: string): Promise<unknown> {
  try {
    const reply = await new Anthropic({ timeout: 60_000 }).messages.parse({
      model: model(), max_tokens: 8000,
      system: [{ type: 'text', text: tasks[task].system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: user }],
      output_config: { effort: 'low', format: zodOutputFormat(tasks[task].schema as z.ZodType) },
    })
    if (reply.stop_reason !== 'end_turn' || !reply.parsed_output) throw new AiError(`No usable answer (${reply.stop_reason})`)
    return reply.parsed_output
  } catch (error) {
    if (error instanceof AiError) throw error
    throw new AiError(`The Claude API failed: ${error instanceof Error ? error.message.slice(0, 200) : error}`)
  }
}

/** Uses this Mac's Claude Code sign-in and its usage limit. For trying the demo here, never for a live site. */
function claudeCode(task: Task, user: string) {
  return new Promise<unknown>((resolve, reject) => {
    const run = spawn('claude', [
      '--print', '--restricted', '--tools', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence',
      '--output-format', 'json', '--model', model(), '--effort', 'low', '--system-prompt', tasks[task].system, '--json-schema', JSON.stringify(jsonSchema(task)),
    ], { cwd: tmpdir(), timeout: 90_000 })
    let out = '', err = ''
    run.stdout.on('data', (d) => (out += d))
    run.stderr.on('data', (d) => (err += d))
    run.on('error', () => reject(new AiError('Claude Code is not installed here')))
    run.on('close', () => {
      try {
        const reply = JSON.parse(out)
        if (reply.is_error) throw new Error(String(reply.result).slice(0, 200))
        resolve(reply.structured_output)
      } catch (error) {
        reject(new AiError(`Claude Code failed: ${err.slice(-200) || (error instanceof Error ? error.message : error)}`))
      }
    })
    run.stdin.end(user)
  })
}
