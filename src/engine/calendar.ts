import { addDays, diffDays, mondayOf, weekday, type ISODate } from './dates'
import type { CalEvent, Occurrence, SeasonPhase, State } from './types'

export function occurrences(events: CalEvent[], from: ISODate, to: ISODate): Occurrence[] {
  const out: Occurrence[] = []
  for (const ev of events) {
    if (ev.weekly && ev.weekly > 0) {
      const step = 7 * ev.weekly
      let d = ev.date
      if (d < from) d = addDays(d, Math.ceil(diffDays(d, from) / step) * step)
      for (; d <= to; d = addDays(d, step)) {
        if (ev.until && d > ev.until) break
        if (!ev.exdates?.includes(d)) out.push({ ...ev, occ: d, key: ev.id + '@' + d })
      }
    } else {
      const end = ev.endDate && ev.endDate > ev.date ? ev.endDate : ev.date
      let d = ev.date < from ? from : ev.date
      for (; d <= end && d <= to; d = addDays(d, 1)) out.push({ ...ev, occ: d, key: ev.id + '@' + d })
    }
  }
  return out.sort((a, b) => a.occ.localeCompare(b.occ) || (a.time ?? '99').localeCompare(b.time ?? '99'))
}

/** Verschiebt Saisongrenzen in das Jahr, das zum Datum passt, damit die App jahrelang funktioniert. */
export function phaseOf(state: State, d: ISODate): SeasonPhase {
  const s = state.profile.season
  const y = d.slice(0, 4)
  const inYear = (x: ISODate) => `${y}-${x.slice(5) === '02-29' ? '02-28' : x.slice(5)}`
  const end = inYear(s.end), prep = inYear(s.prepStart), start = inYear(s.start)
  if (start > end) {
    // Üblicher Fall: Saison läuft über den Jahreswechsel
    if (d <= end || d >= start) return 'saison'
    if (d <= addDays(end, 14)) return 'uebergang'
    return prep < start && d >= prep ? 'vorbereitung' : 'offseason'
  }
  if (d >= start && d <= end) return 'saison'
  if (d > end && d <= addDays(end, 14)) return 'uebergang'
  return d >= prep && d < start ? 'vorbereitung' : 'offseason'
}

export interface GameInfo { date: ISODate; assumed: boolean }
/** Eingetragene Spiele plus vorsichtige Annahme für Saisonwochen ohne Eintrag. */
export function gamesBetween(state: State, from: ISODate, to: ISODate): GameInfo[] {
  const occ = occurrences(state.events, addDays(from, -7), addDays(to, 7))
  const games: GameInfo[] = []
  const seen = new Set<ISODate>()
  for (const o of occ) if (o.type === 'game' && !seen.has(o.occ)) { seen.add(o.occ); games.push({ date: o.occ, assumed: false }) }
  if (state.profile.assumeGame !== 'none') {
    const off = state.profile.assumeGame === 'sa' ? 5 : 6
    for (let m = mondayOf(from); m <= to; m = addDays(m, 7)) {
      const day = addDays(m, off)
      const sunday = addDays(m, 6)
      if (games.some(g => g.date >= m && g.date <= sunday)) continue
      if (state.freeWeeks.includes(m) || day < state.settings.created) continue
      if (phaseOf(state, day) !== 'saison') continue
      if (occ.some(o => o.occ === day && (o.type === 'vacation' || o.type === 'unavailable'))) continue
      games.push({ date: day, assumed: true })
    }
  }
  return games.filter(g => g.date >= from && g.date <= to).sort((a, b) => a.date.localeCompare(b.date))
}
export const isWeekend = (d: ISODate) => weekday(d) >= 5
