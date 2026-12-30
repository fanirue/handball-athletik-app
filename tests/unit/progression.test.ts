import { describe, expect, test } from 'vitest'
import { exById } from '../../src/engine/exercises'
import { nextCalibrationWeight, prescribe, records } from '../../src/engine/progression'
import { base, log } from './helpers'
const D = '2027-01-11', sq = exById('backsquat')
const run = (sets: [number, number | null, number?][], o = {}, d = '2027-01-04') => { const s = base(); s.sessions = [log(d, 'backsquat', sets, { range: [6, 8], ...o })]; return prescribe(s, sq, [6, 8], 2, D) }
describe('Gewichte', () => {
  test('ohne Verlauf: vorsichtig herantasten', () => { const p = prescribe(base(), sq, [6, 8], 2, D); expect(p.calibrate).toBe(true); expect(p.weight).toBeGreaterThanOrEqual(20); expect(p.weight).toBeLessThan(72 * 0.6) })
  test('oberes Ziel mit Reserve: genau ein Schritt', () => { expect(run([[8, 80], [8, 80], [8, 80, 2]]).weight).toBe(82.5) })
  test('oberes Ziel ohne Reserve: halten', () => { expect(run([[8, 80], [8, 80, 0]]).weight).toBe(80) })
  test('Ziel geschafft: eine Wiederholung mehr', () => { const p = run([[6, 80], [6, 80, 2]]); expect([p.weight, p.target]).toEqual([80, 7]) })
  test('einmal verfehlt: halten', () => { expect(run([[6, 80], [4, 80, 0]]).weight).toBe(80) })
  test('zweimal verfehlt: weniger', () => {
    const s = base(); s.sessions = [log('2027-01-04', 'backsquat', [[5, 80], [4, 80, 0]]), log('2027-01-07', 'backsquat', [[5, 80], [5, 80, 0]])]
    expect(prescribe(s, sq, [6, 8], 2, D).weight).toBeLessThan(80); expect(prescribe(s, sq, [6, 8], 2, D).weight).toBeGreaterThanOrEqual(72)
  })
  test('schlechte Tagesform senkt den Leistungswert nicht', () => {
    const s = base(); s.sessions = [log('2027-01-04', 'backsquat', [[8, 80], [8, 80, 2]]), log('2027-01-07', 'backsquat', [[5, 70], [5, 70, 0]], { lowReadiness: true })]
    expect(prescribe(s, sq, [6, 8], 2, D).weight).toBe(82.5)
  })
  test('schmerzhafte Übung wird leichter', () => { expect(run([[8, 80], [8, 80, 3]], { painful: true }).weight).toBeLessThan(80) })
  test('nach Pause leichter', () => { expect(run([[8, 80], [8, 80, 3]], {}, '2026-12-20').weight).toBe(70) })
  test('Wechsel von A und B im Zwei-Wochen-Abstand senkt das Gewicht nicht', () => {
    const s = base(); s.sessions = [log('2026-12-28', 'backsquat', [[8, 80], [8, 80, 3]]), log('2027-01-04', 'deadlift', [[5, 90], [5, 90, 2]])]
    expect(prescribe(s, sq, [6, 8], 2, D).weight).toBe(82.5)
  })
  test('nie mehr als ein Schritt über dem letzten Gewicht', () => {
    for (let w = 20; w <= 140; w += 2.5) for (let reps = 1; reps <= 12; reps++) for (const rir of [0, 2, 5]) for (const range of [[4, 6], [6, 8], [8, 10]] as [number, number][]) {
      const s = base(); s.sessions = [log('2027-01-04', 'backsquat', [[reps, w, rir], [reps, w, rir]], { range })]
      for (const [r2, rr] of [[[4, 6], 3], [[6, 8], 2]] as [[number, number], number][]) expect(prescribe(s, sq, r2, rr, D).weight!).toBeLessThanOrEqual(w + 2.5)
    }
  })
  test('Herantasten reagiert in beide Richtungen', () => { const c = base().settings; expect(nextCalibrationWeight(sq, c, 40, 6, 2)).toBe(50); expect(nextCalibrationWeight(sq, c, 40, 2, 2)).toBe(40); expect(nextCalibrationWeight(sq, c, 40, 0, 2)).toBeLessThan(40) })
  test('Bestleistung', () => { const s = base(); s.sessions = [log('2027-01-04', 'backsquat', [[5, 80], [5, 85]])]; expect(records(s)[0].weight).toBe(85) })
})
