import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'
export const BASE = '/handball-athletik-app/'
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }
export function serve(dir = 'dist') {
  const s = createServer(async (q, r) => { let p = new URL(q.url, 'http://x').pathname; if (!p.startsWith(BASE)) { r.writeHead(404).end(); return } p = p.slice(BASE.length) || 'index.html'
    try { const b = await readFile(join(dir, p)); r.writeHead(200, { 'content-type': TYPE[extname(p)] ?? 'application/octet-stream' }).end(b) } catch { r.writeHead(404).end() } })
  return new Promise(res => s.listen(0, () => res({ url: `http://localhost:${s.address().port}${BASE}`, stop: () => new Promise(d => { s.closeAllConnections(); s.close(d) }) })))
}
export const launch = () => chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] })
/** Bildschirm eines iPhone 17 Pro, fester Tag */
export async function phone(browser, url, o = {}) {
  const c = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin', acceptDownloads: true, ...o.context })
  const p = await c.newPage(); p.errors = []
  p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => m.type() === 'error' && p.errors.push(m.text()))
  await p.clock.install({ time: new Date(o.now ?? '2027-01-04T16:00:00+01:00') })
  await p.goto(url)
  return p
}
export const btn = (p, name, o = {}) => p.getByRole('button', { name, exact: typeof name === 'string', ...o })
export async function onboard(p, { hb = ['Mi', 'Fr'], injuries = [] } = {}) {
  const go = n => btn(p, n).evaluate(e => e.click()) // auch außerhalb der von iOS gemeldeten Höhe
  await go('Loslegen')
  await p.getByLabel('Größe in cm').fill('180'); await p.getByLabel('Gewicht in kg').fill('75,5'); await p.getByLabel('Ziel in kg').fill('80')
  await btn(p, '60 Min').click(); await go('Weiter')
  for (const d of hb) await btn(p, d).click()
  await go('Weiter'); await btn(p, '90 Min').click(); await go('Weiter')
  for (const [region, status] of injuries) { await btn(p, 'Beschwerde eintragen').click(); const s = p.getByRole('dialog').last(); await s.getByRole('button', { name: region, exact: true }).click(); await s.getByRole('radio', { name: new RegExp('^' + status) }).click(); await s.getByRole('button', { name: 'Speichern' }).click() }
  await go('Plan erstellen'); await p.getByRole('navigation').waitFor()
}
export const tab = (p, n) => p.getByRole('navigation').getByRole('button', { name: n }).click()
export const noOverflow = p => p.evaluate(() => { const w = innerWidth; return [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > w + 1 && !e.closest('.chips') && !e.closest('svg') }).slice(0, 5).map(e => e.className + ':' + e.textContent.slice(0, 40)) })
export function ok(c, m) { if (!c) throw new Error(m) }
