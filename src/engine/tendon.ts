import { addDays, diffDays, type ISODate } from './dates'
import type { CheckIn, PlannedExercise, Reason, State } from './types'
import { exById } from './exercises'
import { gamesBetween, occurrences } from './calendar'
import { allowed, limitsFor, tendonOn } from './injuries'

/**
 * Befristeter Schwerpunkt für die Achillessehne.
 * Gesteigert wird nur nach guter Reaktion am nächsten Morgen. Ohne Angabe bleibt die Stufe stehen.
 * Der Spielplan kann die Belastung senken, aber nie die Steigerung beschleunigen.
 */
export const FOCUS_DAYS = 14
type Dose = [exId: string, sets: number, target: number]
export const LEVELS: { name: string; items: Dose[] }[] = [
  { name: 'Halten und leicht heben', items: [['calfiso', 4, 30], ['calf2', 2, 10]] },
  { name: 'Beidbeinig kräftigen', items: [['calfiso', 4, 40], ['calf2', 3, 12]] },
  { name: 'Einbeinig beginnen', items: [['calf1bw', 3, 8], ['calfiso', 3, 40]] },
  { name: 'Einbeinig steigern', items: [['calf1bw', 3, 12], ['calfiso', 3, 45]] },
]
const calfDone = (s: State, d: ISODate) => s.sessions.filter(x => x.endedAt && x.date === d).flatMap(x => x.exercises).filter(l => exById(l.exId).pattern === 'calf' && !l.skipped && l.sets.some(q => q.done))
/** Auch eine wegen Schmerz ganz ausgelassene Übung zählt als schlechte Reaktion. */
const hurt = (s: State, d: ISODate) => s.sessions.some(x => x.endedAt && x.date === d && x.exercises.some(l => l.painful && (exById(l.exId).stress.achilles ?? 0) > 0))
const heavy = (s: State, d: ISODate) => calfDone(s, d).some(l => (exById(l.exId).stress.achilles ?? 0) >= 2)
export const tendonDone = (s: State, d: ISODate) => calfDone(s, d).length > 0
export const badMorning = (c?: { pain: number; trend: string }) => !!c && (c.pain >= 3 || c.trend === 'schlechter')

/** Erreichte Stufe (0 bis 3) am Morgen dieses Tages */
export function tendonLevel(s: State, date: ISODate): { level: number; bad: boolean } {
  if (!s.tendon) return { level: 0, bad: false }
  let level = 0, good = 0, bad = false
  for (let i = 0; i <= diffDays(s.tendon.start, date); i++) {
    const d = addDays(s.tendon.start, i), y = addDays(d, -1), c = s.tendonChecks.find(q => q.date === d)
    bad = badMorning(c) || (i > 0 && hurt(s, y))
    if (bad) { level = Math.max(0, level - 1); good = 0 }
    // Ab Stufe 3 zählen nur Tage mit einbeiniger Belastung
    else if (i > 0 && c && tendonDone(s, y) && (level < 2 || heavy(s, y)) && ++good >= 2) { level = Math.min(LEVELS.length - 1, level + 1); good = 0 }
  }
  return { level, bad }
}

export interface TendonPlan { items: PlannedExercise[]; name: string; level: number; why: Reason[]; rest?: string }
export function tendonPlan(s: State, date: ISODate, checkin?: CheckIn): TendonPlan | null {
  if (!tendonOn(s, date)) return null
  const L = limitsFor(s, date, checkin), { level, bad } = tendonLevel(s, date)
  const none = (rest: string): TendonPlan => ({ items: [], name: 'Pause', level, why: [], rest })
  if (occurrences(s.events, date, date).some(o => o.type === 'unavailable')) return null
  if (gamesBetween(s, date, date).some(g => !g.assumed)) return none('Spieltag: heute keine zusätzliche Belastung.')
  if (tendonDone(s, date)) return none('Für heute erledigt.')
  if (L.stop || (L.max.achilles ?? 3) < 1) return none('Heute nicht belasten. Lass die Sehne ärztlich oder physiotherapeutisch abklären, bevor du weitermachst.')
  const why: Reason[] = [
    { text: 'Gezielte Belastung ist bei gereizter Achillessehne die erste Wahl, vollständige Ruhe wird nicht empfohlen. Sie ersetzt keine Untersuchung.', kind: 'studie', src: ['achilles', 'silbernagel20'] },
    { text: 'Mehr Belastung gibt es nur, wenn die Sehne am Morgen nach zwei Einheiten ruhig bleibt. Wird sie schlechter, geht es eine Stufe zurück. Stufen und Grenzwerte sind eigene, vorsichtige Regeln.', kind: 'annahme', src: ['silbernagel07', 'silbernagel20'] },
    { text: 'Das nächste Spiel beschleunigt die Steigerung nicht. Ein niedriger Schmerzwert ist keine Freigabe zum Spielen.', kind: 'vorgabe' },
  ]
  let use = level
  if (use >= 2) {
    const near = occurrences(s.events, date, date).some(o => o.type === 'handball') || gamesBetween(s, addDays(date, -1), addDays(date, 1)).length > 0
    const light = !s.tendonChecks.some(c => c.date === date) ? 'Ohne Angabe von heute Morgen bleibt es bei der leichten Belastung.'
      : heavy(s, addDays(date, -1)) ? 'Gestern war einbeinige Belastung. Heute deshalb leicht.' : near ? 'Handball belastet die Sehne schon genug. Heute deshalb leicht.' : L.max.achilles! < 2 ? 'Der Status oder Schmerz erlaubt nur leichte Belastung.' : ''
    if (light) { use = 1; why.push({ text: light, kind: 'annahme', src: ['silbernagel20'] }) }
  }
  if (bad) why.push({ text: 'Die Sehne hat zuletzt gereizt reagiert: heute weniger.', kind: 'annahme' })
  const items = LEVELS[use].items.filter(([id]) => allowed(exById(id), L) && !s.settings.excluded.includes(id)).map(([exId, sets, target]): PlannedExercise => ({
    exId, slot: 'tendon', sets, reps: [target, target], target, rir: 3, weight: null, rest: exById(exId).rest, calibrate: false,
    why: [{ text: exById(exId).benefit, kind: 'annahme', src: ['achilles'] }, ...why],
  }))
  return items.length ? { items, name: LEVELS[use].name, level: use, why } : none('Keine passende Übung mit deinen Einschränkungen.')
}
