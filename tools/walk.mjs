// Clicks through the whole demo in a real browser. Start the site first (npm run build, npm start), then: node tools/walk.mjs
import { chromium } from 'playwright-core'
import { globSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const out = fileURLToPath(new URL('./tmp/', import.meta.url)); mkdirSync(out, { recursive: true })
const exe = process.env.CHROME ?? globSync(`${process.env.HOME}/Library/Caches/ms-playwright/chromium-*/**/{Chromium,Google Chrome for Testing}`).find((p) => p.includes('MacOS'))
const browser = await chromium.launch({ executablePath: exe })
const base = process.env.URL ?? 'http://localhost:3095'
let failed = 0
const ok = (yes, what) => { if (!yes) failed++; console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}`) }

async function walk(name, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: name === 'phone' ? 'reduce' : 'no-preference' })
  const page = await context.newPage()
  const noise = []
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && noise.push(m.text()))
  page.on('pageerror', (e) => noise.push(e.message))
  const h1 = () => page.locator('h1').innerText()
  const says = async (text, what) => { try { await page.waitForFunction((t) => document.querySelector('h1')?.innerText.toLowerCase().replaceAll(/\s+/g, ' ').includes(t.toLowerCase()), text, { timeout: 8000 }); ok(true, `${name}: ${what}`) } catch { ok(false, `${name}: ${what} (heading: ${await h1()})`) } }
  const click = (role, label, exact = true) => page.getByRole(role, { name: label, exact }).first().click()
  const flat = async (where) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scroll, ${where}`)
  const shot = (n) => page.screenshot({ path: `${out}${name}-${n}.png` })
  const settle = () => page.waitForTimeout(1500)

  await page.goto(base); ok(await page.locator('.gone').count() === 120, `${name}: 60 empty places on each of the two walls`); await flat('poster'); await click('link', 'Find the 60 cartons'); await page.locator('.stage').waitFor(); if (name === 'desk') { await page.waitForTimeout(350); await shot('0-apart') }
  await says('60 cartons', 'opens on 480 and 420'); await settle(); await flat('first view')
  // one number changed: no longer caught, then caught again
  await page.locator('.num[aria-label^="Packing list"]').first().click(); await page.getByLabel(/New number/).waitFor(); await page.keyboard.type('480'); await page.keyboard.press('Enter')
  await says('480 cartons on', 'packing list changed to 480 agrees'); await shot('1-changed')
  await page.locator('.num[aria-label^="Packing list"]').first().click(); await click('button', 'Put the printed number back'); await says('60 cartons', 'printed number put back')
  await page.locator('.num[aria-label^="Order"]').first().click(); await page.keyboard.press('Escape'); ok(await page.getByLabel(/New number/).count() === 0, `${name}: Escape closes the box`)
  // a whole paper, a price
  await click('button', 'Invoice'); await says('Pick any number', 'whole invoice opens'); await shot('2-whole'); await flat('whole paper')
  await page.locator('.paper-open .num[aria-label*="52.00"]').first().click(); await page.getByLabel(/New number/).fill('55.00'); await click('button', 'Check again'); await says('US$3.00 more a carton', 'a changed price is caught')
  await click('button', 'Start this shipment again'); await says('60 cartons', 'start again')
  // accept and undo
  await click('button', 'Accept this difference'); await page.getByRole('heading', { name: 'Nothing left to fix' }).waitFor(); ok(await page.getByRole('button', { name: 'Write to the supplier' }).count() === 0, `${name}: accepted, so no email`)
  await click('button', 'Egusi, shelled', false); await click('button', 'Put this back on the list')
  // email, approval, corrected paper
  await click('button', 'Write to the supplier'); const box = page.getByLabel(/Email to/); await box.waitFor(); ok(/480/.test(await box.inputValue()) && /420/.test(await box.inputValue()), `${name}: email gives both numbers`); await shot('3-email')
  await click('button', 'Approve the email'); await click('button', 'Open the corrected papers'); await says('You ordered 480', 'corrected invoice is checked again')
  await page.reload(); await says('You ordered 480', 'still there after a reload')
  // names
  await click('link', /2214/, false); await says('US$0.08 more a kg', 'price hidden in the units'); await settle(); await shot('4-units'); await flat('2214')
  await click('button', 'Zomi palm oil', false); await says('the same food', 'asks about zomi'); await shot('5-ask'); await click('button', 'Different food'); await page.waitForTimeout(1200)
  ok(!/zomi/i.test(await h1()) || !/same food/.test(await h1()), `${name}: answer is kept`); await click('button', 'Start this shipment again'); await page.getByRole('heading', { name: 'Needs your answer' }).waitFor()
  await click('link', /2217/, false); await says('isn’t sure', 'the matching shipment says what it could not read'); await settle(); await shot('6-dakar')
  await click('button', 'Type the number'); await page.getByLabel(/New number/).fill('3 735,00'); await click('button', 'Check again'); await page.getByRole('heading', { name: 'Nothing left to fix' }).waitFor(); ok(true, `${name}: typed in, and all four papers agree`)
  await click('link', /2221/, false); await page.getByRole('button', { name: 'Total packages', exact: true }).waitFor(); await click('button', 'Uziza seed'); await says('isn’t on the packing list', 'a missing line is not a match'); await settle(); await shot('7-missing'); await flat('2221')
  await click('link', /2226/, false); await page.getByRole('button', { name: 'Container number', exact: true }).click(); await says('226247', 'container digits swapped'); await settle(); await shot('8-container')
  // own lines
  await click('link', /Your lines/, false); await says('Type two papers', 'own lines form'); await flat('own form'); await click('button', 'Compare the two papers')
  await page.getByRole('button', { name: 'Shea butter', exact: false }).first().waitFor({ timeout: 60000 }); await settle(); await shot('9-own'); console.log('     ', await h1()); await flat('own result')
  await page.getByRole('button', { name: 'Shea butter US$290' }).click(); await says('5 cartons more', 'own lines: 45 against 40')
  // every clickable thing has a name, and the target is big enough
  const small = await page.evaluate(() => [...document.querySelectorAll('button:not(.num),a[class*="px"],summary,input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 40 }).map((e) => e.innerText || e.name))
  ok(!small.length, `${name}: buttons are at least 40 px tall ${small}`)
  ok(!noise.length, `${name}: quiet console ${noise.slice(0, 3)}`)
  await context.close()
}
const done = await Promise.allSettled([walk('desk', 1440, 900), walk('phone', 375, 812)])
for (const d of done) if (d.status === 'rejected') { failed++; console.log('FAIL', String(d.reason).slice(0, 700)) }
await browser.close()
console.log(failed ? `${failed} failed` : 'All good')
process.exit(failed ? 1 : 0)
