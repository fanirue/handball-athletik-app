import { describe, expect, test } from 'vitest'
import { addDays } from '../../src/engine/dates'
import { exById } from '../../src/engine/exercises'
import { limitsFor } from '../../src/engine/injuries'
import { planRange, sessionFor } from '../../src/engine/planner'
import { calibrationStep, prescribe } from '../../src/engine/progression'
import { LEVELS, tendonLevel, tendonPlan } from '../../src/engine/tendon'
import * as W from '../../src/engine/workout'
import type { State } from '../../src/engine/types'
import { makeBackup, normalize, readBackup } from '../../src/store/backup'
import { base, log } from './helpers'
const T = '2027-03-01'
const fresh = () => { const s = base(T); s.events = []; s.profile.assumeGame = 'none'; return s }

describe('Krafteinheit zu Hause', () => {
  test('Umstellen ändert nur Ort und Übungen, nicht den Wochenplan', () => {
    const s = fresh(), a = planRange(s, T, 7), d = a.find(x => x.kind?.startsWith('FULL'))!
    s.places = { [d.date]: 'home' }
    const b = planRange(s, T, 7), h = b.find(x => x.date === d.date)!, p = sessionFor(s, h, T)!
    expect(b.map(x => x.kind)).toEqual(a.map(x => x.kind)); expect(h.cap.locationId).toBe('home')
    expect(p.items.length).toBeGreaterThanOrEqual(5); expect(p.items.every(i => exById(i.exId).equip.length === 0 && i.weight === null)).toBe(true)
    expect(sessionFor(s, a.find(x => x.date === d.date)!, T)!.items.some(i => exById(i.exId).home)).toBe(false)
  })
  test('schwerere Variante erst, wenn die leichtere geschafft ist', () => {
    const s = fresh(), d = planRange(s, T, 7).find(x => x.kind?.startsWith('FULL'))!
    s.places = { [d.date]: 'home' }; const day = planRange(s, T, 7).find(x => x.date === d.date)!
    const ids = (q: State) => sessionFor(q, day, T, undefined, 'FULL_A')!.items.map(i => i.exId)
    expect(ids(s)).toContain('pushup'); expect(ids(s)).not.toContain('feetpushup')
    s.sessions = [log('2027-02-25', 'pushup', [[15, null, 3], [15, null, 3]], { range: [10, 15] })]
    expect(ids(s)).toContain('feetpushup')
  })
  test('gelöschter Ort blockiert nichts', () => { const s = fresh(); s.places = { [T]: 'weg' }; expect(planRange(s, T, 1)[0].cap.locationId).not.toBe('weg') })
})

