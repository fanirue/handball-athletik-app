import { addDays, diffDays, mondayOf, type ISODate } from './dates'
import type { CheckIn, Equip, Exercise, Pattern, PlannedExercise, Reason, SessionKind, SessionPlan, Settings, State } from './types'
import { EXERCISES, PATTERN_LABEL, exById } from './exercises'
import { allowed, historyRegions, limitsFor, type Limits } from './injuries'
import { gridDown, historyOf, mastered, prescribe, usesWeight } from './progression'
import type { DayCap } from './planner'
import { phaseOf } from './calendar'
import { tendonPlan } from './tendon'

export const KIND_LABEL: Record<SessionKind, string> = {
  FULL_A: 'Ganzkörper A', FULL_B: 'Ganzkörper B', LOWER: 'Unterkörper', UPPER: 'Oberkörper', SHORT: 'Kurz und frisch',
  PREV: 'Prävention', REGEN: 'Regeneration', TENDON: 'Achillessehne',
}
const FOCUS: Record<SessionKind, string> = {
  FULL_A: 'Absprung, Zweikampf und Wurf', FULL_B: 'Antritt, Ringen und stabile Schulter', LOWER: 'Absprung, Stopp und Antritt',
  UPPER: 'Wurf, Block und Körperkontakt', SHORT: 'Kraft halten, frisch bleiben', PREV: 'Sprunggelenk, Sehne, Schulter und Hand', REGEN: 'Locker werden und erholen', TENDON: 'Regelmäßig und dosiert belasten',
}
export const isMain = (k: SessionKind) => k !== 'PREV' && k !== 'REGEN' && k !== 'TENDON'

interface Slot { id: string; patterns: Pattern[]; sets: number; prio: number; area: 'legs' | 'upper' | 'other'; main?: boolean }
const s = (id: string, patterns: Pattern[], sets: number, prio: number, area: Slot['area'], main = false): Slot => ({ id, patterns, sets, prio, area, main })
/** prio 1 bleibt am längsten, höhere Zahlen werden bei Zeitmangel zuerst gekürzt */
const TEMPLATES: Record<SessionKind, Slot[]> = {
  FULL_A: [
    s('power', ['jump', 'power'], 3, 2, 'legs'), s('squat', ['squat', 'single'], 3, 1, 'legs', true), s('pushA', ['pushH'], 3, 1, 'upper', true),
    s('pullA', ['pullH', 'pullV'], 3, 1, 'upper'), s('ham', ['hamstring', 'hinge'], 2, 3, 'legs'), s('calf', ['calf'], 2, 3, 'legs'), s('rot', ['rotation', 'core'], 2, 2, 'other'),
  ],
  FULL_B: [
    s('powerB', ['power', 'jump'], 3, 2, 'legs'), s('hinge', ['hinge'], 3, 1, 'legs', true), s('pushB', ['pushV', 'pushH'], 3, 1, 'upper'),
    s('pullB', ['pullV', 'pullH'], 3, 1, 'upper'), s('single', ['single'], 2, 2, 'legs'), s('shoulder', ['shoulder'], 2, 2, 'other'), s('core', ['core', 'carry'], 2, 3, 'other'),
  ],
  LOWER: [
    s('power', ['jump', 'power'], 3, 2, 'legs'), s('squat', ['squat', 'single'], 3, 1, 'legs', true), s('hinge', ['hinge'], 3, 1, 'legs', true),
    s('single', ['single'], 2, 2, 'legs'), s('ham', ['hamstring'], 2, 3, 'legs'), s('calf', ['calf'], 3, 2, 'legs'), s('core', ['core', 'carry'], 2, 3, 'other'),
  ],
  UPPER: [
    s('pushA', ['pushH'], 3, 1, 'upper', true), s('pullB', ['pullV', 'pullH'], 3, 1, 'upper'), s('pushB', ['pushV', 'pushH'], 3, 2, 'upper'),
    s('pullA', ['pullH', 'pullV'], 3, 2, 'upper'), s('shoulder', ['shoulder'], 3, 1, 'other'), s('rot', ['rotation', 'core'], 2, 2, 'other'),
  ],
  SHORT: [
    s('powerS', ['power'], 2, 2, 'legs'), s('pushA', ['pushH'], 3, 1, 'upper', true), s('pullB', ['pullV', 'pullH'], 3, 1, 'upper'),
    s('singleS', ['single'], 2, 2, 'legs'), s('shoulder', ['shoulder'], 2, 1, 'other'), s('rot', ['rotation', 'core'], 2, 3, 'other'),
  ],
  PREV: [
    s('balance', ['balance'], 2, 1, 'other'), s('calf', ['calf'], 2, 1, 'other'), s('shoulderP', ['shoulder'], 2, 1, 'other'), s('coreP', ['core'], 2, 2, 'other'),
  ],
  REGEN: [
    s('m1', ['mobility'], 1, 1, 'other'), s('m2', ['mobility'], 1, 1, 'other'), s('m3', ['mobility'], 1, 1, 'other'), s('m4', ['mobility'], 1, 2, 'other'), s('m5', ['mobility'], 1, 3, 'other'),
  ],
  TENDON: [],
}
export const BLOCK_WEEKS = 5
export function blockInfo(state: State, date: ISODate) {
  const w = Math.max(0, Math.floor(diffDays(mondayOf(state.settings.created), mondayOf(date)) / 7))
  const index = Math.floor(w / BLOCK_WEEKS)
  return { index, week: (w % BLOCK_WEEKS) + 1, focus: (index % 2 === 0 ? 'aufbau' : 'kraft') as 'aufbau' | 'kraft' }
}

