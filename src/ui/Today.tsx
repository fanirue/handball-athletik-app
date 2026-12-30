import { useState } from 'react'
import { addDays, diffDays, fmtLong, WD, weekday } from '../engine/dates'
import { gamesBetween, occurrences } from '../engine/calendar'
import { sessionFor, type PlanDay } from '../engine/planner'
import { isMain, KIND_LABEL } from '../engine/session'
import { STATUS_LABEL } from '../engine/injuries'
import { REGION_LABEL } from '../engine/exercises'
import type { CheckIn, SessionKind } from '../engine/types'
import { getState, set, useStorageError } from '../store/store'
import { begin, EVENT_COLOR, EVENT_LABEL, moveSession, placeSession, skipDay, unskip } from './actions'
import { PlanItems } from './Exercise'
import { usePlan, useNow } from './hooks'
import { Chip, Confirm, Field, Icon, NumIn, Pain, Reasons, ReasonLegend, Seg, Sheet, fmt, toast } from './kit'
import { askPersist, unlockAudio } from './device'
import { finish } from '../engine/workout'
import { exportBackup } from './Data'
import { UpdateCard } from './update'
import { PlacePick, TendonCard } from './Tendon'

export function Today({ go }: { go: (t: 'cal' | 'prof' | 'prog') => void }) {
  const { days, state: s, today } = usePlan()
  const d = days[0]
  const ci = s.checkins.find(c => c.date === today)
  const plan = sessionFor(s, d, today, ci)
  const [sheet, setSheet] = useState<'' | 'check' | 'why' | 'change' | 'weight' | 'load' | 'warn'>('')
  const [discard, setDiscard] = useState(false)
  const err = useStorageError()
  const now = useNow(60000)
  const occ = occurrences(s.events, today, today)
  const next = gamesBetween(s, today, addDays(today, 21)).find(g => !g.assumed || g.date > today)
  const nextEv = next && occurrences(s.events, next.date, next.date).find(o => o.type === 'game')
  const doneToday = s.sessions.filter(x => x.date === today && x.endedAt && x.kind !== 'TENDON')
  const y = addDays(today, -1)
  const missed = s.lastPlan[y] && isMain(s.lastPlan[y]) && !s.sessions.some(x => x.date === y && x.kind !== 'TENDON') && !s.skipped.includes(y)
  // Nach Spiel oder Training nach der tatsächlichen Belastung fragen
  const ask = [y, today].flatMap(q => occurrences(s.events, q, q).filter(o => (o.type === 'game' || o.type === 'handball') && !s.loads.some(l => l.date === q && l.type === o.type) && (q < today || (!!o.time && new Date(now).getHours() * 60 + new Date(now).getMinutes() > +o.time.slice(0, 2) * 60 + +o.time.slice(3) + (o.duration ?? 90)))))
  const lastKg = s.weights.at(-1)
  const backupDue = s.sessions.length + s.weights.length > 0 && (now - (s.settings.lastBackup ?? Date.parse(s.settings.created))) / 864e5 >= 7
  const start = () => { unlockAudio(s.settings.soundOverMute); void askPersist(); begin(plan!, d) }
  const staleActive = s.active && s.active.log.date < today

  return <div className="screen">
    <p className="q b s">{fmtLong(today)}</p>
    {err && <div className="note warn mt12" role="alert">{err}</div>}
    <UpdateCard />
    {s.active ? <section className="hero mt8"><h1>{s.active.log.title}</h1><p className="q mt8">{staleActive ? `Dieses Training vom ${fmtLong(s.active.log.date)} ist noch offen.` : 'Dein Training läuft noch. Alle Sätze sind gespeichert.'}</p>
      <button className="btn p mt16" onClick={() => { unlockAudio(s.settings.soundOverMute); window.dispatchEvent(new Event('open-workout')) }}><Icon n="play" />Training fortsetzen</button>
      {staleActive && <button className="btn mt8" onClick={() => { const a = getState().active!; set(x => ({ sessions: a.log.exercises.some(e => e.sets.some(t => t.done)) ? [...x.sessions, finish(a, Date.now(), {})] : x.sessions, active: null })); toast('Training abgeschlossen') }}>Mit den erledigten Sätzen abschließen</button>}
      <button className="link red" onClick={() => setDiscard(true)}>Verwerfen</button></section>
    : doneToday.length ? <section className="hero mt8"><p className="teal b">Geschafft</p><h1>{doneToday.at(-1)!.title}</h1><p className="q mt8">{doneToday.at(-1)!.minutes} Minuten, {doneToday.at(-1)!.exercises.reduce((n, e) => n + e.sets.filter(t => t.done).length, 0)} Sätze.{days[1]?.kind ? ` Morgen: ${KIND_LABEL[days[1].kind]}.` : ''}</p></section>
    : d.cap.game && !d.cap.assumedGame ? <section className="hero mt8"><p className="gold b">Spieltag</p><h1>{nextEv?.title || 'Spiel'}</h1><p className="q mt8">{[nextEv?.time && nextEv.time + ' Uhr', nextEv?.place].filter(Boolean).join(', ')}</p><p className="mt12">Heute kein Krafttraining. Wärm dich wie gewohnt mit der Mannschaft auf.</p></section>
    : plan && plan.items.length ? <section className="hero mt8">
      <p className={'b ' + (isMain(plan.kind) ? 'or' : 'teal')}>{plan.focus}</p><h1>{plan.title}</h1>
      <div className="row mt12" style={{ gap: 18 }}><span><span className="big" style={{ fontSize: 44 }}>{plan.minutes}</span> <span className="q b">Min</span></span><span className="q s">{plan.items.length} Übungen{plan.deload ? ', Entlastungswoche' : ''}</span></div>
      <PlacePick s={s} d={d} />
      <button className={'btn mt16 ' + (isMain(plan.kind) ? 'p' : 't')} onClick={start}>Training starten</button>
      <div className="row sp mt8"><button className="link" onClick={() => setSheet('why')}><Icon n="info" size={20} />Warum?</button><button className="link" onClick={() => setSheet('change')}>Ändern</button></div></section>
    : <section className="hero mt8"><h1>{d.cap.assumedGame ? 'Vermutlich Spieltag' : occ.find(o => o.type === 'handball') ? 'Handballtraining' : 'Frei'}</h1><p className="q mt8">{d.cap.assumedGame ? 'Du hast für diese Woche kein Spiel eingetragen. Trage es ein oder markiere die Woche im Kalender als spielfrei.' : s.skipped.includes(today) ? 'Du hast die heutige Einheit gestrichen.' : d.cap.reasons[0]?.text ?? 'Heute bringt Erholung mehr als eine weitere Einheit.'}</p>
      <div className="row sp mt8">{s.skipped.includes(today) ? <button className="link" onClick={() => unskip(today)}>Doch trainieren</button> : <button className="link" onClick={() => setSheet('why')}>Warum?</button>}<button className="link" onClick={() => setSheet('change')}>Einheit wählen</button></div></section>}

    {d.note && !doneToday.length && <div className="note mt12">{d.note}</div>}
    {plan?.warnings.map(w => <div className="note warn mt12" key={w}>{w}</div>)}
    {missed && !s.active && !doneToday.length && <div className="note mt12">Gestern ist {KIND_LABEL[s.lastPlan[y]]} ausgefallen. Der Plan ist angepasst, nichts wird einfach angehängt.</div>}

    {!doneToday.length && !s.active && <button className="card row sp mt12" style={{ width: '100%' }} onClick={() => setSheet('check')}>
      <span><span className="b" style={{ display: 'block' }}>{ci ? ['', 'Heute müde', 'Heute normal', 'Heute frisch'][ci.form] : 'Wie fühlst du dich?'}</span><span className="q s">{ci ? 'Das Training ist darauf abgestimmt. Tippen zum Ändern.' : 'Kurz angeben, dann passt sich das Training an.'}</span></span><Icon n="right" size={20} /></button>}

    <TendonCard s={s} d={d} today={today} included={!!plan?.items.some(i => i.slot === 'tendon') && !doneToday.length} />
    {ask.map(o => <LoadCard key={o.key} date={o.occ} type={o.type as 'game' | 'handball'} title={o.title || EVENT_LABEL[o.type]} yesterday={o.occ === y} min={o.type === 'game' ? s.profile.gameMinutes : o.duration ?? 90} />)}

    <section className="sec"><div className="row sp"><h2>Nächste Tage</h2><button className="link" onClick={() => go('cal')}>Kalender</button></div>
      <div className="week">{days.slice(0, 7).map(x => <WeekDay key={x.date} d={x} now={x.date === today} go={() => go('cal')} />)}</div>
      {next && <p className="mt12"><span className="gold b">{next.date === today ? 'Heute Spiel' : diffDays(today, next.date) === 1 ? 'Morgen Spiel' : `Spiel in ${diffDays(today, next.date)} Tagen`}</span><span className="q">{next.assumed ? ', vermutet' : nextEv?.title ? `, ${nextEv.title}` : ''}</span></p>}</section>

    {plan && plan.items.length > 0 && !s.active && !doneToday.length && <section className="sec"><h2>Übungen</h2><PlanItems plan={plan} /></section>}

    <section className="sec row" style={{ alignItems: 'stretch' }}>
      <button className="card grow" onClick={() => setSheet('weight')}><span className="q s">Körpergewicht</span><span className="row" style={{ gap: 6, alignItems: 'baseline', marginTop: 4 }}><span className="big" style={{ fontSize: 32 }}>{lastKg ? fmt(lastKg.kg) : '–'}</span><span className="q">kg</span></span><span className="link s">Eintragen</span></button>
    </section>
    {backupDue && <div className="card mt12"><p className="b">Backup machen</p><p className="q s mt8">Deine Daten liegen nur auf diesem iPhone. Wird das App-Symbol gelöscht, sind sie weg. Sichere sie etwa einmal pro Woche.</p><button className="btn sm mt12" onClick={() => void exportBackup()}>Jetzt sichern</button></div>}

    {sheet === 'check' && <CheckInSheet date={today} onClose={() => setSheet('')} />}
    {sheet === 'why' && <Sheet title="Warum dieser Plan?" onClose={() => setSheet('')}><Reasons items={[...d.why, ...(plan?.why ?? [])]} /><ReasonLegend /></Sheet>}
    {sheet === 'change' && <ChangeSheet d={d} days={days} onClose={() => setSheet('')} />}
    {sheet === 'weight' && <WeightSheet date={today} onClose={() => setSheet('')} />}
    {discard && <Confirm danger title="Training verwerfen?" text="Alle Sätze dieses Trainings werden gelöscht." yes="Verwerfen" onYes={() => set({ active: null })} onClose={() => setDiscard(false)} />}
  </div>
}
const short: Record<SessionKind, string> = { FULL_A: 'Kraft', FULL_B: 'Kraft', LOWER: 'Beine', UPPER: 'Oben', SHORT: 'Kurz', PREV: 'Präv.', REGEN: 'Erhol.', TENDON: 'Sehne' }
function WeekDay({ d, now, go }: { d: PlanDay; now: boolean; go: () => void }) {
  const t = d.cap.game ? 'Spiel' : d.cap.handball ? 'Handb.' : d.done ? 'Fertig' : d.kind ? short[d.kind] : 'Frei'
  const c = d.cap.game ? 'gold' : d.cap.handball ? 'blue' : d.kind ? (isMain(d.kind) ? 'or' : 'teal') : ''
  return <button className={'wd' + (now ? ' now' : '')} onClick={go} aria-label={`${fmtLong(d.date)}: ${t}`}>{WD[weekday(d.date)]}<b className="num">{+d.date.slice(8)}</b><span className={c} style={{ fontSize: 11, fontWeight: 700 }}>{t}</span></button>
}
export function CheckInSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const s = getState(), old = s.checkins.find(c => c.date === date)
  const [c, setC] = useState<CheckIn>(old ?? { date, form: 2, soreLegs: 0, soreUpper: 0, pain: {} })
  const inj = s.injuries.filter(i => i.status !== 'abgeheilt')
  const save = () => {
    set(x => ({ checkins: [...x.checkins.filter(q => q.date !== date), c].sort((a, b) => a.date.localeCompare(b.date)), injuries: x.injuries.map(i => (c.pain[i.id] == null ? i : { ...i, pain: [...i.pain.filter(p => p.date !== date), { date, value: c.pain[i.id] }].sort((a, b) => a.date.localeCompare(b.date)) })) }))
    toast('Training angepasst'); onClose()
  }
  return <Sheet title="Wie fühlst du dich?" onClose={onClose} footer={<button className="btn p" onClick={save}>Übernehmen</button>}>
    <Seg label="Tagesform" value={c.form} onChange={form => setC({ ...c, form })} options={[[1, 'Müde'], [2, 'Normal'], [3, 'Frisch']]} />
    <p className="lab mt16">Muskelkater Beine</p><Seg label="Muskelkater Beine" value={c.soreLegs} onChange={soreLegs => setC({ ...c, soreLegs })} options={[[0, 'Keiner'], [1, 'Etwas'], [2, 'Stark']]} />
    <p className="lab mt16">Muskelkater Oberkörper</p><Seg label="Muskelkater Oberkörper" value={c.soreUpper} onChange={soreUpper => setC({ ...c, soreUpper })} options={[[0, 'Keiner'], [1, 'Etwas'], [2, 'Stark']]} />
    <p className="lab mt16">Zeit heute</p><div className="chips">{([undefined, 20, 30, 45, 60, 90] as const).map(m => <Chip key={m ?? 0} on={c.minutes === m} onClick={() => setC({ ...c, minutes: m })}>{m ? `${m} Min` : 'Wie geplant'}</Chip>)}</div>
    {inj.length > 0 && <div className="mt24"><h3>Schmerzen heute</h3>{inj.map(i => <Pain key={i.id} label={`${REGION_LABEL[i.region]}${i.side === 'links' || i.side === 'rechts' ? ' ' + i.side : ''}`} value={c.pain[i.id]} onChange={v => setC({ ...c, pain: { ...c.pain, [i.id]: v } })} />)}<p className="note mt16">Ein niedriger Wert ist keine medizinische Freigabe. Sperren hebst du nur über den Status der Beschwerde auf ({inj.map(i => STATUS_LABEL[i.status]).filter((v, i, a) => a.indexOf(v) === i).join(', ')}).</p></div>}
  </Sheet>
}
export function ChangeSheet({ d, days, onClose }: { d: PlanDay; days: PlanDay[]; onClose: () => void }) {
  const all: SessionKind[] = ['FULL_A', 'FULL_B', 'LOWER', 'UPPER', 'SHORT', 'PREV', 'REGEN']
  // Was an diesem Tag nicht sinnvoll ist, bleibt sichtbar gesperrt statt still ersetzt zu werden
  const near = d.cap.legs === 0
  const ok = (k: SessionKind) => !d.cap.blocked && !d.cap.game && (near ? d.cap.kinds.includes(k) || k === 'PREV' || k === 'REGEN' : d.cap.kinds.includes(k) || k === 'REGEN' || k === 'PREV' || k === 'SHORT' || (d.cap.handball ? k === 'UPPER' : !d.cap.kinds.some(isMain) && d.cap.maxMin > 40))
  return <Sheet title={fmtLong(d.date)} onClose={onClose}>
    {d.kind && <><h3>{KIND_LABEL[d.kind]} verschieben</h3><div className="chips mt8">{days.filter(x => x.date !== d.date).slice(0, 7).map(x => <button key={x.date} className="chip" disabled={x.cap.game || x.cap.blocked} onClick={() => { moveSession(d, x.date); toast('Verschoben, Plan angepasst'); onClose() }}>{WD[weekday(x.date)]} {+x.date.slice(8)}.</button>)}</div>
      <button className="btn d mt16" onClick={() => { skipDay(d); toast('Einheit gestrichen', { label: 'Zurück', run: () => unskip(d.date) }); onClose() }}>Einheit streichen</button></>}
    <h3 className="mt24">Einheit wählen</h3><div className="list mt8">{all.map(k => <button key={k} className="li" disabled={!ok(k)} onClick={() => { placeSession(d.date, k); onClose() }}><span className={'dot ' + (isMain(k) ? 'or' : 'teal')} /><span className="grow">{KIND_LABEL[k]}</span>{d.kind === k && <Icon n="check" size={20} />}</button>)}</div>
    {d.cap.reasons.length > 0 && <div className="mt16"><Reasons items={d.cap.reasons} /></div>}
  </Sheet>
}
export function WeightSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const s = getState(); const [d, setD] = useState(date); const [kg, setKg] = useState<number | null>(s.weights.find(w => w.date === date)?.kg ?? s.weights.at(-1)?.kg ?? null)
  return <Sheet title="Körpergewicht" onClose={onClose} footer={<button className="btn p" disabled={!kg} onClick={() => { set(x => ({ weights: [...x.weights.filter(w => w.date !== d), { date: d, kg: kg! }].sort((a, b) => a.date.localeCompare(b.date)) })); toast('Gewicht gespeichert'); onClose() }}>Speichern</button>}>
    <Field label="Gewicht in kg"><NumIn value={kg} onChange={setKg} min={30} max={200} /></Field><Field label="Tag"><input className="in" type="date" max={date} value={d} onChange={e => e.target.value && setD(e.target.value)} /></Field>
    <p className="q s mt16">Am besten morgens vor dem Frühstück, zwei- bis dreimal pro Woche. Wichtig ist der Trend, nicht der einzelne Tag.</p></Sheet>
}
export function LoadCard({ date, type, title, min, yesterday }: { date: string; type: 'game' | 'handball'; title: string; min: number; yesterday: boolean }) {
  const [open, setOpen] = useState(false)
  return <><button className="card row sp mt12" style={{ width: '100%' }} onClick={() => setOpen(true)}><span className="row"><span className={'dot ' + EVENT_COLOR[type]} /><span><span className="b" style={{ display: 'block' }}>{type === 'game' ? 'Wie lange hast du gespielt?' : 'Wie anstrengend war das Training?'}</span><span className="q s">{yesterday ? 'Gestern' : 'Heute'}, {title}</span></span></span><Icon n="right" size={20} /></button>
    {open && <LoadSheet date={date} type={type} min={min} onClose={() => setOpen(false)} />}</>
}
export function LoadSheet({ date, type, min, onClose }: { date: string; type: 'game' | 'handball'; min: number; onClose: () => void }) {
  const old = getState().loads.find(l => l.date === date && l.type === type)
  const [m, setM] = useState<number | null>(old?.minutes ?? min), [rpe, setRpe] = useState(old?.rpe ?? (type === 'game' ? 8 : 6))
  const save = (minutes: number, r: number) => { set(s => ({ loads: [...s.loads.filter(l => !(l.date === date && l.type === type)), { date, type, minutes, rpe: r }] })); toast('Belastung gespeichert'); onClose() }
  return <Sheet title={type === 'game' ? 'Spiel' : 'Handballtraining'} onClose={onClose} footer={<><button className="btn p" disabled={m == null} onClick={() => save(m!, rpe)}>Speichern</button><button className="btn" onClick={() => save(0, 0)}>{type === 'game' ? 'Nicht gespielt' : 'Nicht teilgenommen'}</button></>}>
    <Field label={type === 'game' ? 'Spielminuten' : 'Minuten'}><NumIn value={m} onChange={setM} min={0} max={240} /></Field><Rpe value={rpe} onChange={setRpe} /></Sheet>
}
const RPE = ['', 'sehr leicht', 'leicht', 'locker', 'etwas anstrengend', 'anstrengend', 'anstrengend', 'sehr anstrengend', 'sehr anstrengend', 'fast maximal', 'maximal']
export function Rpe({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return <div className="mt16"><div className="row sp"><span className="lab">Anstrengung</span><span className="b num">{value} von 10, {RPE[value]}</span></div><input type="range" min={1} max={10} step={1} value={value || 1} aria-label="Anstrengung von 1 bis 10" onChange={e => onChange(+e.target.value)} /></div>
}
