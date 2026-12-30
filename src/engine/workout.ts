import type { ActiveWorkout, Exercise, ExerciseLog, PlannedExercise, SessionLog, SessionPlan, Settings, State } from './types'
import type { ISODate } from './dates'
import { exById } from './exercises'
import { bodyStrength, calibrationStep, prescribe, usesWeight } from './progression'
import { isMain, srcFor } from './session'

/** Alle Schritte des geführten Trainings als reine Funktionen. Zeiten sind Zeitstempel, damit Unterbrechungen nichts verfälschen. */
const toLog = (it: PlannedExercise): ExerciseLog => ({
  exId: it.exId, slot: it.slot, target: it.target, range: it.reps, rirTarget: it.rir, calibrate: it.calibrate || undefined,
  sets: Array.from({ length: it.sets }, () => ({ reps: it.target, weight: it.weight, done: false })),
})
export function startWorkout(plan: SessionPlan, date: ISODate, id: string, now: number, o: { lowReadiness?: boolean; locationId?: string } = {}): ActiveWorkout {
  return {
    plan, index: 0, phase: plan.warmup.length ? 'warmup' : 'work', pausedMs: 0, warmChecked: [],
    log: { id, date, kind: plan.kind, title: plan.title, startedAt: now, deload: plan.deload || undefined, lowReadiness: o.lowReadiness || undefined, locationId: o.locationId, exercises: plan.items.map(toLog) },
  }
}
export const setIndex = (l: ExerciseLog) => l.sets.findIndex(s => !s.done)
export const isOver = (l: ExerciseLog) => !!l.skipped || l.sets.every(s => s.done)
export const doneSets = (a: ActiveWorkout) => a.log.exercises.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0)
export const totalSets = (a: ActiveWorkout) => a.log.exercises.reduce((n, e) => n + (e.skipped ? e.sets.filter(s => s.done).length : e.sets.length), 0)
/** Reserve abfragen: beim Herantasten nach jedem Satz, sonst nach dem letzten */
export function wantsRir(a: ActiveWorkout, i: number): boolean {
  const l = a.log.exercises[i], ex = exById(l.exId)
  if (ex.timed || ex.pattern === 'power' || ex.pattern === 'jump') return false
  // Ohne Gewicht zählt die Reserve bei den großen Kraftübungen
  if (!usesWeight(ex)) return bodyStrength(ex) && isMain(a.log.kind) && l.sets.every(s => s.done)
  return !!l.calibrate || l.sets.every(s => s.done)
}
export const lastDone = (l: ExerciseLog) => { let k = -1; l.sets.forEach((s, i) => { if (s.done) k = i }); return k }
const editLog = (a: ActiveWorkout, i: number, f: (l: ExerciseLog) => ExerciseLog): ActiveWorkout => ({ ...a, log: { ...a.log, exercises: a.log.exercises.map((l, j) => (j === i ? f(l) : l)) } })

