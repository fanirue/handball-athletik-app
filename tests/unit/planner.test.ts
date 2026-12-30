import { describe, expect, test } from 'vitest'
import { addDays, mondayOf, weekday } from '../../src/engine/dates'
import { isHeavyLegs, planRange, sessionFor, dayCaps } from '../../src/engine/planner'
import { gamesBetween, occurrences, phaseOf } from '../../src/engine/calendar'
import { allowed, limitsFor } from '../../src/engine/injuries'
import { canEquip, deloadWeek, equipFor, isMain, returnFactor } from '../../src/engine/session'
import { EXERCISES, exById } from '../../src/engine/exercises'
import { SOURCES } from '../../src/engine/sources'
import type { Equip, Injury, InjuryStatus, Region, SessionKind, State } from '../../src/engine/types'
import { base, log } from './helpers'

const T = '2027-01-04'
const inj = (region: Region, status: InjuryStatus, x: Partial<Injury> = {}): Injury => ({ id: region, region, side: 'rechts', title: region, status, pain: [], medical: [], ...x })
const kinds = (s: State, t = T, n = 7) => planRange(s, t, n).map(d => d.kind)
const mains = (s: State, t = T, n = 7) => kinds(s, t, n).filter(k => k && isMain(k)).length

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

function randomState(r: () => number): { s: State; today: string } {
  const pick = <A,>(a: A[]) => a[Math.floor(r() * a.length)]
  const today = addDays('2026-12-30', Math.floor(r() * 420))
  const s = base(addDays(today, -Math.floor(r() * 80)))
  s.profile.gameMinutes = pick([0, 10, 30, 45, 60])
  s.profile.assumeGame = pick(['sa', 'so', 'none'])
  s.profile.strengthDays = [0, 1, 2, 3, 4, 5, 6].filter(() => r() < 0.5)
  s.profile.maxMinutes = pick([20, 30, 45, 60, 90, 120])
  s.locations[0].equip = (['rack', 'barbell', 'bench', 'dumbbell', 'cable', 'latpull', 'rowmachine', 'legcurl', 'deadlift', 'box', 'medball', 'band', 'pullupbar'] as Equip[]).filter(() => r() < 0.7)
  const n = Math.floor(r() * 7)
  for (let i = 0; i < n; i++) {
    const type = pick(['game', 'game', 'handball', 'strength', 'private', 'unavailable', 'vacation', 'prevention'] as const)
    const date = addDays(today, Math.floor(r() * 18) - 3)
    s.events.push({ id: 'e' + i, type, title: type, date, endDate: type === 'vacation' ? addDays(date, Math.floor(r() * 6)) : undefined, fixed: true, kind: type === 'strength' ? pick(['FULL_A', 'FULL_B', 'LOWER', 'UPPER', 'SHORT', undefined] as (SessionKind | undefined)[]) : undefined })
  }
  if (r() < 0.3) s.skipped.push(addDays(today, Math.floor(r() * 7)))
  for (const reg of ['achilles', 'ankle', 'wrist', 'thumb', 'shoulder', 'back', 'knee', 'head'] as Region[]) if (r() < 0.18)
    s.injuries.push(inj(reg, pick(['akut', 'ungeklaert', 'aufbau', 'abgeheilt']), { pain: r() < 0.5 ? [{ date: today, value: Math.floor(r() * 11) }] : [], medical: r() < 0.2 ? [pick(['no_impact', 'no_heavy', 'no_overhead', 'no_barbell_grip', 'no_region_load', 'no_training'] as const)] : [] }))
  const kn = Math.floor(r() * 6)
  for (let i = 0; i < kn; i++) {
    const ex = pick(EXERCISES), w = ex.load === 'body' || ex.load === 'band' ? null : 10 + Math.floor(r() * 30) * 2
    s.sessions.push(log(addDays(today, -1 - Math.floor(r() * 40)), ex.id, [[ex.reps[0], w, Math.floor(r() * 5)], [ex.reps[1], w]], { kind: pick(['FULL_A', 'FULL_B', 'LOWER', 'UPPER', 'SHORT', 'PREV']), range: ex.reps }))
  }
  if (r() < 0.4) s.checkins.push({ date: today, form: pick([1, 2, 3]), soreLegs: pick([0, 1, 2]), soreUpper: pick([0, 1, 2]), pain: {}, minutes: pick([undefined, 20, 40]) })
  if (r() < 0.3) s.settings.stepBarbell = pick([5, 10])
  if (r() < 0.3) for (let i = 0; i < 14; i++) if (r() < 0.4) s.places[addDays(today, i)] = pick(['home', 'gym'])
  if (r() < 0.3) { const start = addDays(today, -Math.floor(r() * 10)); s.tendon = { start, until: addDays(start, 13) }; for (let i = 0; i < 10; i++) if (r() < 0.7) s.tendonChecks.push({ date: addDays(start, i), pain: Math.floor(r() * 7), trend: pick(['besser', 'gleich', 'schlechter']) }) }
  return { s, today }
}

