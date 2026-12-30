import type { Exercise, ExerciseLog, SessionLog, Settings, State } from './types'
import { addDays, diffDays, type ISODate } from './dates'
import { exById } from './exercises'

export const e1rm = (w: number, reps: number, rir = 0) => w * (1 + (reps + rir) / 30)
export const weightFor = (max: number, reps: number, rir: number) => max / (1 + (reps + rir) / 30)
export const stepFor = (ex: Exercise, s: Settings) =>
  // Beim Drücken im Eck liegen nur auf einem Ende Scheiben
  ex.load === 'barbell' ? (ex.id === 'landmine' ? s.stepBarbell / 2 : s.stepBarbell) : ex.load === 'dumbbell' ? s.stepDumbbell : ex.load === 'medball' ? 1 : s.stepCable
export const usesWeight = (ex: Exercise) => ex.load !== 'body' && ex.load !== 'band'
export const roundTo = (w: number, step: number) => Math.round(Math.round(w / step) * step * 100) / 100
export const roundDown = (w: number, step: number) => Math.round(Math.floor(w / step + 1e-9) * step * 100) / 100
/** Langhantelgewichte zählen ab der Stange, damit jedes vorgeschlagene Gewicht auflegbar ist. */
export const gridDown = (ex: Exercise, s: Settings, w: number) => (ex.load === 'barbell' ? Math.max(s.barKg, s.barKg + roundDown(w - s.barKg, stepFor(ex, s))) : roundDown(w, stepFor(ex, s)))
const gridUp = (ex: Exercise, s: Settings, w: number) => (ex.load === 'barbell' ? Math.max(s.barKg, gridDown(ex, s, w + 0.001) + stepFor(ex, s)) : w + stepFor(ex, s))
/** Übungen ohne Gewicht, bei denen die Reserve etwas aussagt */
export const bodyStrength = (ex: Exercise) => !usesWeight(ex) && !ex.timed && ['squat', 'single', 'hinge', 'hamstring', 'pushH', 'pushV', 'pullH', 'pullV'].includes(ex.pattern)
const isPower = (ex: Exercise) => ex.pattern === 'power' || ex.pattern === 'jump'
/** Großer Gewichtssprung: Dann steigen zuerst die Wiederholungen, bis das nächste Gewicht sicher machbar ist. */
export const coarse = (ex: Exercise, s: Settings, w: number) => ex.load === 'barbell' && !isPower(ex) && s.stepBarbell >= 5 && stepFor(ex, s) / w > 0.07
const repsAt = (max: number, w: number, rir: number) => Math.floor(30 * (max / w - 1) + 1e-6) - rir
const de = (n: number) => String(n).replace('.', ',')
const lowest = (lo: number) => Math.max(3, lo - 2)
const repCap = (ex: Exercise, s: Settings, w: number) => (ex.pattern === 'hinge' ? 12 : w <= s.barKg ? 20 : 15)
/** Wurde diese Übung zuletzt am oberen Ziel geschafft? */
export function mastered(state: State, exId: string): boolean {
  const h = historyOf(state, exId).filter(x => !x.log.painful).at(-1), hi = exById(exId).reps[1]
  if (!h) return false
  const d = h.log.sets.filter(x => x.done)
  return d.length >= Math.min(2, h.log.sets.length) && d.every(x => x.reps >= hi)
}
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
/** Mit großen Scheiben sind höhere Wiederholungszahlen normal, sonst wird die Schätzung über 12 ungenau. */
const maxReps = (ex: Exercise) => (ex.load === 'barbell' ? 15 : 12)
export function bestE1rm(l: ExerciseLog): number {
  const ex = exById(l.exId)
  if (!usesWeight(ex) || ex.timed) return 0
  // Angaben zur Reserve über 5 sind ungenau und werden gedeckelt
  return Math.max(0, ...l.sets.filter(s => s.done && s.weight && s.reps > 0 && s.reps <= maxReps(ex)).map(s => e1rm(s.weight!, s.reps, Math.min(s.rir ?? 0, 5))))
}

