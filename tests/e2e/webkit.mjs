/** Kurztest in der WebKit-Engine (Linux). Ersetzt keinen Test auf einem echten iPhone. */
import { spawn } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { ok, serve } from './lib.mjs'
const s = await serve(), port = 4567, d = spawn('xvfb-run', ['-a', 'WebKitWebDriver', '-p', String(port)], { stdio: 'ignore', detached: true })
const rq = async (m, p, b) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method: m, body: b && JSON.stringify(b) }), j = await r.json(); if (j.value?.error) throw new Error(j.value.error + ' ' + j.value.message); return j.value }
const wait = ms => new Promise(r => setTimeout(r, ms))
let id
try {
  for (let i = 0; i < 40; i++) { try { await rq('GET', '/status'); break } catch { await wait(250) } }
  const c = await rq('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: process.env.MINIBROWSER ?? '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } } } }); id = '/session/' + c.sessionId
  await rq('POST', id + '/window/rect', { width: 402, height: 874 })
  const js = (script, ...args) => rq('POST', id + '/execute/sync', { script, args })
  const click = async t => { for (let i = 0; i < 60; i++) { if (await js('const b=[...document.querySelectorAll("button")].filter(b=>!b.disabled&&(b.textContent.trim()===arguments[0]||b.getAttribute("aria-label")===arguments[0])).pop(); if(b)b.click(); return !!b', t)) { await wait(120); return } await wait(100) } throw new Error('Knopf fehlt: ' + t + '\n' + (await js('return document.body.innerText')).slice(0, 400)) }
  const text = () => js('return document.body.innerText')
  await rq('POST', id + '/url', { url: s.url }); console.log('WebKit', c.capabilities.browserVersion)
  for (const t of ['Loslegen', '60 Min', 'Weiter', 'Mi', 'Weiter', 'Mo', 'Mo', 'Di', 'Di', 'Mi', 'Fr', 'Sa', 'So', 'Weiter', 'Plan erstellen']) await click(t)
  await wait(600); await rq('POST', id + '/refresh', {}); await wait(800)
  const t1 = await text(); ok(/Nächste Tage/.test(t1), 'Daten nach Neuladen weg: ' + t1.slice(0, 200))
  for (const t of ['Kalender', 'Monat', 'Training', 'Fortschritt', 'Profil']) { await click(t); ok((await js('return [...document.querySelectorAll(".screen *")].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+1&&!e.closest(".chips")&&!e.closest("svg")}).length')) === 0, t + ' läuft über') }
  await click('Heute'); await click('Einheit wählen').catch(() => click('Ändern')); await js('[...document.querySelectorAll(".sheet .li:not(:disabled)")][0].click()'); await wait(300)
  if (/Training starten/.test(await text())) { await click('Training starten'); await click('Schon aufgewärmt').catch(() => {}); await wait(400); await writeFile('shots/webkit.png', Buffer.from(await rq('GET', id + '/screenshot'), 'base64')); await rq('POST', id + '/refresh', {}); await wait(700); ok(await js('return !!document.querySelector(".wo")'), 'laufendes Training nach Neustart weg'); console.log('✓ Training übersteht Neustart') } else console.log('heute kein Training möglich, Teil übersprungen')
  console.log('Service Worker:', await js('return "serviceWorker" in navigator'), '\n✓ WebKit')
} catch (e) { console.log('✗ WebKit', e.message); process.exitCode = 1 } finally { if (id) await rq('DELETE', id).catch(() => {}); try { process.kill(-d.pid) } catch { /* schon beendet */ } await s.stop() }