export function completeSet(a: ActiveWorkout, reps: number, weight: number | null, now: number): ActiveWorkout {
  const i = a.index, k = setIndex(a.log.exercises[i])
  if (k < 0) return a
  const b = editLog(a, i, l => ({ ...l, sets: l.sets.map((s, j) => (j === k ? { ...s, reps, weight, done: true, at: now } : j > k ? { ...s, weight } : s)) }))
  const rest = b.log.exercises.every(isOver) ? 0 : a.plan.items[i].rest
  return { ...b, restUntil: now + rest * 1000, restTotal: rest }
}
export function rateSet(a: ActiveWorkout, i: number, rir: number, s: Settings): ActiveWorkout {
  return editLog(a, i, l => {
    const k = lastDone(l), ex = exById(l.exId), base = a.plan.items[i].sets
    if (k < 0) return l
    let sets = l.sets.map((x, j) => (j === k ? { ...x, rir } : x)).filter((x, j) => x.done || j < base)
    if (l.calibrate && usesWeight(ex) && sets[k].weight != null) {
      const { weight: w, reps } = calibrationStep(ex, s, sets[k].weight!, sets[k].reps, rir, l.rirTarget, l.target)
      sets = sets.map((x, j) => (j > k ? { ...x, weight: w, reps } : x))
      if (sets.every(x => x.done) && rir >= l.rirTarget + 2 && sets.length < 5) sets.push({ reps, weight: w, done: false })
    }
    return { ...l, sets }
  })
}
const nextOpen = (a: ActiveWorkout) => {
  const n = a.log.exercises.length
  for (let d = 0; d < n; d++) { const j = (a.index + d) % n; if (!isOver(a.log.exercises[j])) return j }
  return -1
}
export function advance(a: ActiveWorkout): ActiveWorkout {
  const j = nextOpen(a)
  return { ...a, restUntil: undefined, restTotal: undefined, ...(j < 0 ? { phase: 'summary' as const } : { index: j }) }
}
export function undoSet(a: ActiveWorkout): ActiveWorkout {
  return { ...editLog(a, a.index, l => { const k = lastDone(l), base = a.plan.items[a.index].sets; return { ...l, sets: l.sets.map((s, j) => (j === k ? { ...s, done: false, rir: undefined, at: undefined } : s)).filter((s, j) => s.done || j < Math.max(base, k + 1)) } }), restUntil: undefined, restTotal: undefined }
}
export const skipExercise = (a: ActiveWorkout, painful = false) => advance(editLog(a, a.index, l => ({ ...l, skipped: !l.sets.some(s => s.done) || undefined, sets: l.sets.some(s => s.done) ? l.sets.filter(s => s.done) : l.sets, painful: painful || l.painful })))
export function goTo(a: ActiveWorkout, i: number): ActiveWorkout {
  const l = a.log.exercises[i]
  return { ...(l.skipped ? editLog(a, i, x => ({ ...x, skipped: undefined })) : a), index: i, phase: 'work', restUntil: undefined, restTotal: undefined }
}
export function swapExercise(a: ActiveWorkout, state: State, ex: Exercise): ActiveWorkout {
  const i = a.index, old = a.plan.items[i], l = a.log.exercises[i], done = l.sets.filter(s => s.done).length
  const p = prescribe(state, ex, ex.reps, old.rir, a.log.date, { noIncrease: true })
  const item: PlannedExercise = { exId: ex.id, slot: old.slot, sets: Math.max(1, old.sets - done), reps: ex.reps, target: p.target, rir: old.rir, weight: p.weight, rest: ex.rest, calibrate: p.calibrate, lastWeight: p.lastWeight, lastReps: p.lastReps, why: [{ text: ex.benefit, kind: 'annahme', src: srcFor(ex) }, { text: 'Von dir getauscht.', kind: 'vorgabe' }] }
  const log = { ...toLog(item), swappedFrom: old.exId }
  const items = [...a.plan.items], logs = [...a.log.exercises]
  if (done) { logs[i] = { ...l, sets: l.sets.filter(s => s.done) }; items.splice(i + 1, 0, item); logs.splice(i + 1, 0, log) } else { items[i] = item; logs[i] = log }
  return { ...a, index: done ? i + 1 : i, plan: { ...a.plan, items }, log: { ...a.log, exercises: logs }, restUntil: undefined, restTotal: undefined }
}
export const pause = (a: ActiveWorkout, now: number): ActiveWorkout => (a.pausedAt ? a : { ...a, pausedAt: now })
export function resume(a: ActiveWorkout, now: number): ActiveWorkout {
  if (!a.pausedAt) return a
  const d = now - a.pausedAt
  return { ...a, pausedAt: undefined, pausedMs: a.pausedMs + d, restUntil: a.restUntil && a.restUntil + d }
}
export function elapsedMin(a: ActiveWorkout, now: number): number {
  const last = Math.max(a.log.startedAt, ...a.log.exercises.flatMap(e => e.sets.map(s => s.at ?? 0)))
  // Wer die App vergisst zu beenden, bekommt keine stundenlange Einheit gutgeschrieben
  const end = Math.min(a.pausedAt ?? now, Math.max(last, a.log.startedAt) + 20 * 60000)
  return Math.max(1, Math.round((end - a.log.startedAt - a.pausedMs) / 60000))
}
export function finish(a: ActiveWorkout, now: number, o: { rpe?: number; note?: string; minutes?: number }): SessionLog {
  return { ...a.log, endedAt: now, minutes: o.minutes ?? elapsedMin(a, now), rpe: o.rpe, note: o.note || undefined, warmupDone: a.warmChecked.length >= a.plan.warmup.length, exercises: a.log.exercises.map(l => (l.sets.some(s => s.done) ? l : { ...l, skipped: true })) }
}
