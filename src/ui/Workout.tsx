import { useEffect, useRef, useState } from 'react'
import { exById, PATTERN_LABEL } from '../engine/exercises'
import { rampSets } from '../engine/session'
import { records, stepFor, usesWeight } from '../engine/progression'
import * as W from '../engine/workout'
import type { ActiveWorkout, SessionLog } from '../engine/types'
import { getState, set, useStore } from '../store/store'
import { setActive, swapOptions } from './actions'
import { beep, keepAwake, unlockAudio } from './device'
import { ExerciseSheet, isPair, kgOf, unitOf } from './Exercise'
import { Figure, viewLabel } from './Figure'
import { useNow } from './hooks'
import { Chip, Confirm, Field, fmt, Icon, NumIn, Pain, Sheet, Stepper, toast } from './kit'
import { Rpe } from './Today'

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
export function Workout({ onLeave }: { onLeave: () => void }) {
  const a = useStore(s => s.active)!
  const [menu, setMenu] = useState<'' | 'list' | 'swap' | 'pain' | 'info' | 'end' | 'discard'>('')
  useEffect(() => { keepAwake(true); return () => keepAwake(false) }, [])
  useEffect(() => { const f = () => unlockAudio(getState().settings.soundOverMute); window.addEventListener('pointerdown', f); return () => window.removeEventListener('pointerdown', f) }, [])
  const done = W.doneSets(a), all = Math.max(1, W.totalSets(a))
  const paused = !!a.pausedAt
  return <div className="wo" role="region" aria-label="Laufendes Training">
    <div className="bar"><button className="ic" onClick={onLeave} aria-label="Training verkleinern"><Icon n="down" /></button><div className="prog" role="progressbar" aria-label="Fortschritt" aria-valuenow={Math.round((done / all) * 100)}><i style={{ width: `${(done / all) * 100}%` }} /></div>
      {a.phase === 'work' && <button className="ic" onClick={() => setMenu('list')} aria-label="Alle Übungen"><Icon n="list" /></button>}
      {a.phase !== 'summary' && <button className="ic" onClick={() => setActive(x => (x.pausedAt ? W.resume(x, Date.now()) : W.pause(x, Date.now())))} aria-label={paused ? 'Fortsetzen' : 'Pausieren'}><Icon n={paused ? 'play' : 'pause'} /></button>}</div>
    {paused ? <><div className="mid" style={{ display: 'grid', placeContent: 'center', textAlign: 'center' }}><h1>Pausiert</h1><p className="q mt12">Alles ist gespeichert. Du kannst die App auch schließen und später weitermachen.</p></div><div className="foot"><button className="btn p" onClick={() => setActive(x => W.resume(x, Date.now()))}>Fortsetzen</button><button className="btn" onClick={() => setMenu('end')}>Training beenden</button></div></>
      : a.phase === 'warmup' ? <Warmup a={a} /> : a.phase === 'summary' ? <Summary a={a} /> : a.restUntil != null ? <Rest key={'r' + a.restUntil} a={a} /> : <Work key={a.index + '-' + W.setIndex(a.log.exercises[a.index]) + a.log.exercises[a.index].exId} a={a} open={setMenu} />}
    {menu === 'list' && <Sheet title="Alle Übungen" onClose={() => setMenu('')} footer={<button className="btn" onClick={() => setMenu('end')}>Training beenden</button>}><div className="list">{a.log.exercises.map((l, i) => <button className="li" key={l.exId + i} onClick={() => { setActive(x => W.goTo(x, i)); setMenu('') }} disabled={!l.skipped && W.isOver(l)}><Figure exId={l.exId} className="thumb" ghost={false} /><span className="grow"><span className="b">{exById(l.exId).name}</span><br /><span className="q s">{l.skipped ? 'ausgelassen' : `${l.sets.filter(s => s.done).length} von ${l.sets.length} Sätzen`}</span></span>{i === a.index && <span className="badge">jetzt</span>}{!l.skipped && W.isOver(l) && <span className="teal"><Icon n="check" /></span>}</button>)}</div></Sheet>}
    {menu === 'swap' && <Swap a={a} onClose={() => setMenu('')} />}
    {menu === 'pain' && <PainSheet a={a} onClose={() => setMenu('')} toSwap={() => setMenu('swap')} />}
    {menu === 'info' && <ExerciseSheet id={a.log.exercises[a.index].exId} item={a.plan.items[a.index]} onClose={() => setMenu('')} />}
    {menu === 'end' && <Sheet title="Training beenden?" onClose={() => setMenu('')} footer={<><button className="btn p" onClick={() => { setActive(x => ({ ...W.resume(x, Date.now()), phase: 'summary', restUntil: undefined })); setMenu('') }}>Beenden und speichern</button><button className="btn d" onClick={() => setMenu('discard')}>Verwerfen</button></>}><p>{done} von {all} Sätzen sind erledigt. Was du geschafft hast, zählt.</p></Sheet>}
    {menu === 'discard' && <Confirm danger title="Wirklich verwerfen?" text="Alle Sätze dieses Trainings werden gelöscht." yes="Verwerfen" onYes={() => set({ active: null })} onClose={() => setMenu('')} />}
  </div>
}
function Warmup({ a }: { a: ActiveWorkout }) {
  const i = Math.min(a.warmChecked.length, a.plan.warmup.length - 1), id = a.plan.warmup[i], ex = exById(id)
  const next = () => setActive(x => { const w = [...x.warmChecked, id]; return { ...x, warmChecked: w, phase: w.length >= x.plan.warmup.length ? 'work' : 'warmup' } })
  return <><div className="mid"><p className="teal b">Aufwärmen, {i + 1} von {a.plan.warmup.length}</p><h1>{ex.name}</h1><Figure exId={id} play className="fig" /><p className="b num" style={{ fontSize: 22 }}>{ex.reps[0]} {unitOf(id)}</p><ol className="steps">{ex.steps.map((t, j) => <li key={j}><b>{j + 1}</b><span>{t}</span></li>)}</ol></div>
    <div className="foot"><button className="btn t" onClick={next}>Weiter</button><button className="link" style={{ justifyContent: 'center' }} onClick={() => setActive(x => ({ ...x, phase: 'work' }))}>Schon aufgewärmt</button></div></>
}
function Work({ a, open }: { a: ActiveWorkout; open: (m: 'swap' | 'pain' | 'info') => void }) {
  const l = a.log.exercises[a.index], it = a.plan.items[a.index], ex = exById(l.exId), k = Math.max(0, W.setIndex(l)), s = l.sets[k]
  const st = getState().settings, step = stepFor(ex, st), weighted = usesWeight(ex)
  const [w, setW] = useState(s.weight ?? step), [r, setR] = useState(s.reps)
  const ramp = k === 0 ? rampSets(ex, w, st) : []
  const finish = (reps = r) => setActive(x => W.completeSet(x, reps, weighted ? w : null, Date.now()))
  return <><div className="mid">
    <div className="row sp"><p className="or b">{PATTERN_LABEL[ex.pattern]}, Übung {a.index + 1} von {a.log.exercises.length}</p></div>
    <h1 style={{ fontSize: 27 }}>{ex.name}</h1>
    <button style={{ width: '100%' }} onClick={() => open('info')} aria-label="Anleitung öffnen"><Figure exId={l.exId} play className="fig" /><span className="q xs" style={{ display: 'block', textAlign: 'center' }}>{viewLabel(l.exId)}, tippen für die Anleitung</span></button>
    <div className="row sp mt12"><div className="sets" aria-label={`Satz ${k + 1} von ${l.sets.length}`}>{l.sets.map((q, j) => <span key={j} className={q.done ? 'ok' : j === k ? 'cur' : ''}>{q.done ? (q.weight != null ? `${fmt(q.weight, 2)}×${q.reps}` : q.reps) : j + 1}</span>)}</div>
      <span className="q s">Ziel {it.target >= it.reps[1] ? it.target : `${it.target}–${it.reps[1]}`}{ex.timed ? ' s' : ''}</span></div>
    {ramp.length > 0 && <p className="note mt12">Vorher zum Aufwärmen: {ramp.map(q => `${fmt(q.weight, 2)} kg × ${q.reps}`).join(', dann ')}</p>}
    {l.calibrate && k === 0 && weighted && <p className="note mt12">Erstes Mal: Beginne mit einem Gewicht, das sich leicht anfühlt. Danach schlägt dir die App das nächste vor.</p>}
    {it.lastWeight != null && <p className="q s mt12 num">Letztes Mal: {kgOf(l.exId, it.lastWeight)}{it.lastReps ? ` × ${it.lastReps}` : ''}</p>}
    <p className="q s mt8">{W.wantsRir(a, a.index) || (weighted && ex.pattern !== 'power') ? `Höre auf, wenn du noch etwa ${it.rir} saubere Wiederholungen schaffen würdest.` : ex.pattern === 'power' || ex.pattern === 'jump' ? 'Jede Wiederholung so schnell und sauber wie möglich. Höre auf, sobald du langsamer wirst.' : it.slot === 'tendon' ? 'Langsam und gleichmäßig. Höre auf, wenn der Schmerz über 3 von 10 steigt oder zunimmt.' : 'Sauber und ohne Schmerzen.'}</p>
  </div><div className="foot">
    <div className="row" style={{ gap: 8 }}><Quick n="skip" t="Auslassen" f={() => setActive(x => W.skipExercise(x))} /><Quick n="swap" t="Tauschen" f={() => open('swap')} /><Quick n="pain" t="Schmerz" f={() => open('pain')} /></div>
    {ex.timed ? <Hold target={r} perSide={!!ex.perSide} weight={weighted ? <Stepper label="Gewicht" value={w} step={step} onChange={setW} unit="kg" min={0} /> : null} setTarget={setR} onDone={finish} />
      : <>{weighted && <Stepper label="Gewicht" value={w} step={step} onChange={setW} unit={isPair(l.exId) ? 'kg je Hantel' : 'kg'} min={0} />}<Stepper label="Wiederholungen" value={r} step={1} onChange={setR} unit={unitOf(l.exId)} min={0} max={100} />
        <button className="btn p" onClick={() => finish()}>Satz geschafft</button></>}
  </div></>
}
const Quick = ({ n, t, f }: { n: string; t: string; f: () => void }) => <button className="btn sm grow" style={{ fontSize: 15, padding: '6px 4px', gap: 6 }} onClick={f}><Icon n={n} size={18} />{t}</button>
function Hold({ target, perSide, onDone, setTarget, weight }: { target: number; perSide: boolean; onDone: (r: number) => void; setTarget: (v: number) => void; weight: React.ReactNode }) {
  const [end, setEnd] = useState<number | null>(null), [side, setSide] = useState(1)
  const now = useNow(200, end != null), left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : target
  const fired = useRef(false)
  const next = () => { if (perSide && side === 1) { setSide(2); setEnd(null) } else onDone(target) }
  useEffect(() => { if (end && left === 0 && !fired.current) { fired.current = true; if (getState().settings.sound) beep(); next() } })
  return <>{weight}{end ? <div style={{ textAlign: 'center' }}><div className="big" style={{ fontSize: 72 }} role="timer">{left}</div><p className="q">Sekunden{perSide ? `, Seite ${side} von 2` : ''}</p></div> : <Stepper label="Sekunden" value={target} step={5} onChange={setTarget} unit={'Sekunden' + (perSide ? `, Seite ${side} von 2` : '')} min={5} max={600} />}
    <button className="btn p" onClick={() => { if (end) next(); else { fired.current = false; setEnd(Date.now() + target * 1000) } }}>{end ? 'Fertig' : perSide && side === 2 ? 'Zweite Seite starten' : 'Starten'}</button></>
}
function Rest({ a }: { a: ActiveWorkout }) {
  const now = useNow(250), left = Math.max(0, Math.ceil((a.restUntil! - now) / 1000)), tot = Math.max(1, a.restTotal ?? 1)
  const l = a.log.exercises[a.index], k = W.lastDone(l), set0 = l.sets[k]
  const beeped = useRef(left === 0)
  useEffect(() => { if (left === 0 && !beeped.current) { beeped.current = true; if (getState().settings.sound) beep() } }, [left])
  const n = W.advance(a), over = n.phase === 'summary', nl = n.log.exercises[n.index], ns = nl.sets[Math.max(0, W.setIndex(nl))], same = n.index === a.index
  const C = 2 * Math.PI * 88, rirOn = W.wantsRir(a, a.index)
  return <><div className="mid">
    {!over && <svg viewBox="0 0 200 200" className="ring" role="timer" aria-label={`Pause, noch ${left} Sekunden`}><circle cx="100" cy="100" r="88" fill="none" stroke="#213236" strokeWidth="12" /><circle cx="100" cy="100" r="88" fill="none" stroke={left ? '#FF8A3D' : '#4FC3B0'} strokeWidth="12" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - (left ? Math.min(1, left / tot) : 1))} transform="rotate(-90 100 100)" /><text x="100" y="112" textAnchor="middle" fontSize="52" fontWeight="800" fill="#F2F5F3" style={{ fontVariantNumeric: 'tabular-nums' }}>{left ? mmss(left) : 'Los'}</text><text x="100" y="138" textAnchor="middle" fontSize="14" fill="#A3B5B5">{left ? 'Pause' : 'bereit'}</text></svg>}
    {!over && <div className="row mt12" style={{ justifyContent: 'center' }}><button className="btn sm" onClick={() => setActive(x => ({ ...x, restUntil: Math.max(Date.now(), x.restUntil! - 15000) }))}>−15 s</button><button className="btn sm" onClick={() => { beeped.current = false; setActive(x => ({ ...x, restUntil: Math.max(Date.now(), x.restUntil!) + 15000, restTotal: (x.restTotal ?? 0) + 15 })) }}>+15 s</button></div>}
    {rirOn && <div className="card mt16"><h3>Wie viele hättest du noch geschafft?</h3><div className="rir mt12">{[0, 1, 2, 3, 4, 6].map(v => <Chip key={v} on={set0?.rir === v} label={v === 6 ? '5 oder mehr' : String(v)} onClick={() => setActive(x => W.rateSet(x, x.index, v, getState().settings))}>{v === 6 ? '5+' : v}</Chip>)}</div></div>}
    <div className="row sp mt16"><span className="q s">Gespeichert: {set0?.weight != null ? `${fmt(set0.weight, 2)} kg × ` : ''}{set0?.reps} {set0?.weight == null ? unitOf(l.exId) : ''}</span><button className="link s" onClick={() => setActive(W.undoSet)}><Icon n="undo" size={18} />Ändern</button></div>
    {!over && <div className="card row mt8"><Figure exId={nl.exId} className="thumb" ghost={false} /><div className="grow"><p className="q s">{same ? 'Nächster Satz' : 'Als Nächstes'}</p><p className="b">{same ? '' : exById(nl.exId).name}</p><p className="num">{ns.weight != null ? kgOf(nl.exId, ns.weight) + ' × ' : ''}{ns.reps} {ns.weight == null ? unitOf(nl.exId) : ''}</p></div></div>}
  </div><div className="foot"><button className="btn p" onClick={() => setActive(W.advance)}>{over ? 'Zum Abschluss' : same ? 'Nächster Satz' : 'Nächste Übung'}</button></div></>
}
function Swap({ a, onClose }: { a: ActiveWorkout; onClose: () => void }) {
  const s = getState(), opts = swapOptions(s, a)
  return <Sheet title="Übung tauschen" onClose={onClose}>{opts.length === 0 ? <p>Mit den Geräten an diesem Ort und deinen Einschränkungen gibt es keine passende Alternative. Du kannst die Übung auslassen.</p>
    : <div className="list">{opts.map(e => <button key={e.id} className="li" onClick={() => { setActive(x => W.swapExercise(x, getState(), e)); onClose() }}><Figure exId={e.id} className="thumb" ghost={false} /><span className="grow"><span className="b">{e.name}</span><br /><span className="q s">{e.benefit}</span></span></button>)}</div>}</Sheet>
}
function PainSheet({ a, onClose, toSwap }: { a: ActiveWorkout; onClose: () => void; toSwap: () => void }) {
  const inj = getState().injuries.filter(i => i.status !== 'abgeheilt'); const [v, setV] = useState<Record<string, number>>({})
  const save = () => { set(s => ({ injuries: s.injuries.map(i => (v[i.id] == null ? i : { ...i, pain: [...i.pain.filter(p => p.date !== a.log.date), { date: a.log.date, value: v[i.id], note: exById(a.log.exercises[a.index].exId).name }] })) })); setActive(x => ({ ...x, log: { ...x.log, exercises: x.log.exercises.map((l, i) => (i === x.index ? { ...l, painful: true } : l)) } })) }
  return <Sheet title="Schmerz bei dieser Übung" onClose={onClose} footer={<><button className="btn p" onClick={() => { save(); toSwap() }}>Andere Übung wählen</button><button className="btn" onClick={() => { save(); setActive(x => W.skipExercise(x, true)); onClose() }}>Übung auslassen</button></>}>
    <p>Mach hier nicht weiter. Bei starken, neuen oder stechenden Schmerzen beende das Training und lass es abklären.</p>{inj.map(i => <Pain key={i.id} label={i.title} value={v[i.id]} onChange={x => setV({ ...v, [i.id]: x })} />)}
    {inj.length === 0 && <p className="q s mt12">Neue Beschwerden kannst du nach dem Training im Profil eintragen.</p>}</Sheet>
}
function Summary({ a }: { a: ActiveWorkout }) {
  const [rpe, setRpe] = useState(6), [note, setNote] = useState(''), [min, setMin] = useState<number | null>(() => W.elapsedMin(a, Date.now()))
  const s = getState(), log: SessionLog = { ...W.finish(a, Date.now(), { rpe, note, minutes: min ?? undefined }) }
  const before = new Map(records(s).map(r => [r.exId, r.e1rm]))
  const prs = records({ ...s, sessions: [...s.sessions, log] }).filter(r => before.has(r.exId) && r.e1rm > before.get(r.exId)! + 0.01)
  const n = W.doneSets(a), vol = a.log.exercises.reduce((v, l) => v + l.sets.filter(q => q.done && q.weight).reduce((x, q) => x + q.weight! * q.reps * (isPair(l.exId) ? 2 : 1) * (exById(l.exId).perSide ? 2 : 1), 0), 0)
  if (!n) return <><div className="mid"><h1>Nichts gespeichert</h1><p className="q mt12">Du hast noch keinen Satz erledigt.</p></div><div className="foot"><button className="btn p" onClick={() => setActive(x => W.goTo(x, 0))}>Zurück zum Training</button><button className="btn d" onClick={() => set({ active: null })}>Ohne Speichern beenden</button></div></>
  return <><div className="mid"><p className="teal b">Geschafft</p><h1>{a.log.title}</h1>
    <div className="row mt16" style={{ gap: 24 }}><Stat v={String(min ?? 0)} t="Minuten" /><Stat v={String(n)} t="Sätze" />{vol > 0 && <Stat v={fmt(vol / 1000)} t="Tonnen" />}</div>
    {prs.length > 0 && <div className="card mt16"><p className="gold b">Neue Bestleistung</p>{prs.map(p => <p key={p.exId}>{exById(p.exId).name}: {kgOf(p.exId, p.weight)} × {p.reps}</p>)}</div>}
    <Rpe value={rpe} onChange={setRpe} />
    <Field label="Dauer in Minuten"><NumIn value={min} onChange={setMin} min={1} max={300} /></Field>
    <Field label="Notiz"><textarea className="in" value={note} onChange={e => setNote(e.target.value)} placeholder="Zum Beispiel: Schulter war locker" /></Field></div>
    <div className="foot"><button className="btn p" onClick={() => { const f = W.finish(a, Date.now(), { rpe, note, minutes: min ?? undefined }); set(x => ({ sessions: [...x.sessions.filter(q => q.id !== f.id), f], active: null })); toast('Training gespeichert') }}>Speichern</button>{!a.log.exercises.every(W.isOver) && <button className="link" style={{ justifyContent: 'center' }} onClick={() => setActive(W.advance)}>Doch weitermachen</button>}</div></>
}
const Stat = ({ v, t }: { v: string; t: string }) => <div><div className="big" style={{ fontSize: 40 }}>{v}</div><div className="q s">{t}</div></div>