export interface Prescription {
  weight: number | null; target: number; calibrate: boolean; note: string; lastWeight: number | null; lastReps?: number
}
export function bodyWeight(state: State): number {
  return [...state.weights].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.kg ?? 75
}

/** Längste Lücke ohne Training mit Gewichten. Einheiten nur mit Körpergewicht halten die schweren Übungen nicht vollständig. */
function longestBreak(state: State, from: ISODate, to: ISODate): number {
  const d = [from, ...new Set(state.sessions.filter(x => x.endedAt && x.kind !== 'PREV' && x.kind !== 'REGEN' && x.kind !== 'TENDON' && x.date > from && x.date < to && x.exercises.some(l => l.sets.some(q => q.done && q.weight))).map(x => x.date)), to].sort()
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
    const start = Math.max(minWeight(ex, s), gridDown(ex, s, bodyWeight(state) * (ex.startBW ?? 0.1) * 0.9))
    return { weight: start, target: lo, calibrate: true, note: 'Herantasten: Beginne leicht. Die App passt nach jedem Satz an.', lastWeight: null }
  }
  const doneSets = last.log.sets.filter(x => x.done)
  const lastW = doneSets.at(-1)?.weight ?? null
  const lastReps = Math.min(...doneSets.map(x => x.reps))
  const base = { lastWeight: lastW, lastReps, calibrate: false }
  if (!usesWeight(ex) || lastW == null) {
    const up = doneSets.every(x => x.reps >= last.log.target) && rirOf(last.log) >= rir && !last.log.painful && !opts.noIncrease
    const inc = ex.timed ? 5 : rirOf(last.log) >= rir + 3 ? 3 : 1
    const from = ex.timed ? last.log.target : Math.max(last.log.target, lastReps)
    return { ...base, weight: null, target: Math.max(lo, Math.min(hi, up ? from + inc : last.log.target)), note: up ? 'Etwas mehr als beim letzten Mal.' : 'Umfang halten.' }
  }
  // Entscheidend ist die Pause vom Krafttraining insgesamt, nicht der Abstand zwischen zwei gleichen Übungen.
  // Sonst würde das Gewicht sinken, nur weil sich Ganzkörper A und B abwechseln.
  const since = diffDays(last.date, date)
  const gap = longestBreak(state, last.date, date)
  const lo2 = lowest(lo)
  if ((gap >= 14 || since >= 42) && coarse(ex, s, lastW) && !last.log.painful) {
    // Statt eine ganze Scheibe abzuziehen, erst die Wiederholungen senken
    const max = capacity(last.log) * (gap >= 42 ? 0.75 : gap >= 28 ? 0.8 : 0.9)
    let w = gridDown(ex, s, lastW)
    while (w > s.barKg && repsAt(max, w, rir) < lo2) w = gridDown(ex, s, w - 0.01)
    return { ...base, weight: w, target: Math.max(lo2, Math.min(hi, repsAt(max, w, rir))), note: 'Wiedereinstieg: leichter als zuletzt.' }
  }
  if (gap >= 14 || since >= 42) {
    const f = gap >= 42 ? 0.75 : gap >= 28 ? 0.8 : 0.9
    return { ...base, weight: Math.max(minWeight(ex, s), gridDown(ex, s, lastW * f)), target: lo, note: gap >= 14 ? `Wiedereinstieg nach ${gap} Tagen ohne Gewichte mit weniger Gewicht.` : `Übung zuletzt vor ${since} Tagen: etwas leichter beginnen.` }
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
  if (last.log.painful) return { ...base, weight: Math.max(minWeight(ex, s), gridDown(ex, s, lastW * 0.9)), target: lo, note: 'Letztes Mal schmerzhaft, deshalb leichter.' }
  if (coarse(ex, s, refW)) return { ...base, ...coarseNext(ex, s, ref, full.length ? full : valid, refW, range, rir, !!opts.noIncrease) }
  const up = isPower(ex) && ex.load === 'barbell' && s.stepBarbell >= 5 && gridUp(ex, s, refW) > Math.max(refW, bodyWeight(state) * (ex.startBW ?? 0.3) * 1.5) ? refW : gridUp(ex, s, refW)
  const sameScheme = scheme(ref)
  if (!sameScheme) {
    const max = bestE1rm(ref.log)
    if (max > 0) {
      // Umrechnung in ein anderes Schema, nie über das zuletzt bewegte Gewicht plus einen Schritt hinaus
      const w = Math.min(gridDown(ex, s, weightFor(max, lo, rir)), up)
      return { ...base, weight: Math.max(minWeight(ex, s), opts.noIncrease ? Math.min(w, refW) : w), target: lo, note: 'Aus deiner letzten Leistung umgerechnet.' }
    }
  }
  const enough = refSets.length >= Math.min(2, ref.log.sets.length)
  const allHi = enough && refSets.every(x => x.reps >= ref.log.range[1])
  const allTarget = enough && refSets.every(x => x.reps >= ref.log.target)
  const r = rirOf(ref.log)
  if (allHi && r >= rir && !opts.noIncrease)
    return { ...base, weight: up, target: up > refW ? lo : hi, note: up === refW ? 'Gewicht halten und so schnell wie möglich bewegen.' : `Alle Sätze mit ${ref.log.range[1]} Wiederholungen geschafft: ein Schritt mehr.` }
  if (r >= rir + (ref.log.calibrate ? 2 : 3) && allTarget && !opts.noIncrease)
    return { ...base, weight: up, target: lo, note: 'Zuletzt war noch viel Reserve.' }
  if (allTarget && r >= rir)
    return { ...base, weight: refW, target: Math.min(hi, opts.noIncrease ? Math.max(lo, ref.log.target) : Math.max(lo, Math.min(...refSets.map(x => x.reps)) + 1)), note: 'Gleiches Gewicht, eine Wiederholung mehr.' }
  const lastTwo = (full.length ? full : valid).slice(-2)
  if (lastTwo.length === 2 && lastTwo.every(failed) && lastTwo[0].log.sets.at(-1)?.weight === refW)
    return { ...base, weight: Math.max(minWeight(ex, s), Math.min(refW - step, gridDown(ex, s, refW * 0.93))), target: lo, note: 'Zweimal zu schwer: etwas weniger Gewicht.' }
  return { ...base, weight: refW, target: Math.max(lo, Math.min(hi, ref.log.target)), note: 'Gewicht halten und sauber festigen.' }
}

