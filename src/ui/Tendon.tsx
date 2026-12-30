import { useState } from 'react'
import { addDays, diffDays, fmtLong, mondayOf, type ISODate } from '../engine/dates'
import { gamesBetween } from '../engine/calendar'
import { sessionFor, type PlanDay } from '../engine/planner'
import { isMain } from '../engine/session'
import { badMorning, FOCUS_DAYS, LEVELS, tendonDone, tendonLevel, tendonPlan } from '../engine/tendon'
import type { State, TendonCheck } from '../engine/types'
import { getState, set } from '../store/store'
import { begin } from './actions'
import { unlockAudio } from './device'
import { PlanItems } from './Exercise'
import { Confirm, Field, Icon, Pain, ReasonLegend, Reasons, Seg, Sheet, toast } from './kit'

const DOCTOR = 'Lass die Sehne vor dem ersten Spiel von Arzt oder Physio anschauen. Ob du spielen kannst, entscheidet nicht diese App, auch nicht bei wenig Schmerz.'
const openTendon = (s: State) => s.injuries.some(i => i.region === 'achilles' && i.status !== 'abgeheilt')

/** Karte auf „Heute“: anbieten, Morgen-Check, Sehnenblock, Ende */
export function TendonCard({ s, d, today, included }: { s: State; d: PlanDay; today: ISODate; included: boolean }) {
  const [sheet, setSheet] = useState<'' | 'setup' | 'check' | 'info'>('')
  const t = s.tendon, sheets = <>{sheet === 'setup' && <TendonSetup s={s} today={today} onClose={() => setSheet('')} />}{sheet === 'check' && <TendonCheckSheet date={today} onClose={() => setSheet('')} />}{sheet === 'info' && <TendonInfo s={s} today={today} onClose={() => setSheet('')} onSetup={() => setSheet('setup')} />}</>
  const row = (title: string, sub: string, f: () => void) => <><button className="card row sp mt12" style={{ width: '100%' }} onClick={f}><span><span className="b" style={{ display: 'block' }}>{title}</span><span className="q s">{sub}</span></span><Icon n="right" size={20} /></button>{sheets}</>
  if (!t) return openTendon(s) ? row('Schwerpunkt Achillessehne', 'Zwei Wochen gezielt und vorsichtig aufbauen. Tippen zum Einrichten.', () => setSheet('setup')) : null
  if (today < t.start) return row('Schwerpunkt Achillessehne', `Beginnt am ${fmtLong(t.start)}. Tippen zum Ändern.`, () => setSheet('setup'))
  if (today > t.until) {
    if (diffDays(t.until, today) > 5) return null
    return <><div className="card mt12"><p className="b">Zwei Wochen Sehnen-Schwerpunkt sind vorbei</p><p className="q s mt8">Ab jetzt läuft wieder die normale Vorbeugung. {DOCTOR}</p>
      <div className="row mt12"><button className="btn sm grow" onClick={() => { set({ tendon: { ...t, until: addDays(today, 6) } }); toast('Um eine Woche verlängert') }}>Eine Woche länger</button><button className="btn sm grow" onClick={() => set({ tendon: null })}>Verstanden</button></div></div></>
  }
  const p = tendonPlan(s, today, s.checkins.find(c => c.date === today)); if (!p) return null
  const c = s.tendonChecks.find(q => q.date === today), done = tendonDone(s, today)
  const only = p.items.length ? sessionFor(s, d, today, s.checkins.find(q => q.date === today), 'TENDON') : null
  return <section className="card mt12" aria-label="Achillessehne">
    <div className="row sp"><h3>Achillessehne</h3><span className="q s num">Tag {diffDays(t.start, today) + 1} von {diffDays(t.start, t.until) + 1}</span></div>
    <button className="btn sm mt12" style={{ width: '100%' }} onClick={() => setSheet('check')}>{c ? `Heute Morgen: Schmerz ${c.pain}, ${c.trend}` : 'Wie war die Sehne heute Morgen?'}</button>
    <p className="mt12">{done ? 'Für heute erledigt.' : p.rest ?? (included ? `${p.name}. Ist in deiner heutigen Einheit enthalten.` : `${p.name}, etwa ${only?.minutes} Minuten ohne Geräte.`)}</p>
    {badMorning(c) && <p className="note warn mt12">Die Sehne reagiert gereizt. Heute weniger, und bei starken oder zunehmenden Schmerzen pausieren und abklären lassen.</p>}
    {!done && only && !s.active && <button className={'btn mt12 ' + (included ? '' : 't')} onClick={() => { unlockAudio(s.settings.soundOverMute); begin(only, { ...d, cap: { ...d.cap, locationId: 'home' } }) }}>{included ? 'Nur den Sehnenteil machen' : 'Sehnenblock starten'}</button>}
    <button className="link" onClick={() => setSheet('info')}><Icon n="info" size={20} />Ablauf und Regeln</button>{sheets}</section>
}
function TendonInfo({ s, today, onClose, onSetup }: { s: State; today: ISODate; onClose: () => void; onSetup: () => void }) {
  const lv = tendonLevel(s, today).level, p = tendonPlan(s, today)
  const next = gamesBetween(s, today, addDays(today, 28)).find(g => !g.assumed)
  return <Sheet title="Achillessehne" onClose={onClose} footer={<button className="btn" onClick={onSetup}>Zeitraum ändern oder beenden</button>}>
    <p className="note warn">{DOCTOR}{next ? ` Dein nächstes eingetragenes Spiel ist am ${fmtLong(next.date)}.` : ''}</p>
    <h3 className="mt24">Stufen</h3><ol className="steps">{LEVELS.map((l, i) => <li key={l.name}><b>{i + 1}</b><span className={i === lv ? 'b' : ''}>{l.name}{i === lv ? ', aktuelle Stufe' : ''}</span></li>)}</ol>
    {p && p.items.length > 0 && <><h3 className="mt24">Heute</h3><div className="mt8"><PlanItems plan={{ kind: 'TENDON', title: '', focus: '', minutes: 0, warmup: [], items: p.items, why: [], deload: false, warnings: [] }} /></div></>}
    <RedFlags />{p && p.why.length > 0 && <><h3 className="mt24">Begründung</h3><div className="mt8"><Reasons items={p.why} /></div><ReasonLegend /></>}</Sheet>
}
const RedFlags = () => <p className="note warn mt16">Sofort ärztlich abklären lassen: plötzlicher Schmerz wie ein Tritt oder Knall, deutliche Schwellung oder wenn du nicht mehr auf den Zehen stehen kannst.</p>
export function TendonSetup({ s, today, onClose }: { s: State; today: ISODate; onClose: () => void }) {
  const mon = mondayOf(today) === today ? today : addDays(mondayOf(today), 7)
  const running = !!s.tendon && s.tendon.until >= today, [start, setStart] = useState(running ? s.tendon!.start : mon), [end, setEnd] = useState(false)
  const inj = s.injuries.find(i => i.region === 'achilles' && i.status !== 'abgeheilt')
  return <Sheet title="Schwerpunkt Achillessehne" onClose={onClose} footer={<><button className="btn p" disabled={!start} onClick={() => { set({ tendon: { start, until: addDays(start, FOCUS_DAYS - 1) } }); toast('Schwerpunkt eingeplant'); onClose() }}>{running ? 'Übernehmen' : 'Für zwei Wochen einplanen'}</button>{running && <button className="btn d" onClick={() => setEnd(true)}>Schwerpunkt beenden</button>}</>}>
    <p>Zwei Wochen lang bekommt die Sehne fast jeden Tag eine kurze, dosierte Belastung. Das geht ohne Geräte. Sprünge plant die App in dieser Zeit nicht. Danach geht es mit der normalen Vorbeugung weiter.</p>
    <p className="mt12">Jeden Morgen gibst du kurz an, wie sich die Sehne anfühlt. Nur wenn sie ruhig bleibt, wird es schwerer. Das nächste Spiel beschleunigt nichts.</p>
    <Field label="Erster Tag"><input className="in" type="date" value={start} onChange={e => setStart(e.target.value)} /></Field>{start && <p className="q s mt8">Bis {fmtLong(addDays(start, FOCUS_DAYS - 1))}</p>}
    {inj?.status === 'akut' && <p className="note warn mt12">Der Status steht auf Akut. Solange das so ist, plant die App keine Belastung für die Sehne.</p>}
    {inj?.status === 'ungeklaert' && <p className="note mt12">Der Status steht auf Noch ungeklärt. Deshalb bleibt es bei beidbeinigen, leichten Übungen. Einbeinig geht es erst weiter, wenn Arzt oder Physio die Sehne eingeordnet hat.</p>}
    <p className="note warn mt12">{DOCTOR}</p><RedFlags />
    {end && <Confirm title="Schwerpunkt beenden?" text="Die normale Vorbeugung bleibt im Plan. Deine Angaben bleiben gespeichert." yes="Beenden" onYes={() => { set({ tendon: null }); onClose() }} onClose={() => setEnd(false)} />}</Sheet>
}
function TendonCheckSheet({ date, onClose }: { date: ISODate; onClose: () => void }) {
  const old = getState().tendonChecks.find(c => c.date === date), [pain, setPain] = useState(old?.pain), [trend, setTrend] = useState<TendonCheck['trend'] | undefined>(old?.trend)
  const save = () => {
    set(s => ({
      tendonChecks: [...s.tendonChecks.filter(c => c.date !== date), { date, pain: pain!, trend: trend! }].sort((a, b) => a.date.localeCompare(b.date)),
      injuries: s.injuries.map(i => (i.region !== 'achilles' || i.status === 'abgeheilt' ? i : { ...i, pain: [...i.pain.filter(p => p.date !== date), { date, value: Math.max(pain!, old ? 0 : i.pain.find(p => p.date === date)?.value ?? 0), note: 'morgens' }].sort((a, b) => a.date.localeCompare(b.date)) })),
    })); toast('Belastung angepasst'); onClose()
  }
  return <Sheet title="Sehne am Morgen" onClose={onClose} footer={<button className="btn p" disabled={pain == null || !trend} onClick={save}>Übernehmen</button>}>
    <Pain label="Schmerz bei den ersten Schritten" value={pain} onChange={setPain} />
    <p className="lab mt24">Schmerz und Steifigkeit im Vergleich zu gestern</p><div className="mt8"><Seg label="Vergleich zu gestern" value={trend} onChange={setTrend} options={[['besser', 'Besser'], ['gleich', 'Gleich'], ['schlechter', 'Schlechter']]} /></div>
    <p className="note mt16">Ab 3 von 10 oder bei „Schlechter“ geht es eine Stufe zurück. Ein niedriger Wert ist keine Freigabe zum Spielen.</p></Sheet>
}
/** Ort einer geplanten Krafteinheit für genau diesen Tag */
export function PlacePick({ s, d }: { s: State; d: PlanDay }) {
  if (!d.kind || !isMain(d.kind) || d.cap.locationId === 'vacation') return null
  const ls = s.locations.filter(l => l.id !== 'vacation')
  const pick = (id: string) => { set(x => ({ places: { ...x.places, [d.date]: id } })); toast(id === 'home' ? 'Auf Übungen ohne Geräte umgestellt' : 'Übungen an den Ort angepasst') }
  return <div className="mt12">{ls.length <= 3 ? <Seg label="Trainingsort" value={d.cap.locationId ?? 'home'} onChange={pick} options={ls.map(l => [l.id, l.name])} />
    : <div className="chips" role="group" aria-label="Trainingsort">{ls.map(l => <button key={l.id} className="chip" aria-pressed={l.id === d.cap.locationId} onClick={() => pick(l.id)}>{l.name}</button>)}</div>}</div>
}
