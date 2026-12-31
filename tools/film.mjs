// Films the 60-second walkthrough, silent, with captions. Start the site first, then: node tools/film.mjs  (writes video/walkthrough.mp4)
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { globSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const frames = fileURLToPath(new URL('./tmp/frames/', import.meta.url)), out = fileURLToPath(new URL('../video/walkthrough.mp4', import.meta.url))
rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true })
const exe = process.env.CHROME ?? globSync(`${process.env.HOME}/Library/Caches/ms-playwright/chromium-*/**/{Chromium,Google Chrome for Testing}`).find((p) => p.includes('MacOS'))
const browser = await chromium.launch({ executablePath: exe })
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })).newPage()
await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
  const add = (id, css) => { const e = document.createElement('div'); e.id = id; e.style.cssText = css; document.documentElement.append(e); return e }
  add('cap', 'position:fixed;left:0;right:0;bottom:0;z-index:99;background:#17352d;color:#fff;font:600 27px/1.25 var(--font-archivo),sans-serif;padding:20px 48px;min-height:74px;box-sizing:border-box').textContent = sessionStorage.cap ?? ''
  const dot = add('dot', 'position:fixed;left:-40px;top:0;width:22px;height:22px;margin:-11px;border-radius:50%;background:#17352dcc;border:3px solid #fff;z-index:100;pointer-events:none;transition:left .45s,top .45s')
  window.point = (x, y) => { dot.style.left = `${x}px`; dot.style.top = `${y}px` }
}))
const list = []
const cdp = await page.context().newCDPSession(page)
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { const f = `${frames}${String(list.length).padStart(5, '0')}.jpg`; writeFileSync(f, Buffer.from(data, 'base64')); list.push([f, metadata.timestamp]); cdp.send('Page.screencastFrameAck', { sessionId }) })
const wait = (s) => page.waitForTimeout(s * 1000)
const say = (text) => page.evaluate((t) => { sessionStorage.cap = t; document.querySelector('#cap').textContent = t }, text)
const press = async (target) => { await target.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'smooth' })); await wait(0.5); const b = await target.boundingBox(); await page.evaluate(([x, y]) => window.point(x, y), [b.x + b.width / 2, b.y + b.height / 2]); await wait(0.6); await target.click() }
const button = (name, exact = true) => page.getByRole('button', { name, exact }).first()
await page.goto('http://localhost:3095/?s=2217'); await say('One shipment of food comes with four papers.'); await wait(1)
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080 })
await page.goto('http://localhost:3095/'); await wait(4.5)
await say('The invoice says 480 cartons. The packing list says 420.'); await wait(4.5)
await say('AI worked out that egusi and melon seed are the same food.'); await wait(4.5)
await say('Don’t trust it? Change a number.'); await press(page.locator('.num[aria-label^="Packing list"]').first()); await wait(0.4); await page.keyboard.type('480', { delay: 160 }); await press(button('Check again')); await wait(3)
await press(page.locator('.num[aria-label^="Packing list"]').first()); await press(button('Put the printed number back')); await wait(1.5)
await say('It writes to the supplier. Tunde, the owner, approves it.'); await press(button('Write to the supplier')); await page.getByLabel(/Email to/).waitFor(); await wait(4); await press(button('Approve the email')); await wait(1)
await say('The corrected invoice comes in, and gets checked again.'); await press(button('Open the corrected papers')); await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await wait(5)
await say('Is red palm oil the same as zomi? It isn’t sure, so it asks.'); await press(page.getByRole('link', { name: /2214/ })); await wait(2.2); await press(button('Zomi palm oil')); await wait(4)
await say('AI finds the numbers. Code does the maths. A person decides.'); await wait(4)
await say('The business is invented. The system is real.'); await wait(4)
await cdp.send('Page.stopScreencast'); await browser.close()
const end = list.at(-1)[1] + 2
writeFileSync(`${frames}list.txt`, list.map(([f, t], i) => `file '${f}'\nduration ${((list[i + 1]?.[1] ?? end) - t).toFixed(4)}`).join('\n') + `\nfile '${list.at(-1)[0]}'\n`)
mkdirSync(fileURLToPath(new URL('../video/', import.meta.url)), { recursive: true })
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${frames}list.txt`, '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-movflags', '+faststart', out])
console.log(list.length, 'frames,', (end - list[0][1]).toFixed(1), 'seconds')
