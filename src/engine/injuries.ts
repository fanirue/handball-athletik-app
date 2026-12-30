import { addDays, type ISODate } from './dates'
import type { CheckIn, Exercise, Injury, Reason, Region, State } from './types'
import { REGION_LABEL } from './exercises'

/** Läuft an diesem Tag der befristete Sehnen-Schwerpunkt? */
export const tendonOn = (s: State, d: ISODate) => !!s.tendon && d >= s.tendon.start && d <= s.tendon.until

export interface Limits {
  /** höchste erlaubte Belastungsstufe je Region: 0 = gesperrt, 3 = frei */
  max: Partial<Record<Region, number>>
  noImpact: boolean; noHeavy: boolean; noOverhead: boolean; noHeavyGrip: boolean; stop: boolean
  reasons: Reason[]; warnings: string[]
}
export const STATUS_LABEL = { akut: 'Akut', ungeklaert: 'Noch ungeklärt', aufbau: 'Im Aufbau', abgeheilt: 'Abgeheilt' } as const
export const MEDICAL_LABEL = {
  no_impact: 'Keine Sprünge', no_region_load: 'Region gar nicht belasten', no_heavy: 'Keine schweren Gewichte',
  no_overhead: 'Nichts über Kopf', no_barbell_grip: 'Kein schweres Greifen', no_training: 'Kein Krafttraining',
} as const
const LEGS: Region[] = ['achilles', 'ankle', 'knee', 'hip']

/**
 * Der Status legt die Grenze fest, nicht die Schmerzzahl. Schmerz kann nur zusätzlich einschränken.
 * Ein niedriger Wert hebt nie eine Sperre auf und ist keine Freigabe.
 */
export function limitsFor(state: State, date: ISODate, checkin?: CheckIn): Limits {
  const L: Limits = { max: {}, noImpact: false, noHeavy: false, noOverhead: false, noHeavyGrip: false, stop: false, reasons: [], warnings: [] }
  const cap = (r: Region, v: number) => { L.max[r] = Math.min(L.max[r] ?? 3, v) }
  const focus = tendonOn(state, date), morning = state.tendonChecks.find(c => c.date === date)?.pain
  if (focus) {
    cap('achilles', 2); L.noImpact = true
    L.reasons.push({ kind: 'annahme', text: 'Schwerpunkt Achillessehne: In dieser Zeit plant die App keine Sprünge.', src: ['silbernagel20'] })
  }
  for (const inj of state.injuries) {
    const label = REGION_LABEL[inj.region] + (inj.side === 'links' || inj.side === 'rechts' ? ' ' + inj.side : '')
    if (inj.status === 'akut') {
      cap(inj.region, 0)
      if (LEGS.includes(inj.region)) L.noImpact = true
      L.reasons.push({ kind: 'annahme', text: `${label}: akut, betroffene Übungen sind ausgesetzt.` })
      L.warnings.push(`${label}: Bitte ärztlich oder physiotherapeutisch abklären lassen.`)
      if (inj.region === 'head') { L.stop = true; L.warnings.push('Nach einer Kopfverletzung kein Training ohne ärztliche Freigabe.') }
    } else if (inj.status === 'ungeklaert') {
      cap(inj.region, 1)
      if (LEGS.includes(inj.region)) L.noImpact = true
      if (inj.region === 'wrist' || inj.region === 'thumb') L.noHeavyGrip = true
      L.reasons.push({ kind: 'annahme', text: `${label}: Ursache oder Heilung ungeklärt, deshalb nur geringe Belastung.` })
      L.warnings.push(`${label}: Der Zustand ist ungeklärt. Eine Abklärung ist sinnvoll.`)
      if (inj.region === 'head') L.stop = true
    } else if (inj.status === 'aufbau') {
      cap(inj.region, 2)
      L.reasons.push({ kind: 'annahme', text: `${label}: im Aufbau, höchste Belastungsstufe bleibt gesperrt.` })
    }
    for (const m of inj.medical) {
      if (m === 'no_training') L.stop = true
      if (m === 'no_impact') L.noImpact = true
      if (m === 'no_region_load') cap(inj.region, 0)
      if (m === 'no_heavy') L.noHeavy = true
      if (m === 'no_overhead') L.noOverhead = true
      if (m === 'no_barbell_grip') L.noHeavyGrip = true
      L.reasons.push({ kind: 'vorgabe', text: `${label}: ${MEDICAL_LABEL[m]} (Vorgabe von Arzt oder Physio).` })
    }
    const today = checkin?.date === date ? checkin.pain[inj.id] : undefined
    const recent = inj.pain.filter(p => p.date <= date && p.date >= addDays(date, -3)).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.value
    // Der Morgenwert der Sehne kann nur zusätzlich einschränken
    const pain = inj.region === 'achilles' && morning != null ? Math.max(morning, today ?? recent ?? 0) : today ?? recent
    if (pain != null && inj.status !== 'akut') {
      if (pain >= 6) {
        cap(inj.region, 0)
        if (LEGS.includes(inj.region)) L.noImpact = true
        L.reasons.push({ kind: 'annahme', text: `${label}: Schmerz ${pain} von 10, Region wird heute nicht belastet.` })
        L.warnings.push(`${label}: Starke Schmerzen. Bitte medizinisch abklären lassen.`)
      } else if (pain >= 3) {
        cap(inj.region, 1)
        if (LEGS.includes(inj.region)) L.noImpact = true
        L.reasons.push({ kind: 'annahme', text: `${label}: Schmerz ${pain} von 10, Belastung reduziert.` })
      }
    }
    if (isWorsening(inj, date)) L.warnings.push(`${label}: Die Schmerzwerte steigen. Bitte Belastung senken und abklären lassen.`)
  }
  return L
}

export function isWorsening(inj: Injury, date: ISODate): boolean {
  const p = inj.pain.filter(x => x.date <= date).sort((a, b) => a.date.localeCompare(b.date))
  if (p.length < 4 || p.at(-1)!.date < addDays(date, -7)) return false
  const last = p.at(-1)!.value
  const before = p.slice(-4, -1).reduce((s, x) => s + x.value, 0) / 3
  return last >= 3 && last - before >= 2
}

export function allowed(ex: Exercise, L: Limits): boolean {
  if (L.stop) return false
  if (L.noImpact && ex.impact) return false
  if (L.noOverhead && (ex.overhead || ex.pattern === 'pushV')) return false
  if (L.noHeavyGrip && ex.heavyGrip) return false
  if (L.noHeavy && ex.load === 'barbell') return false
  for (const [r, v] of Object.entries(ex.stress)) if (v! > (L.max[r as Region] ?? 3)) return false
  return true
}
/** Regionen mit irgendeiner Vorgeschichte, für dauerhafte Prävention */
export const historyRegions = (state: State): Set<Region> => new Set(state.injuries.map(i => i.region))
