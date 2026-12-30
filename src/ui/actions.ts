import { addDays, type ISODate } from '../engine/dates'
import { gamesBetween, occurrences } from '../engine/calendar'
import { alternatives, equipFor } from '../engine/session'
import { limitsFor, allowed } from '../engine/injuries'
import type { PlanDay } from '../engine/planner'
import type { ActiveWorkout, CalEvent, EventType, Occurrence, SessionKind, SessionPlan, State } from '../engine/types'
import { startWorkout } from '../engine/workout'
import { getState, set, uid } from '../store/store'

export const EVENT_LABEL: Record<EventType, string> = {
  handball: 'Handballtraining', game: 'Spiel', strength: 'Krafttraining', mobility: 'Beweglichkeit', prevention: 'Prävention', regen: 'Regeneration', vacation: 'Urlaub', private: 'Privater Termin', unavailable: 'Nicht verfügbar',
}
export const EVENT_COLOR: Record<EventType, string> = { handball: 'blue', game: 'gold', strength: 'or', mobility: 'teal', prevention: 'teal', regen: 'teal', vacation: '', private: '', unavailable: '' }
export const isSessionEvent = (t: EventType) => t === 'strength' || t === 'prevention' || t === 'regen' || t === 'mobility'
const typeFor = (k: SessionKind): EventType => (k === 'PREV' ? 'prevention' : k === 'REGEN' ? 'regen' : 'strength')

/** Verschiebt einen Termin. Bei Serien wird nur dieser eine Tag verändert. */
export function moveOccurrence(o: Occurrence, to: ISODate) {
  set(s => {
    if (!o.weekly) {
      const shift = (e: CalEvent): CalEvent => { const d = (Date.parse(to) - Date.parse(o.occ)) / 864e5; return { ...e, date: addDays(e.date, d), endDate: e.endDate && addDays(e.endDate, d) } }
      return { events: s.events.map(e => (e.id === o.id ? shift(e) : e)), skipped: s.skipped.filter(d => d !== to) }
    }
    const { occ: _o, key: _k, weekly: _w, until: _u, exdates: _x, uid: _i, ...rest } = o
    return { events: [...s.events.map(e => (e.id === o.id ? { ...e, exdates: [...(e.exdates ?? []), o.occ] } : e)), { ...rest, id: uid(), date: to }], skipped: s.skipped.filter(d => d !== to) }
  })
}
export function removeOccurrence(o: Occurrence, all: boolean) {
  set(s => ({ events: all || !o.weekly ? s.events.filter(e => e.id !== o.id) : s.events.map(e => (e.id === o.id ? { ...e, exdates: [...(e.exdates ?? []), o.occ] } : e)) }))
}
export function moveSession(day: PlanDay, to: ISODate) {
  const s = getState()
  if (!day.kind || to === day.date) return
  const o = day.eventId ? occurrences(s.events, day.date, day.date).find(e => e.id === day.eventId) : undefined
  if (o) { moveOccurrence({ ...o, kind: day.kind }, to); return }
  placeSession(to, day.kind, day.date)
}
/** Legt eine Einheit von Hand fest. Die Planung lässt sie danach stehen. */
export function placeSession(date: ISODate, kind: SessionKind, from?: ISODate) {
  set(s => ({
    events: [...s.events.filter(e => !(isSessionEvent(e.type) && e.date === date && !e.weekly)), { id: uid(), type: typeFor(kind), title: '', date, kind, fixed: true }],
    skipped: [...s.skipped.filter(d => d !== date), ...(from && from !== date ? [from] : [])],
  }))
}
export function skipDay(day: PlanDay) {
  const o = day.eventId ? occurrences(getState().events, day.date, day.date).find(e => e.id === day.eventId) : undefined
  if (o) removeOccurrence(o, false)
  set(s => ({ skipped: [...new Set([...s.skipped, day.date])] }))
}
export const unskip = (d: ISODate) => set(s => ({ skipped: s.skipped.filter(x => x !== d) }))
export function begin(plan: SessionPlan, day: PlanDay) {
  const s = getState(), ci = s.checkins.find(c => c.date === day.date)
  set({ active: startWorkout(plan, day.date, uid(), Date.now(), { lowReadiness: ci?.form === 1, locationId: day.cap.locationId ?? undefined }) })
}
export const setActive = (f: (a: ActiveWorkout) => ActiveWorkout) => set(s => (s.active ? { active: f(s.active) } : {}))
export function swapOptions(s: State, a: ActiveWorkout) {
  const d = a.log.date, ci = s.checkins.find(c => c.date === d)
  const near = gamesBetween(s, addDays(d, -1), addDays(d, 2)).length > 0
  return alternatives(s, a.log.exercises[a.index].exId, d, equipFor(s, a.log.locationId ?? null), ci, a.plan.items.map(i => i.exId), !near && ci?.form !== 1)
}
export { limitsFor, allowed }