describe('Langhantel mit 10-kg-Schritten', () => {
  const sq = exById('bench'), D = addDays(T, 7)
  const s10 = () => { const s = fresh(); s.settings.stepBarbell = 10; return s }
  test('nur auflegbare Gewichte, auch mit 15-kg-Stange', () => {
    for (const bar of [15, 20]) for (let w = bar; w <= 140; w += 2.5) for (const reps of [3, 6, 8, 12, 15]) for (const rir of [0, 2, 5]) for (const gap of [7, 20, 50]) {
      const s = s10(); s.settings.barKg = bar; s.sessions = [log(addDays(D, -gap), 'bench', [[reps, w, rir], [reps, w, rir]], { range: [6, 8] })]
      const p = prescribe(s, sq, [6, 8], 2, D), c = calibrationStep(sq, s.settings, w, reps, rir, 2, 6)
      for (const x of [p.weight!, ...((w - bar) % 10 ? [] : [c.weight])]) { expect(x).toBeGreaterThanOrEqual(bar); expect((x - bar) % 10, `${bar} ${w} ${reps} ${rir} ${x}`).toBe(0); expect(x).toBeLessThanOrEqual(w + 10) }
      expect(p.target).toBeGreaterThanOrEqual(3); expect(p.target).toBeLessThanOrEqual(20)
    }
  })
  test('erst mehr Wiederholungen, dann das neue Gewicht mit weniger', () => {
    const s = s10(); let d = T, w = 40, reps = 6; const steps: string[] = []
    // Kraft fürs Bankdrücken wächst langsam von 56 kg an
    for (let i = 0; i < 16; i++) {
      const max = 56 + i * 0.8, can = Math.floor(30 * (max / w - 1)), did = Math.min(reps, Math.max(1, can))
      s.sessions.push(log(d, 'bench', [[did, w], [did, w, Math.max(0, Math.min(6, can - did))]], { range: [6, 8], target: reps }))
      d = addDays(d, 7); const p = prescribe(s, sq, [6, 8], 2, d)
      if (p.weight! > w) expect(30 * (max / p.weight! - 1)).toBeGreaterThanOrEqual(p.target)
      w = p.weight!; reps = p.target; steps.push(`${w}x${reps}`)
    }
    console.log(steps.join(' ')); expect(steps.some(x => +x.split('x')[1] > 8)).toBe(true); expect(w).toBe(50)
  })
  test('zweimal verfehlt: eine Stufe leichter', () => {
    const s = s10(); s.sessions = [log(T, 'bench', [[4, 60], [3, 60, 0]]), log(addDays(T, 3), 'bench', [[4, 60], [3, 60, 0]])]
    expect(prescribe(s, sq, [6, 8], 2, D).weight).toBe(50)
  })
  test('ganzes Jahr: Gewicht steigt und bleibt machbar', () => {
    const s = s10(), one: Record<string, number> = { backsquat: 110, bench: 80, deadlift: 135, rdl: 110, hipthrust: 140, hangpull: 80, landmine: 60 }; let sets = 0, miss = 0; const top: Record<string, number[]> = {}
    s.locations[0].equip = s.locations[0].equip.filter(q => q !== 'cable')
    for (let i = 0; i < 26 * 7; i++) {
      const d = addDays(T, i), day = planRange(s, d, 7)[0]; if (!day.kind) continue
      let a: ReturnType<typeof W.startWorkout> = { ...W.startWorkout(sessionFor(s, day, d)!, d, d, Date.parse(d), {}), phase: 'work' }, t = Date.parse(d)
      for (let g = 0; g < 200 && a.phase === 'work'; g++) {
        const l = a.log.exercises[a.index], q = l.sets[W.setIndex(l)], m = one[l.exId] && one[l.exId] * (1 + 0.15 * i / 365); let reps = q.reps, rir = l.rirTarget
        if (m && q.weight) { expect((q.weight - 20) % (l.exId === 'landmine' ? 5 : 10)).toBe(0); const can = Math.floor(30 * (m / q.weight - 1)); reps = Math.min(q.reps, Math.max(0, can)); rir = Math.max(0, Math.min(6, can - reps)); sets++; if (reps < q.reps) miss++; (top[l.exId] ??= []).push(q.weight) }
        a = W.completeSet(a, reps, q.weight, (t += 120000)); if (W.wantsRir(a, a.index)) a = W.rateSet(a, a.index, rir, s.settings); a = W.advance(a)
      }
      s.sessions.push(W.finish(a, t, { rpe: 6 }))
    }
    for (const [k, v] of Object.entries(top)) console.log(k, v.filter((x, i) => x !== v[i - 1]).join(' '))
    console.log('verfehlt', miss, 'von', sets); expect(miss / sets).toBeLessThan(0.05)
    for (const k of ['backsquat', 'bench', 'deadlift']) if (top[k]) expect(Math.max(...top[k]) / one[k], k).toBeGreaterThan(0.62)
  })
})

