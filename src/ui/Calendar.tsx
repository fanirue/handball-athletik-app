import { useRef, useState } from 'react'
import { addDays, addMonths, diffDays, fmtLong, fmtShort, mondayOf, MONTHS, range, WD, weekday, type ISODate } from '../engine/dates'
import { occurrences, phaseOf } from '../engine/calendar'
import { isMain, KIND_LABEL } from '../engine/session'
import { sessionFor, type PlanDay } from '../engine/planner'
import type { CalEvent, EventType, Occurrence, SessionKind, State } from '../engine/types'
import { set, uid } from '../store/store'
import { EVENT_COLOR, EVENT_LABEL, isSessionEvent, moveOccurrence, moveSession, placeSession, removeOccurrence, unskip } from './actions'
import { usePlan } from './hooks'
import { ChangeSheet, LoadSheet } from './Today'
import { Chip, Field, Icon, NumIn, Seg, Sheet, Toggle, toast } from './kit'
import { IcsExport, IcsImport } from './Data'
import { PlanItems } from './Exercise'
import { PlacePick } from './Tendon'

type Drag = { label: string; x: number; y: number; over: ISODate | null }
const PHASE = { saison: 'Saison', vorbereitung: 'Vorbereitung', uebergang: 'Übergang', offseason: 'Saisonpause' }
export function Calendar() {
  const { days, state: s, today } = usePlan(42)
  const [mode, setMode] = useState<'w' | 'm'>('w')
  const [cur, setCur] = useState(today)
  const [sel, setSel] = useState<ISODate | null>(null)
  const [edit, setEdit] = useState<{ ev: CalEvent; occ?: Occurrence } | null>(null)
  const [plan, setPlan] = useState<PlanDay | null>(null)
  const [io, setIo] = useState<'' | 'in' | 'out'>('')
  const map = new Map(days.map(d => [d.date, d]))
  const mon = mondayOf(cur)
  const blank = (date: ISODate, type: EventType = 'game'): CalEvent => ({ id: uid(), type, title: '', date, fixed: true })
  const step = (n: number) => setCur(mode === 'w' ? addDays(cur, 7 * n) : addMonths(cur, n))
  const here = mode === 'w' ? mon <= today && today <= addDays(mon, 6) : cur.slice(0, 7) === today.slice(0, 7)
  return <div className="screen">
    <div className="row sp"><h1>Kalender</h1><button className="ic x" onClick={() => setEdit({ ev: blank(sel ?? (cur > today ? cur : today)) })} aria-label="Termin eintragen"><Icon n="plus" /></button></div>
    <div className="mt12"><Seg label="Ansicht" value={mode} onChange={setMode} options={[['w', 'Woche'], ['m', 'Monat']]} /></div>
    <div className="row sp mt12"><button className="ic" onClick={() => step(-1)} aria-label="Zurück"><Icon n="left" /></button>
      <button className="b" style={{ minHeight: 44, textAlign: 'center' }} onClick={() => setCur(today)}>{mode === 'w' ? `${fmtShort(mon).slice(4)} bis ${fmtShort(addDays(mon, 6)).slice(4)}` : `${MONTHS[+cur.slice(5, 7) - 1]} ${cur.slice(0, 4)}`}<span className="q xs" style={{ display: 'block', fontWeight: 500 }}>{here ? PHASE[phaseOf(s, today)] : 'Zu heute'}</span></button>
      <button className="ic" onClick={() => step(1)} aria-label="Weiter"><Icon n="right" /></button></div>
    {mode === 'w' ? <Week s={s} mon={mon} today={today} map={map} onDay={setSel} onEvent={o => setEdit({ ev: s.events.find(e => e.id === o.id)!, occ: o })} onPlan={setPlan} /> : <Month s={s} cur={cur} today={today} map={map} onDay={setSel} />}
    <div className="list mt24">
      {mode === 'w' && phaseOf(s, addDays(mon, 5)) === 'saison' && !occurrences(s.events, mon, addDays(mon, 6)).some(o => o.type === 'game') && <Toggle on={s.freeWeeks.includes(mon)} label="Diese Woche ist spielfrei" sub={s.profile.assumeGame === 'none' ? undefined : 'Sonst plant die App vorsichtig mit einem Spiel am Wochenende.'} onChange={v => set(x => ({ freeWeeks: v ? [...x.freeWeeks, mon] : x.freeWeeks.filter(q => q !== mon) }))} />}
      <button className="li" onClick={() => setIo('in')}><span className="grow">Spielplan importieren</span><Icon n="right" size={18} /></button>
      <button className="li" onClick={() => setIo('out')}><span className="grow">Trainings mit Erinnerung exportieren</span><Icon n="right" size={18} /></button>
    </div>
    <p className="q xs mt12">Einheiten sind für sechs Wochen vorausgeplant. Alles nach zwei Wochen ist nur eine Vorschau und ändert sich mit deinem Training.</p>
    {sel && <DaySheet s={s} date={sel} today={today} d={map.get(sel)} onClose={() => setSel(null)} onAdd={t => { setEdit({ ev: blank(sel, t) }); setSel(null) }} onEvent={o => { setEdit({ ev: s.events.find(e => e.id === o.id)!, occ: o }); setSel(null) }} onPlan={d => { setPlan(d); setSel(null) }} />}
    {edit && <EventSheet ev={edit.ev} occ={edit.occ} today={today} onClose={() => setEdit(null)} />}
    {plan && <PlanSheet d={map.get(plan.date) ?? plan} s={s} today={today} days={days} onClose={() => setPlan(null)} />}
    {io === 'in' && <IcsImport onClose={() => setIo('')} />}{io === 'out' && <IcsExport onClose={() => setIo('')} />}
  </div>
}
const evTitle = (o: CalEvent) => (isSessionEvent(o.type) && o.kind ? KIND_LABEL[o.kind] : o.title || EVENT_LABEL[o.type])
interface V { s: State; today: ISODate; map: Map<ISODate, PlanDay>; onDay: (d: ISODate) => void }

