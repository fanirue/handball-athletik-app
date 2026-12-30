import { expect, test } from 'vitest'
import { addDays } from '../../src/engine/dates'
import { planRange, sessionFor } from '../../src/engine/planner'
import { exById } from '../../src/engine/exercises'
import { usesWeight } from '../../src/engine/progression'
import * as W from '../../src/engine/workout'
import { base } from './helpers'
/** Simulierter Spieler mit echter Maximalkraft: Findet die App passende Gewichte und bleibt sie sicher? */
const ONE: Record<string, number> = { backsquat: 110, bench: 80, deadlift: 135, latpull: 85, cablerow: 75, bulgarian: 26, landmine: 50, dbrow: 40, legcurl: 60 }
test('Gewichte nähern sich der wahren Leistung, ohne zu überfordern', () => {
  const s = base('2027-01-04'), hist: Record<string, number[]> = {}; let fails = 0, sets = 0
  for (let i = 0; i < 26 * 7; i++) {
    const d = addDays('2027-01-04', i), day = planRange(s, d, 7)[0]; if (!day.kind) continue
    const plan = sessionFor(s, day, d)!; let a: ReturnType<typeof W.startWorkout> = { ...W.startWorkout(plan, d, d, Date.parse(d), {}), phase: 'work' }, t = Date.parse(d)
    for (let g = 0; g < 200 && a.phase === 'work'; g++) {
      const l = a.log.exercises[a.index], q = l.sets[W.setIndex(l)], ex = exById(l.exId), max = ONE[ex.id] && ONE[ex.id] * (1 + 0.15 * (i / 365))
      let reps = q.reps, rir = l.rirTarget
      if (max && q.weight) { const can = Math.floor(30 * (max / q.weight - 1)); reps = Math.min(q.reps, Math.max(0, can)); rir = Math.max(0, Math.min(6, can - reps)); sets++; if (reps < q.reps) fails++ }
      a = W.completeSet(a, reps, q.weight, (t += 120000)); if (W.wantsRir(a, a.index)) a = W.rateSet(a, a.index, rir, s.settings); a = W.advance(a)
    }
    const f = W.finish(a, t, { rpe: 6 }); s.sessions.push(f)
    for (const e of f.exercises) if (ONE[e.exId] && usesWeight(exById(e.exId))) (hist[e.exId] ??= []).push(e.sets.at(-1)!.weight! / (ONE[e.exId] * (1 + 0.15 * (i / 365))))
  }
  for (const [k, v] of Object.entries(hist)) console.log(k, v.map(x => Math.round(x * 100)).join(' '))
  console.log('verfehlt', fails, 'von', sets)
  expect(fails / sets).toBeLessThan(0.05)
  for (const [k, v] of Object.entries(hist)) if (v.length > 8) { const late = v.slice(5).sort((a, b) => a - b); expect(late[Math.floor(late.length / 2)], k).toBeGreaterThan(0.62); expect(Math.max(...v), k).toBeLessThan(0.93) }
})
