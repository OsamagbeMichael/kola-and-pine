import { z } from 'zod'
import { business } from './business.ts'
import type { Check } from './compare.ts'
import { mailQuestion } from './prompt.ts'
import { paperName, type Paper, type Shipment } from './paper.ts'

export const mailSchema = z.object({ subject: z.string(), body: z.string() })
export type Mail = z.infer<typeof mailSchema>

/** One difference, written by code: what each paper says and nothing else. */
export const difference = (c: Check) => `${c.title.replace(/: .*$/, '')}${/: /.test(c.title) ? ` (${c.title.split(': ')[1]})` : ''}. ${c.cells.map((x) => `${paperName[x.kind][0].toUpperCase()}${paperName[x.kind].slice(1)}${x.state === 'ok' && x.name && x.name !== c.title ? ` (“${x.name}”)` : ''}: ${x.state === 'none' && !x.spots.length ? 'not listed' : x.shown}`).join('. ')}.${c.cells.length === 1 ? ` ${c.says}` : ''}${/Your order's price works out/.test(c.says) ? ` ${c.says.slice(c.says.indexOf('Your order'))}` : ''}`

const addressee = (s: Shipment, papers: Paper[]) => ({ contact: s.contact, supplier: s.supplier, order: papers.find((p) => p.kind === 'order')?.no ?? s.mark })
export const askForMail = (s: Shipment, papers: Paper[], checks: Check[]) => mailQuestion(addressee(s, papers), checks.map(difference))

/** Used when the AI is not there, or when its draft fails the checks. */
export function plainMail(s: Shipment, papers: Paper[], checks: Check[]): Mail {
  const { contact, order } = addressee(s, papers)
  return {
    subject: `Order ${order}: please check the papers`,
    body: `Hi ${contact},\n\nThe papers for ${order} don't agree:\n${checks.map((c) => `- ${difference(c)}`).join('\n')}\n\nCould you check what was packed and agreed, and send us corrected papers?\n\n${business.owner}\n${business.name}`,
  }
}

const digits = (text: string) => (text.match(/\d+(?:[, ]\d{3}(?!\d))*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/[, ]/g, '').replace(/\.0+$/, ''))
/** What is wrong with a draft. Empty means it may be shown. */
export function mailProblems(mail: Mail, question: string, checks: Check[]): string[] {
  const text = `${mail.subject}\n${mail.body}`
  const known = new Set(digits(question)), said = new Set(digits(text))
  const problems: string[] = []
  const strange = [...said].filter((n) => !known.has(n))
  if (strange.length) problems.push(`it used a number that isn't on the papers: ${strange.join(', ')}`)
  const lost = checks.filter((c) => c.cells.some((x) => x.state === 'ok' && digits(x.shown).some((n) => !said.has(n))))
  if (lost.length) problems.push(`it left out part of: ${lost.map((c) => c.title).join(', ')}`)
  if (/\b(mistakes?|errors?|wrong|incorrect(ly)?|should (be|say|read|have been)|must be|overcharg\w*|correct (number|quantity|price|amount|one) is)\b/i.test(text)) problems.push('it said or hinted which paper is right')
  if (/\b(customs|tariff|duty|duties|penalt\w+|CBSA|HS code)\b/i.test(text)) problems.push('it mentioned customs')
  return problems
}
