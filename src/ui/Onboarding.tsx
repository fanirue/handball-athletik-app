import { useState } from 'react'
import { addDays, mondayOf, todayISO, WD } from '../engine/dates'
import type { CalEvent } from '../engine/types'
import { set, uid } from '../store/store'
import { RestorePicker } from './Data'
import { askPersist, isStandalone } from './device'
import { useAll } from './hooks'
import { Injuries, Me, upP, WeekForm } from './Profile'

export function Onboarding() {
  const s = useAll(), [n, setN] = useState(0), [hb, setHb] = useState<Record<number, string>>({})
  const done = () => {
    const mon = mondayOf(todayISO())
    const evs: CalEvent[] = Object.entries(hb).map(([d, time]) => ({ id: uid(), type: 'handball', title: 'Handballtraining', date: addDays(mon, +d), weekly: 1, time: time || undefined, duration: 90, fixed: true }))
    set(x => ({ events: [...x.events, ...evs], onboarded: true, settings: { ...x.settings, created: todayISO() } })); void askPersist()
  }
  const last = 4
  return <div className="wo" style={{ zIndex: 1 }}><div className="bar" style={{ minHeight: 56 }}>{n > 0 && <><button className="link" style={{ padding: '0 10px' }} onClick={() => setN(n - 1)}>Zurück</button><div className="prog"><i style={{ width: `${(n / last) * 100}%` }} /></div><span style={{ width: 24 }} /></>}</div>
    <div className="mid" key={n}>
      {n === 0 && <><svg viewBox="0 0 200 120" className="fig" aria-hidden="true"><path d="M20 108C70 106 110 90 150 34" fill="none" stroke="#2C3F43" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 14" /><circle cx="156" cy="28" r="17" fill="#FF8A3D" /></svg><h1>Kraft, die auf dem Feld ankommt</h1><p className="mt16">Die App plant dein Athletiktraining um Spiele, Handballtraining und Beschwerden herum. Fünf kurze Schritte, dann steht dein Plan.</p><p className="note mt16">Alles, was du einträgst, bleibt auf diesem Gerät. Es gibt kein Konto und keinen Server.</p>
        {!isStandalone() && /iPhone|iPad/.test(navigator.userAgent) && <p className="note warn mt12">Du bist noch im Browser. Lege die App zuerst auf den Home-Bildschirm (Teilen, dann „Zum Home-Bildschirm“) und starte sie dort. Eingaben hier werden nicht mitgenommen.</p>}</>}
      {n === 1 && <><h1>Über dich</h1><Me s={s} onboarding /></>}
      {n === 2 && <><h1>Handballtraining</h1><p className="q mt8">Wann trainierst du mit der Mannschaft?</p><div className="week mt16">{WD.map((w, d) => <button key={w} className="chip" style={{ padding: 0, minWidth: 0 }} aria-pressed={d in hb} onClick={() => { const c = { ...hb }; if (d in c) delete c[d]; else c[d] = '20:00'; setHb(c) }}>{w}</button>)}</div>
        {Object.keys(hb).map(d => <label key={d} className="row sp mt12"><span className="b">{WD[+d]}, Beginn</span><input className="in" style={{ width: 140 }} type="time" value={hb[+d]} onChange={e => setHb({ ...hb, [+d]: e.target.value })} /></label>)}<p className="q s mt16">Spiele und Ausnahmen trägst du danach im Kalender ein oder importierst sie.</p></>}
      {n === 3 && <><h1>Krafttraining</h1><WeekForm s={s} /></>}
      {n === 4 && <><h1>Beschwerden</h1><p className="mt8 q">Trage auch ältere Verletzungen ein. Sie bestimmen, welche vorbeugenden Übungen in den Plan kommen. Unklare Angaben kannst du offen lassen und später ergänzen.</p><div className="mt12"><Injuries s={s} /></div></>}
    </div>
    <div className="foot">{n < last ? <button className="btn p" onClick={() => { if (n === 3 && !s.profile.strengthDays.length) upP({ strengthDays: [] }); setN(n + 1) }}>{n === 0 ? 'Loslegen' : 'Weiter'}</button> : <button className="btn p" onClick={done}>Plan erstellen</button>}
      {n === 0 && <RestorePicker>{pick => <button className="btn" onClick={pick}>Backup einspielen</button>}</RestorePicker>}</div></div>
}
