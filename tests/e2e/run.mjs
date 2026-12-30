import { appendFile, cp, readFile, writeFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { btn, launch, noOverflow, ok, onboard, phone, serve, tab } from './lib.mjs'
const tmp = await mkdtemp(join(tmpdir(), 'e2e-'))
const sheet = p => p.getByRole('dialog').last()
const read = p => p.evaluate(() => new Promise((res, rej) => { const o = indexedDB.open('handball-athletik'); o.onerror = rej; o.onsuccess = () => { const t = o.result.transaction(['kv', 'sessions']), a = t.objectStore('kv').get('core'), b = t.objectStore('sessions').getAll(), c = t.objectStore('kv').get('active'); t.oncomplete = () => { o.result.close(); res({ ...a.result, sessions: b.result, active: c.result }) } } }))
const save = async (p, act, name) => { const [d] = await Promise.all([p.waitForEvent('download'), act()]); const f = join(tmp, name); await d.saveAs(f); return f }
/** Führt das laufende Training bis zur Zusammenfassung */
async function doWorkout(p, rir = '2') {
  await p.locator('.wo').waitFor()
  if (await btn(p, 'Schon aufgewärmt').count()) await btn(p, 'Schon aufgewärmt').click()
  for (let i = 0; i < 80; i++) {
    await p.waitForTimeout(40)
    if (await p.getByLabel('Dauer in Minuten').count()) return i
    if (await btn(p, 'Satz geschafft').count()) await btn(p, 'Satz geschafft').click()
    else if (await btn(p, /Starten|Zweite Seite starten/).count()) { await btn(p, /Starten|Zweite Seite starten/).click(); await btn(p, 'Fertig').click() }
    else { const r = p.getByRole('button', { name: rir, exact: true }); if (await p.getByText('Wie viele hättest du noch geschafft?').count()) await r.click(); await p.clock.fastForward(60000); await btn(p, /^(Nächster Satz|Nächste Übung|Zum Abschluss)$/).click() }
  }
  throw new Error('Training endet nicht')
}
const T = {
  async 'Training komplett, mit Neustart mittendrin'(p) {
    await onboard(p); await btn(p, 'Training starten').click(); await btn(p, 'Schon aufgewärmt').click()
    await btn(p, 'Satz geschafft').click(); await p.waitForTimeout(150); await p.reload()
    await btn(p, /^(Nächster Satz|Nächste Übung)$/).click(); ok((await read(p)).active.log.exercises[0].sets[0].done, 'Satz verloren')
    await btn(p, 'Pausieren').click(); await p.clock.fastForward(600000); await btn(p, 'Fortsetzen').first().click()
    await doWorkout(p, '4'); ok(+(await p.getByLabel('Dauer in Minuten').inputValue()) < 90, 'Pause zählt mit')
    await btn(p, 'Speichern').click(); await p.getByText('Geschafft').waitFor(); await p.waitForTimeout(150); await p.reload(); await p.getByText('Geschafft').waitFor()
    const s = await read(p); ok(s.sessions.length === 1 && s.active === null && s.sessions[0].minutes > 5, 'nicht gespeichert')
    await tab(p, 'Fortschritt'); await p.getByText('Bestleistungen').waitFor(); await btn(p, /Ganzkörper A/).click(); await btn(p, 'Training löschen').click(); await btn(p, 'Löschen').click(); await btn(p, 'Zurück').click(); await p.waitForTimeout(150); ok((await read(p)).sessions.length === 1, 'Zurückholen')
  },
  async 'Offline nach dem ersten Laden'(p, s) {
    await onboard(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(200)
    ok(await p.evaluate(() => !!navigator.serviceWorker.controller), 'kein Service Worker'); await s.stop(); await p.context().setOffline(true)
    await p.reload(); await btn(p, 'Training starten').click(); await doWorkout(p); await btn(p, 'Speichern').click(); await p.getByRole('navigation').waitFor(); await p.waitForTimeout(250); await p.reload(); await p.getByRole('navigation').waitFor(); await p.getByText('Geschafft').waitFor()
    for (const t of ['Kalender', 'Training', 'Fortschritt', 'Profil']) await tab(p, t)
  },
  async 'Backup sichern, löschen, einspielen, mit Passwort'(p) {
    await onboard(p, { injuries: [['Schulter', 'Im Aufbau']] }); await tab(p, 'Profil'); await btn(p, /Daten und Backup/).click()
    const f = await save(p, () => btn(p, 'Backup erstellen').click(), 'a.json')
    await p.getByRole('switch', { name: /Mit Passwort/ }).click(); ok(await btn(p, 'Backup erstellen').isDisabled(), 'zu kurzes Passwort'); await p.getByLabel(/Passwort, mindestens/).fill('sicher123')
    const g = await save(p, () => btn(p, 'Backup erstellen').click(), 'b.json'); ok(!(await readFile(g, 'utf8')).includes('Schulter'), 'nicht verschlüsselt')
    await btn(p, 'Alle Daten löschen').click(); await btn(p, 'Endgültig löschen').click(); await btn(p, 'Loslegen').waitFor()
    const pick = async x => { const [c] = await Promise.all([p.waitForEvent('filechooser'), btn(p, 'Backup einspielen').first().click()]); await c.setFiles(x) }
    await writeFile(join(tmp, 'x.json'), 'kaputt'); await pick(join(tmp, 'x.json')); await p.getByText('keine gültige Backup-Datei').waitFor(); await btn(p, 'Schließen').click()
    await pick(g); await p.getByLabel('Passwort des Backups').fill('falsch'); await btn(p, 'Öffnen').click(); await p.getByText('Das Passwort stimmt nicht').waitFor(); await p.getByLabel('Passwort des Backups').fill('sicher123'); await btn(p, 'Öffnen').click()
    await sheet(p).getByRole('button', { name: 'Backup einspielen' }).click(); await p.getByRole('navigation').waitFor(); await p.waitForTimeout(200); let s = await read(p); ok(s.injuries[0].region === 'shoulder' && s.events.length === 2, 'unvollständig')
    await p.reload(); await tab(p, 'Profil'); await btn(p, /Daten und Backup/).click(); await pick(f); await p.getByRole('heading', { name: 'Backup einspielen?' }).waitFor(); await sheet(p).getByRole('button', { name: 'Backup einspielen' }).click(); await p.waitForTimeout(300)
    await btn(p, /Daten und Backup/).click(); await p.getByText('Automatische Sicherungen').waitFor()
  },
  async 'Kalender: Spiel, Ziehen, Serie, Import, Urlaub'(p) {
    await onboard(p); await tab(p, 'Kalender')
    const day = d => p.locator(`[data-day="${d}"]`)
    await btn(p, 'Termin eintragen').click(); await p.getByLabel('Titel').fill('Heimspiel'); await p.getByLabel('Tag', { exact: true }).fill('2027-01-07'); await p.getByLabel('Uhrzeit').fill('19:30'); await btn(p, 'Speichern').click()
    await day('2027-01-07').getByText('Heimspiel').waitFor(); ok(!(await day('2027-01-05').innerText()).includes('Ganzkörper'), 'Kraft zwei Tage vor dem Spiel'); 
    const drag = async (from, to) => { const h = await day(from).locator('.handle').first().boundingBox(), t = await day(to).boundingBox(); await p.mouse.move(h.x + 20, h.y + 20); await p.mouse.down(); await p.mouse.move(h.x, h.y + 60, { steps: 4 }); await p.mouse.move(t.x + 120, t.y + 20, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200) }
    await drag('2027-01-07', '2027-01-09'); await day('2027-01-09').getByText('Heimspiel').waitFor(); ok(!(await day('2027-01-07').innerText()).includes('Heimspiel'), 'Spiel nicht verschoben')
    await drag('2027-01-04', '2027-01-05'); ok(/Ganzkörper/.test(await day('2027-01-05').innerText()) && /festgelegt/.test(await day('2027-01-05').innerText()) && !/Ganzkörper/.test(await day('2027-01-04').innerText()), 'Einheit nicht verschoben')
    await drag('2027-01-06', '2027-01-04'); await btn(p, 'Weiter').click(); await day('2027-01-13').getByText('Handballtraining').waitFor(); await day('2027-01-13').getByText('Handballtraining').click()
    await btn(p, 'Nur diesen Tag löschen').click(); ok(!(await day('2027-01-13').innerText()).includes('Handball'), 'Serie: ein Tag'); await day('2027-01-15').getByText('Handballtraining').waitFor()
    const f = join(tmp, 'k.ics'); await writeFile(f, 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Gast - Heim\r\nDTSTART;TZID=Europe/Berlin:20270116T193000\r\nEND:VEVENT\r\nEND:VCALENDAR')
    for (let i = 0; i < 2; i++) { await btn(p, /Spielplan importieren/).click(); const [c] = await Promise.all([p.waitForEvent('filechooser'), btn(p, 'Kalenderdatei wählen').click()]); await c.setFiles(f); await btn(p, '1 Termine übernehmen').click() }
    ok((await day('2027-01-16').getByText('Gast - Heim').count()) === 1, 'Import'); await p.waitForTimeout(200); ok((await read(p)).events.filter(e => e.uid === '1').length === 1, 'doppelt')
    await btn(p, 'Termin eintragen').click(); await btn(p, 'Urlaub').click(); await p.getByLabel('Erster Tag').fill('2027-01-18'); await p.getByLabel('Letzter Tag').fill('2027-01-24'); await btn(p, 'Speichern').click(); await btn(p, 'Weiter').click(); ok(!/Ganzkörper|Oberkörper|Unterkörper/.test(await p.locator('.screen').innerText()), 'Kraft im Urlaub')
    await btn(p, 'Monat').click(); await btn(p, /Montag, 25. Januar/).click(); await sheet(p).getByText('Termin eintragen').waitFor(); await btn(p, 'Schließen').click()
    const e = await save(p, async () => { await btn(p, /Trainings mit Erinnerung/).click(); await btn(p, /Trainings exportieren/).click() }, 'e.ics'); ok((await readFile(e, 'utf8')).includes('BEGIN:VALARM'), 'Export ohne Erinnerung')
  },
  async 'Beschwerden: Sperren, niedriger Schmerz ändert nichts, Status schon'(p) {
    await onboard(p, { injuries: [['Handgelenk', 'Noch ungeklärt'], ['Achillessehne', 'Noch ungeklärt']] })
    await btn(p, /Wie fühlst du dich/).click(); for (const n of ['Handgelenk', 'Achillessehne']) await btn(p, `${n}: 0 von 10`).click(); await btn(p, 'Übernehmen').click()
    let t = await p.locator('.screen').innerText(); ok(!/Strecksprung|Weitsprung|Seitsprung|Bankdrücken\n|Kreuzheben\n/.test(t), 'gesperrte Übung: ' + t.slice(-500))
    await tab(p, 'Training'); await p.getByLabel('Übung suchen').fill('Bankdrücken'); await p.getByText('zurzeit gesperrt').first().waitFor()
    await tab(p, 'Profil'); await btn(p, /Beschwerden und/).click(); for (const n of [/^Handgelenk/, /^Achillessehne/]) { await sheet(p).getByRole('button', { name: n }).click(); await sheet(p).getByRole('radio', { name: /^Abgeheilt/ }).click(); await btn(p, 'Speichern').click() }
    await btn(p, 'Schließen').click(); await tab(p, 'Heute'); ok(/Bankdrücken|sprung/i.test(await p.locator('.screen').innerText()), 'Freigabe über Status wirkt nicht')
  },
  async 'Im Training: Tauschen, Schmerz, Auslassen, Ändern, Timer'(p) {
    await onboard(p, { injuries: [['Knie', 'Im Aufbau']] }); await btn(p, 'Training starten').click(); for (let i = 0; i < 6; i++) await btn(p, 'Weiter').click()
    await btn(p, 'Tauschen').click(); const li = sheet(p).locator('.li').first(), n = (await li.locator('.b').innerText()); await li.click(); await p.getByRole('heading', { name: n }).waitFor()
    await p.getByLabel('Gewicht', { exact: true }).count().then(async c => c && (await p.getByLabel('Gewicht', { exact: true }).fill('12,5')))
    await btn(p, 'Satz geschafft').click(); await btn(p, 'Ändern').click(); await btn(p, 'Wiederholungen erhöhen').click(); await btn(p, 'Satz geschafft').click()
    const l = async () => p.getByRole('timer').getAttribute('aria-label'); const a = await l(); await btn(p, '+15 s').click(); await p.waitForTimeout(100); ok(parseInt((await l()).match(/\d+/)) > parseInt(a.match(/\d+/)), '+15'); await p.clock.fastForward(400000); await p.getByText('bereit').waitFor()
    await btn(p, /^(Nächster Satz|Nächste Übung)$/).click(); await btn(p, 'Auslassen').click(); await btn(p, 'Schmerz').click(); await btn(p, 'Knie: 5 von 10').click(); await btn(p, 'Übung auslassen').click()
    await btn(p, 'Training verkleinern').click(); await tab(p, 'Profil'); await btn(p, 'Training läuft').click(); await btn(p, 'Alle Übungen').click(); await btn(p, 'Training beenden').click(); await btn(p, 'Beenden und speichern').click(); await btn(p, 'Speichern').click(); await p.waitForTimeout(200)
    const s = await read(p); ok(s.injuries[0].pain.at(-1).value === 5 && s.sessions[0].exercises.some(e => e.painful && e.skipped), 'Schmerz nicht gespeichert')
  },
  async 'Tageswechsel, ausgefallene Einheit, Belastung nach dem Spiel, vier Wochen Alltag'(p) {
    await onboard(p); await p.waitForTimeout(100); await p.clock.setSystemTime(new Date('2027-01-05T09:00:00+01:00')); await p.reload(); await p.getByText(/ist Ganzkörper A ausgefallen/).waitFor()
    await tab(p, 'Kalender'); await btn(p, 'Termin eintragen').click(); await p.getByLabel('Tag', { exact: true }).fill('2027-01-09'); await btn(p, 'Speichern').click(); await p.waitForTimeout(100)
    await p.clock.setSystemTime(new Date('2027-01-10T10:00:00+01:00')); await p.reload(); await btn(p, /Wie lange hast du gespielt/).click(); await btn(p, 'Speichern').click(); await p.waitForTimeout(150); ok((await read(p)).loads[0].minutes === 60, 'Spielzeit')
    let n = 0; for (let d = 11; d < 32; d++) { await p.clock.setSystemTime(new Date(`2027-01-${d}T15:00:00+01:00`)); await p.reload(); await p.getByRole('navigation').waitFor(); const b = btn(p, 'Training starten'); if (await b.count()) { await b.click(); await doWorkout(p, d % 2 ? '3' : '2'); await btn(p, 'Speichern').click(); await p.waitForTimeout(80); n++ } }
    ok(n >= 8, 'zu wenige Einheiten ' + n); for (const t of ['Fortschritt', 'Kalender', 'Training', 'Profil', 'Heute']) { await tab(p, t); const o = await noOverflow(p); ok(!o.length, t + ' läuft über: ' + o) }
    await tab(p, 'Fortschritt'); await p.waitForTimeout(200); await p.screenshot({ path: 'shots/fortschritt-voll.png', fullPage: false }); await p.locator('.screen').evaluate(e => e.scrollTo(0, 620)); await p.screenshot({ path: 'shots/fortschritt-2.png' })
  },
  async 'Zu Hause statt Kraftraum, 10-kg-Schritte, alte Daten nach Update'(p) {
    await onboard(p); await p.waitForTimeout(150)
    // Speicherstand der Vorversion: ohne die neuen Felder
    await p.evaluate(() => new Promise(res => { const o = indexedDB.open('handball-athletik'); o.onsuccess = () => { const t = o.result.transaction('kv', 'readwrite'), k = t.objectStore('kv'), g = k.get('core'); g.onsuccess = () => { const c = g.result; delete c.places; delete c.tendon; delete c.tendonChecks; c.settings.stepBarbell = 5; k.put(c, 'core') }; t.oncomplete = () => { o.result.close(); res() } } }))
    await p.reload(); await p.getByRole('navigation').waitFor(); await p.waitForTimeout(150); let s = await read(p); ok(s.events.length === 2 && s.weights.length === 1 && s.settings.stepBarbell === 5, 'Daten verloren')
    await tab(p, 'Profil'); await btn(p, /^Einstellungen/).click(); await btn(p, '10 kg').click(); ok(!(await noOverflow(p)).length, 'Einstellungen laufen über'); await p.waitForTimeout(400); await p.screenshot({ path: 'shots/schritt.png' }); await btn(p, 'Schließen').click(); await tab(p, 'Heute')
    const txt = () => p.locator('.screen').innerText(); ok(/kg/.test((await txt()).split('Übungen').at(-1)), 'keine Gewichte im Kraftraum')
    await btn(p, 'Zuhause').click(); await p.waitForTimeout(100); ok(!/Hantel|kg/.test((await txt()).split('Übungen').at(-1).split('Körpergewicht')[0]) && /Liegestütz/.test(await txt()), 'zu Hause mit Geräten'); await p.screenshot({ path: 'shots/zuhause.png', fullPage: false })
    await tab(p, 'Kalender'); await p.getByText(/Min, zu Hause/).first().waitFor(); await tab(p, 'Heute'); await btn(p, 'Training starten').click(); await doWorkout(p, '3'); await btn(p, 'Speichern').click(); await p.waitForTimeout(150); s = await read(p); ok(s.sessions[0].locationId === 'home' && s.sessions[0].exercises.some(e => e.sets.at(-1).rir === 3), 'nicht als Einheit zu Hause gespeichert')
  },
  async 'Sehnen-Schwerpunkt: einrichten, Morgen-Check, Block, Ende'(p) {
    await onboard(p, { injuries: [['Achillessehne', 'Im Aufbau']] }); await btn(p, /Schwerpunkt Achillessehne/).click(); ok((await p.getByLabel('Erster Tag').inputValue()) === '2027-01-04', 'Start'); await p.waitForTimeout(400); await p.screenshot({ path: 'shots/sehne-start.png' }); await btn(p, 'Für zwei Wochen einplanen').click()
    await p.getByText('Tag 1 von 14').waitFor(); await btn(p, /Wie war die Sehne/).click(); await btn(p, 'Schmerz bei den ersten Schritten: 1 von 10').click(); await btn(p, 'Gleich').click(); await p.waitForTimeout(400); await p.screenshot({ path: 'shots/sehne-check.png' }); await btn(p, 'Übernehmen').click()
    await p.waitForTimeout(300); await p.locator('[aria-label=Achillessehne]').scrollIntoViewIfNeeded(); await p.screenshot({ path: 'shots/sehne-karte.png' }); await btn(p, 'Ablauf und Regeln').click(); await sheet(p).getByText(/entscheidet nicht diese App/).waitFor(); await p.waitForTimeout(400); await p.screenshot({ path: 'shots/sehne-info.png' }); await btn(p, 'Schließen').click()
    await btn(p, 'Nur den Sehnenteil machen').click(); await doWorkout(p); await btn(p, 'Speichern').click(); await p.getByText('Für heute erledigt').waitFor(); await btn(p, 'Training starten').waitFor()
    await p.clock.setSystemTime(new Date('2027-01-06T08:00:00+01:00')); await p.reload(); await btn(p, /Wie war die Sehne/).click(); await btn(p, 'Schmerz bei den ersten Schritten: 7 von 10').click(); await btn(p, 'Schlechter').click(); await btn(p, 'Übernehmen').click(); await p.getByText(/Heute nicht belasten/).waitFor(); ok(!(await btn(p, /Sehnenblock starten/).count()), 'Block trotz Schmerz')
    await p.clock.setSystemTime(new Date('2027-01-18T08:00:00+01:00')); await p.reload(); await p.getByText(/Sehnen-Schwerpunkt sind vorbei/).waitFor(); await btn(p, 'Verstanden').click(); ok(!(await noOverflow(p)).length, 'Überlauf')
  },
  async 'Neue Version bleibt sichtbar, lädt nie im Training'(p) {
    const dir = join(tmp, 'dist'); await cp('dist', dir, { recursive: true }); const s = await serve(dir)
    try {
      await p.goto(s.url); await onboard(p); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(300); await p.reload(); await p.getByRole('navigation').waitFor(); await p.waitForTimeout(300)
      await tab(p, 'Profil'); await btn(p, 'Nach neuer Version suchen').click(); await p.getByText('Du hast die neueste Version').waitFor(); await tab(p, 'Heute'); await btn(p, 'Training starten').click(); await btn(p, 'Training verkleinern').click()
      await appendFile(join(dir, 'sw.js'), '\n// neu'); await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update() }); await p.getByText('Eine neue Version ist da').waitFor(); ok(!(await btn(p, 'Jetzt laden').count()), 'Laden im Training möglich')
      await btn(p, 'Verwerfen').click(); await sheet(p).getByRole('button', { name: 'Verwerfen' }).click(); await btn(p, 'Jetzt laden').waitFor(); await p.clock.fastForward(120000); await tab(p, 'Profil'); await btn(p, 'Jetzt laden').waitFor(); await p.waitForTimeout(200); await p.screenshot({ path: 'shots/update.png' })
      await p.reload(); await btn(p, 'Jetzt laden').waitFor(); await Promise.all([p.waitForEvent('load'), btn(p, 'Jetzt laden').click()]); await p.getByRole('navigation').waitFor(); await p.waitForTimeout(500); ok(!(await p.getByText('Eine neue Version ist da').count()), 'Hinweis bleibt'); ok((await read(p)).events.length === 2, 'Daten')
    } finally { await s.stop() }
  },
  async 'Alle Fenster per Wischen bis zum Ende, auch bei falsch gemeldeter Höhe'(p) {
    // Bildschirm 874 hoch. Fall 1: iOS meldet 812, die Fläche ist aber schon 874 hoch. Fall 2: auch die Fläche ist nur 812 hoch.
    await p.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); Object.defineProperty(screen, 'height', { value: 874 }); Object.defineProperty(screen, 'width', { value: 402 }); if (!sessionStorage.fall2) Object.defineProperty(window, 'innerHeight', { get: () => 812 }) })
    await p.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = ':root{--sb:34px!important;--st:62px!important}'; document.head.append(s) }))
    await p.reload(); await onboard(p, { injuries: [['Achillessehne', 'Noch ungeklärt']] }); const cdp = await p.context().newCDPSession(p)
    const swipe = async (y0, y1) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: y0 }] }); for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: y0 + ((y1 - y0) * i) / 8 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(120) }
    const reach = async n => {
      await p.waitForTimeout(300); const m = () => sheet(p).evaluate(e => { const b = e.querySelector('.bd'), r = b.getBoundingClientRect(), c = [...b.children].filter(x => x.getBoundingClientRect().height).at(-1).getBoundingClientRect(); return { top: e.getBoundingClientRect().top, bottom: e.getBoundingClientRect().bottom, end: c.bottom, limit: r.bottom, y: b.scrollTop, more: b.scrollHeight - b.clientHeight } })
      let a = await m(); ok(Math.round(a.bottom) === 874 && a.top >= 62, `${n}: Fenster ${a.top} bis ${a.bottom}`); const y = Math.min(a.limit - 30, 780)
      for (let i = 0; i < 40 && a.y < a.more - 1; i++) { await swipe(y, Math.max(a.top + 90, y - 500)); const b = await m(); ok(b.y > a.y, n + ': lässt sich nicht wischen'); a = b }
      ok(a.end <= a.limit + 1 && a.end <= 874 - 34, `${n}: Ende bei ${a.end}, sichtbar bis ${a.limit}`)
    }
    const shut = async () => { while (await p.getByRole('dialog').count()) await btn(p, 'Schließen').last().evaluate(e => e.click()) }
    for (const fall of [1, 2]) {
      if (fall === 2) { await p.evaluate(() => { sessionStorage.fall2 = 1 }); await p.setViewportSize({ width: 402, height: 812 }); await p.reload(); await p.getByRole('navigation').waitFor() }
      const tap = l => l.first().evaluate(e => e.click())
      await tab(p, 'Heute').catch(() => {}); for (const n of [/Wie fühlst du dich/, 'Warum?', 'Ändern', 'Eintragen', /Schwerpunkt Achillessehne/]) { await tap(n === 'Eintragen' ? p.getByText('Eintragen') : btn(p, n)); await reach(`${fall} Heute ${n}`); await shut() }
      await tap(p.getByRole('navigation').getByRole('button', { name: 'Kalender' })); await tap(p.locator('.ev.plan button')); await reach(fall + ' Einheit'); await tap(btn(p, 'Verschieben oder ändern')); await reach(fall + ' Einheit ändern'); if (fall === 1) await p.screenshot({ path: 'shots/aendern.png' }); await shut()
      for (const n of ['Termin eintragen', /Dienstag, 5. Januar öffnen/, /Spielplan importieren/, /Trainings mit Erinnerung/]) { await tap(btn(p, n)); await reach(`${fall} Kalender ${n}`); await shut() }
      await tap(p.getByRole('navigation').getByRole('button', { name: 'Training' })); await tap(p.locator('.screen .li')); await reach(fall + ' Übung'); await shut()
      await tap(p.getByRole('navigation').getByRole('button', { name: 'Profil' })); for (const n of [/^Körper und/, /^Trainingswoche/, /^Beschwerden/, /^Orte und/, /^Daten und/, /^Einstellungen/, /^Wissenschaftliche/]) { await tap(btn(p, n)); await reach(`${fall} Profil ${n}`); await shut() }
      await tap(btn(p, /^Beschwerden/)); await tap(sheet(p).getByRole('button', { name: /^Achillessehne/ })); await reach(fall + ' Beschwerde'); await shut()
    }
  },
  async 'iPhone meldet zu kleine Höhe'(p) {
    // 402 × 874 Punkte, iOS meldet nur 812; der Rest zählt als sichtbar
    await p.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }); Object.defineProperty(screen, 'height', { value: 874 }); Object.defineProperty(screen, 'width', { value: 402 }) })
    await p.setViewportSize({ width: 402, height: 812 }); await p.reload()
    const end = async l => { const q = await l.boundingBox(); return Math.round(q.y + q.height) }
    ok((await end(btn(p, 'Backup einspielen'))) === 860, 'Einrichtung ' + (await end(btn(p, 'Backup einspielen')))); await onboard(p)
    ok((await end(p.getByRole('navigation'))) === 874, 'Navigation'); await btn(p, /Wie fühlst du dich/).evaluate(e => e.click()); await p.waitForTimeout(400); ok((await end(sheet(p))) === 874, 'Blatt ' + (await end(sheet(p)))); await btn(p, 'Schließen').click()
    await btn(p, 'Training starten').click(); await btn(p, 'Schon aufgewärmt').evaluate(e => e.click()); ok((await end(btn(p, 'Satz geschafft'))) === 860, 'Training')
  },
  async 'Kleiner Bildschirm ohne Überlauf'(p) {
    await p.addStyleTag({ content: 'body{font-size:19px;letter-spacing:.03em}' })
    await p.setViewportSize({ width: 320, height: 568 }); await onboard(p, { injuries: [['Daumen und Finger', 'Akut']] })
    for (const t of ['Kalender', 'Training', 'Fortschritt', 'Profil', 'Heute']) { await tab(p, t); const o = await noOverflow(p); ok(!o.length, t + ': ' + o) }
    await btn(p, 'Training starten').click(); await btn(p, 'Schon aufgewärmt').click(); ok(!(await noOverflow(p)).length, 'Training'); const b = await btn(p, 'Satz geschafft').boundingBox(); ok(b.y + b.height <= 568, 'Knopf außerhalb'); await p.screenshot({ path: 'shots/klein.png' })
  },
}
const only = process.argv[2], names = Object.keys(T).filter(n => !only || n.includes(only)), b = await launch()
let bad = 0
const worker = async () => { for (let n; (n = names.shift());) { const s = await serve(), t0 = Date.now(), p = await phone(b, s.url); p.setDefaultTimeout(6000)
  try { await T[n](p, s); const e = p.errors.filter(x => !/Failed to load resource|ERR_|service worker|sw\.js/i.test(x)); ok(!e.length, 'Konsole: ' + e); console.log('✓', n, Date.now() - t0 + ' ms') } catch (e) { bad++; console.log('✗', n, '\n  ', e.message.slice(0, 700)); await p.screenshot({ path: `shots/fehler-${n.slice(0, 12)}.png` }).catch(() => {}) }
  await p.context().close(); await s.stop() } }
await Promise.all([worker(), worker(), worker(), worker()])
await b.close(); process.exit(bad ? 1 : 0)
