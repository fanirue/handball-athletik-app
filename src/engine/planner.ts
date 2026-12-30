import { addDays, diffDays, mondayOf, weekday, type ISODate } from './dates'
import type { CheckIn, Reason, SessionKind, SessionPlan, State } from './types'
import { gamesBetween, occurrences, phaseOf } from './calendar'
import { buildSession, equipFor, isMain, KIND_LABEL } from './session'
import { limitsFor } from './injuries'
import { loadOn } from './progression'

/** Obergrenze für einen Tag. Sie folgt nur aus Kalender und Spielzeit, nie aus dem Wunsch nach mehr Umfang. */
export interface DayCap {
  date: ISODate; kinds: SessionKind[]; legs: number; impact: boolean; maxMin: number; locationId: string | null; reasons: Reason[]
  game: boolean; assumedGame: boolean; handball: boolean; blocked: boolean
}
export interface PlanDay {
  date: ISODate; kind: SessionKind | null; cap: DayCap; fixed: boolean; done: boolean; eventId?: string; note?: string; why: Reason[]
}
const HEAVY: SessionKind[] = ['FULL_A', 'FULL_B', 'LOWER']
export const isHeavyLegs = (k: SessionKind | null | undefined) => !!k && HEAVY.includes(k)

export function dayCaps(state: State, from: ISODate, n: number): DayCap[] {
  const to = addDays(from, n - 1)
  const games = gamesBetween(state, addDays(from, -3), addDays(to, 4))
  const occ = occurrences(state.events, addDays(from, -3), addDays(to, 3))
  const isGame = (d: ISODate) => games.find(g => g.date === d)
  const hb = (d: ISODate) => occ.some(o => o.occ === d && o.type === 'handball')
  const min = state.profile.gameMinutes
  const out: DayCap[] = []
  for (let i = 0; i < n; i++) {
    const d = addDays(from, i)
    const wd = weekday(d)
    const strengthDay = state.profile.strengthDays.includes(wd)
    const stop = limitsFor(state, d).stop
    const vac = occ.some(o => o.occ === d && o.type === 'vacation')
    const una = occ.some(o => o.occ === d && o.type === 'unavailable')
    const loc = strengthDay && !vac ? state.profile.locationByDay[wd] ?? state.locations[0]?.id ?? null : 'home'
    const own = state.places[d], place = own && state.locations.some(l => l.id === own) ? own : loc
    const c: DayCap = {
      date: d, kinds: strengthDay ? ['FULL_A', 'FULL_B', 'LOWER', 'UPPER', 'SHORT', 'PREV'] : ['PREV'], legs: 1, impact: true,
      maxMin: state.profile.maxMinutes, locationId: vac && state.locations.some(l => l.id === 'vacation') ? 'vacation' : place, reasons: [],
      game: !!isGame(d), assumedGame: !!isGame(d)?.assumed, handball: hb(d), blocked: false,
    }
    const only = (ks: SessionKind[]) => { c.kinds = c.kinds.filter(k => ks.includes(k)) }
    if (stop || una) { c.kinds = []; c.blocked = true; c.reasons.push(stop ? { text: 'Kein Training: Verletzung oder ärztliche Vorgabe.', kind: 'vorgabe' } : { text: 'Du bist nicht verfügbar.', kind: 'vorgabe' }) }
    else if (c.game) { c.kinds = []; c.reasons.push({ text: 'Spieltag: nur gewohnte Aktivierung mit der Mannschaft.', kind: 'annahme' }) }
    else {
      const g1 = isGame(addDays(d, 1)), g2 = isGame(addDays(d, 2)), p1 = isGame(addDays(d, -1)), p2 = isGame(addDays(d, -2))
      if (c.handball) { c.kinds = []; c.reasons.push({ text: 'Handballtraining hat Vorrang. Krafttraining wird an diesem Tag nicht zusätzlich geplant.', kind: 'annahme' }) }
      if (g1) { only(['PREV']); c.impact = false; c.legs = 0; c.maxMin = Math.min(c.maxMin, 15); c.reasons.push({ text: 'Morgen ist Spiel: höchstens 15 Minuten lockere Prävention.', kind: 'annahme', src: ['dhb-methods'] }) }
      if (p1) {
        only(min >= 30 ? ['REGEN'] : ['UPPER', 'REGEN', 'PREV'])
        if (!c.handball) c.kinds.push(...(c.kinds.includes('REGEN') ? [] : ['REGEN' as const]))
        c.impact = false; c.legs = 0
        c.reasons.push({ text: `Gestern war ${p1.assumed ? 'vermutlich ' : ''}Spiel${min >= 45 ? ' mit hoher Spielzeit' : ''}: Erholung geht vor. Sprungleistung ist oft erst nach etwa 48 Stunden wieder da.`, kind: 'studie', src: ['doeven'] })
      }
      if (g2 && !g1) {
        only(['SHORT', 'PREV', 'REGEN']); c.impact = false; c.legs = Math.min(c.legs, 0.5); c.maxMin = Math.min(c.maxMin, state.settings.shortMaxMinutes)
        c.reasons.push({ text: `In zwei Tagen ist Spiel: höchstens ${state.settings.shortMaxMinutes} Minuten, wenig Beinumfang, keine Sprünge.`, kind: 'annahme', src: ['dhb-methods', 'dhb-power'] })
      }
      if (p2 && !p1 && min >= 45) {
        c.legs = Math.min(c.legs, 0.75)
        c.reasons.push({ text: `Vorgestern hast du ${p2.assumed ? 'vermutlich' : 'etwa'} ${min} Minuten gespielt: Beinumfang leicht reduziert.`, kind: 'annahme', src: ['doeven'] })
      }
      if (hb(addDays(d, 1))) { c.legs = Math.min(c.legs, 0.75); c.reasons.push({ text: 'Morgen ist Handballtraining: Beine nicht völlig ausreizen.', kind: 'annahme' }) }
      // „Kurz und frisch“ gehört nur in Tage mit wenig Zeit oder kurz vor das Spiel
      if (!g2 && c.maxMin > 40) c.kinds = c.kinds.filter(k => k !== 'SHORT')
      if (vac) { only(['PREV', 'REGEN']); c.reasons.push({ text: 'Urlaub: nur kurze Einheiten ohne Geräte.', kind: 'vorgabe' }) }
    }
    out.push(c)
  }
  return out
}

