import { useState } from 'react'
import { fmtShort } from '../engine/dates'
import { EXERCISES, PATTERN_LABEL } from '../engine/exercises'
import { canEquip, blockInfo, isMain, KIND_LABEL } from '../engine/session'
import { sessionFor, type PlanDay } from '../engine/planner'
import { allowed, limitsFor } from '../engine/injuries'
import type { Pattern } from '../engine/types'
import { ExerciseSheet } from './Exercise'
import { Figure } from './Figure'
import { usePlan } from './hooks'
import { Chip, Icon } from './kit'
import { PlanSheet } from './Calendar'

export function Training() {
  const { days, state: s, today } = usePlan()
  const [open, setOpen] = useState<PlanDay | null>(null), [ex, setEx] = useState(''), [q, setQ] = useState(''), [pat, setPat] = useState<Pattern | ''>(''), [mine, setMine] = useState(true)
  const next = days.filter(d => d.kind), b = blockInfo(s, today), L = limitsFor(s, today)
  const have = new Set(s.locations.flatMap(l => l.equip))
  const norm = (t: string) => t.toLowerCase()
  const list = EXERCISES.filter(e => (!pat || e.pattern === pat) && (!q || norm(e.name + ' ' + PATTERN_LABEL[e.pattern]).includes(norm(q))) && (!mine || canEquip(e, have)))
  return <div className="screen"><h1>Training</h1>
    <p className="q mt8">Block {b.index + 1}, Woche {b.week} von 5: {b.focus === 'aufbau' ? 'Muskelaufbau' : 'Kraft'}</p>
    <section className="sec"><h2>Geplant</h2><div className="list">{next.map(d => { const p = sessionFor(s, d, today, s.checkins.find(c => c.date === d.date)); return <button key={d.date} className="li" onClick={() => setOpen(d)}><span className={'dot ' + (isMain(d.kind!) ? 'or' : 'teal')} /><span className="grow"><span className="b">{KIND_LABEL[d.kind!]}</span><br /><span className="q s">{d.date === today ? 'Heute' : fmtShort(d.date)}, {p?.minutes} Min{p?.deload ? ', Entlastung' : ''}</span></span><Icon n="right" size={18} /></button> })}{!next.length && <p className="li q">Zurzeit ist nichts geplant.</p>}</div></section>
    <section className="sec"><h2>Übungen</h2><input className="in" type="search" placeholder="Übung suchen" aria-label="Übung suchen" value={q} onChange={e => setQ(e.target.value)} />
      <div className="chips mt12" style={{ flexWrap: 'nowrap', overflowX: 'auto', margin: '12px -16px 0', padding: '0 16px 4px' }}><Chip on={!mine} onClick={() => setMine(!mine)}>Auch ohne Gerät</Chip>{(Object.keys(PATTERN_LABEL) as Pattern[]).map(p => <span key={p} style={{ whiteSpace: 'nowrap', display: 'contents' }}><Chip on={pat === p} onClick={() => setPat(pat === p ? '' : p)}>{PATTERN_LABEL[p].replace(/ /g, '\u00a0')}</Chip></span>)}</div>
      <div className="list mt12">{list.map(e => <button key={e.id} className="li" onClick={() => setEx(e.id)}><Figure exId={e.id} className="thumb" ghost={false} /><span className="grow"><span className="b" style={{ display: 'block', lineHeight: 1.25 }}>{e.name}</span><span className="q s">{PATTERN_LABEL[e.pattern]}{!allowed(e, L) ? ', zurzeit gesperrt' : s.settings.excluded.includes(e.id) ? ', abgewählt' : ''}</span></span></button>)}{!list.length && <p className="li q">Keine Übung gefunden.</p>}</div></section>
    {open && <PlanSheet d={open} s={s} today={today} days={days} onClose={() => setOpen(null)} />}
    {ex && <ExerciseSheet id={ex} onClose={() => setEx('')} />}
  </div>
}
