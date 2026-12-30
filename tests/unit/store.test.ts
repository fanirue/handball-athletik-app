import { describe, expect, test } from 'vitest'
import { makeBackup, NeedPass, normalize, readBackup, toCSV } from '../../src/store/backup'
import { guessType, mergeIcs, parseIcs, toIcs } from '../../src/store/ics'
import { planRange, sessionFor } from '../../src/engine/planner'
import { EXERCISES, exById } from '../../src/engine/exercises'
import { ANIMS, cycleMs, frameAt } from '../../src/engine/figure'
import { base, log } from './helpers'

const full = () => { const s = base('2027-01-04'); s.sessions = [log('2027-01-04', 'backsquat', [[8, 80, 2]])]; s.injuries = [{ id: 'i', region: 'knee', side: 'unbekannt', title: 'Knie', status: 'aufbau', pain: [{ date: '2027-01-04', value: 1 }], medical: ['no_impact'] }]; return s }
describe('Backup', () => {
  test('Hin und zurück ohne Verlust', async () => { const s = full(), r = await readBackup(await makeBackup(s)); expect(r.state).toEqual(s); expect(r.dropped).toBe(0) })
  test('verschlüsselt', async () => {
    const s = full(), b = await makeBackup(s, 'geheim')
    expect(b).not.toContain('Knie'); await expect(readBackup(b)).rejects.toBeInstanceOf(NeedPass); await expect(readBackup(b, 'falsch')).rejects.toThrow(/Passwort/)
    expect((await readBackup(b, 'geheim')).state).toEqual(s)
  })
  test('fremde und beschädigte Dateien werden abgelehnt', async () => {
    for (const t of ['', '{', '[]', '{"app":"x"}', '{"app":"handball-athletik-app","format":1}', '{"app":"handball-athletik-app","format":9,"state":{}}']) await expect(readBackup(t)).rejects.toThrow()
  })
  test('unsinnige Werte verschwinden, Rest bleibt planbar', () => {
    const s = normalize({ onboarded: true, profile: { strengthDays: [0, 99, 'x'], season: { start: 'quatsch' }, maxMinutes: 'viel' }, settings: { stepBarbell: -1, created: 5 }, events: [{ id: 'a', type: 'boom', date: 'x' }, { id: 'b', type: 'game', date: '2027-01-09' }], sessions: [{ id: 1 }, null], weights: [{ date: '2027-01-01', kg: 9999 }], injuries: [{ id: 'z', region: 'nase' }], active: { log: {} } })
    expect(s.events).toHaveLength(1); expect(s.weights).toHaveLength(0); expect(s.injuries).toHaveLength(0); expect(s.active).toBeNull(); expect(s.profile.strengthDays).toEqual([0]); expect(s.settings.stepBarbell).toBe(2.5)
    expect(planRange(s, '2027-01-04')).toHaveLength(14)
  })
  test('CSV', () => { const c = toCSV(full()); expect(c).toContain('2027-01-04;Ganzkörper A;Kniebeuge mit Langhantel;1;80;8;2;6;50') })
})
const ICS = (body: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${body}END:VCALENDAR\r\n`
describe('Kalenderdatei', () => {
  test('Zeitzone, UTC, ganztägig, gefaltete Zeilen, Alarm wird ignoriert', () => {
    const r = parseIcs(ICS('BEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Heim gegen Gast\\, Liga\r\nDTSTART;TZID=Europe/Berlin:20270130T193000\r\nDTEND;TZID=Europe/Berlin:20270130T210000\r\nLOCATION:Sport\r\n halle\r\nBEGIN:VALARM\r\nSUMMARY:x\r\nEND:VALARM\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:2\r\nSUMMARY:Spiel\r\nDTSTART:20270703T160000Z\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:3\r\nSUMMARY:Urlaub\r\nDTSTART;VALUE=DATE:20270801\r\nDTEND;VALUE=DATE:20270808\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nSUMMARY:kaputt\r\nDTSTART:abc\r\nEND:VEVENT\r\n'))
    expect(r.items.map(i => [i.date, i.time, i.type])).toEqual([['2027-01-30', '19:30', 'game'], ['2027-07-03', '18:00', 'game'], ['2027-08-01', undefined, 'vacation']])
    expect(r.items[0]).toMatchObject({ title: 'Heim gegen Gast, Liga', place: 'Sporthalle', duration: 90 }); expect(r.items[2].endDate).toBe('2027-08-07'); expect(r.problems).toHaveLength(1)
  })
  test('Wochenserie mit Ausnahme', () => {
    const [a, b] = parseIcs(ICS('BEGIN:VEVENT\r\nUID:w\r\nSUMMARY:Training\r\nDTSTART:20270104T184500\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270501\r\nEXDATE:20270111T184500\r\nEND:VEVENT\r\n')).items
    expect([a.date, b.date, a.weekly, a.until]).toEqual(['2027-01-04', '2027-01-06', 1, '2027-05-01']); expect(a.exdates).toEqual(['2027-01-11'])
  })
  test('zweiter Import verdoppelt nichts und übernimmt Verlegungen', () => {
    let n = 0; const id = () => 'n' + n++
    const f = (d: string) => parseIcs(ICS(`BEGIN:VEVENT\r\nUID:g\r\nSUMMARY:Spiel\r\nDTSTART:${d}T180000\r\nEND:VEVENT\r\n`)).items
    const a = mergeIcs([], f('20270130'), id), b = mergeIcs(a.events, f('20270130'), id), c = mergeIcs(b.events, f('20270131'), id)
    expect([a.added, b.added, b.updated, c.updated, c.events.length, c.events[0].date]).toEqual([1, 0, 0, 1, 1, '2027-01-31'])
  })
  test('keine Kalenderdatei', () => { expect(parseIcs('hallo').problems).toHaveLength(1) })
  test('Terminarten', () => { expect(guessType('TSV A - SG B')).toBe('game'); expect(guessType('Handballtraining')).toBe('handball'); expect(guessType('Zahnarzt')).toBe('private') })
  test('Export ist wieder lesbar, Zeilen höchstens 75 Byte', () => {
    const s = base(), d = planRange(s, '2027-01-04', 7).find(x => x.kind)!, plan = sessionFor(s, d, '2027-01-04')!
    const t = toIcs([{ date: d.date, plan }], '17:00', 60, x => exById(x).name)
    expect(t).toContain('TRIGGER:-PT60M'); expect(t.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75)).toBe(true)
    expect(parseIcs(t).items[0]).toMatchObject({ date: d.date, time: '17:00', duration: plan.minutes })
  })
})
describe('Animationen', () => {
  test('jede Übung hat eine Animation, Gelenke bleiben im Bild', () => {
    for (const e of EXERCISES) {
      const a = ANIMS[e.anim]; if (!a) throw new Error('fehlt: ' + e.anim)
      if (a.special) continue
      for (let t = 0; t < cycleMs(a); t += 40) {
        const s = frameAt(a, t)
        for (const p of [s.head, ...s.hands, ...s.feet, ...s.knees, ...s.elbows]) { if (!p.every(Number.isFinite) || p[0] < 4 || p[0] > 196 || p[1] < -16 || p[1] > 145) throw new Error(`${e.anim} ${t} ${p}`) }
      }
    }
  })
  test('keine unbenutzten Animationen', () => { const u = new Set(EXERCISES.map(e => e.anim)); expect(Object.keys(ANIMS).filter(a => !u.has(a))).toEqual([]) })
})