/** Entlastung nach fünf Belastungswochen oder bei mehreren schlechten Zeichen. */
export function deloadWeek(state: State, date: ISODate, plannedAhead = 0): { on: boolean; early: boolean } {
  const m = mondayOf(date)
  const done = state.sessions.filter(x => x.endedAt && isMain(x.kind))
  if (done.some(x => x.deload && mondayOf(x.date) === m)) return { on: true, early: false }
  let streak = plannedAhead
  for (let k = addDays(m, -7 * (plannedAhead + 1)); ; k = addDays(k, -7)) {
    const wk = done.filter(x => mondayOf(x.date) === k)
    if (!wk.length || wk.some(x => x.deload)) break
    streak++
  }
  if (streak >= 5) return { on: true, early: false }
  const recent = done.filter(x => x.date < date && x.date >= addDays(date, -14)).sort((a, b) => a.date.localeCompare(b.date)).slice(-3)
  const early = recent.length === 3 && !recent.some(x => x.deload) && recent.filter(x => x.lowReadiness).length >= 2 && recent.filter(x => (x.rpe ?? 0) >= 9).length >= 2
  return { on: early, early }
}

/** Wiedereinstieg: 60 % Umfang, danach rund 10 % mehr pro Woche. */
export function returnFactor(state: State, date: ISODate): { factor: number; weeks: number; gap: boolean } {
  const days = [...new Set(state.sessions.filter(x => x.endedAt && isMain(x.kind) && x.date < date).map(x => x.date))].sort()
  if (!days.length || diffDays(days.at(-1)!, date) >= 14) return { factor: 0.6, weeks: 0, gap: true }
  let start = days[0]
  for (let i = days.length - 1; i > 0; i--) if (diffDays(days[i - 1], days[i]) >= 14) { start = days[i]; break }
  const weeks = Math.floor(diffDays(start, date) / 7)
  return { factor: Math.min(1, Math.round((0.6 + 0.1 * weeks) * 10) / 10), weeks, gap: false }
}