const failed = (h: HistoryItem) => {
  const d = h.log.sets.filter(x => x.done)
  return d.length > 0 && (d.some(x => x.reps < Math.min(h.log.range[0], h.log.target)) || (rirOf(h.log) < h.log.rirTarget - 1))
}
/** Geschätzte Maximalkraft aus der ganzen Übung, hier auch mit hohen Wiederholungszahlen */
function capacity(l: ExerciseLog): number {
  const d = l.sets.filter(x => x.done && x.weight && x.reps > 0)
  const rated = d.some(x => x.rir != null)
  return Math.max(0, ...d.map((x, i) => e1rm(x.weight!, x.reps, Math.min(x.rir ?? (!rated && i === d.length - 1 ? l.rirTarget : 0), 5))))
}
function coarseNext(ex: Exercise, s: Settings, ref: HistoryItem, list: HistoryItem[], refW: number, [lo, hi]: [number, number], rir: number, hold: boolean): Pick<Prescription, 'weight' | 'target' | 'note'> {
  const l = ref.log, d = l.sets.filter(x => x.done), max = capacity(l), next = gridUp(ex, s, refW), low = lowest(lo), cap = repCap(ex, s, refW)
  const least = Math.min(...d.map(x => x.reps)), r = rirOf(l)
  const good = d.length >= Math.min(2, l.sets.length) && d.every(x => x.reps >= Math.min(l.target, cap)) && r >= l.rirTarget
  // Neues Gewicht erst, wenn die gezeigte Leistung mindestens die untere Wiederholungszahl mit Reserve hergibt
  if (!hold && (good || l.calibrate) && repsAt(max, next, rir) >= low)
    return { weight: next, target: Math.min(hi, repsAt(max, next, rir)), note: `Genug Reserve für den Sprung auf ${de(next)} kg, dafür mit weniger Wiederholungen.` }
  const w = gridDown(ex, s, refW)
  const two = list.slice(-2)
  if (w > s.barKg && ((two.length === 2 && two.every(failed) && two.every(h => h.log.sets.at(-1)?.weight === refW)) || repsAt(max, w, rir) < 1)) {
    const down = gridDown(ex, s, w - 0.01)
    return { weight: down, target: Math.max(low, Math.min(cap, repsAt(max, down, rir))), note: 'Zuletzt zu schwer: eine Stufe leichter, dafür mehr Wiederholungen.' }
  }
  const can = Math.max(low, Math.min(cap, repsAt(max, w, rir)))
  if (hold) return { weight: w, target: Math.min(can, Math.max(low, least)), note: 'Gewicht halten, nichts erzwingen.' }
  if (good && least < cap) return { weight: w, target: Math.min(cap, Math.max(least + 1, Math.min(can, least + 2))), note: `Der nächste Schritt wäre mit ${de(stepFor(ex, s))} kg groß. Deshalb erst mehr Wiederholungen.` }
  if (good) return { weight: w, target: cap, note: `Für ${de(next)} kg fehlt noch Reserve. Du kannst die Übung auch gegen eine mit Kurzhanteln tauschen, dort sind die Schritte kleiner.` }
  return { weight: w, target: Math.min(can, Math.max(low, Math.min(cap, l.target))), note: 'Gewicht halten und sauber festigen.' }
}