type Q = 'legs' | 'post' | 'push' | 'pull' | 'power' | 'core' | 'prev'
const QS: Q[] = ['legs', 'post', 'push', 'pull', 'power', 'core', 'prev']
const STIM: Record<SessionKind, number[]> = {
  FULL_A: [3, 2, 3, 3, 3, 2, 2], FULL_B: [2, 3, 3, 3, 3, 2, 3], LOWER: [5, 4, 0, 0, 3, 2, 2], UPPER: [0, 0, 6, 6, 0, 2, 3], SHORT: [1.5, 0.5, 3, 3, 2, 1.5, 2],
  PREV: [0, 0, 0, 0, 0, 1, 4], REGEN: [0, 0, 0, 0, 0, 0, 0.5], TENDON: [0, 0, 0, 0, 0, 0, 0],
}
const FATIGUE: Record<SessionKind, number> = { FULL_A: 10, FULL_B: 10, LOWER: 9.5, UPPER: 6, SHORT: 4.5, PREV: 0.8, REGEN: 0, TENDON: 0 }
const WEIGHT = [11, 9, 10, 9, 8, 4, 7]
const TARGET = [5, 4, 6, 6, 5, 4, 9]
/** fester Aufwand je Einheit: Weg, Aufwärmen, Zeit */
const VISIT = 1.5
const PHASE_COST = { saison: 1, vorbereitung: 0.75, offseason: 0.7, uebergang: 1.2 }
const PHASE = { saison: 1, vorbereitung: 1.4, offseason: 1.5, uebergang: 0.5 }

export function loadRatio(state: State, today: ISODate): { acute: number; chronic: number; ratio: number | null } {
  const games = gamesBetween(state, addDays(today, -28), today).filter(g => !g.assumed).map(g => g.date)
  const occ = occurrences(state.events, addDays(today, -28), today)
  const val = (d: ISODate) => (d < state.settings.created ? 0 : loadOn(state, d, { game: games.includes(d), handball: occ.filter(o => o.occ === d && o.type === 'handball').reduce((a, o) => a + (o.duration ?? 90), 0) }))
  let acute = 0, total = 0
  for (let i = 1; i <= 28; i++) { const v = val(addDays(today, -i)); if (i <= 7) acute += v; total += v }
  const chronic = total / 4
  const enough = diffDays(state.settings.created, today) >= 28 && chronic > 200
  return { acute, chronic, ratio: enough ? acute / chronic : null }
}

