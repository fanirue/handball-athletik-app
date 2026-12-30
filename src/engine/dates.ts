/** Alle Kalenderlogik arbeitet mit lokalen Datums-Strings (YYYY-MM-DD), damit Zeitumstellungen nichts verschieben. */
export type ISODate = string
const DAY = 86400000
const ms = (d: ISODate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))
export const addDays = (d: ISODate, n: number): ISODate => new Date(ms(d) + n * DAY).toISOString().slice(0, 10)
export const diffDays = (a: ISODate, b: ISODate): number => Math.round((ms(b) - ms(a)) / DAY)
/** 0 = Montag … 6 = Sonntag */
export const weekday = (d: ISODate): number => (new Date(ms(d)).getUTCDay() + 6) % 7
export const mondayOf = (d: ISODate): ISODate => addDays(d, -weekday(d))
export const toLocalISO = (d: Date): ISODate =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const todayISO = (): ISODate => toLocalISO(new Date())
export const isISODate = (s: unknown): s is ISODate =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(ms(s)) && new Date(ms(s)).toISOString().slice(0, 10) === s
export const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
export const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
export const fmtLong = (d: ISODate) => `${WD_LONG[weekday(d)]}, ${+d.slice(8)}. ${MONTHS[+d.slice(5, 7) - 1]}`
export const fmtShort = (d: ISODate) => `${WD[weekday(d)]}, ${+d.slice(8)}.${+d.slice(5, 7)}.`
export const fmtNum = (d: ISODate) => `${d.slice(8)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
export const range = (from: ISODate, n: number): ISODate[] => Array.from({ length: n }, (_, i) => addDays(from, i))
export const addMonths = (d: ISODate, n: number): ISODate => {
  const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + n
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
}