/** Anpassung während des Herantastens, direkt nach einem Satz. */
export function nextCalibrationWeight(ex: Exercise, s: Settings, w: number, rir: number, rirTarget: number): number {
  const step = stepFor(ex, s)
  if (rir >= 6) return Math.max(gridUp(ex, s, w), gridDown(ex, s, w * 1.25))
  if (rir >= rirTarget + 3) return Math.max(gridUp(ex, s, w), gridDown(ex, s, w * 1.15))
  if (rir >= rirTarget + 1) return gridUp(ex, s, w)
  if (rir < rirTarget) return Math.max(minWeight(ex, s), Math.min(w - step, gridDown(ex, s, w * 0.93)))
  return w
}

/** Nächster Satz beim Herantasten: Gewicht und Wiederholungen */
export function calibrationStep(ex: Exercise, s: Settings, w: number, reps: number, rir: number, rirTarget: number, target: number): { weight: number; reps: number } {
  const next = gridUp(ex, s, w)
  if (!coarse(ex, s, w)) return { weight: nextCalibrationWeight(ex, s, w, rir, rirTarget), reps: target }
  const max = e1rm(w, reps, Math.min(rir, 5)), low = lowest(target)
  if (rir > rirTarget && repsAt(max, next, rirTarget) >= low) return { weight: next, reps: Math.min(target, repsAt(max, next, rirTarget)) }
  if (rir < rirTarget) {
    const can = repsAt(max, w, rirTarget)
    if (can < low && w > s.barKg) { const d = gridDown(ex, s, w - 0.01); return { weight: d, reps: Math.max(low, Math.min(repCap(ex, s, d), repsAt(max, d, rirTarget))) } }
    return { weight: w, reps: Math.max(low, can) }
  }
  // Der nächste Schritt wäre zu groß: mit gleichem Gewicht und mehr Wiederholungen weiter herantasten
  return { weight: w, reps: Math.min(repCap(ex, s, w), reps + Math.min(rir, 5) - rirTarget) }
}

export interface Record { exId: string; date: ISODate; e1rm: number; weight: number; reps: number }
export function records(state: State): Record[] {
  const best = new Map<string, Record>()
  for (const s of state.sessions) if (s.endedAt) for (const l of s.exercises) {
    const ex = exById(l.exId)
    if (!usesWeight(ex) || ex.timed || l.skipped) continue
    for (const t of l.sets) if (t.done && t.weight && t.reps > 0 && t.reps <= maxReps(ex)) {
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
  state.sessions.filter(s => s.endedAt && s.date < before && s.kind !== 'PREV' && s.kind !== 'REGEN' && s.kind !== 'TENDON').map(s => s.date).sort().at(-1)
export const daysAgo = (d: ISODate, n: number) => addDays(d, -n)
