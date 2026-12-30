import { expect, test } from 'vitest'
import * as W from '../../src/engine/workout'
import { planRange, sessionFor } from '../../src/engine/planner'
import { exById } from '../../src/engine/exercises'
import { alternatives, equipFor } from '../../src/engine/session'
import { base } from './helpers'
const T = '2027-01-04'
const start = () => { const s = base(); const d = planRange(s, T, 7).find(x => x.kind?.startsWith('FULL'))!; return { s, a: W.startWorkout(sessionFor(s, d, T)!, T, 'w', 1000) } }
test('kompletter Ablauf bis zur Zusammenfassung', () => {
  let { a } = start(); a = { ...a, phase: 'work' }; let t = 1000, n = 0
  while (a.phase === 'work' && n++ < 100) { const l = a.log.exercises[a.index], q = l.sets[W.setIndex(l)]; a = W.completeSet(a, q.reps, q.weight, (t += 60000)); a = W.advance(a) }
  expect(a.phase).toBe('summary'); expect(W.doneSets(a)).toBe(W.totalSets(a)); const f = W.finish(a, t, { rpe: 7 }); expect(f.minutes).toBe(W.doneSets(a)); expect(f.exercises.every(e => !e.skipped)).toBe(true)
})
test('Herantasten: leichter Satz erhöht, Korrektur rechnet neu, höchstens fünf Sätze', () => {
  const { s, a: a0 } = start(); let a: typeof a0 = { ...a0, phase: 'work' }
  a = { ...a, index: a.log.exercises.findIndex(e => e.calibrate && exById(e.exId).load === 'barbell') }
  const w = a.log.exercises[a.index].sets[0].weight!, base0 = a.plan.items[a.index].sets
  a = W.completeSet(a, 6, w, 2000); a = W.rateSet(a, a.index, 6, s.settings); const hi = a.log.exercises[a.index].sets[1].weight!
  expect(hi).toBeGreaterThan(w); a = W.rateSet(a, a.index, 0, s.settings); expect(a.log.exercises[a.index].sets[1].weight!).toBeLessThan(w)
  for (let i = 0; i < 9 && W.setIndex(a.log.exercises[a.index]) >= 0; i++) { const l = a.log.exercises[a.index]; a = W.completeSet(a, 6, l.sets[W.setIndex(l)].weight, 3000 + i); a = W.rateSet(a, a.index, 6, s.settings) }
  expect(a.log.exercises[a.index].sets.length).toBe(5)
  a = W.rateSet(W.undoSet({ ...a }), a.index, 2, s.settings); expect(a.log.exercises[a.index].sets.length).toBeGreaterThanOrEqual(base0)
})
test('Pause verschiebt den Timer und zählt nicht als Trainingszeit', () => {
  let { a } = start(); a = { ...a, phase: 'work' }; a = W.completeSet(a, 5, 20, 61000); const r = a.restUntil!
  a = W.resume(W.pause(a, 70000), 670000); expect(a.restUntil).toBe(r + 600000); expect(W.elapsedMin(a, 670000)).toBe(1)
  expect(W.elapsedMin(a, 9e9)).toBeLessThan(25)
})
test('Tauschen mit und ohne erledigte Sätze', () => {
  const { s, a: a0 } = start(); let a: typeof a0 = { ...a0, phase: 'work', index: 1 }
  const alt = alternatives(s, a.log.exercises[1].exId, T, equipFor(s, 'gym'))[0], n = a.plan.items.length
  const x = W.swapExercise(a, s, alt); expect(x.plan.items).toHaveLength(n); expect(x.log.exercises[1].exId).toBe(alt.id)
  a = W.advance(W.completeSet(a, 5, 20, 1)); const y = W.swapExercise(a, s, alt); expect(y.plan.items).toHaveLength(n + 1); expect(y.index).toBe(2); expect(y.log.exercises).toHaveLength(n + 1)
})
test('Auslassen und Zurückspringen', () => {
  let { a } = start(); a = { ...a, phase: 'work' }; a = W.skipExercise(a, true); expect(a.index).toBe(1); expect(a.log.exercises[0]).toMatchObject({ skipped: true, painful: true })
  a = W.goTo(a, 0); expect(a.log.exercises[0].skipped).toBeUndefined()
  for (let i = 0; i < 20 && a.phase === 'work'; i++) a = W.skipExercise(a); expect(a.phase).toBe('summary')
})