describe('Harte Regeln in 10.000 zufälligen Kalendern', () => {
  test('kein Regelverstoß', () => {
    const r = rng(20270101)
    for (let i = 0; i < 10000; i++) {
      const { s, today } = randomState(r)
      const plan = planRange(s, today, 14)
      expect(plan.length).toBe(14)
      const games = new Set(gamesBetween(s, addDays(today, -3), addDays(today, 18)).map(g => g.date))
      const occ = occurrences(s.events, today, addDays(today, 14))
      const ctx = `Fall ${i}`
      plan.forEach((d, j) => {
        const k = d.kind
        if (!k) return
        if (games.has(d.date)) throw new Error(ctx + ' Training am Spieltag ' + d.date)
        if (games.has(addDays(d.date, 1)) && k !== 'PREV' && k !== 'REGEN') throw new Error(ctx + ' Kraft am Tag vor dem Spiel')
        if (games.has(addDays(d.date, 2)) && isHeavyLegs(k)) throw new Error(ctx + ' schwere Beine zwei Tage vor dem Spiel')
        if (games.has(addDays(d.date, -1)) && isMain(k) && (s.profile.gameMinutes >= 30 || isHeavyLegs(k))) throw new Error(ctx + ' Kraft am Tag nach dem Spiel')
        if (occ.some(o => o.occ === d.date && o.type === 'unavailable')) throw new Error(ctx + ' nicht verfügbar')
        if (occ.some(o => o.occ === d.date && o.type === 'vacation') && isMain(k) && !d.fixed) throw new Error(ctx + ' Urlaub')
        if (j > 0 && isHeavyLegs(k) && isHeavyLegs(plan[j - 1].kind)) throw new Error(ctx + ' zwei schwere Beintage')
        if (s.skipped.includes(d.date) && !d.fixed) throw new Error(ctx + ' gestrichen')
        const ci = s.checkins.find(c => c.date === d.date)
        const p = sessionFor(s, d, today, ci)!
        const L = limitsFor(s, d.date, ci), have = equipFor(s, d.cap.locationId)
        if (L.stop) throw new Error(ctx + ' Trainingsverbot missachtet')
        for (const it of p.items) {
          const ex = exById(it.exId)
          if (!allowed(ex, L)) throw new Error(`${ctx} gesperrte Übung ${ex.id}`)
          if (!canEquip(ex, have)) throw new Error(`${ctx} fehlendes Gerät ${ex.id}`)
          if (ex.impact && games.has(addDays(d.date, 1)) ) throw new Error(ctx + ' Sprünge vor dem Spiel')
          if (it.sets < 1 || it.sets > 5 || (s.settings.stepBarbell < 5 || ex.load !== 'barbell' ? it.target < it.reps[0] || it.target > it.reps[1] : it.target < 3 || it.target > 20)) throw new Error(`${ctx} Dosierung ${ex.id} ${it.sets}x${it.target} ${it.reps}`)
          if (it.weight != null && !(it.weight > 0)) throw new Error(ctx + ' Gewicht')
        }
        for (const w of p.warmup) if (!allowed(exById(w), L)) throw new Error(`${ctx} gesperrtes Aufwärmen ${w}`)
        if (new Set(p.items.map(x => x.exId)).size !== p.items.length) throw new Error(ctx + ' doppelte Übung')
        const max = Math.max(8, Math.min(d.cap.maxMin, ci?.minutes ?? 999))
        if (p.items.length > 2 && p.minutes > max + 1) throw new Error(`${ctx} zu lang ${p.minutes}>${max}`)
      })
    }
  }, 240000)
  test('gleiche Eingabe ergibt denselben Plan', () => {
    const { s, today } = randomState(rng(5))
    expect(planRange(s, today)).toEqual(planRange(structuredClone(s), today))
  })
})