const hash = (t: string) => { let h = 7; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
export const canEquip = (ex: Exercise, have: Set<Equip>) => ex.equip.every(q => have.has(q))

export interface BuildOpts { checkin?: CheckIn; cap: DayCap; maxMinutes: number; plannedAhead?: number }
export function equipFor(state: State, locationId: string | null): Set<Equip> {
  return new Set(state.locations.find(l => l.id === locationId)?.equip ?? [])
}

export function setSeconds(ex: Exercise, target: number): number {
  const one = ex.timed ? target : target * 3.5
  return one * (ex.perSide ? 2 : 1)
}
export function estimateMinutes(kind: SessionKind, items: PlannedExercise[], warm: number): number {
  let sec = kind === 'REGEN' ? 60 : warm * 75
  for (const it of items) {
    const ex = exById(it.exId)
    sec += it.sets * (setSeconds(ex, it.target) + it.rest) + (isMain(kind) ? 75 : 20)
  }
  return Math.max(5, Math.round(sec / 60))
}

function pick(state: State, slot: Slot, date: ISODate, have: Set<Equip>, L: Limits, used: Set<string>, kind: SessionKind, o: BuildOpts): Exercise | null {
  const block = blockInfo(state, date).index
  const inj = new Map(state.injuries.filter(i => i.status !== 'abgeheilt').map(i => [i.region, i]))
  const weights = have.has('dumbbell') || have.has('barbell')
  let best: Exercise | null = null, bestScore = -Infinity
  for (const ex of EXERCISES) {
    const pi = slot.patterns.indexOf(ex.pattern)
    if (pi < 0 || used.has(ex.id) || state.settings.excluded.includes(ex.id)) continue
    if (!canEquip(ex, have) || !allowed(ex, L)) continue
    if (ex.impact && (!o.cap.impact || o.checkin?.form === 1 || o.checkin?.soreLegs === 2)) continue
    if ((kind === 'PREV' || kind === 'REGEN') && usesWeight(ex) && ex.pattern !== 'shoulder' && ex.pattern !== 'grip') continue
    if (kind === 'SHORT' && ex.pattern === 'power' && (ex.stress.back ?? 0) >= 2) continue
    // Ohne Hanteln: erst die leichtere Übung ausreizen, dann die schwerere
    if (ex.home && (weights || (ex.after && !mastered(state, ex.after)))) continue
    let sc = ex.transfer - pi * 3
    // Fordernde Übungen erst nach dem Wiedereinstieg
    if ((ex.id === 'nordic' || ex.id === 'copenhagen' || ex.id === 'latbound') && returnFactor(state, date).factor < 1) continue
    if (!weights && EXERCISES.some(n => n.after === ex.id) && mastered(state, ex.id)) sc -= 5
    if (state.settings.preferred[slot.id] === ex.id) sc += 50
    const hist = historyOf(state, ex.id)
    // Bekannte Übungen bleiben im Block gleich; zwei Tage vor dem Spiel gibt es keine neuen
    if (hist.length) sc += slot.main || !isMain(kind) ? 3 : 1
    if (kind === 'SHORT' && hist.length) sc += 3
    if (!slot.main) sc += (hash(ex.id + ':' + block) % 5) * 0.5
    for (const r of Object.keys(ex.stress)) if (inj.has(r as never)) sc -= ex.stress[r as keyof typeof ex.stress]! * (ex.pattern === 'calf' || ex.pattern === 'balance' || ex.pattern === 'grip' ? 0 : 0.8)
    if (sc > bestScore) { bestScore = sc; best = ex }
  }
  return best
}

export function warmupFor(kind: SessionKind, date: ISODate, have: Set<Equip>, L: Limits, impact: boolean): string[] {
  if (kind === 'REGEN' || kind === 'TENDON') return []
  if (kind === 'PREV') return ['anklemob', 'tspine'].filter(i => allowed(exById(i), L))
  const odd = diffDays('2026-01-01', date) % 2 === 1
  const order = [
    ['legswing', 'hip9090'], ['wgs', 'tspine'], [odd ? 'sls' : 'slsreach', 'sls'], ['anklemob', 'legswing'],
    [have.has('band') ? 'bander' : odd ? 'scapwall' : 'ytw', 'scapwall'], impact && kind !== 'UPPER' ? ['softland', 'deadbug'] : ['deadbug', 'tspine'],
  ]
  const out: string[] = []
  for (const alt of order) { const f = alt.find(i => !out.includes(i) && allowed(exById(i), L)); if (f) out.push(f) }
  return kind === 'SHORT' ? out.slice(0, 5) : out
}

export function buildSession(state: State, kind: SessionKind, date: ISODate, have: Set<Equip>, o: BuildOpts): SessionPlan {
  const L = limitsFor(state, date, o.checkin)
  const why: Reason[] = [...o.cap.reasons]
  const warnings = [...new Set(L.warnings)]
  const del = isMain(kind) ? deloadWeek(state, date, o.plannedAhead ?? 0) : { on: false, early: false }
  const ret = returnFactor(state, date)
  const block = blockInfo(state, date)
  const phase = phaseOf(state, date)
  const ci = o.checkin
  const tired = ci?.form === 1
  if (L.stop) return { kind, title: KIND_LABEL[kind], focus: 'Pause', minutes: 0, warmup: [], items: [], why: [...why, ...L.reasons], deload: false, warnings }
  if (isMain(kind)) {
    why.push(block.focus === 'aufbau'
      ? { text: 'Aktueller Block: Muskelaufbau mit mittleren Wiederholungen.', kind: 'dhb', src: ['dhb-methods', 'dhb-period'] }
      : { text: 'Aktueller Block: Kraft mit weniger Wiederholungen.', kind: 'dhb', src: ['dhb-methods', 'dhb-period'] })
    if (phase === 'saison') why.push({ text: 'In der Saison stehen Übungen vorn, die auf Wurf, Absprung und Zweikampf einzahlen.', kind: 'studie', src: ['petruzela', 'bragazzi'] })
    if (del.on) why.push({ text: del.early ? 'Entlastung früher als geplant: mehrere Einheiten waren zuletzt sehr anstrengend.' : 'Entlastungswoche: weniger Sätze bei ähnlichem Gewicht.', kind: 'annahme', src: ['dhb-period'] })
    else if (ret.factor < 1) why.push({ text: ret.gap ? 'Einstieg mit etwa 60 % des Umfangs.' : `Umfang steigt schrittweise, aktuell etwa ${Math.round(ret.factor * 100)} %.`, kind: 'dhb', src: ['dhb-return'] })
  }
  if (tired) why.push({ text: 'Du fühlst dich müde: weniger Sätze, mehr Reserve und keine Sprünge.', kind: 'annahme', src: ['hickmott'] })
  if (ci?.soreLegs === 2) why.push({ text: 'Starker Muskelkater in den Beinen: Beinumfang halbiert.', kind: 'annahme' })
  if (ci?.soreUpper === 2) why.push({ text: 'Starker Muskelkater im Oberkörper: Umfang dort halbiert.', kind: 'annahme' })
  why.push(...L.reasons)

  if (isMain(kind) && !have.has('dumbbell') && !have.has('barbell')) why.push({ text: 'Training ohne Hanteln: Mit einbeinigen und langsamen Übungen hältst du viel Kraft. Schwere Gewichte ersetzt das nicht ganz.', kind: 'annahme' })
  const tendon = tendonPlan(state, date, ci)
  // Im Sehnen-Schwerpunkt ersetzt der Sehnenblock die übliche Wadenübung, damit nichts doppelt belastet wird
  const slots = TEMPLATES[kind].filter(q => !tendon || q.patterns[0] !== 'calf')
  const hist = historyRegions(state)
  if (kind === 'SHORT' && !tendon && (hist.has('achilles') || hist.has('ankle'))) slots.push(s('calf', ['calf'], 2, 2, 'other'))
  if ((hist.has('wrist') || hist.has('thumb')) && (kind === 'PREV' || kind === 'UPPER' || kind === 'FULL_B')) slots.push(s('grip', ['grip'], 2, 3, 'other'))
  const used = new Set<string>()
  const items: PlannedExercise[] = []
  const prio = new Map<string, number>()
  for (const slot of slots) {
    const ex = pick(state, slot, date, have, L, used, kind, o)
    if (!ex) {
      if (slot.prio === 1 && isMain(kind)) why.push({ text: `${PATTERN_LABEL[slot.patterns[0]]} entfällt: keine passende Übung mit den aktuellen Geräten und Einschränkungen.`, kind: 'annahme' })
      continue
    }
    used.add(ex.id)
    const power = ex.pattern === 'power' || ex.pattern === 'jump'
    let sets = slot.sets
    if (isMain(kind)) {
      if (del.on) sets = Math.max(1, Math.round(sets * 0.6))
      else if (ret.factor < 1) sets = Math.max(slot.sets >= 3 ? 2 : 1, Math.round(sets * ret.factor))
      else if (phase === 'offseason' || phase === 'vorbereitung') sets += slot.main ? 1 : 0
      if (slot.area === 'legs' && !power && o.cap.legs < 1) sets = Math.max(1, Math.round(sets * Math.max(0.4, o.cap.legs)))
      if (tired) sets = Math.max(1, sets - 1)
      if (slot.area === 'legs' && ci?.soreLegs === 2) sets = Math.max(1, Math.floor(sets / 2))
      if (slot.area === 'upper' && ci?.soreUpper === 2) sets = Math.max(1, Math.floor(sets / 2))
    }
    let range: [number, number] = [...ex.reps]
    if (block.focus === 'aufbau' && isMain(kind) && slot.area !== 'other' && !power && !ex.timed && usesWeight(ex) && kind !== 'SHORT' && range[1] <= 8) range = [range[0] + 2, range[1] + 2]
    let rir = power ? 5 : kind === 'SHORT' ? 3 : ex.pattern === 'shoulder' || ex.pattern === 'core' || !isMain(kind) ? 3 : 2
    if (!power) {
      if (del.on) rir++
      if (tired) rir++
      if (slot.area === 'legs' && o.cap.legs < 1) rir = Math.max(rir, 3)
      rir = Math.min(rir, 4)
    }
    const p = prescribe(state, ex, range, rir, date, { noIncrease: del.on || tired || kind === 'SHORT' })
    const exWhy: Reason[] = [{ text: ex.benefit, kind: 'annahme', src: srcFor(ex) }, { text: p.note, kind: 'annahme', src: usesWeight(ex) ? ['hickmott'] : undefined }]
    if (hist.has('achilles') && ex.pattern === 'calf') exWhy.push({ text: 'Dosierte Wadenbelastung wegen deiner Achillessehnen-Vorgeschichte. Nur ohne zunehmende Schmerzen.', kind: 'annahme', src: ['achilles'] })
    if (hist.has('wrist') && ex.stress.wrist === 1 && (ex.pattern === 'pushH' || ex.pattern === 'pushV')) exWhy.push({ text: 'Neutrale Handstellung schont das Handgelenk.', kind: 'annahme' })
    items.push({
      exId: ex.id, slot: slot.id, sets, reps: range, target: p.target, rir, weight: p.weight, calibrate: p.calibrate, why: exWhy,
      rest: kind === 'PREV' || kind === 'REGEN' ? Math.min(ex.rest, 30) : ex.rest, lastWeight: p.lastWeight, lastReps: p.lastReps,
    })
    prio.set(ex.id, slot.prio)
  }
  if (tendon) {
    for (const it of tendon.items) { items.push(it); prio.set(it.exId, 1) }
    if (tendon.items.length) why.push(...tendon.why); else if (tendon.rest) why.push({ text: tendon.rest, kind: 'annahme' })
  }
  let warm = warmupFor(kind, date, have, L, o.cap.impact && !tired)
  const max = Math.max(8, Math.min(o.maxMinutes, ci?.minutes ?? 999, kind === 'PREV' ? 15 : kind === 'REGEN' ? 20 : kind === 'SHORT' ? state.settings.shortMaxMinutes : 999))
  let cut = false
  while (estimateMinutes(kind, items, warm.length) > max && items.length > 1) {
    cut = true
    const lowest = Math.max(...items.map(i => prio.get(i.exId)!))
    const cand = [...items].reverse().find(i => prio.get(i.exId) === lowest)!
    if (lowest === 1 && cand.sets > 1 && items.length <= 3) cand.sets--
    else if (lowest === 1 && items.some(i => i.sets > 2)) items.filter(i => i.sets > 2).at(-1)!.sets--
    else items.splice(items.indexOf(cand), 1)
    if (items.length <= 2 && warm.length > 3) warm = warm.slice(0, 3)
  }
  if (cut) why.push({ text: `Auf ${max} Minuten gekürzt. Die wichtigsten Übungen bleiben.`, kind: 'annahme' })
  return { kind, title: KIND_LABEL[kind], focus: FOCUS[kind], minutes: items.length ? estimateMinutes(kind, items, warm.length) : 0, warmup: warm, items, why, deload: del.on, warnings }
}
export function srcFor(ex: Exercise): string[] | undefined {
  switch (ex.pattern) {
    case 'jump': return ['plyo', 'dhb-power']
    case 'power': return ['dhb-power']
    case 'squat': case 'hinge': case 'single': return ['bragazzi', 'carton', 'dhb-methods']
    case 'pushH': case 'pushV': return ['petruzela', 'hermassi', 'gorostiaga']
    case 'pullH': case 'pullV': return ['bragazzi', 'dhb-methods']
    case 'shoulder': return ['andersson', 'karcher']
    case 'balance': return ['ankle', 'olsen']
    case 'calf': return ['achilles']
    case 'hamstring': return ['garcia', 'dhb-methods']
    case 'rotation': case 'core': return ['petruzela']
    default: return undefined
  }
}

const RELATED: Partial<Record<Pattern, Pattern[]>> = {
  jump: ['power'], power: ['jump'], squat: ['single'], single: ['squat'], hinge: ['hamstring'], hamstring: ['hinge'], pushH: ['pushV'], pushV: ['pushH'],
  pullH: ['pullV'], pullV: ['pullH'], rotation: ['core'], core: ['rotation', 'carry'], carry: ['core'],
}
export function alternatives(state: State, exId: string, date: ISODate, have: Set<Equip>, checkin?: CheckIn, exclude: string[] = [], impact = true): Exercise[] {
  const ex = exById(exId), L = limitsFor(state, date, checkin), rel = RELATED[ex.pattern] ?? []
  return EXERCISES.filter(x => x.id !== exId && !exclude.includes(x.id) && (x.pattern === ex.pattern || rel.includes(x.pattern)) && canEquip(x, have) && allowed(x, L)
    && !state.settings.excluded.includes(x.id) && (impact || !x.impact))
    .sort((a, b) => (a.pattern === ex.pattern ? 0 : 1) - (b.pattern === ex.pattern ? 0 : 1) || b.transfer - a.transfer).slice(0, 8)
}
/** Aufwärmsätze vor schweren Grundübungen */
export function rampSets(ex: Exercise, w: number | null, s: Settings): { weight: number; reps: number }[] {
  if (w == null || ex.load !== 'barbell' || w < s.barKg + 15) return []
  const r = (x: number) => gridDown(ex, s, x)
  const out = [{ weight: r(w * 0.5), reps: 6 }, { weight: r(w * 0.75), reps: 3 }]
  return out[0].weight === out[1].weight ? [out[1]] : out
}
