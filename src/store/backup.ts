import type { ActiveWorkout, CalEvent, CheckIn, Injury, LoadEntry, SessionLog, State, TendonCheck, WeightEntry } from '../engine/types'
import { isISODate } from '../engine/dates'
import { exById, hasExercise } from '../engine/exercises'
import { KIND_LABEL } from '../engine/session'
import { defaultState, VERSION } from '../data/defaults'

export const APP_ID = 'handball-athletik-app'
type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const num = (x: unknown, lo = 0, hi = 1e15): x is number => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi
const str = (x: unknown): x is string => typeof x === 'string'
const list = <T,>(x: unknown, ok: (o: Obj) => boolean): T[] => (Array.isArray(x) ? (x.filter(o => isObj(o) && ok(o)) as T[]) : [])
const TYPES = ['handball', 'game', 'strength', 'mobility', 'prevention', 'regen', 'vacation', 'private', 'unavailable']
const REGIONS = ['achilles', 'ankle', 'knee', 'hip', 'back', 'shoulder', 'elbow', 'wrist', 'thumb', 'head']
const opt = (x: unknown, ok: (v: unknown) => boolean) => x === undefined || ok(x)

const okSet = (s: unknown) => isObj(s) && num(s.reps, 0, 1000) && (s.weight === null || num(s.weight, 0, 1000)) && typeof s.done === 'boolean' && opt(s.rir, v => num(v, 0, 10))
function cleanSession(o: Obj): boolean {
  if (!str(o.id) || !isISODate(o.date) || !(str(o.kind) && o.kind in KIND_LABEL) || !num(o.startedAt) || !Array.isArray(o.exercises) || !opt(o.minutes, v => num(v, 0, 1440)) || !opt(o.rpe, v => num(v, 0, 10))) return false
  o.exercises = o.exercises.filter((e: unknown) => isObj(e) && str(e.exId) && hasExercise(e.exId) && Array.isArray(e.sets) && e.sets.every(okSet) && Array.isArray(e.range) && e.range.length === 2 && e.range.every(v => num(v)) && num(e.target) && num(e.rirTarget))
  return true
}
const okTime = (v: unknown) => str(v) && /^\d{2}:\d{2}$/.test(v)
const okEvent = (o: Obj) => str(o.id) && str(o.type) && TYPES.includes(o.type) && isISODate(o.date) && opt(o.endDate, isISODate) && opt(o.until, isISODate) && opt(o.weekly, v => num(v, 0, 52)) && opt(o.duration, v => num(v, 0, 2000)) && opt(o.time, okTime)
  && opt(o.exdates, v => Array.isArray(v) && v.every(isISODate)) && opt(o.kind, v => str(v) && v in KIND_LABEL)
const okInjury = (o: Obj) => {
  if (!str(o.id) || !REGIONS.includes(o.region as string) || !['akut', 'ungeklaert', 'aufbau', 'abgeheilt'].includes(o.status as string)) return false
  o.pain = list(o.pain, p => isISODate(p.date) && num(p.value, 0, 10)); o.medical = Array.isArray(o.medical) ? o.medical.filter(str) : []
  return true
}
/** Führt gespeicherte Daten mit den aktuellen Vorgaben zusammen. Unlesbares wird verworfen statt die App zu blockieren. */
export function normalize(raw: unknown): State {
  const x: Obj = isObj(raw) ? structuredClone(raw) : {}
  const d = defaultState()
  /** übernimmt nur Werte mit passendem Typ */
  const merge = <T extends object>(def: T, v: unknown): T => {
    const out = { ...def } as Obj
    if (isObj(v)) for (const [k, val] of Object.entries(v)) {
      const cur = (def as Obj)[k]
      if (cur === undefined || (typeof cur === typeof val && Array.isArray(cur) === Array.isArray(val) && val !== null)) out[k] = val
    }
    return out as T
  }
  const profile = merge(d.profile, x.profile)
  profile.season = merge(d.profile.season, isObj(x.profile) ? x.profile.season : undefined)
  for (const k of ['start', 'end', 'prepStart'] as const) if (!isISODate(profile.season[k])) profile.season[k] = d.profile.season[k]
  profile.strengthDays = profile.strengthDays.filter(v => num(v, 0, 6))
  if (profile.locationByDay.length !== 7) profile.locationByDay = d.profile.locationByDay
  const settings = merge(d.settings, x.settings)
  if (!isISODate(settings.created)) settings.created = d.settings.created
  for (const k of ['stepBarbell', 'stepDumbbell', 'stepCable'] as const) if (!(settings[k] > 0)) settings[k] = d.settings[k]
  settings.excluded = settings.excluded.filter(hasExercise)
  const locations = list<State['locations'][0]>(x.locations, o => str(o.id) && str(o.name) && Array.isArray(o.equip))
  const act = x.active as ActiveWorkout | null | undefined
  const activeOk = isObj(act) && isObj(act.log) && isObj(act.plan) && cleanSession(act.log as unknown as Obj) && Array.isArray(act.plan.items) && act.plan.items.every(i => hasExercise(i.exId)) && act.plan.items.length === act.log.exercises.length
  const byDate = <T extends { date: string }>(a: T[]) => [...new Map(a.map(e => [e.date, e])).values()].sort((p, q) => p.date.localeCompare(q.date))
  const lastPlan: State['lastPlan'] = {}
  if (isObj(x.lastPlan)) for (const [k, v] of Object.entries(x.lastPlan)) if (isISODate(k) && str(v) && v in KIND_LABEL) lastPlan[k] = v as never
  const places: State['places'] = {}
  if (isObj(x.places)) for (const [k, v] of Object.entries(x.places)) if (isISODate(k) && str(v)) places[k] = v
  const t = x.tendon
  return {
    version: VERSION, onboarded: x.onboarded === true, profile, settings,
    locations: locations.length ? [...locations, ...d.locations.filter(l => !locations.some(q => q.id === l.id))] : d.locations,
    events: list<CalEvent>(x.events, okEvent), freeWeeks: Array.isArray(x.freeWeeks) ? x.freeWeeks.filter(isISODate) : [], skipped: Array.isArray(x.skipped) ? x.skipped.filter(isISODate) : [],
    injuries: list<Injury>(x.injuries, okInjury),
    checkins: byDate(list<CheckIn>(x.checkins, o => isISODate(o.date) && num(o.form, 1, 3) && num(o.soreLegs, 0, 2) && num(o.soreUpper, 0, 2) && isObj(o.pain) && opt(o.minutes, v => num(v, 1, 600)))),
    weights: byDate(list<WeightEntry>(x.weights, o => isISODate(o.date) && num(o.kg, 25, 250))),
    loads: list<LoadEntry>(x.loads, o => isISODate(o.date) && (o.type === 'game' || o.type === 'handball') && num(o.minutes, 0, 600) && num(o.rpe, 0, 10)),
    sessions: list<SessionLog>(x.sessions, cleanSession).sort((a, b) => a.startedAt - b.startedAt), active: activeOk ? act! : null, lastPlan, places,
    tendon: isObj(t) && isISODate(t.start) && isISODate(t.until) && t.until >= t.start ? { start: t.start, until: t.until } : null,
    tendonChecks: byDate(list<TendonCheck>(x.tendonChecks, o => isISODate(o.date) && num(o.pain, 0, 10) && ['besser', 'gleich', 'schlechter'].includes(o.trend as string))),
  }
}

