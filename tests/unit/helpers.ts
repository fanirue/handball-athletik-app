import { defaultState } from '../../src/data/defaults'
import type { SessionLog, State } from '../../src/engine/types'
export function base(today = '2026-12-30'): State {
  const s = defaultState(today)
  s.onboarded = true
  s.profile.gameMinutes = 60; s.profile.maxMinutes = 120
  s.events = [
    { id: 'mi', type: 'handball', title: 'Handball', date: '2026-12-02', weekly: 1, time: '20:15', duration: 90 },
    { id: 'fr', type: 'handball', title: 'Handball', date: '2026-12-04', weekly: 1, time: '20:15', duration: 90 },
  ]
  s.weights = [{ date: today, kg: 72 }]
  return s
}
export function log(date: string, exId: string, sets: [number, number | null, number?][], o: Partial<SessionLog> & { range?: [number, number]; target?: number; rir?: number; calibrate?: boolean; painful?: boolean } = {}): SessionLog {
  const { range = [6, 8], target = range[0], rir = 2, calibrate, painful, ...rest } = o
  return {
    id: date + exId, date, kind: 'FULL_A', title: 'x', startedAt: Date.parse(date), endedAt: Date.parse(date) + 3600000, minutes: 50, rpe: 6,
    exercises: [{ exId, slot: 'x', target, range, rirTarget: rir, calibrate, painful, sets: sets.map(([reps, weight, r]) => ({ reps, weight, rir: r, done: true })) }], ...rest,
  }
}
