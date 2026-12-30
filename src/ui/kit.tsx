import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Reason } from '../engine/types'
import { sourceById } from '../engine/sources'

const ICONS: Record<string, string> = {
  today: 'M12 3l9 8v10h-6v-6H9v6H3V11z', cal: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5', dumb: 'M7 7v10M4 9v6M17 7v10M20 9v6M7 12h10', chart: 'M4 20V4M4 20h16M8 16l4-5 3 3 5-7',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 4-7 8-7s7 2 8 7', x: 'M6 6l12 12M18 6L6 18', right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', check: 'M5 13l5 5L20 7',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', pause: 'M8 5v14M16 5v14', play: 'M8 5l11 7-11 7z', swap: 'M4 8h13l-3-3M20 16H7l3 3', skip: 'M5 5l9 7-9 7zM18 5v14', pain: 'M13 3L5 14h6l-1 7 8-11h-6z',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01', down: 'M6 9l6 6 6-6', info: 'M12 11v6M12 7h.01M12 21a9 9 0 100-18 9 9 0 000 18z', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3',
}
export const Icon = ({ n, size = 24 }: { n: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'grip' ? 3.4 : 2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[n]} /></svg>

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), id = useId()
  const close = useRef(onClose); close.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const k = (e: KeyboardEvent) => {
      const all = document.querySelectorAll('.sheet'); if (all[all.length - 1] !== ref.current) return
      if (e.key === 'Escape') close.current()
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea,a[href],summary')]
        if (!f.length) return
        const a = document.activeElement
        if (e.shiftKey && (a === f[0] || a === ref.current)) { e.preventDefault(); f.at(-1)!.focus() } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus() }
      }
    }
    document.addEventListener('keydown', k)
    return () => { document.removeEventListener('keydown', k); before?.focus?.({ preventScroll: true }) }
  }, [])
  return createPortal(<div className="back" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
    <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={ref} style={{ outline: 'none' }}>
      <header><h2 id={id}>{title}</h2><button className="ic x" onClick={onClose} aria-label="Schließen"><Icon n="x" /></button></header>
      <div className="bd">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div></div>, document.body)
}
export function Seg<T extends string | number>({ value, onChange, options, label }: { value: T | undefined; onChange: (v: T) => void; options: [T, string][]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>
}
export const Chip = ({ on, onClick, children, teal, label }: { on: boolean; onClick: () => void; children: ReactNode; teal?: boolean; label?: string }) => <button className={'chip' + (teal ? ' tq' : '')} aria-pressed={on} aria-label={label} onClick={onClick}>{children}</button>
export const Toggle = ({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) => <button className="li" role="switch" aria-checked={on} onClick={() => onChange(!on)}><span className="grow">{label}{sub && <span className="q xs" style={{ display: 'block' }}>{sub}</span>}</span><span className="tog" aria-checked={on}><i /></span></button>
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}</label>

export const fmt = (n: number, d = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: d })
export const parseNum = (s: string): number | null => { const v = Number(s.trim().replace(',', '.')); return s.trim() !== '' && Number.isFinite(v) ? v : null }
export function NumIn({ value, onChange, placeholder, label, min = 0, max = 9999, className = 'in' }: { value: number | null | undefined; onChange: (v: number | null) => void; placeholder?: string; label?: string; min?: number; max?: number; className?: string }) {
  const [t, setT] = useState(value == null ? '' : fmt(value, 2).replace(/\./g, ''))
  const last = useRef(value)
  useEffect(() => { if (value !== last.current) { last.current = value; setT(value == null ? '' : fmt(value, 2).replace(/\./g, '')) } }, [value])
  return <input className={className} inputMode="decimal" enterKeyHint="done" autoComplete="off" aria-label={label} placeholder={placeholder} value={t}
    onFocus={e => { const el = e.currentTarget; setTimeout(() => el.select(), 0) }}
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
    onChange={e => { setT(e.target.value); const v = parseNum(e.target.value); if (e.target.value.trim() === '') { last.current = null; onChange(null) } else if (v != null && v >= min && v <= max) { last.current = v; onChange(v) } }}
    onBlur={() => setT(last.current == null ? '' : fmt(last.current, 2).replace(/\./g, ''))} />
}
export function Stepper({ value, step, onChange, unit, label, min = 0, max = 999 }: { value: number; step: number; onChange: (v: number) => void; unit: string; label: string; min?: number; max?: number }) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 100) / 100)))
  return <div className="stp"><button aria-label={`${label} verringern`} onClick={() => set(value - step)}>−</button>
    <div><NumIn className="big" value={value} onChange={v => v != null && set(v)} label={label} min={min} max={max} /><div className="q xs">{unit}</div></div>
    <button aria-label={`${label} erhöhen`} onClick={() => set(value + step)}>+</button></div>
}
export function Pain({ value, onChange, label }: { value: number | undefined; onChange: (v: number) => void; label: string }) {
  return <div className="mt12"><div className="row sp"><span className="b">{label}</span><span className="b num">{value == null ? 'keine Angabe' : `${value} von 10`}</span></div>
    <div className="pain mt8">{Array.from({ length: 11 }, (_, i) => <button key={i} className="chip num" aria-pressed={value === i} aria-label={`${label}: ${i} von 10`} onClick={() => onChange(i)}>{i}</button>)}</div>
    <div className="row sp q xs mt8"><span>0 kein Schmerz</span><span>10 stärkster Schmerz</span></div></div>
}
const KIND = { studie: 'Studie', dhb: 'DHB', annahme: 'Annahme', vorgabe: 'Vorgabe' } as const
export function Reasons({ items }: { items: Reason[] }) {
  const seen = new Set<string>()
  return <ul className="col g16">{items.filter(r => !seen.has(r.text) && seen.add(r.text)).map((r, i) => <li key={i}><span className={'badge ' + r.kind}>{KIND[r.kind]}</span><p className="mt8">{r.text}</p>
    {r.src?.map(id => { const q = sourceById(id); return q && <a key={id} className="xs" style={{ display: 'block', padding: '6px 0' }} href={q.url} target="_blank" rel="noopener noreferrer">{q.title}, {q.year}</a> })}</li>)}</ul>
}
export const ReasonLegend = () => <p className="q xs mt24">Studie: wissenschaftlich untersucht. DHB: Empfehlung des Deutschen Handballbundes. Annahme: eigene Regel dieser App, begründet, aber nicht direkt belegt. Vorgabe: von dir, Arzt oder Physio.</p>

