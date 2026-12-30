import type { ISODate } from './dates'

export type Region = 'achilles' | 'ankle' | 'knee' | 'hip' | 'back' | 'shoulder' | 'elbow' | 'wrist' | 'thumb' | 'head'
export type Side = 'links' | 'rechts' | 'beide' | 'unbekannt'
export type InjuryStatus = 'akut' | 'ungeklaert' | 'aufbau' | 'abgeheilt'

export interface PainEntry { date: ISODate; value: number; note?: string }
export interface Injury {
  id: string; region: Region; side: Side; title: string; since?: string
  status: InjuryStatus; notes?: string; pain: PainEntry[]
  /** Vorgaben von Arzt oder Physio. Gelten immer, bis sie von Hand entfernt werden. */
  medical: MedicalRule[]
}
export type MedicalRule = 'no_impact' | 'no_region_load' | 'no_heavy' | 'no_overhead' | 'no_barbell_grip' | 'no_training'

export type EventType = 'handball' | 'game' | 'strength' | 'mobility' | 'prevention' | 'regen' | 'vacation' | 'private' | 'unavailable'
export interface CalEvent {
  id: string; type: EventType; title: string; date: ISODate; endDate?: ISODate
  time?: string; duration?: number; weekly?: number; until?: ISODate; exdates?: ISODate[]
  /** Fixierte Einheiten verschiebt die Planung nicht. */
  fixed?: boolean; kind?: SessionKind; locationId?: string; place?: string; uid?: string; note?: string
}
export interface Occurrence extends CalEvent { occ: ISODate; key: string }

export type SessionKind = 'FULL_A' | 'FULL_B' | 'LOWER' | 'UPPER' | 'SHORT' | 'PREV' | 'REGEN' | 'TENDON'
export type Equip =
  | 'rack' | 'barbell' | 'bench' | 'dumbbell' | 'cable' | 'latpull' | 'rowmachine' | 'legcurl' | 'deadlift'
  | 'pullupbar' | 'box' | 'medball' | 'band' | 'legpress' | 'kettlebell' | 'balancepad' | 'trapbar'
export interface TrainingLocation { id: string; name: string; equip: Equip[] }

export type Pattern =
  | 'jump' | 'power' | 'squat' | 'hinge' | 'single' | 'hamstring' | 'calf' | 'pushH' | 'pushV' | 'pullH' | 'pullV'
  | 'shoulder' | 'rotation' | 'core' | 'grip' | 'balance' | 'mobility' | 'carry'
export type LoadKind = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'body' | 'band' | 'medball'
export type Stress = Partial<Record<Region, 1 | 2 | 3>>

export interface Exercise {
  id: string; name: string; pattern: Pattern; equip: Equip[]; load: LoadKind
  /** Startgewicht als Anteil des Körpergewichts für das erste Herantasten. */
  startBW?: number; perSide?: boolean; timed?: boolean; impact?: boolean; overhead?: boolean; heavyGrip?: boolean
  stress: Stress; reps: [number, number]; rest: number; transfer: number
  steps: string[]; mistakes: string[]; benefit: string; anim: string; warm?: boolean
  /** Ersatz für Orte ohne Hanteln */
  home?: boolean
  /** Erst sinnvoll, wenn diese leichtere Übung am oberen Ziel geschafft ist */
  after?: string
}

export interface PlannedSet { reps: number; weight: number | null }
export interface PlannedExercise {
  exId: string; slot: string; sets: number; reps: [number, number]; target: number; rir: number; weight: number | null
  rest: number; calibrate: boolean; why: Reason[]; lastWeight?: number | null; lastReps?: number
}
export interface SessionPlan {
  kind: SessionKind; title: string; focus: string; minutes: number
  warmup: string[]; items: PlannedExercise[]; why: Reason[]; deload: boolean; warnings: string[]
}
export type RuleKind = 'studie' | 'dhb' | 'annahme' | 'vorgabe'
export interface Reason { text: string; kind: RuleKind; src?: string[] }

export interface SetLog { reps: number; weight: number | null; done: boolean; rir?: number; at?: number }
export interface ExerciseLog {
  exId: string; slot: string; target: number; range: [number, number]; rirTarget: number; sets: SetLog[]
  skipped?: boolean; calibrate?: boolean; swappedFrom?: string; painful?: boolean
}
export interface SessionLog {
  id: string; date: ISODate; kind: SessionKind; title: string; startedAt: number; endedAt?: number; minutes?: number
  rpe?: number; deload?: boolean; lowReadiness?: boolean; exercises: ExerciseLog[]; warmupDone?: boolean; note?: string
  locationId?: string
}
export interface CheckIn {
  date: ISODate; form: 1 | 2 | 3; soreLegs: 0 | 1 | 2; soreUpper: 0 | 1 | 2; minutes?: number
  pain: Record<string, number>
}
/** Befristeter Schwerpunkt für die Achillessehne */
export interface TendonFocus { start: ISODate; until: ISODate }
/** Reaktion der Sehne am Morgen: Schmerz bei den ersten Schritten und Vergleich zum Vortag */
export interface TendonCheck { date: ISODate; pain: number; trend: 'besser' | 'gleich' | 'schlechter' }
export interface WeightEntry { date: ISODate; kg: number }
export interface LoadEntry { date: ISODate; type: 'game' | 'handball'; minutes: number; rpe: number }

export type SeasonPhase = 'saison' | 'vorbereitung' | 'uebergang' | 'offseason'
export interface Season { start: ISODate; end: ISODate; prepStart: ISODate }

export interface Profile {
  name: string; heightCm?: number; goalKg?: number; goalMode: 'aufbau' | 'halten'; positions: string[]; throwHand: 'rechts' | 'links'
  gameMinutes: number; strengthDays: number[]; maxMinutes: number; birthday?: ISODate
  /** Annahme für Wochen in der Saison ohne eingetragenes Spiel. */
  assumeGame: 'sa' | 'so' | 'none'
  season: Season; locationByDay: (string | null)[]
}
export interface Settings {
  stepBarbell: number; stepDumbbell: number; stepCable: number; barKg: number
  sound: boolean; soundOverMute: boolean; lastBackup?: number; created: ISODate; shortMaxMinutes: number
  excluded: string[]; preferred: Record<string, string>
  /** Uhrzeit und Vorlauf für Erinnerungen in der Kalenderdatei */
  trainTime: string; alarmMin: number
}
export interface State {
  version: number; onboarded: boolean; profile: Profile; settings: Settings; locations: TrainingLocation[]
  events: CalEvent[]; freeWeeks: ISODate[]; skipped: ISODate[]; injuries: Injury[]; checkins: CheckIn[]
  weights: WeightEntry[]; loads: LoadEntry[]; sessions: SessionLog[]; active: ActiveWorkout | null
  /** Zuletzt gezeigter Plan, damit Neuplanungen nur so viel wie nötig ändern. */
  lastPlan: Record<ISODate, SessionKind>
  /** Abweichender Trainingsort für einzelne Tage */
  places: Record<ISODate, string>
  tendon: TendonFocus | null; tendonChecks: TendonCheck[]
}
export interface ActiveWorkout {
  log: SessionLog; plan: SessionPlan; index: number; phase: 'warmup' | 'work' | 'summary'
  restUntil?: number; restTotal?: number; pausedAt?: number; pausedMs: number; warmChecked: string[]
}