function Week({ s, mon, today, map, onDay, onEvent, onPlan }: V & { mon: ISODate; onEvent: (o: Occurrence) => void; onPlan: (d: PlanDay) => void }) {
  const occ = occurrences(s.events, mon, addDays(mon, 6))
  const [drag, setDrag] = useState<Drag | null>(null)
  const over = useRef<ISODate | null>(null)
  const handle = (label: string, drop: (to: ISODate) => void) => ({
    className: 'handle', role: 'button', 'aria-label': `${label} ziehen und verschieben`,
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); over.current = null; setDrag({ label, x: e.clientX, y: e.clientY, over: null }) },
    onPointerMove: (e: React.PointerEvent) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-day]'), d = el?.dataset.day ?? null
      over.current = d && d >= today ? d : null
      setDrag({ label, x: e.clientX, y: e.clientY, over: over.current })
      const sc = e.currentTarget.closest('.screen'); if (sc) { if (e.clientY < 130) sc.scrollTop -= 8; else if (e.clientY > innerHeight - 130) sc.scrollTop += 8 }
    },
    onPointerUp: () => { const t = over.current; setDrag(null); if (t) drop(t) }, onPointerCancel: () => setDrag(null), onClick: (e: React.MouseEvent) => e.stopPropagation(),
  })
  return <div className="mt8">{range(mon, 7).map(d => {
    const evs = occ.filter(o => o.occ === d && !(isSessionEvent(o.type) && map.has(d))), p = map.get(d), done = s.sessions.filter(x => x.date === d && x.endedAt)
    return <div key={d} data-day={d} className={'day' + (d === today ? ' now' : '') + (drag?.over === d ? ' drop' : '')}>
      <button className="dn" onClick={() => onDay(d)} aria-label={fmtLong(d) + ' öffnen'}>{WD[weekday(d)]}<b className="num">{+d.slice(8)}</b></button>
      <div>{evs.map(o => <div key={o.key} className="ev"><span className={'dot ' + EVENT_COLOR[o.type]} /><button className="grow" style={{ minHeight: 38 }} onClick={() => onEvent(o)}><span className="b" style={{ display: 'block', lineHeight: 1.25 }}>{evTitle(o)}</span><span className="q xs">{[o.title && o.type === 'game' ? 'Spiel' : '', o.time && o.time + ' Uhr', o.place].filter(Boolean).join(', ')}</span></button><span {...handle(evTitle(o), t => { if (t !== d) { moveOccurrence(o, t); toast('Termin verschoben, Plan angepasst') } })}><Icon n="grip" /></span></div>)}
        {done.map(x => <button key={x.id} className="ev" onClick={() => onDay(d)}><span className="teal"><Icon n="check" size={20} /></span><span className="grow"><span className="b">{x.title}</span><br /><span className="q xs">{x.minutes} Min geschafft</span></span></button>)}
        {p?.kind && <div className={'ev plan' + (isMain(p.kind) ? '' : ' tq')}><span className={'dot ' + (isMain(p.kind) ? 'or' : 'teal')} /><button className="grow" style={{ minHeight: 38 }} onClick={() => onPlan(p)}><span className="b" style={{ display: 'block', lineHeight: 1.25 }}>{KIND_LABEL[p.kind]}</span><span className="q xs">{sessionFor(s, p, today)?.minutes} Min{isMain(p.kind) && p.cap.locationId === 'home' ? ', zu Hause' : ''}{p.fixed ? ', von dir festgelegt' : ''}</span></button><span {...handle(KIND_LABEL[p.kind], t => { if (t !== d) { moveSession(p, t); toast('Einheit verschoben, Plan angepasst') } })}><Icon n="grip" /></span></div>}
        {!evs.length && !done.length && !p?.kind && <button className="q s" style={{ minHeight: 44, width: '100%' }} onClick={() => onDay(d)}>{p?.cap.assumedGame ? 'Vermutlich Spiel, noch nicht eingetragen' : s.skipped.includes(d) && d >= today ? 'Gestrichen' : 'Frei'}</button>}</div></div>
  })}{drag && <div className="ghost" style={{ left: Math.min(innerWidth - 90, Math.max(90, drag.x)), top: drag.y }}>{drag.label}{drag.over ? `, ${fmtShort(drag.over)}` : ''}</div>}</div>
}
function Month({ s, cur, today, map, onDay }: V & { cur: ISODate }) {
  const first = cur.slice(0, 8) + '01', from = mondayOf(first), n = diffDays(from, addMonths(first, 1)) > 35 ? 42 : 35
  const occ = occurrences(s.events, from, addDays(from, n - 1))
  return <><div className="month mt8">{WD.map(w => <span key={w}>{w}</span>)}{range(from, n).map(d => {
    const p = map.get(d), c: string[] = occ.filter(o => o.occ === d && !(isSessionEvent(o.type) && p)).map(o => EVENT_COLOR[o.type] || 'q')
    if (p?.cap.assumedGame) c.push('guess'); if (p?.kind) c.push(isMain(p.kind) ? 'or' : 'teal'); if (s.sessions.some(x => x.date === d && x.endedAt)) c.push('ok')
    const label = [...(p?.cap.assumedGame ? ['Vermutlich Spiel'] : []), ...occ.filter(o => o.occ === d).map(evTitle), ...(p?.kind ? [KIND_LABEL[p.kind]] : [])].join(', ')
    return <button key={d} className={'num' + (d.slice(0, 7) !== cur.slice(0, 7) ? ' out' : '') + (d === today ? ' now' : '')} onClick={() => onDay(d)} aria-label={fmtLong(d) + (label ? ': ' + label : '')}>{+d.slice(8)}<span className="ds">{c.slice(0, 3).map((x, i) => (x === 'ok' ? <span key={i} className="teal" style={{ lineHeight: 0 }}><Icon n="check" size={12} /></span> : <span key={i} className={'dot ' + x} />))}</span></button>
  })}</div><div className="row mt12 xs q" style={{ flexWrap: 'wrap', gap: 14 }}>{[['gold', 'Spiel'], ['guess', 'Spiel vermutet'], ['blue', 'Handball'], ['or', 'Kraft'], ['teal', 'Prävention'], ['', 'Sonstiges']].map(([c, t]) => <span key={t} className="row" style={{ gap: 6 }}><span className={'dot ' + c} />{t}</span>)}</div></>
}
function DaySheet({ s, date, today, d, onClose, onAdd, onEvent, onPlan }: { s: State; date: ISODate; today: ISODate; d?: PlanDay; onClose: () => void; onAdd: (t: EventType) => void; onEvent: (o: Occurrence) => void; onPlan: (d: PlanDay) => void }) {
  const occ = occurrences(s.events, date, date).filter(o => !(isSessionEvent(o.type) && d)), done = s.sessions.filter(x => x.date === date && x.endedAt)
  const [load, setLoad] = useState<Occurrence | null>(null)
  return <Sheet title={fmtLong(date)} onClose={onClose}>
    <div className="list">{occ.map(o => <button className="li" key={o.key} onClick={() => onEvent(o)}><span className={'dot ' + EVENT_COLOR[o.type]} /><span className="grow">{evTitle(o)}<span className="q s">{o.time ? `, ${o.time} Uhr` : ''}</span></span><Icon n="right" size={18} /></button>)}
      {d?.kind && <button className="li" onClick={() => onPlan(d)}><span className={'dot ' + (isMain(d.kind) ? 'or' : 'teal')} /><span className="grow">{KIND_LABEL[d.kind]}<span className="q s">, geplant</span></span><Icon n="right" size={18} /></button>}
      {done.map(x => <div className="li" key={x.id}><span className="teal"><Icon n="check" size={20} /></span><span className="grow">{x.title}, {x.minutes} Min</span></div>)}
      {!occ.length && !d?.kind && !done.length && <p className="li q">Keine Termine</p>}</div>
    {date <= today && occ.filter(o => o.type === 'game' || o.type === 'handball').map(o => { const l = s.loads.find(x => x.date === date && x.type === o.type); return <button key={o.key} className="btn mt12" onClick={() => setLoad(o)}>{l ? `${EVENT_LABEL[o.type]}: ${l.minutes} Min, Anstrengung ${l.rpe}` : `${o.type === 'game' ? 'Spielzeit' : 'Anstrengung'} eintragen`}</button> })}
    {d && !d.kind && s.skipped.includes(date) && <button className="btn mt12" onClick={() => unskip(date)}>Tag wieder einplanen</button>}
    {d && !d.kind && !d.cap.blocked && !d.cap.game && <><h3 className="mt24">Einheit hinzufügen</h3><div className="chips mt8">{(d.cap.legs === 0 ? ['PREV', 'REGEN'] as const : ['FULL_A', 'UPPER', 'LOWER', 'SHORT', 'PREV', 'REGEN'] as const).filter(k => !d.cap.handball || (k !== 'FULL_A' && k !== 'LOWER')).map(k => <Chip key={k} on={false} onClick={() => { placeSession(date, k as SessionKind); toast('Eingeplant'); onClose() }}>{KIND_LABEL[k]}</Chip>)}</div></>}
    <h3 className="mt24">Termin eintragen</h3><div className="chips mt8">{(['game', 'handball', 'unavailable', 'vacation', 'private'] as const).map(t => <Chip key={t} on={false} onClick={() => onAdd(t)}>{EVENT_LABEL[t]}</Chip>)}</div>
    {load && <LoadSheet date={date} type={load.type as 'game' | 'handball'} min={load.type === 'game' ? s.profile.gameMinutes : load.duration ?? 90} onClose={() => setLoad(null)} />}
  </Sheet>
}
export function PlanSheet({ d, s, today, days, onClose }: { d: PlanDay; s: State; today: ISODate; days: PlanDay[]; onClose: () => void }) {
  const [ch, setCh] = useState(false), p = sessionFor(s, d, today, s.checkins.find(c => c.date === d.date))
  if (!p) return null
  return <Sheet title={p.title} onClose={onClose} footer={<button className="btn" onClick={() => setCh(true)}>Verschieben oder ändern</button>}>
    <p className="q">{fmtLong(d.date)}, etwa {p.minutes} Minuten{p.deload ? ', Entlastungswoche' : ''}</p><PlacePick s={s} d={d} /><div className="mt12"><PlanItems plan={p} /></div>{d.note && <p className="note mt12">{d.note}</p>}
    {ch && <ChangeSheet d={d} days={days.filter(x => x.date >= mondayOf(d.date))} onClose={() => { setCh(false); onClose() }} />}</Sheet>
}
export function EventSheet({ ev, occ, today, onClose }: { ev: CalEvent; occ?: Occurrence; today: ISODate; onClose: () => void }) {
  const isNew = !occ
  const [e, setE] = useState<CalEvent>(ev), [only, setOnly] = useState(true)
  const serie = !!occ?.weekly, up = (p: Partial<CalEvent>) => setE(x => ({ ...x, ...p }))
  const [day, setDay] = useState(occ?.occ ?? ev.date)
  const save = () => {
    const c: CalEvent = { ...e, title: e.title.trim(), endDate: e.type === 'vacation' || e.type === 'unavailable' ? (e.endDate && e.endDate > day ? e.endDate : undefined) : undefined }
    if (serie && only) {
      const { weekly: _w, until: _u, exdates: _x, uid: _i, ...rest } = c
      set(s => ({ events: [...s.events.map(q => (q.id === ev.id ? { ...q, exdates: [...(q.exdates ?? []), occ!.occ] } : q)), { ...rest, id: uid(), date: day }] }))
    } else set(s => ({ events: isNew ? [...s.events, { ...c, date: day }] : s.events.map(q => (q.id === ev.id ? { ...c, date: serie ? addDays(c.date, diffDays(occ!.occ, day)) : day, exdates: serie && day !== occ!.occ ? c.exdates?.map(x => addDays(x, diffDays(occ!.occ, day))) : c.exdates } : q)) }))
    toast(isNew ? 'Eingetragen, Plan angepasst' : 'Geändert, Plan angepasst'); onClose()
  }
  const span = e.type === 'vacation' || e.type === 'unavailable'
  return <Sheet title={isNew ? 'Neuer Termin' : 'Termin'} onClose={onClose} footer={<><button className="btn p" onClick={save} disabled={!day}>Speichern</button>{!isNew && <button className="btn d" onClick={() => { const copy = ev; const before = copy; removeOccurrence(occ!, !(serie && only)); toast('Gelöscht', { label: 'Zurück', run: () => set(s => ({ events: [...s.events.filter(q => q.id !== before.id), before] })) }); onClose() }}>{serie && only ? 'Nur diesen Tag löschen' : 'Löschen'}</button>}</>}>
    {serie && <Seg label="Gilt für" value={only ? 1 : 0} onChange={v => setOnly(v === 1)} options={[[1, 'Nur dieser Tag'], [0, 'Ganze Serie']]} />}
    {isNew && <div className="chips mt8">{(['game', 'handball', 'strength', 'prevention', 'regen', 'unavailable', 'vacation', 'private'] as const).map(t => <Chip key={t} on={e.type === t} onClick={() => up({ type: t })}>{EVENT_LABEL[t]}</Chip>)}</div>}
    {e.type === 'strength' && <><p className="lab mt16">Art</p><div className="chips mt8"><Chip on={!e.kind} onClick={() => up({ kind: undefined })}>App entscheidet</Chip>{(['FULL_A', 'FULL_B', 'LOWER', 'UPPER', 'SHORT'] as const).map(k => <Chip key={k} on={e.kind === k} onClick={() => up({ kind: k })}>{KIND_LABEL[k]}</Chip>)}</div></>}
    <Field label="Titel"><input className="in" value={e.title} placeholder={EVENT_LABEL[e.type]} maxLength={80} onChange={x => up({ title: x.target.value })} /></Field>
    <Field label={span ? 'Erster Tag' : 'Tag'}><input className="in" type="date" value={day} onChange={x => setDay(x.target.value)} /></Field>
    {span && <Field label="Letzter Tag"><input className="in" type="date" min={day} value={e.endDate ?? day} onChange={x => up({ endDate: x.target.value || undefined })} /></Field>}
    {!span && <div className="row"><div className="grow"><Field label="Uhrzeit"><input className="in" type="time" value={e.time ?? ''} onChange={x => up({ time: x.target.value || undefined })} /></Field></div><div className="grow"><Field label="Dauer in Minuten"><NumIn value={e.duration} onChange={v => up({ duration: v ?? undefined })} max={1000} /></Field></div></div>}
    {e.type === 'game' && <Field label="Ort"><input className="in" value={e.place ?? ''} maxLength={120} onChange={x => up({ place: x.target.value || undefined })} /></Field>}
    {!(serie && only) && !span && <div className="mt16"><Seg label="Wiederholung" value={e.weekly ?? 0} onChange={v => up({ weekly: v || undefined })} options={[[0, 'Einmalig'], [1, 'Jede Woche'], [2, 'Alle 2 Wochen']]} />{!!e.weekly && <Field label="Bis (leer lassen für unbegrenzt)"><input className="in" type="date" min={day || today} value={e.until ?? ''} onChange={x => up({ until: x.target.value || undefined })} /></Field>}</div>}
  </Sheet>
}