describe('Sehnen-Schwerpunkt', () => {
  const state = (status: 'akut' | 'ungeklaert' | 'aufbau' = 'aufbau') => { const s = fresh(); s.injuries = [{ id: 'x', region: 'achilles', side: 'unbekannt', title: 'x', status, pain: [], medical: [] }]; s.tendon = { start: T, until: addDays(T, 13) }; return s }
  const live = (s: State, n: number, pain: (i: number) => number | null, trend: (i: number) => 'gleich' | 'schlechter' = () => 'gleich') => {
    const out: string[] = []
    for (let i = 0; i < n; i++) {
      const d = addDays(T, i), v = pain(i); if (v != null) s.tendonChecks.push({ date: d, pain: v, trend: trend(i) })
      const p = tendonPlan(s, d)!; out.push(p.items.map(x => x.exId + x.sets + 'x' + x.target).join('+') || '-')
      if (p.items.length) s.sessions.push({ ...log(d, 'calf2', []), kind: 'TENDON', exercises: p.items.map(it => ({ exId: it.exId, slot: it.slot, target: it.target, range: it.reps, rirTarget: 3, sets: [{ reps: it.target, weight: null, done: true }] })) })
    }
    return out
  }
  test('ruhige Sehne: schrittweise, nie zwei einbeinige Tage nacheinander', () => {
    const s = state(), o = live(s, 14, () => 1); console.log(o.join(' | '))
    expect(o[0]).toContain('calf2'); expect(o.slice(0, 4).join()).not.toContain('calf1bw'); expect(o.join()).toContain('calf1bw')
    o.forEach((x, i) => { if (i) expect(x.includes('calf1bw') && o[i - 1].includes('calf1bw')).toBe(false) })
  })
  test('ohne Morgenwert, ungeklärt oder gereizt keine Steigerung ins Einbeinige', () => {
    expect(live(state(), 14, () => null).join()).not.toContain('calf1bw')
    expect(live(state('ungeklaert'), 14, () => 0).join()).not.toContain('calf1bw')
    expect(live(state(), 14, () => 4).join()).not.toContain('calf1bw')
    const s = state(); live(s, 14, () => 1, i => (i % 2 ? 'schlechter' : 'gleich')); expect(tendonLevel(s, addDays(T, 13)).level).toBe(0)
  })
  test('akut oder starker Schmerz: Pause', () => { expect(live(state('akut'), 3, () => 0)).toEqual(['-', '-', '-']); expect(live(state(), 1, () => 7)).toEqual(['-']) })
  test('Spieltermin beschleunigt nie und Schmerz 0 gibt Sprünge nicht frei', () => {
    const a = state(), b = state(); b.events = [{ id: 'g', type: 'game', title: 'S', date: addDays(T, 10) }]
    live(a, 14, () => 0); live(b, 14, () => 0)
    for (let i = 0; i < 14; i++) expect(tendonLevel(b, addDays(T, i)).level).toBeLessThanOrEqual(tendonLevel(a, addDays(T, i)).level)
    expect(tendonPlan(b, addDays(T, 10))!.items).toHaveLength(0); expect(limitsFor(a, addDays(T, 5)).noImpact).toBe(true)
  })
  test('Einheiten enthalten den Sehnenblock statt der Wadenübung; danach normale Vorbeugung', () => {
    const s = state()
    for (const d of planRange(s, T, 28)) {
      const p = sessionFor(s, d, T); if (!p) continue
      const calf = p.items.filter(i => exById(i.exId).pattern === 'calf'), on = d.date <= s.tendon!.until
      expect(calf.every(i => (i.slot === 'tendon') === on)).toBe(true); if (on) expect(calf.length).toBeGreaterThan(0)
      if (on) expect(p.items.every(i => !exById(i.exId).impact)).toBe(true)
    }
  })
  test('Sehnenblock allein verbraucht die Krafteinheit nicht', () => {
    const s = state(), k = planRange(s, T, 7).map(d => d.kind); live(s, 1, () => 1); expect(planRange(s, T, 7).map(d => d.kind)).toEqual(k)
  })
  test('Stufen sind vollständig', () => { for (const l of LEVELS) for (const [id] of l.items) expect(exById(id).pattern).toBe('calf') })
})
test('Daten aus älteren Versionen bleiben erhalten, neue Felder überstehen das Backup', async () => {
  const s = fresh(); s.sessions = [log(T, 'bench', [[6, 40, 2]])]; s.settings.stepBarbell = 5
  const { places: _p, tendon: _t, tendonChecks: _c, ...old } = structuredClone(s)
  const n = normalize(old); expect(n).toEqual(s)
  n.places = { [T]: 'home' }; n.tendon = { start: T, until: addDays(T, 13) }; n.tendonChecks = [{ date: T, pain: 1, trend: 'gleich' }]
  expect((await readBackup(await makeBackup(n))).state).toEqual(n)
})
