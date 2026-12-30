/** Kleine Hülle um IndexedDB. Alle Daten bleiben auf dem Gerät. */
let dbp: Promise<IDBDatabase> | null = null
const NAME = 'handball-athletik'
export interface Snapshot { id: string; at: number; label: string; data: string }

function open(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(NAME, 1)
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('sessions', { keyPath: 'id' }); d.createObjectStore('snapshots', { keyPath: 'id' }) }
    r.onsuccess = () => { r.result.onclose = () => { dbp = null }; r.result.onversionchange = () => { r.result.close(); dbp = null }; res(r.result) }
    r.onerror = () => { dbp = null; rej(r.error) }
    r.onblocked = () => rej(new Error('Datenbank ist blockiert'))
  }))
}
export async function tx(stores: string[], mode: IDBTransactionMode, run: (t: IDBTransaction) => void): Promise<void> {
  const attempt = async () => {
    const d = await open()
    return new Promise<void>((res, rej) => {
      const t = d.transaction(stores, mode)
      t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error ?? new Error('Speichern abgebrochen'))
      run(t)
    })
  }
  // iOS trennt die Verbindung gelegentlich, wenn die App lange im Hintergrund war
  try { await attempt() } catch (e) { if (e instanceof DOMException && e.name === 'InvalidStateError') { dbp = null; await attempt() } else throw e }
}
export async function readAll(): Promise<{ core: unknown; active: unknown; sessions: unknown[] }> {
  const out = { core: undefined as unknown, active: undefined as unknown, sessions: [] as unknown[] }
  await tx(['kv', 'sessions'], 'readonly', t => {
    t.objectStore('kv').get('core').onsuccess = e => { out.core = (e.target as IDBRequest).result }
    t.objectStore('kv').get('active').onsuccess = e => { out.active = (e.target as IDBRequest).result }
    t.objectStore('sessions').getAll().onsuccess = e => { out.sessions = (e.target as IDBRequest).result }
  })
  return out
}
export async function snapshots(): Promise<Snapshot[]> {
  let out: Snapshot[] = []
  await tx(['snapshots'], 'readonly', t => { t.objectStore('snapshots').getAll().onsuccess = e => { out = (e.target as IDBRequest).result } })
  return out.sort((a, b) => b.at - a.at)
}
export async function addSnapshot(label: string, data: string): Promise<void> {
  const old = await snapshots()
  await tx(['snapshots'], 'readwrite', t => {
    const s = t.objectStore('snapshots'), at = Date.now()
    s.put({ id: String(at), at, label, data })
    old.slice(4).forEach(o => s.delete(o.id))
  })
}
export async function wipe(): Promise<void> {
  await tx(['kv', 'sessions', 'snapshots'], 'readwrite', t => { for (const n of ['kv', 'sessions', 'snapshots']) t.objectStore(n).clear() })
}
