import type { Exercise, ExerciseLog, SessionLog, Settings, State } from './types'
import { addDays, diffDays, type ISODate } from './dates'
import { exById } from './exercises'

export const e1rm = (w: number, reps: number, rir = 0) => w * (1 + (reps + rir) / 30)
export const weightFor = (max: number, reps: number, rir: number) => max / (1 + (reps + rir) / 30)
export const stepFor = (ex: Exercise, s: Settings) =>
  ex.load === 'barbell' ? s.stepBarbell : ex.load === 'dumbbell' ? s.stepDumbbell : ex.load === 'medball' ? 1 : s.stepCable
export const usesWeight = (ex: Exercise) => ex.load !== 'body' && ex.load !== 'band'
export const roundTo = (w: number, step: number) => Math.round(Math.round(w / step) * step * 100) / 100
export const roundDown = (w: number, step: number) => Math.round(Math.floor(w / step + 1e-9) * step * 100) / 100
const minWeight = (ex: Exercise, s: Settings) => (ex.load === 'barbell' ? s.barKg : stepFor(ex, s))

export interface HistoryItem { date: ISODate; log: ExerciseLog; session: SessionLog }
export function historyOf(state: State, exId: string): HistoryItem[] {
  return state.sessions
    .filter(s => s.endedAt)
    .flatMap(s => s.exercises.filter(x => x.exId === exId && !x.skipped && x.sets.some(t => t.done)).map(log => ({ date: s.date, log, session: s })))
    .sort((a, b) => a.date.localeCompare(b.date) || a.session.startedAt - b.session.startedAt)
}
/** RIR einer Übung: der niedrigste angegebene Wert, sonst das Ziel. */
export const rirOf = (l: ExerciseLog) => {
  const v = l.sets.filter(s => s.done && s.rir != null).map(s => s.rir!)
  return v.length ? Math.min(...v) : l.rirTarget
}
export function bestE1rm(l: ExerciseLog): number {
  const ex = exById(l.exId)
  if (!usesWeight(ex) || ex.timed) return 0
  // Angaben zur Reserve über 5 sind ungenau und werden gedeckelt
  return Math.max(0, ...l.sets.filter(s => s.done && s.weight && s.reps > 0 && s.reps <= 12).map(s => e1rm(s.weight!, s.reps, Math.min(s.rir ?? 0, 5))))
}