describe('Feste Szenarien', () => {
  test('Samstagsspiel: schwere Beine früh, Donnerstag höchstens kurz', () => {
    const p = planRange(base(), T, 7)
    expect(p.slice(0, 2).some(d => isHeavyLegs(d.kind))).toBe(true)
    expect([null, 'SHORT', 'PREV']).toContain(p[3].kind)
    expect(p[5].kind).toBeNull(); expect(p[6].kind).toBe('REGEN')
  })
  test('Sonntagsspiel: Montag Erholung', () => {
    const s = base(); s.profile.assumeGame = 'so'
    const p = planRange(s, T, 7)
    expect(p[0].kind).toBe('REGEN'); expect(isMain(p[1].kind!)).toBe(true)
    expect([null, 'PREV']).toContain(p[5].kind)
  })
  test('Zahl der Einheiten ist flexibel', () => {
    const s = base(), free = base(), two = base()
    free.freeWeeks = [T]
    two.events.push({ id: 'g1', type: 'game', title: 'S', date: '2027-01-06' }, { id: 'g2', type: 'game', title: 'S', date: '2027-01-09' })
    const off = base()
    expect(mains(two)).toBeLessThan(mains(s)); expect(mains(s)).toBeLessThanOrEqual(mains(free)); expect(mains(off, '2027-06-07')).toBeGreaterThanOrEqual(3)
  })
  test('Spielverlegung plant neu', () => {
    const s = base(); s.events.push({ id: 'g', type: 'game', title: 'S', date: '2027-01-09' })
    const a = kinds(s)
    s.events.at(-1)!.date = '2027-01-07'
    const b = planRange(s, T, 7)
    expect(b[3].kind).toBeNull(); expect(b[3].cap.game).toBe(true); expect(b.map(d => d.kind)).not.toEqual(a)
    expect(isHeavyLegs(b[1].kind)).toBe(false)
  })
  test('ausgefallene Einheit wird nicht blind nachgeholt', () => {
    const s = base()
    // Montag und Dienstag verstrichen, ohne Training: am Donnerstag bleibt es bei der kurzen Einheit
    const p = planRange(s, '2027-01-07', 7)
    expect(['SHORT', 'PREV', null]).toContain(p[0].kind)
    expect(p[1].kind).toBeNull()
  })
  test('gestrichener Tag bleibt frei', () => {
    const s = base(); s.skipped = [T]
    expect(planRange(s, T, 7)[0].kind).toBeNull()
  })
  test('Montagstraining: Krafttraining weicht aus', () => {
    const s = base(); s.events.push({ id: 'mo', type: 'handball', title: 'H', date: T })
    const p = planRange(s, T, 7)
    expect(p[0].kind).toBeNull(); expect(isMain(p[1].kind!)).toBe(true)
  })
  test('zwei Wochen Krankheit: Wiedereinstieg mit 60 % Umfang', () => {
    const s = base('2026-10-01')
    for (let i = 0; i < 8; i++) s.sessions.push(log(addDays('2026-10-05', i * 7), 'backsquat', [[6, 80, 2], [6, 80, 2]]))
    expect(returnFactor(s, T).factor).toBe(0.6)
    const d = planRange(s, T, 7).find(x => x.kind && isMain(x.kind))!
    expect(sessionFor(s, d, T)!.items.every(i => i.sets <= 3)).toBe(true)
    expect(returnFactor({ ...s, sessions: [...s.sessions, log(T, 'backsquat', [[6, 60, 3]])] }, '2027-01-12').factor).toBe(0.7)
  })
  test('umgeknickter Fuß: keine Sprünge, Region frei, Empfehlung zur Abklärung', () => {
    const s = base(); s.injuries = [inj('ankle', 'akut')]
    for (const d of planRange(s, T, 14)) {
      const p = sessionFor(s, d, T); if (!p) continue
      expect(p.items.every(i => !exById(i.exId).stress.ankle && !exById(i.exId).impact)).toBe(true)
      expect(p.warnings.join()).toMatch(/abklären/)
    }
  })
  test('Kopfverletzung und ärztliches Trainingsverbot stoppen alles', () => {
    const s = base(); s.injuries = [inj('head', 'akut')]
    expect(kinds(s, T, 14).every(k => k === null)).toBe(true)
    s.injuries = [inj('wrist', 'abgeheilt', { medical: ['no_training'] })]
    expect(kinds(s, T, 14).every(k => k === null)).toBe(true)
  })
})