/** Sucht je Woche die beste Verteilung. Die Zahl der Einheiten ergibt sich aus Nutzen und Ermüdung. */
export function planRange(state: State, today: ISODate, days = 14): PlanDay[] {
  const start = today
  const caps = dayCaps(state, start, days)
  const occ = occurrences(state.events, start, addDays(start, days - 1))
  const doneOn = (d: ISODate) => state.sessions.filter(s => s.endedAt && s.date === d && s.kind !== 'TENDON')
  const result: PlanDay[] = []
  const ratio = loadRatio(state, today).ratio
  const recentLow = state.checkins.filter(c => c.date > addDays(today, -7) && c.date <= today && c.form === 1).length
  let prev: (SessionKind | null)[] = [lastMain(state, addDays(start, -1))]
  // Ganzkörper A und B wechseln sich über die Wochen ab
  let lastFull = state.sessions.filter(x => x.endedAt && (x.kind === 'FULL_A' || x.kind === 'FULL_B') && x.date < start).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.kind ?? 'FULL_B'
  for (let i = 0; i < days;) {
    const m = mondayOf(caps[i].date)
    const week = caps.slice(i).filter(c => mondayOf(c.date) === m)
    const phase = phaseOf(state, week[0].date)
    const games = gamesBetween(state, m, addDays(m, 6)).length
    const hbs = occurrences(state.events, m, addDays(m, 6)).filter(o => o.type === 'handball').length
    let cost = 0.3 + 0.46 * games * Math.min(1, state.profile.gameMinutes / 60) + 0.07 * hbs
    cost *= PHASE_COST[phase]
    if (ratio && ratio > 1.4 && i === 0) cost *= 1.3
    if (recentLow >= 2 && i === 0) cost *= 1.25
    const target = TARGET.map(t => t * PHASE[phase])
    const maxMain = phase === 'saison' ? 3 : phase === 'uebergang' ? 1 : 4
    const doneWeek = state.sessions.filter(s => s.endedAt && mondayOf(s.date) === m && s.date <= addDays(week[0].date, 0))
    const stim0 = QS.map((_, q) => doneWeek.reduce((a, s) => a + STIM[s.kind][q], 0))
    const benefit = (v: number[]) => v.reduce((a, x, q) => a + WEIGHT[q] * (1 - Math.exp((-1.3 * x) / target[q])), 0)
    interface Node { stim: number[]; cost: number; kinds: (SessionKind | null)[]; mains: number; score: number }
    let beam: Node[] = [{ stim: stim0, cost: 0, kinds: [], mains: doneWeek.filter(s => isMain(s.kind)).length, score: 0 }]
    const meta = week.map(c => {
      const done = doneOn(c.date)
      const ev = occ.find(o => o.occ === c.date && (o.type === 'strength' || o.type === 'prevention' || o.type === 'regen' || o.type === 'mobility'))
      const skip = state.skipped.includes(c.date) && !ev
      let options: (SessionKind | null)[] = [null, ...c.kinds]
      let note: string | undefined
      if (done.length) options = [null]
      else if (skip) options = [null]
      else if (ev) {
        const wish: SessionKind | null = ev.type === 'prevention' ? 'PREV' : ev.type === 'regen' || ev.type === 'mobility' ? 'REGEN' : ev.kind ?? null
        const near = c.game || c.legs === 0
        // Von Hand gesetzte Einheiten bleiben, werden aber nie härter als der Tag erlaubt
        let can: SessionKind[] = c.blocked || c.game ? [] : c.handball && !near ? ['SHORT', 'UPPER', 'PREV', 'REGEN'] : [...c.kinds, 'REGEN']
        if (!c.blocked && !c.game && !c.handball && !c.kinds.some(isMain) && !near && c.maxMin > state.settings.shortMaxMinutes) can = ['FULL_A', 'FULL_B', 'LOWER', 'UPPER', 'SHORT', 'PREV', 'REGEN']
        else if (!c.blocked && !c.game && !c.handball && !near && c.legs > 0 && !can.includes('SHORT')) can.push('SHORT')
        if (near && !c.blocked && !c.game) can = ['PREV', 'REGEN']
        if (wish && can.includes(wish)) options = [wish]
        else if (!can.length) { options = [null]; note = 'An diesem Tag ist kein Training sinnvoll.' }
        else if (wish) { options = [can.includes('SHORT') && isMain(wish) ? 'SHORT' : can.includes('PREV') ? 'PREV' : can[0]]; note = `${KIND_LABEL[wish]} passt hier nicht. Deshalb geplant: ${KIND_LABEL[options[0]!]}.` }
        else { const mains = can.filter(isMain); options = mains.length ? mains : [can[0]]; if (!mains.length) note = 'So nah am Spiel ist nur eine leichte Einheit sinnvoll.' }
      }
      return { options, ev, skip, note, done: done.length > 0 }
    })
    week.forEach((c, di) => {
      const next: Node[] = []
      for (const nd of beam) for (const k of meta[di].options) {
        const before = di === 0 ? prev.at(-1) ?? null : meta[di - 1].done ? doneOn(week[di - 1].date).at(-1)?.kind ?? null : nd.kinds[di - 1]
        // Nie zwei schwere Beintage hintereinander, auch nicht bei fixierten Einheiten
        if (k && isHeavyLegs(k) && isHeavyLegs(before)) continue
        const main = k && isMain(k) ? 1 : 0
        if (nd.mains + main > maxMain && !meta[di].ev) continue
        let add = 0
        if (k) {
          add += FATIGUE[k] * cost * (0.55 + 0.45 * Math.max(0.4, c.legs))
          if (main && before && isMain(before)) add += (k === 'UPPER') !== (before === 'UPPER') || before === 'SHORT' ? 2 : 5
          if (main) add += VISIT
          if (main && c.handball) add += 4
          if (isHeavyLegs(k) && c.legs < 1) add += 1
          if ((k === 'FULL_A' || k === 'FULL_B') && ([...nd.kinds].reverse().find(x => x === 'FULL_A' || x === 'FULL_B') ?? lastFull) === k) add += 1.5
          if (k === 'REGEN') add -= 0.8
          if (k === 'PREV' && !state.profile.strengthDays.includes(weekday(c.date))) add += 0.6
          if (state.lastPlan[c.date] === k) add -= 1.2
          if (nd.kinds.includes(k) && isHeavyLegs(k)) add += 1.5
          // Woche davor/danach: gleiche Vorlage nicht doppelt
          if (before === k) add += 1.5
        }
        const stim = k ? nd.stim.map((x, q) => x + STIM[k][q] * (q < 2 && c.legs < 1 ? Math.max(0.4, c.legs) : 1)) : nd.stim
        next.push({ stim, cost: nd.cost + add, kinds: [...nd.kinds, k], mains: nd.mains + main, score: benefit(stim) - nd.cost - add })
      }
      if (!next.length) for (const nd of beam) next.push({ ...nd, kinds: [...nd.kinds, c.kinds.includes('UPPER') ? 'UPPER' : null] })
      next.sort((a, b) => b.score - a.score || JSON.stringify(a.kinds).localeCompare(JSON.stringify(b.kinds)))
      beam = next.slice(0, 80)
    })
    const best = beam[0]
    week.forEach((c, di) => {
      const mt = meta[di]
      const why: Reason[] = [...c.reasons]
      const k = mt.done ? null : best.kinds[di]
      if (mt.skip && !mt.done) why.unshift({ text: 'Du hast diese Einheit gestrichen. Sie wird nicht angehängt.', kind: 'vorgabe' })
      if (k && isMain(k) && !why.length) why.push({ text: 'Genug Abstand zu Spiel und Handballtraining.', kind: 'dhb', src: ['dhb-methods'] })
      if (k && isMain(k) && games) why.push({ text: `Mit ${games === 1 ? 'einem Spiel' : games + ' Spielen'} und ${hbs} Handballtraining${hbs === 1 ? '' : 's'} lohnt sich diese Verteilung in dieser Woche am meisten.`, kind: 'annahme', src: ['cuthbert'] })
      if (k && isMain(k) && ratio && ratio > 1.4 && i === 0) why.push({ text: 'Deine Belastung ist zuletzt sprunghaft gestiegen. Die Woche ist deshalb leichter geplant. Das ist keine Verletzungsvorhersage.', kind: 'dhb', src: ['dhb-load', 'zouhal'] })
      result.push({ date: c.date, kind: k, cap: c, fixed: !!mt.ev, done: mt.done, eventId: mt.ev?.id, note: mt.note, why })
    })
    lastFull = [...best.kinds].reverse().find(x => x === 'FULL_A' || x === 'FULL_B') ?? lastFull
    prev = [meta.at(-1)!.done ? doneOn(week.at(-1)!.date).at(-1)?.kind ?? null : best.kinds.at(-1) ?? null]
    i += week.length
  }
  return result
}
function lastMain(state: State, d: ISODate): SessionKind | null {
  return state.sessions.filter(s => s.endedAt && s.date === d).map(s => s.kind).find(isMain) ?? null
}

export function sessionFor(state: State, day: PlanDay, today: ISODate, checkin?: CheckIn, kind?: SessionKind): SessionPlan | null {
  const k = kind ?? day.kind
  if (!k) return null
  const ahead = Math.max(0, Math.round(diffDays(mondayOf(today), mondayOf(day.date)) / 7))
  return buildSession(state, k, day.date, equipFor(state, day.cap.locationId), { cap: day.cap, maxMinutes: day.cap.maxMin, checkin, plannedAhead: ahead })
}
/** Unterschiede zweier Pläne, für einen kurzen Hinweis nach einer Neuplanung */
export function planDiff(before: Record<ISODate, SessionKind>, after: PlanDay[]): string[] {
  const out: string[] = []
  for (const d of after) {
    if (!(d.date in before) && !d.kind) continue
    const a = before[d.date], b = d.kind
    if (a && !b && !d.done) out.push(`${d.date}|${KIND_LABEL[a]} entfällt`)
    else if (a && b && a !== b) out.push(`${d.date}|${KIND_LABEL[a]} → ${KIND_LABEL[b]}`)
  }
  return out
}
