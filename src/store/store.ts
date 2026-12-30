import { useSyncExternalStore } from 'react'
import type { State } from '../engine/types'
import { defaultState } from '../data/defaults'
import { normalize } from './backup'
import { addSnapshot, readAll, tx } from './db'

let state: State = defaultState()
let saved: State | null = null
let storageError = ''
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
export const getState = () => state
export const getStorageError = () => storageError

let queue: Promise<void> = Promise.resolve()
function persist() {
  queue = queue.then(async () => {
    const s = state, p = saved
    if (s === p) return
    const { sessions, active, ...core } = s
    await tx(['kv', 'sessions'], 'readwrite', t => {
      t.objectStore('kv').put(core, 'core')
      if (!p || p.active !== active) t.objectStore('kv').put(active, 'active')
      const st = t.objectStore('sessions')
      if (!p) { st.clear(); sessions.forEach(x => st.put(x)) }
      else if (p.sessions !== sessions) {
        const before = new Map(p.sessions.map(x => [x.id, x]))
        for (const x of sessions) { if (before.get(x.id) !== x) st.put(x); before.delete(x.id) }
        for (const id of before.keys()) st.delete(id)
      }
    })
    saved = s
    if (storageError) { storageError = ''; emit() }
  }).catch(e => { storageError = 'Speichern fehlgeschlagen: ' + (e instanceof Error ? e.message : String(e)); emit() })
}
export const flush = () => queue
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  emit(); persist()
}
export async function load(): Promise<void> {
  try {
    const r = await readAll()
    if (r.core) { state = normalize({ ...(r.core as object), sessions: r.sessions, active: r.active }); saved = null; persist() }
  } catch (e) { storageError = 'Der Speicher ist nicht verfügbar. Eingaben gehen beim Schließen verloren. ' + (e instanceof Error ? e.message : '') }
  emit()
}
/** Ersetzt alles. Vorher wird automatisch eine lokale Sicherung angelegt. */
export async function replaceAll(next: State, label: string): Promise<void> {
  await addSnapshot(label, JSON.stringify(state))
  state = next; saved = null; emit(); persist(); await queue
  if (storageError) throw new Error(storageError)
}
export function resetMemory() { state = defaultState(); saved = null; emit() }
export function useStore<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => sel(state))
}
export const useStorageError = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => storageError)
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2))