export interface Prescription {
  weight: number | null; target: number; calibrate: boolean; note: string; lastWeight: number | null; lastReps?: number
}
export function bodyWeight(state: State): number {
  return [...state.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.kg ?? 75
}

/** Längste Lücke ohne Krafttraining zwischen zwei Daten */
function longestBreak(state: State, from: ISODate, to: ISODate): number {
  const d = [from, ...new Set(state.sessions.filter(x => x.endedAt && x.kind !== 'PREV' && x.kind !== 'REGEN' && x.date > from && x.date < to).map(x => x.date)), to].sort()
  return Math.max(...d.slice(1).map((x, i) => diffDays(d[i], x)))
}

/** Doppelte Progression: erst Wiederholungen, dann der kleinste Gewichtsschritt. */
export function prescribe(state: State, ex: Exercise, range: [number, number], rir: number, date: ISODate, opts: { noIncrease?: boolean } = {}): Prescription {
  const [lo, hi] = range
  const hist = historyOf(state, ex.id).filter(h => h.date < date || (h.date === date))
  const s = state.settings
  const step = stepFor(ex, s)
  const last = hist.at(-1)
  if (!last) {
    if (!usesWeight(ex)) return { weight: null, target: lo, calibrate: false, note: 'Erste Einheit: sauber und mit Reserve arbeiten.', lastWeight: null }
    const start = Math.max(minWeight(ex, s), roundDown(bodyWeight(state) * (ex.startBW ?? 0.1) * 0.9, step))
    return { weight: start, target: lo, calibrate: true, note: 'Herantasten: Beginne leicht. Die App passt nach jedem Satz an.', lastWeight: null }
  }
  const doneSets = last.log.sets.filter(x => x.done)
  const lastW = doneSets.at(-1)?.weight ?? null
  const lastReps = Math.min(...doneSets.map(x => x.reps))
  const base = { lastWeight: lastW, lastReps, calibrate: false }
  if (!usesWeight(ex) || lastW == null) {
    const up = doneSets.every(x => x.reps >= last.log.target) && rirOf(last.log) >= rir && !last.log.painful && !opts.noIncrease
    const inc = ex.timed ? 5 : 1
    return { ...base, weight: null, target: Math.max(lo, Math.min(hi, up ? last.log.target + inc : last.log.target)), note: up ? 'Etwas mehr als beim letzten Mal.' : 'Umfang halten.' }
  }
  // Entscheidend ist die Pause vom Krafttraining insgesamt, nicht der Abstand zwischen zwei gleichen Übungen.
  // Sonst würde das Gewicht sinken, nur weil sich Ganzkörper A und B abwechseln.
  const since = diffDays(last.date, date)
  const gap = longestBreak(state, last.date, date)
  if (gap >= 14 || since >= 42) {
    const f = gap >= 42 ? 0.75 : gap >= 28 ? 0.8 : 0.9
    return { ...base, weight: Math.max(minWeight(ex, s), roundDown(lastW * f, step)), target: lo, note: gap >= 14 ? `Wiedereinstieg nach ${gap} Tagen Pause mit weniger Gewicht.` : `Übung zuletzt vor ${since} Tagen: etwas leichter beginnen.` }
  }
  // Tagesformschwache, schmerzhafte und Entlastungs-Einheiten senken den Leistungswert nicht
  const valid = hist.filter(h => !h.session.lowReadiness && !h.session.deload && !h.log.painful)
  // „Kurz und frisch“ hält die Kraft nur. Maßstab für Steigerungen ist die letzte normale Einheit, möglichst mit gleichem Schema.
  const scheme = (h: HistoryItem) => Math.abs(h.log.range[1] - hi) <= 1 && Math.abs(h.log.rirTarget - rir) <= 1
  const full = valid.filter(h => h.session.kind !== 'SHORT')
  const recent = full.filter(h => diffDays(h.date, date) <= 42)
  const ref = recent.filter(h => scheme(h) && h.date >= addDays(recent.at(-1)!.date, -21)).at(-1) ?? full.at(-1) ?? valid.at(-1) ?? last
  const refSets = ref.log.sets.filter(x => x.done)
  const refW = refSets.at(-1)?.weight ?? lastW
  const sameScheme = scheme(ref)
  if (!sameScheme) {
    const max = bestE1rm(ref.log)
    if (max > 0) {
      // Umrechnung in ein anderes Schema, nie über das zuletzt bewegte Gewicht plus einen Schritt hinaus
      const w = Math.min(roundDown(weightFor(max, lo, rir), step), refW + step)
      return { ...base, weight: Math.max(minWeight(ex, s), opts.noIncrease ? Math.min(w, refW) : w), target: lo, note: 'Aus deiner letzten Leistung umgerechnet.' }
    }
  }
  const enough = refSets.length >= Math.min(2, ref.log.sets.length)
  const allHi = enough && refSets.every(x => x.reps >= ref.log.range[1])
  const allTarget = enough && refSets.every(x => x.reps >= ref.log.target)
  const r = rirOf(ref.log)
  if (last.log.painful) return { ...base, weight: Math.max(minWeight(ex, s), roundDown(lastW * 0.9, step)), target: lo, note: 'Letztes Mal schmerzhaft, deshalb leichter.' }
  if (allHi && r >= rir && !opts.noIncrease)
    return { ...base, weight: refW + step, target: lo, note: `Alle Sätze mit ${ref.log.range[1]} Wiederholungen geschafft: ein Schritt mehr.` }
  if (r >= rir + (ref.log.calibrate ? 2 : 3) && allTarget && !opts.noIncrease)
    return { ...base, weight: refW + step, target: lo, note: 'Zuletzt war noch viel Reserve.' }
  if (allTarget && r >= rir)
    return { ...base, weight: refW, target: Math.min(hi, opts.noIncrease ? Math.max(lo, ref.log.target) : Math.max(lo, Math.min(...refSets.map(x => x.reps)) + 1)), note: 'Gleiches Gewicht, eine Wiederholung mehr.' }
  const failed = (h: HistoryItem) => {
    const d = h.log.sets.filter(x => x.done)
    return d.length > 0 && (d.some(x => x.reps < h.log.range[0]) || (rirOf(h.log) < h.log.rirTarget - 1))
  }
  const lastTwo = (full.length ? full : valid).slice(-2)
  if (lastTwo.length === 2 && lastTwo.every(failed) && lastTwo[0].log.sets.at(-1)?.weight === refW)
    return { ...base, weight: Math.max(minWeight(ex, s), Math.min(refW - step, roundDown(refW * 0.93, step))), target: lo, note: 'Zweimal zu schwer: etwas weniger Gewicht.' }
  return { ...base, weight: refW, target: Math.max(lo, Math.min(hi, ref.log.target)), note: 'Gewicht halten und sauber festigen.' }
}

/** Anpassung während des Herantastens, direkt nach einem Satz. */
export function nextCalibrationWeight(ex: Exercise, s: Settings, w: number, rir: number, rirTarget: number): number {
  const step = stepFor(ex, s)
  if (rir >= 6) return Math.max(w + step, roundDown(w * 1.25, step))
  if (rir >= rirTarget + 3) return Math.max(w + step, roundDown(w * 1.15, step))
  if (rir >= rirTarget + 1) return w + step
  if (rir < rirTarget) return Math.max(minWeight(ex, s), Math.min(w - step, roundDown(w * 0.93, step)))
  return w
}

export interface Record { exId: string; date: ISODate; e1rm: number; weight: number; reps: number }
export function records(state: State): Record[] {
  const best = new Map<string, Record>()
  for (const s of state.sessions) if (s.endedAt) for (const l of s.exercises) {
    const ex = exById(l.exId)
    if (!usesWeight(ex) || ex.timed || l.skipped) continue
    for (const t of l.sets) if (t.done && t.weight && t.reps > 0 && t.reps <= 12) {
      const v = e1rm(t.weight, t.reps, 0), b = best.get(l.exId)
      if (!b || v > b.e1rm + 0.01) best.set(l.exId, { exId: l.exId, date: s.date, e1rm: v, weight: t.weight, reps: t.reps })
    }
  }
  return [...best.values()]
}
export function strengthSeries(state: State, exId: string) {
  return historyOf(state, exId).map(h => ({ date: h.date, value: Math.round(bestE1rm(h.log) * 10) / 10 })).filter(x => x.value > 0)
}

/** Belastungseinheiten: Anstrengung × Minuten (sRPE) */
export function loadOn(state: State, d: ISODate, planned: { game: boolean; handball: number }): number {
  let v = 0
  for (const s of state.sessions) if (s.date === d && s.endedAt) v += (s.rpe ?? 6) * (s.minutes ?? 45)
  const logged = state.loads.filter(l => l.date === d)
  if (logged.length) v += logged.reduce((a, l) => a + l.minutes * l.rpe, 0)
  else {
    if (planned.game) v += (state.profile.gameMinutes + 10) * 8
    v += planned.handball * 6
  }
  return v
}
export const lastTrainingDate = (state: State, before: ISODate) =>
  state.sessions.filter(s => s.endedAt && s.date < before && s.kind !== 'PREV' && s.kind !== 'REGEN').map(s => s.date).sort().at(-1)
export const daysAgo = (d: ISODate, n: number) => addDays(d, -n)
