import { useState } from 'react'
import { EQUIP_LABEL, exById, REGION_LABEL } from '../engine/exercises'
import { MEDICAL_LABEL, STATUS_LABEL } from '../engine/injuries'
import { SOURCES } from '../engine/sources'
import type { Equip, Injury, InjuryStatus, MedicalRule, Profile as P, Region, Settings, Side, State } from '../engine/types'
import { fmtNum, todayISO, WD } from '../engine/dates'
import { getState, set, uid } from '../store/store'
import { UpdateCard, UpdateCheck } from './update'
import { TendonSetup } from './Tendon'
import { beep, isStandalone, unlockAudio } from './device'
import { DataSheet } from './Data'
import { useAll } from './hooks'
import { Chip, Confirm, Field, fmt, Icon, NumIn, Pain, Seg, Sheet, toast, Toggle } from './kit'

export const upP = (p: Partial<P>) => set(s => ({ profile: { ...s.profile, ...p } }))
export const upS = (p: Partial<Settings>) => set(s => ({ settings: { ...s.settings, ...p } }))
type Pg = '' | 'me' | 'week' | 'inj' | 'equip' | 'set' | 'src' | 'data'
export function Profile() {
  const s = useAll(), [pg, setPg] = useState<Pg>('')
  const act = s.injuries.filter(i => i.status !== 'abgeheilt').length, L = ({ p, t, sub }: { p: Pg; t: string; sub: string }) => <button className="li" onClick={() => setPg(p)}><span className="grow"><span className="b">{t}</span><br /><span className="q s">{sub}</span></span><Icon n="right" size={18} /></button>
  const kg = s.weights.at(-1)?.kg
  return <div className="screen"><h1>Profil</h1><UpdateCard />
    <div className="list mt16"><L p="me" t="Körper und Ziel" sub={[kg && fmt(kg) + ' kg', s.profile.goalKg && `Ziel ${fmt(s.profile.goalKg)} kg`, s.profile.goalMode === 'aufbau' ? 'Muskelaufbau' : 'Gewicht halten'].filter(Boolean).join(', ')} />
      <L p="week" t="Trainingswoche und Saison" sub={`Kraft möglich: ${s.profile.strengthDays.map(d => WD[d]).join(', ') || 'an keinem Tag'}`} />
      <L p="inj" t="Beschwerden und Verletzungen" sub={act ? `${act === 1 ? 'Eine Beschwerde wird' : `${act} Beschwerden werden`} im Training berücksichtigt` : s.injuries.length ? 'Alles abgeheilt' : 'Nichts eingetragen'} />
      <L p="equip" t="Orte und Geräte" sub={s.locations.map(l => l.name).join(', ')} /></div>
    <div className="list mt16"><L p="data" t="Daten und Backup" sub={s.settings.lastBackup ? `Zuletzt am ${new Date(s.settings.lastBackup).toLocaleDateString('de-DE')}` : 'Noch kein Backup'} />
      <L p="set" t="Einstellungen" sub="Töne, Gewichtsschritte, abgewählte Übungen" /><L p="src" t="Wissenschaftliche Quellen" sub={`${SOURCES.length} Quellen und was daraus folgt`} /></div>
    <p className="q s mt24">Alle Angaben bleiben auf diesem Gerät. Die App ersetzt keine ärztliche oder physiotherapeutische Beratung.</p>
    <p className="q xs mt8">Version {__VERSION__}{isStandalone() ? '' : ', im Browser geöffnet'}</p><UpdateCheck />
    {pg === 'me' && <Sheet title="Körper und Ziel" onClose={() => setPg('')}><Me s={s} /></Sheet>}
    {pg === 'week' && <Sheet title="Trainingswoche und Saison" onClose={() => setPg('')}><WeekForm s={s} season /></Sheet>}
    {pg === 'inj' && <Sheet title="Beschwerden" onClose={() => setPg('')}><Injuries s={s} /></Sheet>}
    {pg === 'equip' && <EquipSheet s={s} onClose={() => setPg('')} />}
    {pg === 'data' && <DataSheet onClose={() => setPg('')} />}
    {pg === 'src' && <Sources onClose={() => setPg('')} />}
    {pg === 'set' && <SettingsSheet s={s} onClose={() => setPg('')} />}
  </div>
}
const POS = ['Rückraum Mitte', 'Rückraum links', 'Rückraum rechts', 'Außen', 'Kreis', 'Tor']
export function Me({ s, onboarding }: { s: State; onboarding?: boolean }) {
  const p = s.profile, kg = s.weights.at(-1)?.kg
  return <><div className="row"><div className="grow"><Field label="Größe in cm"><NumIn value={p.heightCm} onChange={v => upP({ heightCm: v ?? undefined })} min={120} max={230} /></Field></div>
    {onboarding && <div className="grow"><Field label="Gewicht in kg"><NumIn value={kg} min={30} max={200} onChange={v => set(x => ({ weights: v ? [...x.weights.filter(w => w.date !== todayISO()), { date: todayISO(), kg: v }] : x.weights.filter(w => w.date !== todayISO()) }))} /></Field></div>}
    <div className="grow"><Field label="Ziel in kg"><NumIn value={p.goalKg} onChange={v => upP({ goalKg: v ?? undefined })} min={30} max={200} /></Field></div></div>
    <p className="lab mt16">Ziel</p><Seg label="Ziel" value={p.goalMode} onChange={goalMode => upP({ goalMode })} options={[['aufbau', 'Muskelaufbau'], ['halten', 'Gewicht halten']]} />
    <p className="lab mt16">Position</p><div className="chips mt8">{POS.map(x => <Chip key={x} on={p.positions.includes(x)} onClick={() => upP({ positions: p.positions.includes(x) ? p.positions.filter(q => q !== x) : [...p.positions, x] })}>{x}</Chip>)}</div>
    <p className="lab mt16">Wurfhand</p><Seg label="Wurfhand" value={p.throwHand} onChange={throwHand => upP({ throwHand })} options={[['rechts', 'Rechts'], ['links', 'Links']]} />
    <p className="lab mt16">Übliche Spielzeit pro Spiel</p><div className="five mt8">{[10, 20, 30, 45, 60].map(m => <Chip key={m} on={p.gameMinutes === m} onClick={() => upP({ gameMinutes: m })}>{m} Min</Chip>)}</div>
    <p className="q s mt12">Größe und Position dienen deiner Übersicht. Die Übungen sind auf den Rückraum ausgerichtet. Gewicht und Spielzeit beeinflussen den Plan.</p></>
}
export function WeekForm({ s, season }: { s: State; season?: boolean }) {
  const p = s.profile, tog = (d: number) => upP({ strengthDays: p.strengthDays.includes(d) ? p.strengthDays.filter(x => x !== d) : [...p.strengthDays, d].sort() })
  return <><p className="lab mt8">An diesen Tagen ist der Kraftraum möglich</p><div className="week mt8">{WD.map((w, d) => <button key={w} className="chip" style={{ padding: 0, minWidth: 0 }} aria-pressed={p.strengthDays.includes(d)} onClick={() => tog(d)}>{w}</button>)}</div><p className="q s mt8">Wähle ruhig mehr Tage als nötig. Wie viele davon sinnvoll sind, entscheidet die App jede Woche neu.</p>
    <p className="lab mt16">Höchstens pro Einheit</p><div className="chips mt8">{[30, 45, 60, 75, 90, 120].map(m => <Chip key={m} on={p.maxMinutes === m} onClick={() => upP({ maxMinutes: m })}>{m} Min</Chip>)}</div>
    <p className="lab mt16">Üblicher Spieltag, wenn kein Spiel eingetragen ist</p><Seg label="Üblicher Spieltag" value={p.assumeGame} onChange={assumeGame => upP({ assumeGame })} options={[['sa', 'Samstag'], ['so', 'Sonntag'], ['none', 'Nicht annehmen']]} />
    {season && <><h3 className="mt24">Saison</h3><p className="q s">Diese Daten sind Vorgaben der App. Passe sie an deine Liga an. Sie wiederholen sich jedes Jahr.</p>{([['start', 'Erster Spieltag'], ['end', 'Letzter Spieltag'], ['prepStart', 'Beginn der Vorbereitung']] as const).map(([k, l]) => <Field key={k} label={l}><input className="in" type="date" value={p.season[k]} onChange={e => e.target.value && upP({ season: { ...p.season, [k]: e.target.value } })} /></Field>)}</>}</>
}
const ST: Record<InjuryStatus, string> = {
  akut: 'Frisch oder deutlich schmerzhaft. Die Region wird nicht belastet.', ungeklaert: 'Ursache oder Heilung unklar. Nur geringe Belastung, keine Sprünge bei Beinbeschwerden.',
  aufbau: 'Von Arzt oder Physio eingeordnet, Belastung wird gesteigert.', abgeheilt: 'Keine Einschränkung. Vorbeugende Übungen bleiben im Plan.',
}
export function Injuries({ s }: { s: State }) {
  const [e, setE] = useState<Injury | null>(null)
  return <><p className="q">Der Status bestimmt, welche Übungen erlaubt sind. Ein niedriger Schmerzwert hebt nie eine Sperre auf.</p>
    {s.injuries.length > 0 && <div className="list mt16">{s.injuries.map(i => <button key={i.id} className="li" onClick={() => setE(i)}><span className="grow"><span className="b">{i.title}</span><br /><span className="q s">{STATUS_LABEL[i.status]}{i.pain.length ? `, Schmerz zuletzt ${i.pain.at(-1)!.value}` : ''}</span></span><Icon n="right" size={18} /></button>)}</div>}
    <button className="btn mt16" onClick={() => setE({ id: uid(), region: 'ankle', side: 'unbekannt', title: '', status: 'ungeklaert', pain: [], medical: [] })}><Icon n="plus" />Beschwerde eintragen</button>
    {e && <InjuryForm inj={e} isNew={!s.injuries.some(i => i.id === e.id)} onClose={() => setE(null)} />}</>
}
function InjuryForm({ inj, isNew, onClose }: { inj: Injury; isNew: boolean; onClose: () => void }) {
  const [i, setI] = useState(inj), [pain, setPain] = useState<number | undefined>(), [del, setDel] = useState(false), [focus, setFocus] = useState(false), up = (p: Partial<Injury>) => setI(x => ({ ...x, ...p }))
  const save = () => {
    const side = i.side === 'links' || i.side === 'rechts' ? ' ' + i.side : i.side === 'beide' ? ' beidseitig' : ''
    const auto = (r: Region, sd: string) => REGION_LABEL[r] + sd, t = i.title.trim(), oldAuto = auto(inj.region, inj.side === 'links' || inj.side === 'rechts' ? ' ' + inj.side : inj.side === 'beide' ? ' beidseitig' : '')
    const n: Injury = { ...i, title: !t || t === oldAuto ? auto(i.region, side) : t, pain: pain == null ? i.pain : [...i.pain.filter(p => p.date !== todayISO()), { date: todayISO(), value: pain }] }
    set(s => ({ injuries: s.injuries.some(q => q.id === n.id) ? s.injuries.map(q => (q.id === n.id ? n : q)) : [...s.injuries, n] })); toast('Gespeichert, Plan angepasst'); onClose()
  }
  return <Sheet title={isNew ? 'Beschwerde eintragen' : inj.title} onClose={onClose} footer={<button className="btn p" onClick={save}>Speichern</button>}>
    <p className="lab">Bereich</p><div className="chips mt8">{(Object.keys(REGION_LABEL) as Region[]).map(r => <Chip key={r} on={i.region === r} onClick={() => up({ region: r })}>{REGION_LABEL[r]}</Chip>)}</div>
    <p className="lab mt16">Seite</p><Seg label="Seite" value={i.side} onChange={side => up({ side: side as Side })} options={[['links', 'Links'], ['rechts', 'Rechts'], ['beide', 'Beide'], ['unbekannt', 'Offen']]} />
    <p className="lab mt16">Status</p><div className="list mt8">{(Object.keys(ST) as InjuryStatus[]).map(k => <button key={k} className="li" role="radio" aria-checked={i.status === k} onClick={() => up({ status: k })}><span className="grow"><span className="b">{STATUS_LABEL[k]}</span><br /><span className="q s">{ST[k]}</span></span>{i.status === k && <span className="or"><Icon n="check" /></span>}</button>)}</div>
    {(i.status === 'akut' || i.status === 'ungeklaert') && <p className="note warn mt12">Bitte ärztlich oder physiotherapeutisch abklären lassen. Bis dahin plant die App vorsichtig.</p>}
    {i.status === 'abgeheilt' && inj.status !== 'abgeheilt' && !isNew && <p className="note mt12">Damit entfallen alle Einschränkungen für diese Region. Wähle das nur, wenn die Heilung bestätigt ist, nicht nur weil es gerade nicht wehtut.</p>}
    <Pain label="Schmerz heute" value={pain} onChange={setPain} />
    <details className="mt16"><summary>Vorgaben von Arzt oder Physio</summary><div className="list">{(Object.keys(MEDICAL_LABEL) as MedicalRule[]).map(m => <Toggle key={m} on={i.medical.includes(m)} label={MEDICAL_LABEL[m]} onChange={v => up({ medical: v ? [...i.medical, m] : i.medical.filter(q => q !== m) })} />)}</div></details>
    <details open={!!(i.since || i.notes)}><summary>Weitere Angaben</summary><Field label="Bezeichnung"><input className="in" value={i.title} placeholder={REGION_LABEL[i.region]} maxLength={60} onChange={e => up({ title: e.target.value })} /></Field><Field label="Seit wann"><input className="in" value={i.since ?? ''} placeholder="Zum Beispiel: seit Herbst" maxLength={60} onChange={e => up({ since: e.target.value || undefined })} /></Field><Field label="Notizen"><textarea className="in" value={i.notes ?? ''} onChange={e => up({ notes: e.target.value || undefined })} /></Field></details>
    {!isNew && inj.region === 'achilles' && inj.status !== 'abgeheilt' && <button className="btn mt16" onClick={() => setFocus(true)}>Zwei Wochen Schwerpunkt</button>}{focus && <TendonSetup s={getState()} today={todayISO()} onClose={() => setFocus(false)} />}
    {i.pain.length > 0 && <><h3 className="mt16">Schmerzverlauf</h3><ul className="q num">{[...i.pain].reverse().slice(0, 14).map(p => <li key={p.date}>{fmtNum(p.date)}: {p.value} von 10{p.note ? `, ${p.note}` : ''}</li>)}</ul></>}
    {!isNew && <button className="btn d mt24" onClick={() => setDel(true)}>Eintrag löschen</button>}
    {del && <Confirm danger title="Eintrag löschen?" text="Schmerzverlauf und alle Einschränkungen dazu entfallen. Wenn es nur verheilt ist, setze den Status besser auf Abgeheilt. Dann bleibt die Vorbeugung im Plan." yes="Löschen" onYes={() => { set(s => ({ injuries: s.injuries.filter(q => q.id !== i.id) })); onClose() }} onClose={() => setDel(false)} />}
  </Sheet>
}
function EquipSheet({ s, onClose }: { s: State; onClose: () => void }) {
  const [id, setId] = useState(s.locations[0].id), l = s.locations.find(x => x.id === id) ?? s.locations[0], up = (p: Partial<typeof l>) => set(x => ({ locations: x.locations.map(q => (q.id === l.id ? { ...q, ...p } : q)) }))
  const fixed = ['gym', 'home', 'vacation'].includes(l.id)
  return <Sheet title="Orte und Geräte" onClose={onClose}><div className="chips">{s.locations.map(x => <Chip key={x.id} on={x.id === l.id} onClick={() => setId(x.id)}>{x.name}</Chip>)}<Chip on={false} onClick={() => { const n = uid(); set(x => ({ locations: [...x.locations, { id: n, name: 'Neuer Ort', equip: [] }] })); setId(n) }}>+ Ort</Chip></div>
    <Field label="Name"><input className="in" value={l.name} maxLength={30} onChange={e => up({ name: e.target.value })} /></Field>
    <h3 className="mt24">Geräte hier</h3><div className="list mt8">{(Object.keys(EQUIP_LABEL) as Equip[]).map(q => <Toggle key={q} on={l.equip.includes(q)} label={EQUIP_LABEL[q]} onChange={v => up({ equip: v ? [...l.equip, q] : l.equip.filter(z => z !== q) })} />)}</div>
    <h3 className="mt24">Krafttage an diesem Ort</h3><div className="week mt8">{WD.map((w, d) => <button key={w} className="chip" style={{ padding: 0, minWidth: 0 }} aria-pressed={s.profile.locationByDay[d] === l.id} onClick={() => upP({ locationByDay: s.profile.locationByDay.map((v, j) => (j === d ? (v === l.id ? 'home' : l.id) : v)) })}>{w}</button>)}</div>
    {!fixed && <button className="btn d mt24" onClick={() => { set(x => ({ locations: x.locations.filter(q => q.id !== l.id), profile: { ...x.profile, locationByDay: x.profile.locationByDay.map(v => (v === l.id ? 'gym' : v)) } })); setId('gym') }}>Ort löschen</button>}</Sheet>
}
function Sources({ onClose }: { onClose: () => void }) {
  return <Sheet title="Wissenschaftliche Quellen" onClose={onClose}><p>Belegtes und eigene Regeln sind getrennt. Fast alle Studien stammen aus Profi- oder Nachwuchssport. Die Umfänge hier sind bewusst kleiner.</p>
    {[...new Set(SOURCES.map(q => q.group))].map(g => <section key={g}><h3 className="mt24">{g}</h3>{SOURCES.filter(q => q.group === g).map(q => <div key={q.id} className="card mt8"><span className="badge">{q.evidence}</span><p className="b mt8">{q.title}</p><p className="q s">{q.authors}, {q.year}</p><p className="s mt8">{q.note}</p><a className="s" style={{ display: 'inline-block', padding: '8px 0' }} href={q.url} target="_blank" rel="noopener noreferrer">{q.doi ? `DOI ${q.doi}` : 'Quelle öffnen'}</a></div>)}</section>)}
    <h3 className="mt24">Eigene Annahmen dieser App</h3><ul className="steps">{['Zwei Tage vor dem Spiel höchstens 35 Minuten und wenig Beinumfang.', 'Am Tag vor dem Spiel nur bis zu 15 Minuten Prävention.', 'Entlastungswoche nach fünf Belastungswochen.', 'Wie gut eine Übung zum Rückraum passt, ist eine eigene Einstufung.', 'Schmerz ab 3 schränkt ein, ab 6 pausiert die Region. Darunter bleibt nur der Status entscheidend.', 'Verteilung der Einheiten in der Woche nach geschätztem Nutzen und Ermüdung.'].map(t => <li key={t}><b>•</b><span>{t}</span></li>)}</ul></Sheet>
}
function SettingsSheet({ s, onClose }: { s: State; onClose: () => void }) {
  const t = s.settings
  return <Sheet title="Einstellungen" onClose={onClose}>
    <div className="list"><Toggle on={t.sound} label="Ton am Ende der Pause" sub="Nur solange die App geöffnet ist. Der Bildschirm bleibt im Training an." onChange={sound => { upS({ sound }); if (sound) { unlockAudio(t.soundOverMute); setTimeout(() => beep(), 150) } }} /><Toggle on={t.soundOverMute} label="Auch bei Stummschaltung" onChange={v => { upS({ soundOverMute: v }); unlockAudio(v); setTimeout(() => beep(), 150) }} /></div>
    <h3 className="mt24">Kleinster Gewichtsschritt</h3>{([['stepBarbell', 'Langhantel (beide Seiten zusammen)', [1, 2, 2.5, 5, 10]], ['stepDumbbell', 'Kurzhantel', [1, 2, 2.5]], ['stepCable', 'Kabel und Maschinen', [1.25, 2.5, 5]]] as const).map(([k, l, o]) => <div key={k}><p className="lab mt12">{l}</p><Seg label={l} value={t[k]} onChange={v => upS({ [k]: v })} options={o.map(v => [v as number, fmt(v, 2) + ' kg'] as [number, string])} /></div>)}
    <p className="q s mt12">Langhantel: kleinste Scheibe mal zwei. Mit 5-kg-Scheiben also 10 kg. Bei großen Schritten steigert die App zuerst die Wiederholungen.</p>
    <Field label="Gewicht der Stange in kg"><NumIn value={t.barKg} onChange={v => v && upS({ barKg: v })} min={5} max={30} /></Field>
    {t.excluded.length > 0 && <><h3 className="mt24">Abgewählte Übungen</h3><div className="list mt8">{t.excluded.map(id => <button key={id} className="li" onClick={() => upS({ excluded: t.excluded.filter(x => x !== id) })}><span className="grow">{exById(id).name}</span><span className="or b s">Wieder nutzen</span></button>)}</div></>}</Sheet>
}
