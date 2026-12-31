/** Reads a number as printed. Anything doubtful is null, because a wrong guess is worse than "can't read". */
export function readNumber(text: string): number | null {
  const s = text.trim()
    .replace(/^(US|CA)?\s?[$€]\s?|^(USD|CAD)\s?/i, '')
    .replace(/\s?\/.*$/, '') // "52.00 /ctn"
    .replace(/\s?(kgs?|ctns?|cartons?|bags?|sacs?|pkgs?|packages?|colis)\.?$/i, '')
    .trim()
  if (/^\d{1,3}\.\d{3}$/.test(s)) return null // 1.250: one and a quarter, or twelve hundred and fifty?
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s)
  if (/^\d{1,3}([ ,]\d{3})+(\.\d{1,2})?$/.test(s)) return Number(s.replace(/[ ,]/g, ''))
  if (/^\d+,\d{1,2}$/.test(s) || /^\d{1,3}([ .]\d{3})+,\d{1,2}$/.test(s)) return Number(s.replace(/[ .]/g, '').replace(',', '.'))
  return null
}

export const show = (n: number, places = 0) => n.toLocaleString('en-CA', { minimumFractionDigits: places, maximumFractionDigits: Math.max(places, Number.isInteger(n) ? 0 : 2) })
export const usd = (n: number) => `US$${show(n, Number.isInteger(n) ? 0 : 2)}`
export const near = (a: number, b: number, slack = 0.011) => Math.abs(a - b) <= slack

/**
 * YOUR PIECE, Michael. How big is the gap, as a percent of the larger number?
 * gapPercent(480, 420) is 12.5. Two equal numbers give 0. Two zeros give 0, not NaN.
 * Until it is written it returns null, and the screen simply leaves the percent out.
 * Check it with: npm run test:mine
 */
export function gapPercent(a: number, b: number): number | null {
  void a; void b
  return null
}
