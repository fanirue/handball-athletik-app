import { useId, useState } from 'react'
import { addDays, diffDays, fmtLong, fmtNum, mondayOf, type ISODate } from '../engine/dates'
import { exById } from '../engine/exercises'
import { KIND_LABEL, isMain } from '../engine/session'
import { loadOn, records, strengthSeries } from '../engine/progression'
import { loadRatio } from '../engine/planner'
import { occurrences } from '../engine/calendar'
import type { SessionLog } from '../engine/types'
import { set } from '../store/store'
import { useAll, useToday } from './hooks'
import { Confirm, fmt, Icon, Seg, Sheet, toast } from './kit'
import { Rpe, WeightSheet } from './Today'
import { isPair, kgOf } from './Exercise'

interface P { date: ISODate; value: number }
const sd = (d: ISODate) => `${+d.slice(8)}.${+d.slice(5, 7)}.`
/** Linie mit Punkten. Antippen oder ziehen zeigt den genauen Wert. */
export function Line({ pts, unit, from, to, band, goal, label }: { pts: P[]; unit: string; from: ISODate; to: ISODate; band?: { lo: P[]; hi: P[] }; goal?: number; label: string }) {
  const [i, setI] = useState<number | null>(null), id = useId()
  const W = 340, H = 180, l = 34, r = 12, t = 26, b = 24, span = Math.max(1, diffDays(from, to))
  const all = [...pts.map(p => p.value), ...(band ? [...band.lo, ...band.hi].map(p => p.value) : []), ...(goal ? [goal] : [])]
  let lo = Math.min(...all), hi = Math.max(...all); const pad = Math.max(1, (hi - lo) * 0.12); lo = Math.floor(lo - pad); hi = Math.ceil(hi + pad)
  const x = (d: ISODate) => l + (diffDays(from, d) / span) * (W - l - r), y = (v: number) => t + (1 - (v - lo) / (hi - lo)) * (H - t - b)
  const path = (a: P[]) => a.map((p, k) => `${k ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`).join('')
  const step = [1, 2, 5, 10, 20, 50].find(q => (hi - lo) / q <= 4) ?? 100, ticks: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v)
  const sel = pts[i ?? pts.length - 1]
  const pick = (e: React.PointerEvent<SVGSVGElement>) => { const q = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - q.left) / q.width) * W; let k = 0; pts.forEach((p, j) => { if (Math.abs(x(p.date) - px) < Math.abs(x(pts[k].date) - px)) k = j }); setI(k) }
  const sx = x(sel.date)
  return <figure style={{ margin: 0 }}><svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-labelledby={id} onPointerDown={pick} onPointerMove={e => (e.pointerType === 'mouse' || e.buttons) && pick(e)}><title id={id}>{label}: {pts.length} Werte, zuletzt {fmt(pts.at(-1)!.value)} {unit}</title>
    {ticks.map(v => <g key={v}><path d={`M${l} ${y(v)}H${W - r}`} stroke="#2C3F43" strokeWidth={1} /><text x={l - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
    {band && band.lo.length > 1 && <path d={path(band.lo) + path([...band.hi].reverse()).replace('M', 'L') + 'Z'} fill="#4FC3B0" opacity={0.16} />}
    {goal && <><path d={`M${l} ${y(goal)}H${W - r}`} stroke="#A3B5B5" strokeDasharray="4 5" /><text x={W - r} y={y(goal) - 5} textAnchor="end">Ziel {fmt(goal)}</text></>}
    <path d={`M${sx} ${t}V${H - b}`} stroke="#5B7074" strokeWidth={1} />
    <path d={path(pts)} fill="none" stroke="#FF8A3D" strokeWidth={2} strokeLinejoin="round" />
    {pts.length <= 24 && pts.map(p => <circle key={p.date} cx={x(p.date)} cy={y(p.value)} r={2.5} fill="#FF8A3D" />)}
    <circle cx={sx} cy={y(sel.value)} r={5} fill="#FF8A3D" stroke="#1A282B" strokeWidth={2} />
    <text x={Math.min(W - 60, Math.max(l + 46, sx))} y={14} textAnchor="middle" style={{ fill: '#F2F5F3', fontSize: 14, fontWeight: 700 }}>{fmt(sel.value)} {unit}, {sd(sel.date)}</text>
    <text x={l} y={H - 6}>{sd(from)}</text><text x={W - r} y={H - 6} textAnchor="end">{sd(to)}</text></svg></figure>
}
function Bars({ data, unit, label }: { data: { k: string; v: number }[]; unit: string; label: string }) {
  const [i, setI] = useState(data.length - 1), W = 340, H = 140, max = Math.max(1, ...data.map(d => d.v)), bw = (W - 10) / data.length, id = useId()
  return <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-labelledby={id}><title id={id}>{label}: {data.map(d => `${d.k} ${fmt(d.v, 0)}`).join(', ')}</title>
    <path d={`M5 ${H - 22}H${W - 5}`} stroke="#2C3F43" />
    {data.map((d, j) => { const h = d.v ? Math.max(3, (d.v / max) * (H - 50)) : 0, x0 = 5 + j * bw + bw * 0.18, w = bw * 0.64; return <g key={j} onPointerDown={() => setI(j)} onPointerEnter={() => setI(j)}><rect x={5 + j * bw} y={0} width={bw} height={H} fill="transparent" />{h > 0 && <path d={`M${x0} ${H - 22}v${-(h - Math.min(4, h))}q0 -${Math.min(4, h)} 4 -${Math.min(4, h)}h${w - 8}q4 0 4 ${Math.min(4, h)}v${h - Math.min(4, h)}z`} fill="#FF8A3D" opacity={i === j ? 1 : 0.6} />}
      {i === j && <text x={Math.min(W - 40, Math.max(40, x0 + w / 2))} y={H - 30 - h} textAnchor="middle" style={{ fill: '#F2F5F3', fontWeight: 700, fontSize: 13 }}>{fmt(d.v, 0)} {unit}</text>}{(j % 2 === (data.length - 1) % 2) && <text x={5 + j * bw + bw / 2} y={H - 6} textAnchor="middle">{d.k}</text>}</g> })}</svg>
}
export function Progress() {
  const s = useAll(), today = useToday()
  const [ex, setEx] = useState(''), [days, setDays] = useState<number>(84), [open, setOpen] = useState<SessionLog | null>(null), [kg, setKg] = useState(false), [table, setTable] = useState(false), [more, setMore] = useState(10)
  const start = addDays(today, -days), wts = s.weights.filter(w => w.date >= start).map(w => ({ date: w.date, value: w.kg }))
  // Trend: Mittel der letzten sieben Tage gegen das der sieben Tage davor
  const avg = (a: number, b: number) => { const v = s.weights.filter(w => w.date > addDays(today, -b) && w.date <= addDays(today, -a)).map(w => w.kg); return v.length ? v.reduce((q, w) => q + w, 0) / v.length : null }
  const a1 = avg(0, 14), a2 = avg(14, 28), trend = a1 && a2 ? (((a1 - a2) / a2) * 100) / 2 : null
  const first = wts[0], end = wts.at(-1), gain = s.profile.goalMode === 'aufbau', goal = s.profile.goalKg
  const line = (p: number): P[] => (first && end ? [{ date: first.date, value: first.value }, { date: end.date, value: Math.min(gain && goal ? Math.max(goal, first.value) : 999, first.value * (1 + (p / 100) * (diffDays(first.date, end.date) / 7))) }] : [])
  const done = s.sessions.filter(x => x.endedAt), rec = records(s).sort((a, b) => b.date.localeCompare(a.date))
  const lifts = [...new Set(done.flatMap(x => x.exercises.map(e => e.exId)))].map(id => ({ id, n: strengthSeries(s, id) })).filter(x => x.n.length).sort((a, b) => b.n.length - a.n.length)
  const cur = lifts.find(l => l.id === ex) ?? lifts[0], ser = cur?.n.filter(p => p.date >= start) ?? []
  const weeks = Array.from({ length: 10 }, (_, i) => addDays(mondayOf(today), -7 * (9 - i)))
  const occ = occurrences(s.events, weeks[0], today), games = new Set(occ.filter(o => o.type === 'game').map(o => o.occ))
  const wkLoad = weeks.map(m => { let v = 0; for (let i = 0; i < 7; i++) { const d = addDays(m, i); if (d <= today && d >= s.settings.created) v += loadOn(s, d, { game: games.has(d), handball: occ.filter(o => o.occ === d && o.type === 'handball').reduce((q, o) => q + (o.duration ?? 90), 0) }) } return { k: sd(m), v } })
  const freq = weeks.map(m => ({ k: sd(m), v: done.filter(x => mondayOf(x.date) === m && isMain(x.kind)).length })), ratio = loadRatio(s, today).ratio
  return <div className="screen"><h1>Fortschritt</h1>
    <div className="mt12"><Seg label="Zeitraum" value={days} onChange={setDays} options={[[42, '6 Wochen'], [84, '3 Monate'], [365, '1 Jahr'], [3650, 'Alles']]} /></div>
    <section className="sec"><div className="row sp"><h2>Körpergewicht</h2><button className="link" onClick={() => setKg(true)}>Eintragen</button></div><div className="card">{wts.length ? <>
      <Line label="Körpergewicht" unit="kg" pts={wts} from={wts[0].date} to={wts.at(-1)!.date === wts[0].date ? addDays(wts[0].date, 7) : wts.at(-1)!.date} goal={goal} band={gain && wts.length > 1 ? { lo: line(0.25), hi: line(0.5) } : undefined} />
      <p className="mt8">{trend == null ? 'Für einen Trend fehlen noch Werte aus vier Wochen.' : `Trend: ${trend >= 0 ? '+' : ''}${fmt(trend, 2)} % pro Woche. ${gain && !(goal && a1! >= goal) ? (trend < 0.2 ? 'Für Muskelaufbau darf es etwas mehr sein: zum Beispiel eine zusätzliche Portion Kohlenhydrate und Eiweiß am Tag.' : trend > 0.6 ? 'Das geht recht schnell. Etwas weniger zusätzliche Energie reicht.' : 'Das passt gut zum Aufbauziel.') : Math.abs(trend) < 0.3 ? 'Dein Gewicht ist stabil.' : 'Dein Gewicht verändert sich gerade spürbar.'}`}</p>
      {gain && <p className="q xs mt8">Grüner Bereich: 0,25 bis 0,5 % pro Woche ab dem ersten Wert (Helms u. a., 2023).</p>}<button className="link s" onClick={() => setTable(true)}>Als Tabelle</button></> : <p className="q">Noch kein Gewicht in diesem Zeitraum.</p>}</div></section>
    <section className="sec"><h2>Kraft</h2><div className="card">{cur ? <><select className="in" aria-label="Übung" value={cur.id} onChange={e => setEx(e.target.value)}>{lifts.map(l => <option key={l.id} value={l.id}>{exById(l.id).name}</option>)}</select>
      {ser.length ? <div className="mt12"><Line label={`Geschätzte Maximalkraft ${exById(cur.id).name}`} unit="kg" pts={ser} from={ser[0].date} to={ser.at(-1)!.date === ser[0].date ? addDays(ser[0].date, 7) : ser.at(-1)!.date} /></div> : <p className="q mt12">Keine Werte in diesem Zeitraum.</p>}<p className="q xs mt8">Geschätztes Gewicht für eine Wiederholung{isPair(cur.id) ? ', je Hantel' : ''}. Berechnet aus Gewicht, Wiederholungen und Reserve, auf wenige Kilo genau.</p></> : <p className="q">Nach dem ersten Training mit Gewicht siehst du hier deine Kraftentwicklung.</p>}</div></section>
    {rec.length > 0 && <section className="sec"><h2>Bestleistungen</h2><div className="card" style={{ padding: '4px 16px' }}><table><tbody>{rec.slice(0, 12).map(r => <tr key={r.exId}><td>{exById(r.exId).name}<br /><span className="q xs">{fmtNum(r.date)}</span></td><td className="b">{kgOf(r.exId, r.weight).replace(' je Hantel', '')} × {r.reps}</td></tr>)}</tbody></table></div></section>}
    <section className="sec"><h2>Krafteinheiten pro Woche</h2><div className="card"><Bars label="Krafteinheiten pro Woche" unit="" data={freq} /></div></section>
    <section className="sec"><h2>Gesamtbelastung pro Woche</h2><div className="card"><Bars label="Belastung pro Woche" unit="Punkte" data={wkLoad} /><p className="q s mt8">Minuten mal Anstrengung aus Krafttraining, Handball und Spielen. Ohne Eintrag wird geschätzt.{ratio != null && ` Letzte 7 Tage im Verhältnis zu den letzten 4 Wochen: ${fmt(ratio, 2)}.`} Das ist eine Orientierung, keine Verletzungsvorhersage.</p></div></section>
    <section className="sec"><h2>Verlauf</h2><div className="list">{[...done].reverse().slice(0, more).map(x => <button key={x.id} className="li" onClick={() => setOpen(x)}><span className={'dot ' + (isMain(x.kind) ? 'or' : 'teal')} /><span className="grow"><span className="b">{x.title}</span><br /><span className="q s">{fmtLong(x.date)}, {x.minutes} Min</span></span><Icon n="right" size={18} /></button>)}{!done.length && <p className="li q">Noch keine Trainings gespeichert.</p>}{done.length > more && <button className="li or b" onClick={() => setMore(more + 30)}>Mehr anzeigen</button>}</div></section>
    {open && <SessionSheet x={open} onClose={() => setOpen(null)} />}{kg && <WeightSheet date={today} onClose={() => setKg(false)} />}
    {table && <Sheet title="Körpergewicht" onClose={() => setTable(false)}><div className="list">{[...s.weights].reverse().map(w => <div key={w.date} className="li"><span className="grow">{fmtNum(w.date)}</span><span className="b num">{fmt(w.kg)} kg</span><button className="ic q" aria-label={`Wert vom ${fmtNum(w.date)} löschen`} onClick={() => { set(q => ({ weights: q.weights.filter(v => v.date !== w.date) })); toast('Gelöscht', { label: 'Zurück', run: () => set(q => ({ weights: [...q.weights, w].sort((a, b) => a.date.localeCompare(b.date)) })) }) }}><Icon n="trash" size={20} /></button></div>)}</div></Sheet>}
  </div>
}
function SessionSheet({ x, onClose }: { x: SessionLog; onClose: () => void }) {
  const [del, setDel] = useState(false), [rpe, setRpe] = useState(x.rpe ?? 6)
  return <Sheet title={x.title || KIND_LABEL[x.kind]} onClose={onClose} footer={<button className="btn d" onClick={() => setDel(true)}>Training löschen</button>}><p className="q">{fmtLong(x.date)}, {x.minutes} Minuten</p>
    <Rpe value={rpe} onChange={v => { setRpe(v); set(s => ({ sessions: s.sessions.map(q => (q.id === x.id ? { ...q, rpe: v } : q)) })) }} />
    <div className="mt16">{x.exercises.map((e, i) => <div key={i} className="card"><p className="b">{exById(e.exId).name}</p><p className="q num">{e.skipped ? 'ausgelassen' : e.sets.filter(t => t.done).map(t => (t.weight != null ? `${fmt(t.weight, 2)} kg × ${t.reps}` : `${t.reps}${exById(e.exId).timed ? ' s' : ''}`)).join(', ')}{e.painful ? ' (mit Schmerz)' : ''}</p></div>)}</div>{x.note && <p className="note mt12">{x.note}</p>}
    {del && <Confirm danger title="Training löschen?" text="Das Training verschwindet auch aus Statistik und Gewichtsplanung." yes="Löschen" onYes={() => { set(s => ({ sessions: s.sessions.filter(q => q.id !== x.id) })); toast('Gelöscht', { label: 'Zurück', run: () => set(s => ({ sessions: [...s.sessions, x].sort((a, b) => a.startedAt - b.startedAt) })) }); onClose() }} onClose={() => setDel(false)} />}</Sheet>
}