let toastFn: (t: { text: string; action?: { label: string; run: () => void } } | null) => void = () => {}
let undoUntil = 0
/** Hinweise ohne Knopf verdrängen kein „Zurück“, solange es noch gilt. */
export const toast = (text: string, action?: { label: string; run: () => void }) => {
  if (!action && Date.now() < undoUntil) return
  undoUntil = action ? Date.now() + 8000 : 0
  toastFn({ text, action })
}
export function ToastHost() {
  const [t, setT] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null)
  const timer = useRef(0)
  useEffect(() => { toastFn = v => { setT(v); clearTimeout(timer.current); timer.current = window.setTimeout(() => setT(null), v?.action ? 8000 : 4500) } }, [])
  return <div aria-live="polite">{t && <div className="toast"><span className="grow">{t.text}</span>{t.action && <button onClick={() => { undoUntil = 0; t.action!.run(); setT(null) }}>{t.action.label}</button>}</div>}</div>
}
export function Confirm({ title, text, yes, onYes, onClose, danger }: { title: string; text: string; yes: string; onYes: () => void; onClose: () => void; danger?: boolean }) {
  return <Sheet title={title} onClose={onClose} footer={<><button className={'btn ' + (danger ? 'd' : 'p')} onClick={() => { onYes(); onClose() }}>{yes}</button><button className="btn" onClick={onClose}>Abbrechen</button></>}><p>{text}</p></Sheet>
}
