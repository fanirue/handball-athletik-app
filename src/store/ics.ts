import { addDays, isISODate, toLocalISO, weekday, type ISODate } from '../engine/dates'
import type { CalEvent, EventType, SessionPlan } from '../engine/types'

export interface IcsItem { uid: string; title: string; date: ISODate; endDate?: ISODate; time?: string; duration?: number; place?: string; weekly?: number; until?: ISODate; exdates?: ISODate[]; type: EventType; note?: string }
export interface IcsResult { items: IcsItem[]; problems: string[] }
const unesc = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim()

interface When { date: ISODate; time?: string; ms: number }
/** Wandelt eine Zeit mit Zeitzone in die Ortszeit des Geräts um. */
function when(value: string, params: string): When | null {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim())
  if (!m) return null
  const date = `${m[1]}-${m[2]}-${m[3]}`
  if (!isISODate(date)) return null
  if (!m[4]) return { date, ms: Date.UTC(+m[1], +m[2] - 1, +m[3]) }
  let utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  const tz = /TZID="?([^";:]+)"?/i.exec(params)?.[1]
  if (!m[7]) {
    if (!tz) return { date, time: `${m[4]}:${m[5]}`, ms: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() }
    try {
      const off = (t: number) => {
        const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t).map(x => [x.type, +x.value]))
        return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t
      }
      const wall = utc
      utc = wall - off(wall); utc = wall - off(utc)
    } catch { return { date, time: `${m[4]}:${m[5]}`, ms: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() } }
  }
  const d = new Date(utc)
  return { date: toLocalISO(d), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, ms: utc }
}
export function guessType(title: string): EventType {
  const t = title.toLowerCase()
  if (/urlaub|ferien/.test(t)) return 'vacation'
  if (/kraft|athletik|gym/.test(t)) return 'strength'
  if (/training/.test(t)) return 'handball'
  if (/spiel|match|pokal|turnier|liga|\bvs\.?\b|\bgegen\b|\s[-–:]\s/.test(t)) return 'game'
  return 'private'
}
export function parseIcs(text: string): IcsResult {
  const problems: string[] = [], items: IcsItem[] = []
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')
  if (!lines.some(l => /^BEGIN:VCALENDAR/i.test(l.replace('\ufeff', '')))) return { items, problems: ['Das ist keine Kalenderdatei.'] }
  let cur: Record<string, { v: string; p: string }[]> | null = null, depth = 0
  for (const l of lines) {
    if (/^BEGIN:VEVENT/i.test(l)) { cur = {}; depth = 0; continue }
    if (!cur) continue
    if (/^BEGIN:/i.test(l)) { depth++; continue }
    if (/^END:/i.test(l) && !/^END:VEVENT/i.test(l)) { depth--; continue }
    if (/^END:VEVENT/i.test(l)) {
      const ev = cur; cur = null
      const get = (k: string) => ev[k]?.[0]
      if (/CANCELLED/i.test(get('STATUS')?.v ?? '')) continue
      const title = unesc(get('SUMMARY')?.v ?? 'Termin').slice(0, 120) || 'Termin'
      const st = get('DTSTART') && when(get('DTSTART').v, get('DTSTART').p)
      if (!st) { problems.push(`„${title}“ hat kein lesbares Datum.`); continue }
      const en = get('DTEND') && when(get('DTEND').v, get('DTEND').p)
      const it: IcsItem = { uid: get('UID')?.v || `${st.date}|${st.time ?? ''}|${title}`, title, date: st.date, time: st.time, type: guessType(title) }
      const du = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(get('DURATION')?.v ?? '')
      if (st.time) {
        const min = en ? Math.round((en.ms - st.ms) / 60000) : du ? (+(du[1] ?? 0)) * 1440 + (+(du[2] ?? 0)) * 60 + +(du[3] ?? 0) : 0
        if (min > 0 && min < 1440) it.duration = min
      } else if (en && en.date > addDays(st.date, 1)) it.endDate = addDays(en.date, -1)
      if (get('LOCATION')?.v) it.place = unesc(get('LOCATION').v).replace(/\n/g, ', ').slice(0, 160)
      const rec = get('RECURRENCE-ID')
      if (rec) it.uid += '|' + rec.v
      const rr = get('RRULE')?.v
      if (rr) {
        const r = Object.fromEntries(rr.split(';').map(x => x.split('=')).map(([a, b]) => [a.toUpperCase(), b]))
        if (r.FREQ === 'WEEKLY') {
          it.weekly = Math.max(1, +(r.INTERVAL ?? 1))
          const u = r.UNTIL && when(r.UNTIL, '')
          if (u) it.until = u.date
          it.exdates = (ev.EXDATE ?? []).flatMap(x => x.v.split(',').map(v => when(v, x.p)?.date)).filter(isISODate)
          const map = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
          const days = (r.BYDAY ?? '').split(',').map((x: string) => map.indexOf(x)).filter((x: number) => x >= 0)
          const count = r.COUNT ? +r.COUNT : 0
          if (days.length > 1) {
            days.forEach((d: number) => { const date = addDays(it.date, (d - weekday(it.date) + 7) % 7); items.push({ ...it, uid: it.uid + '|' + d, date, until: count ? addDays(it.date, Math.ceil(count / days.length) * 7 * it.weekly! - 1) : it.until }) })
            continue
          }
          if (count) it.until = addDays(it.date, (count - 1) * 7 * it.weekly)
        } else problems.push(`„${title}“ wiederholt sich nicht wöchentlich. Nur der erste Termin wird übernommen.`)
      }
      items.push(it); continue
    }
    if (depth) continue
    const m = /^([A-Z-]+)((?:;(?:[^":]|"[^"]*")*)?):(.*)$/i.exec(l)
    if (m) (cur[m[1].toUpperCase()] ??= []).push({ v: m[3], p: m[2] })
  }
  return { items: items.sort((a, b) => a.date.localeCompare(b.date)), problems }
}
/** Bereits importierte Termine werden aktualisiert statt verdoppelt. */
export function mergeIcs(events: CalEvent[], items: IcsItem[], newId: () => string): { events: CalEvent[]; added: number; updated: number } {
  let added = 0, updated = 0
  const out = [...events]
  for (const it of items) {
    const i = out.findIndex(e => e.uid === it.uid || (e.type === it.type && e.date === it.date && e.time === it.time && e.title === it.title))
    const ev: CalEvent = { ...it, id: i >= 0 ? out[i].id : newId() }
    if (i >= 0) { if (JSON.stringify({ ...out[i], ...it }) !== JSON.stringify(out[i])) updated++; out[i] = { ...out[i], ...ev } } else { out.push(ev); added++ }
  }
  return { events: out, added, updated }
}
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n')
const fold = (l: string) => { const out: string[] = []; let cur = '', n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out.push(cur); cur = ' '; n = 1 } cur += c; n += b } out.push(cur); return out.join('\r\n') }
export interface ExportItem { date: ISODate; plan: SessionPlan; time?: string }
export function toIcs(items: ExportItem[], time: string, alarmMin: number, names: (id: string) => string, stamp = new Date()): string {
  const st = stamp.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Handball-Athletik//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Athletiktraining']
  for (const it of items) {
    const [h, m] = (it.time ?? time).split(':').map(Number)
    const d = it.date.replace(/-/g, '')
    const end = h * 60 + m + Math.max(10, it.plan.minutes), ed = addDays(it.date, Math.floor(end / 1440)).replace(/-/g, ''), e = end % 1440
    const p = (n: number) => String(n).padStart(2, '0')
    l.push('BEGIN:VEVENT', `UID:${it.date}-training@handball-athletik-app`, `DTSTAMP:${st}`, `SEQUENCE:${Math.floor(stamp.getTime() / 60000) % 1e9}`, `DTSTART:${d}T${p(h)}${p(m)}00`, `DTEND:${ed}T${p(Math.floor(e / 60))}${p(e % 60)}00`,
      `SUMMARY:${esc(`${it.plan.title}, ${it.plan.minutes} Min`)}`, `DESCRIPTION:${esc(it.plan.items.map(i => `${i.sets} × ${names(i.exId)}`).join('\n'))}`)
    if (alarmMin >= 0) l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(it.plan.title)}`, `TRIGGER:-PT${alarmMin}M`, 'END:VALARM')
    l.push('END:VEVENT')
  }
  l.push('END:VCALENDAR')
  return l.map(fold).join('\r\n') + '\r\n'
}
