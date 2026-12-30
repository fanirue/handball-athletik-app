import type { Equip, State } from '../engine/types'
import { todayISO } from '../engine/dates'
export const GYM_EQUIP: Equip[] = ['rack', 'barbell', 'bench', 'dumbbell', 'cable', 'latpull', 'rowmachine', 'legcurl', 'deadlift']
export const VERSION = 1
export function defaultState(today = todayISO()): State {
  const y = +today.slice(0, 4), start = today.slice(5) >= '07-01' ? y : y - 1
  return {
    version: VERSION, onboarded: false,
    profile: {
      name: '', goalMode: 'aufbau', positions: [], throwHand: 'rechts', gameMinutes: 40, strengthDays: [0, 1, 3], maxMinutes: 60, assumeGame: 'sa',
      season: { start: `${start}-09-01`, end: `${start + 1}-05-15`, prepStart: `${start + 1}-07-01` },
      locationByDay: ['gym', 'gym', 'gym', 'gym', 'gym', 'gym', 'gym'],
    },
    settings: {
      stepBarbell: 2.5, stepDumbbell: 2, stepCable: 2.5, barKg: 20, sound: true, soundOverMute: false, created: today, shortMaxMinutes: 35, excluded: [], preferred: {}, trainTime: '17:00', alarmMin: 60,
    },
    locations: [{ id: 'gym', name: 'Kraftraum', equip: GYM_EQUIP }, { id: 'home', name: 'Zuhause', equip: [] }, { id: 'vacation', name: 'Urlaub', equip: [] }],
    events: [], freeWeeks: [], skipped: [], injuries: [], checkins: [], weights: [], loads: [], sessions: [], active: null, lastPlan: {}, places: {}, tendon: null, tendonChecks: [],
  }
}
