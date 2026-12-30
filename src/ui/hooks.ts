import { useEffect, useMemo, useState } from 'react'
import { addDays, todayISO, type ISODate } from '../engine/dates'
import { planRange, type PlanDay } from '../engine/planner'
import type { State } from '../engine/types'
import { useStore } from '../store/store'

export function useToday(): ISODate {
  const [d, setD] = useState(todayISO)
  useEffect(() => {
    const f = () => setD(todayISO())
    const i = setInterval(f, 30000)
    document.addEventListener('visibilitychange', f); window.addEventListener('focus', f)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', f); window.removeEventListener('focus', f) }
  }, [])
  return d
}
export const useAll = (): State => useStore(s => s)
/** Der Plan hängt nur von Planungsdaten ab, nicht vom laufenden Training. */
export function usePlan(days = 14): { days: PlanDay[]; state: State; today: ISODate } {
  const s = useAll(), today = useToday()
  const list = useMemo(() => planRange(s, today, days), [s.profile, s.settings, s.locations, s.events, s.freeWeeks, s.skipped, s.injuries, s.checkins, s.loads, s.sessions, s.lastPlan, s.weights, s.places, s.tendon, s.tendonChecks, today, days])
  return { days: list, state: s, today }
}
export function useNow(ms = 500, on = true): number {
  const [n, setN] = useState(Date.now)
  useEffect(() => { if (!on) return; const f = () => setN(Date.now()); f(); const i = setInterval(f, ms); document.addEventListener('visibilitychange', f); return () => { clearInterval(i); document.removeEventListener('visibilitychange', f) } }, [ms, on])
  return n
}
export const yesterday = (d: ISODate) => addDays(d, -1)
