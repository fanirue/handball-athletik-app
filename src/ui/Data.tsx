import { useEffect, useRef, useState } from 'react'
import { addDays, fmtNum, fmtShort, mondayOf, todayISO } from '../engine/dates'
import { planRange, sessionFor } from '../engine/planner'
import { isMain } from '../engine/session'
import { exById } from '../engine/exercises'
import { makeBackup, NeedPass, normalize, readBackup, toCSV, type Preview } from '../store/backup'
import { snapshots, wipe, type Snapshot } from '../store/db'
import { getState, replaceAll, set, uid } from '../store/store'
import { mergeIcs, parseIcs, toIcs, type IcsItem } from '../store/ics'
import { occurrences } from '../engine/calendar'
import type { CalEvent, EventType, State } from '../engine/types'
import { EVENT_LABEL } from './actions'
import { shareFile } from './device'
import { Confirm, Field, Seg, Sheet, toast, Toggle, fmt } from './kit'

export async function exportBackup(pass?: string) {
  const r = await shareFile(`Athletik-Backup-${todayISO()}.json`, await makeBackup(getState(), pass), 'application/json')
  if (r === 'cancelled') { toast('Backup abgebrochen'); return }
  set(s => ({ settings: { ...s.settings, lastBackup: Date.now() } })); toast('Backup erstellt')
}
const readText = (f: File) => { if (f.size > 30e6) throw new Error('Die Datei ist zu groß.'); return f.text() }
const count = (s: State) => `${s.sessions.length} Trainings, ${s.events.length} Termine, ${s.weights.length} Gewichtswerte`
export function RestorePicker({ children, onDone }: { children: (pick: () => void) => React.ReactNode; onDone?: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(''), [pv, setPv] = useState<Preview | null>(null), [need, setNeed] = useState(false), [pass, setPass] = useState(''), [err, setErr] = useState('')
  const reset = () => { setText(''); setPv(null); setNeed(false); setPass(''); setErr(''); if (ref.current) ref.current.value = '' }
  const go = async (t: string, p?: string) => { try { setPv(await readBackup(t, p)); setNeed(false); setErr('') } catch (e) { if (e instanceof NeedPass) setNeed(true); else setErr(e instanceof Error ? e.message : 'Die Datei lässt sich nicht lesen.') } }
  const cur = getState()
  return <>{children(() => ref.current?.click())}<input ref={ref} type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { const t = await readText(f); setText(t); await go(t) } catch (x) { setErr(x instanceof Error ? x.message : 'Fehler') } }} />
    {(need || (err && !pv)) && <Sheet title={need ? 'Passwort eingeben' : 'Nicht möglich'} onClose={reset} footer={need ? <button className="btn p" onClick={() => void go(text, pass)}>Öffnen</button> : undefined}>{need && <Field label="Passwort des Backups"><input className="in" type="password" autoComplete="off" value={pass} onChange={e => setPass(e.target.value)} /></Field>}{err && <p className="note warn mt12" role="alert">{err}</p>}{!need && <p className="q mt12">Deine Daten sind unverändert.</p>}</Sheet>}
    {pv && <Sheet title="Backup einspielen?" onClose={reset} footer={<><button className="btn p" onClick={async () => { try { await replaceAll({ ...pv.state, onboarded: true }, 'Vor dem Einspielen eines Backups'); toast('Backup eingespielt'); reset(); onDone?.() } catch { toast('Speichern fehlgeschlagen') } }}>Backup einspielen</button><button className="btn" onClick={reset}>Abbrechen</button></>}>
      <div className="card"><p className="q s">Im Backup{pv.exportedAt && ` vom ${fmtNum(pv.exportedAt.slice(0, 10))}`}</p><p className="b">{count(pv.state)}</p></div>{cur.onboarded && <div className="card"><p className="q s">Jetzt in der App</p><p className="b">{count(cur)}</p></div>}
      {pv.dropped > 0 && <p className="note warn mt12">{pv.dropped} Einträge sind beschädigt und werden ausgelassen.</p>}<p className="q s mt12">Die jetzigen Daten werden ersetzt. Vorher legt die App eine Sicherung auf diesem Gerät an, die du unter „Daten und Backup“ zurückholen kannst.</p></Sheet>}</>
}
export function DataSheet({ onClose }: { onClose: () => void }) {
  const [snaps, setSnaps] = useState<Snapshot[]>([]), [enc, setEnc] = useState(false), [p1, setP1] = useState(''), [del, setDel] = useState(false)
  useEffect(() => { snapshots().then(setSnaps).catch(() => {}) }, [])
  const s = getState()
  return <Sheet title="Daten und Backup" onClose={onClose}>
    <p>Alles liegt nur auf diesem iPhone. Ein Backup ist die einzige Kopie. Es enthält auch deine Angaben zu Beschwerden, also bewahre es privat auf, zum Beispiel in „Dateien“ in deiner iCloud.</p>
    <div className="list mt16"><Toggle on={enc} onChange={setEnc} label="Mit Passwort schützen" sub="Ohne das Passwort ist das Backup nicht zu öffnen." /></div>
    {enc && <Field label="Passwort, mindestens 8 Zeichen"><input className="in" type="password" autoComplete="new-password" value={p1} onChange={e => setP1(e.target.value)} /></Field>}
    <button className="btn p mt16" disabled={enc && p1.length < 8} onClick={() => void exportBackup(enc ? p1 : undefined)}>Backup erstellen</button>
    <p className="q s mt8">{s.settings.lastBackup ? `Letztes Backup: ${new Date(s.settings.lastBackup).toLocaleDateString('de-DE')}` : 'Noch kein Backup erstellt.'}</p>
    <RestorePicker onDone={onClose}>{pick => <button className="btn mt16" onClick={pick}>Backup einspielen</button>}</RestorePicker>
    <button className="btn mt8" onClick={() => void shareFile(`Athletik-Verlauf-${todayISO()}.csv`, toCSV(getState()), 'text/csv')}>Verlauf als Tabelle exportieren</button>
    {snaps.length > 0 && <><h3 className="mt24">Automatische Sicherungen</h3><div className="list mt8">{snaps.map(x => <button key={x.id} className="li" onClick={async () => { try { await replaceAll(normalize(JSON.parse(x.data)), 'Vor dem Zurückholen'); toast('Zurückgeholt'); onClose() } catch { toast('Das hat nicht geklappt') } }}><span className="grow">{x.label}<br /><span className="q s">{new Date(x.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</span></span><span className="or b s">Zurückholen</span></button>)}</div></>}
    <button className="btn d mt24" onClick={() => setDel(true)}>Alle Daten löschen</button>
    {del && <Confirm danger title="Alles löschen?" text="Profil, Kalender, Trainings und Beschwerden werden endgültig von diesem Gerät gelöscht, auch die automatischen Sicherungen." yes="Endgültig löschen" onYes={() => { void wipe().then(() => location.reload()) }} onClose={() => setDel(false)} />}
  </Sheet>
}
export function IcsImport({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<(IcsItem & { on: boolean })[]>([]), [prob, setProb] = useState<string[]>([]), [as, setAs] = useState<'auto' | 'game' | 'handball'>('auto'), [name, setName] = useState('')
  const typ = (i: IcsItem): EventType => (as === 'auto' ? i.type : as)
  const n = items.filter(i => i.on).length, [free, setFree] = useState(false)
  /** Wochen zwischen heute und dem letzten Spiel der Datei, in denen kein Spiel steht */
  const freeWeeks = (evs: CalEvent[]) => {
    const g = items.filter(i => i.on && typ(i) === 'game').map(i => i.date).sort(), out: string[] = []
    if (g.length) for (let m = mondayOf(todayISO()); m <= g.at(-1)!; m = addDays(m, 7)) if (!occurrences(evs, m, addDays(m, 6)).some(o => o.type === 'game')) out.push(m)
    return out
  }
  return <Sheet title="Spielplan importieren" onClose={onClose} footer={items.length ? <button className="btn p" disabled={!n} onClick={() => { const r = mergeIcs(getState().events, items.filter(i => i.on).map(({ on: _o, ...i }) => ({ ...i, type: typ(i) })), uid); set(s => ({ events: r.events, freeWeeks: free ? [...new Set([...s.freeWeeks, ...freeWeeks(r.events)])] : s.freeWeeks })); toast(`${r.added} neu, ${r.updated} aktualisiert`); onClose() }}>{n} Termine übernehmen</button> : <button className="btn p" onClick={() => ref.current?.click()}>Kalenderdatei wählen</button>}>
    <input ref={ref} type="file" accept=".ics,text/calendar" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; setName(f.name); try { const r = parseIcs(await readText(f)); setItems(r.items.map(i => ({ ...i, on: (i.until ?? i.endDate ?? i.date) >= todayISO() || !!i.weekly }))); setProb(r.items.length ? r.problems : r.problems.length ? r.problems : ['In der Datei sind keine Termine.']) } catch (x) { setProb([x instanceof Error ? x.message : 'Die Datei lässt sich nicht lesen.']) } }} />
    {!items.length && <p>Wähle eine Kalenderdatei mit der Endung .ics. Nichts wird übernommen, bevor du es bestätigst. Beim erneuten Import werden verlegte Spiele aktualisiert und nicht verdoppelt.</p>}
    {prob.map(p => <p className="note warn mt12" key={p}>{p}</p>)}
    {items.length > 0 && <><p className="q s">{name}</p><p className="lab mt12">Eintragen als</p><Seg label="Eintragen als" value={as} onChange={setAs} options={[['auto', 'Automatisch'], ['game', 'Spiele'], ['handball', 'Training']]} />
      {items.some(i => typ(i) === 'game') && <div className="list mt12"><Toggle on={free} onChange={setFree} label="Wochenenden ohne Spiel sind spielfrei" sub="Nur einschalten, wenn der Spielplan vollständig ist. Sonst plant die App dort vorsichtig mit einem Spiel." /></div>}
      <div className="list mt12">{items.map((i, k) => <Toggle key={i.uid + k} on={i.on} label={i.title} sub={[fmtShort(i.date) + i.date.slice(0, 4), i.time && i.time + ' Uhr', EVENT_LABEL[typ(i)], i.weekly && 'wöchentlich', i.place].filter(Boolean).join(', ')} onChange={v => setItems(items.map((q, j) => (j === k ? { ...q, on: v } : q)))} />)}</div></>}
  </Sheet>
}
export function IcsExport({ onClose }: { onClose: () => void }) {
  const s = getState(), today = todayISO()
  const [time, setTime] = useState(s.settings.trainTime), [al, setAl] = useState(s.settings.alarmMin), [prev, setPrev] = useState(false)
  const list = planRange(s, today, 14).filter(d => d.kind && (prev || isMain(d.kind))).map(d => ({ date: d.date, plan: sessionFor(s, d, today)!, time: s.events.find(e => e.id === d.eventId)?.time })).filter(x => x.plan.items.length)
  return <Sheet title="Trainings mit Erinnerung" onClose={onClose} footer={<button className="btn p" disabled={!list.length} onClick={async () => { set(x => ({ settings: { ...x.settings, trainTime: time, alarmMin: al } })); const r = await shareFile(`Athletiktraining-${today}.ics`, toIcs(list, time, al, id => exById(id).name), 'text/calendar'); if (r !== 'cancelled') toast('Kalenderdatei erstellt'); onClose() }}>{list.length} Trainings exportieren</button>}>
    <p>Die App selbst kann dich im Hintergrund nicht erinnern. Deshalb übergibst du die nächsten zwei Wochen an den iPhone-Kalender, der dich dann pünktlich erinnert.</p>
    <Field label="Übliche Trainingszeit"><input className="in" type="time" value={time} onChange={e => e.target.value && setTime(e.target.value)} /></Field>
    <p className="lab mt16">Erinnerung vorher</p><Seg label="Erinnerung vorher" value={al} onChange={setAl} options={[[-1, 'Keine'], [30, '30 Min'], [60, '1 Std'], [120, '2 Std']]} />
    <div className="list mt16"><Toggle on={prev} onChange={setPrev} label="Auch Prävention und Regeneration" /></div>
    <ul className="mt16 q">{list.map(x => <li key={x.date}>{fmtShort(x.date)} {x.plan.title}, {fmt(x.plan.minutes)} Min</li>)}</ul>
    <p className="q s mt12">Ändert sich dein Plan, exportiere noch einmal. Lege am besten einen eigenen Kalender „Athletik“ an und lösche alte Einträge dort vorher, weil iOS verschobene Termine nicht immer ersetzt.</p>
  </Sheet>
}
