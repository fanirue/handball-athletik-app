import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { addDays, fmtShort } from './engine/dates'
import { planDiff } from './engine/planner'
import type { SessionKind } from './engine/types'
import { makeBackup } from './store/backup'
import { getState, set, useStore } from './store/store'
import { usePlan } from './ui/hooks'
import { Icon, toast, ToastHost } from './ui/kit'
import { Today } from './ui/Today'
import { Calendar } from './ui/Calendar'
import { Training } from './ui/Training'
import { Progress } from './ui/Progress'
import { Profile } from './ui/Profile'
import { Onboarding } from './ui/Onboarding'
import { Workout } from './ui/Workout'
import { shareFile } from './ui/device'

const TABS = [['today', 'Heute', 'today'], ['cal', 'Kalender', 'cal'], ['tr', 'Training', 'dumb'], ['prog', 'Fortschritt', 'chart'], ['prof', 'Profil', 'user']] as const
type Tab = (typeof TABS)[number][0]
export class Guard extends Component<{ children: ReactNode }, { e: Error | null }> {
  state = { e: null as Error | null }
  static getDerivedStateFromError(e: Error) { return { e } }
  render() {
    if (!this.state.e) return this.props.children
    return <div className="screen"><h1>Da ist etwas schiefgegangen</h1><p className="mt12">Deine Daten sind gespeichert. Starte die App neu. Hilft das nicht, sichere zuerst ein Backup.</p><button className="btn p mt24" onClick={() => location.reload()}>Neu starten</button><button className="btn mt8" onClick={async () => void shareFile('Athletik-Backup.json', await makeBackup(getState()), 'application/json')}>Backup erstellen</button><p className="q xs mt24">{this.state.e.message}</p></div>
  }
}
/** Merkt sich den gezeigten Plan und meldet Änderungen kurz. */
function PlanKeeper() {
  const { days, today } = usePlan(), first = useRef(true)
  useEffect(() => {
    const old = getState().lastPlan, next: Record<string, SessionKind> = {}
    for (const [d, k] of Object.entries(old)) if (d < today && d >= addDays(today, -3)) next[d] = k
    // Heute bleibt vermerkt, auch wenn die Einheit erledigt ist
    for (const d of days) if (d.kind) next[d.date] = d.kind; else if (d.done && old[d.date]) next[d.date] = old[d.date]
    if (JSON.stringify(Object.entries(old).sort()) === JSON.stringify(Object.entries(next).sort())) { first.current = false; return }
    const diff = Object.keys(old).length ? planDiff(old, days.filter(d => d.date < addDays(today, 8))) : []
    if (diff.length && !first.current) { const [d, t] = diff[0].split('|'); toast(`${fmtShort(d)} ${t}${diff.length > 1 ? `, ${diff.length - 1} weitere Änderung${diff.length > 2 ? 'en' : ''}` : ''}`) }
    first.current = false; set({ lastPlan: next })
  }, [days, today])
  return null
}
export function App() {
  const on = useStore(s => s.onboarded), active = useStore(s => s.active), [tab, setTab] = useState<Tab>('today'), [open, setOpen] = useState(!!active), had = useRef(!!active)
  useEffect(() => { if (active && !had.current) setOpen(true); had.current = !!active; if (!active) setOpen(false) }, [active])
  useEffect(() => { const f = () => setOpen(true); window.addEventListener('open-workout', f); return () => window.removeEventListener('open-workout', f) }, [])
  if (!on) return <><Onboarding /><ToastHost /></>
  return <><PlanKeeper />
    {active && open ? <Workout onLeave={() => { setOpen(false); setTab('today') }} /> : <div className="app">
      <main key={tab} style={{ display: 'contents' }}>{tab === 'today' ? <Today go={setTab} /> : tab === 'cal' ? <Calendar /> : tab === 'tr' ? <Training /> : tab === 'prog' ? <Progress /> : <Profile />}</main>
      {active && tab !== 'today' && <button className="btn p" style={{ borderRadius: 0, minHeight: 48 }} onClick={() => setOpen(true)}><Icon n="play" size={18} />Training läuft</button>}
      <nav className="tabs" aria-label="Bereiche">{TABS.map(([id, l, ic]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}><Icon n={ic} />{l}</button>)}</nav></div>}
    <ToastHost /></>
}
