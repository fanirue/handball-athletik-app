import { useState } from 'react'
import { EQUIP_LABEL, PATTERN_LABEL, REGION_LABEL, exById } from '../engine/exercises'
import { srcFor } from '../engine/session'
import { historyOf, usesWeight } from '../engine/progression'
import type { PlannedExercise, Region, SessionPlan } from '../engine/types'
import { fmtShort } from '../engine/dates'
import { set, useStore } from '../store/store'
import { Figure, viewLabel } from './Figure'
import { fmt, Icon, Reasons, Sheet, Toggle } from './kit'

export const kgOf = (exId: string, w: number | null) => (w == null ? '' : `${fmt(w, 2)} kg${exById(exId).load === 'dumbbell' && isPair(exId) ? ' je Hantel' : ''}`)
const PAIR = ['dbrdl', 'bulgarian', 'revlunge', 'stepup', 'dbbench', 'incline', 'chestrow']
export const isPair = (id: string) => PAIR.includes(id)
export const unitOf = (id: string) => { const e = exById(id); return (e.timed ? 'Sekunden' : 'Wiederholungen') + (e.perSide ? ' je Seite' : '') }
export const dose = (it: PlannedExercise) => { const e = exById(it.exId); return `${it.sets} × ${it.target}${e.timed ? ' s' : ''}${e.perSide ? ' je Seite' : ''}` }
const STRESS = ['', 'gering', 'mittel', 'hoch']

export function ExerciseInfo({ id }: { id: string }) {
  const e = exById(id)
  return <>
    <div className="card" style={{ background: '#132022' }}><Figure exId={id} play className="fig" /><p className="q xs" style={{ textAlign: 'center' }}>{viewLabel(id)}</p></div>
    <p className="mt16">{e.benefit}</p>
    <h3 className="mt24">So geht’s</h3><ol className="steps">{e.steps.map((t, i) => <li key={i}><b>{i + 1}</b><span>{t}</span></li>)}</ol>
    <h3 className="mt24">Typische Fehler</h3><ul className="steps">{e.mistakes.map((t, i) => <li key={i}><b className="red">!</b><span>{t}</span></li>)}</ul>
    <h3 className="mt24">Belastete Bereiche</h3><p className="q">{Object.entries(e.stress).map(([r, v]) => `${REGION_LABEL[r as Region]} ${STRESS[v!]}`).join(', ') || 'keine besonderen'}</p>
    <h3 className="mt16">Geräte</h3><p className="q">{e.equip.map(q => EQUIP_LABEL[q]).join(', ') || 'keine'}</p>
  </>
}
export function ExerciseSheet({ id, onClose, item }: { id: string; onClose: () => void; item?: PlannedExercise }) {
  const e = exById(id), s = useStore(x => x), hist = historyOf(s, id).slice(-5).reverse()
  const ex = s.settings.excluded.includes(id)
  return <Sheet title={e.name} onClose={onClose}>
    <p className="q">{PATTERN_LABEL[e.pattern]}{item && `, ${dose(item)}${item.weight != null ? ', ' + kgOf(id, item.weight) : ''}`}</p>
    <div className="mt12"><ExerciseInfo id={id} /></div>
    {hist.length > 0 && <><h3 className="mt24">Zuletzt</h3>{hist.map((h, i) => <p key={i} className="q num">{fmtShort(h.date)} {h.log.sets.filter(t => t.done).map(t => (t.weight != null ? `${fmt(t.weight, 2)}×${t.reps}` : t.reps)).join(', ')}</p>)}</>}
    <h3 className="mt24">Begründung</h3><div className="mt8"><Reasons items={item?.why ?? [{ text: e.benefit, kind: 'annahme', src: srcFor(e) }]} /></div>
    <div className="list mt24"><Toggle on={!ex} label="In meinem Training verwenden" sub={ex ? 'Die Planung nutzt eine andere Übung.' : undefined} onChange={v => set(x => ({ settings: { ...x.settings, excluded: v ? x.settings.excluded.filter(q => q !== id) : [...x.settings.excluded, id] } }))} /></div>
  </Sheet>
}
export function PlanItems({ plan }: { plan: SessionPlan }) {
  const [open, setOpen] = useState<PlannedExercise | null>(null)
  return <><div className="list">{plan.items.map(it => <button key={it.exId} className="li" onClick={() => setOpen(it)}><Figure exId={it.exId} className="thumb" ghost={false} /><span className="grow"><span className="b" style={{ display: 'block', lineHeight: 1.25 }}>{exById(it.exId).name}</span><span className="q s num">{dose(it)}{it.weight != null && `, ${kgOf(it.exId, it.weight)}`}{it.calibrate && usesWeight(exById(it.exId)) && ', herantasten'}</span></span><Icon n="right" size={18} /></button>)}</div>
    {open && <ExerciseSheet id={open.exId} item={open} onClose={() => setOpen(null)} />}</>
}