describe('Schmerz ist keine Freigabe', () => {
  test('Schmerz 0 hebt eine Sperre nie auf', () => {
    for (const st of ['akut', 'ungeklaert', 'aufbau'] as InjuryStatus[]) {
      const s = base(); s.injuries = [inj('achilles', st)]
      const without = limitsFor(s, T)
      s.injuries[0].pain = [{ date: T, value: 0 }]
      const zero = limitsFor(s, T, { date: T, form: 3, soreLegs: 0, soreUpper: 0, pain: { achilles: 0 } })
      expect(zero.max).toEqual(without.max); expect(zero.noImpact).toBe(without.noImpact)
    }
  })
  test('mehr Schmerz schränkt nie weniger ein', () => {
    for (const st of ['akut', 'ungeklaert', 'aufbau', 'abgeheilt'] as InjuryStatus[]) {
      let last = 4
      for (let v = 0; v <= 10; v++) {
        const s = base(); s.injuries = [inj('wrist', st, { pain: [{ date: T, value: v }] })]
        const m = limitsFor(s, T).max.wrist ?? 3
        expect(m).toBeLessThanOrEqual(last); last = m
      }
    }
  })
  test('ungeklärtes Handgelenk: kein Stützen, kein Langhantel-Bankdrücken, Druckübung bleibt möglich', () => {
    const s = base(); s.injuries = [inj('wrist', 'ungeklaert')]
    const L = limitsFor(s, T)
    expect(allowed(exById('bench'), L)).toBe(false); expect(allowed(exById('pushup'), L)).toBe(false); expect(allowed(exById('deadlift'), L)).toBe(false)
    expect(allowed(exById('dbbench'), L)).toBe(true); expect(allowed(exById('cablerow'), L)).toBe(true)
  })
})