const b64 = (b: ArrayBuffer | Uint8Array) => { let s = ''; for (const v of new Uint8Array(b as ArrayBuffer)) s += String.fromCharCode(v); return btoa(s) }
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const ITER = 310000
async function key(pass: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
export async function makeBackup(state: State, pass?: string): Promise<string> {
  const head = { app: APP_ID, format: 1, exportedAt: new Date().toISOString() }
  if (!pass) return JSON.stringify({ ...head, state })
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt, ITER), new TextEncoder().encode(JSON.stringify(state)))
  return JSON.stringify({ ...head, encrypted: { iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(data) } })
}
export class NeedPass extends Error {}
export interface Preview { state: State; exportedAt: string; dropped: number }
export async function readBackup(text: string, pass?: string): Promise<Preview> {
  let j: unknown
  try { j = JSON.parse(text) } catch { throw new Error('Das ist keine gültige Backup-Datei.') }
  if (!isObj(j) || j.app !== APP_ID) throw new Error('Diese Datei stammt nicht aus dieser App.')
  if (!num(j.format) || j.format > 1) throw new Error('Das Backup stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren.')
  let st: unknown = j.state
  if (isObj(j.encrypted)) {
    if (!pass) throw new NeedPass('Passwort nötig')
    const e = j.encrypted
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv as string) }, await key(pass, unb64(e.salt as string), Math.min(2e6, Number(e.iter))), unb64(e.data as string))
      st = JSON.parse(new TextDecoder().decode(plain))
    } catch { throw new Error('Das Passwort stimmt nicht oder die Datei ist beschädigt.') }
  }
  if (!isObj(st) || !isObj(st.profile) || !Array.isArray(st.sessions)) throw new Error('Im Backup fehlen Daten. Es wurde nichts verändert.')
  const state = normalize(st)
  const count = (s: Obj | State) => ['sessions', 'events', 'weights', 'injuries', 'checkins', 'loads'].reduce((a, k) => a + ((s as Obj)[k] as unknown[] | undefined ?? []).length, 0)
  return { state, exportedAt: str(j.exportedAt) ? j.exportedAt : '', dropped: Math.max(0, count(st) - count(state)) }
}
/** Trainingsverlauf als Tabelle, im deutschen Excel direkt lesbar */
export function toCSV(state: State): string {
  const q = (v: unknown) => { const s = String(v ?? ''); const t = /^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? "'" + s : s; return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
  const n = (v?: number | null) => (v == null ? '' : String(v).replace('.', ','))
  const rows = [['Datum', 'Einheit', 'Übung', 'Satz', 'Gewicht kg', 'Wiederholungen/Sekunden', 'Reserve', 'Anstrengung', 'Minuten']]
  for (const s of state.sessions) for (const e of s.exercises) e.sets.forEach((t, i) => { if (t.done) rows.push([s.date, KIND_LABEL[s.kind], exById(e.exId).name, String(i + 1), n(t.weight), n(t.reps), n(t.rir), n(s.rpe), n(s.minutes)]) })
  for (const w of state.weights) rows.push([w.date, 'Körpergewicht', '', '', n(w.kg), '', '', '', ''])
  return '\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')
}