describe('Periodisierung und Kalender', () => {
  test('Entlastung nach fünf Belastungswochen', () => {
    const s = base('2026-10-01')
    for (let i = 1; i <= 5; i++) s.sessions.push(log(addDays(T, -7 * i), 'backsquat', [[6, 80, 2]]))
    expect(deloadWeek(s, T).on).toBe(true)
    s.sessions.push(log(T, 'backsquat', [[6, 80, 4]], { deload: true }))
    expect(deloadWeek(s, addDays(T, 3)).on).toBe(true); expect(deloadWeek(s, addDays(T, 7)).on).toBe(false)
  })
  test('Saisonphasen gelten auch in späteren Jahren', () => {
    const s = base()
    expect(phaseOf(s, '2027-01-04')).toBe('saison'); expect(phaseOf(s, '2027-05-20')).toBe('uebergang'); expect(phaseOf(s, '2027-06-15')).toBe('offseason')
    expect(phaseOf(s, '2027-08-01')).toBe('vorbereitung'); expect(phaseOf(s, '2027-09-10')).toBe('saison'); expect(phaseOf(s, '2031-08-01')).toBe('vorbereitung')
  })
  test('Wiederholungen, Ausnahmen und mehrtägige Termine', () => {
    const o = occurrences([{ id: 'a', type: 'handball', title: '', date: '2026-12-02', weekly: 2, exdates: ['2026-12-30'], until: '2027-01-31' }, { id: 'u', type: 'vacation', title: '', date: '2027-01-02', endDate: '2027-01-05' }], '2026-12-28', '2027-02-20')
    expect(o.filter(x => x.id === 'a').map(x => x.occ)).toEqual(['2027-01-13', '2027-01-27']); expect(o.filter(x => x.id === 'u')).toHaveLength(4)
  })
  test('Datumsrechnung über Jahres- und Zeitumstellung', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(addDays('2027-03-27', 2)).toBe('2027-03-29'); expect(weekday('2027-01-01')).toBe(4); expect(mondayOf('2027-01-03')).toBe('2026-12-28')
  })
  test('hohe Spielzeit beschränkt den Tag nach dem Spiel stärker', () => {
    const s = base(), low = base(); low.profile.gameMinutes = 10; s.profile.strengthDays = low.profile.strengthDays = [0, 1, 3, 6]
    expect(dayCaps(s, '2027-01-10', 1)[0].kinds).not.toContain('UPPER'); expect(dayCaps(low, '2027-01-10', 1)[0].kinds).toContain('UPPER')
  })
  test('52 simulierte Wochen ohne Regelverstoß', () => {
    const s = base(T)
    for (let i = 0; i < 364; i++) {
      const d = addDays(T, i), day = planRange(s, d, 7)[0]
      if (!day.kind) continue
      const p = sessionFor(s, day, d)!
      s.sessions.push({ id: d, date: d, kind: p.kind, title: '', startedAt: Date.parse(d), endedAt: Date.parse(d) + 1, minutes: p.minutes, rpe: 6, deload: p.deload,
        exercises: p.items.map(it => ({ exId: it.exId, slot: it.slot, target: it.target, range: it.reps, rirTarget: it.rir, calibrate: it.calibrate, sets: Array.from({ length: it.sets }, () => ({ reps: it.target, weight: it.weight, rir: it.rir, done: true })) })) })
    }
    const m = s.sessions.filter(x => isMain(x.kind))
    const wk = new Map<string, number>(); m.forEach(x => wk.set(mondayOf(x.date), (wk.get(mondayOf(x.date)) ?? 0) + 1))
    expect(Math.max(...wk.values())).toBeLessThanOrEqual(4); expect(m.length).toBeGreaterThan(70)
    expect(m.some(x => x.deload)).toBe(true)
    const dates = m.filter(x => isHeavyLegs(x.kind)).map(x => x.date)
    dates.forEach(d => expect(dates).not.toContain(addDays(d, 1)))
    console.log('Einheiten', m.length, 'Verteilung', JSON.stringify(Object.fromEntries([1, 2, 3, 4].map(n => [n, [...wk.values()].filter(v => v === n).length]))), 'Übungen', new Set(m.flatMap(x => x.exercises.map(e => e.exId))).size)
    const sq = m.flatMap(x => x.exercises.filter(e => e.exId === 'backsquat').map(e => e.sets[0].weight))
    console.log('Kniebeuge', sq.join(' '))
    // Wer alles schafft, muss über das Jahr stärker werden
    expect(sq.at(-1)!).toBeGreaterThan(sq[0]! * 1.15)
  })
})

describe('Inhalte', () => {
  test('jede Übung ist vollständig und hat eine Alternative', () => {
    expect(new Set(EXERCISES.map(e => e.id)).size).toBe(EXERCISES.length); expect(EXERCISES.length).toBeGreaterThanOrEqual(70)
    for (const e of EXERCISES) { expect(e.steps.length).toBeGreaterThanOrEqual(3); expect(e.mistakes.length).toBeGreaterThanOrEqual(1); expect(e.benefit.length).toBeGreaterThan(10); expect(EXERCISES.some(x => x.id !== e.id && x.pattern === e.pattern) || e.pattern === 'carry').toBe(true) }
  })
  test('jede Quelle hat Link und Beschreibung', () => { for (const q of SOURCES) { expect(q.url).toMatch(/^https:/); expect(q.note).toBeTruthy(); if (q.doi) expect(q.doi).toMatch(/^10\./) } })
})
