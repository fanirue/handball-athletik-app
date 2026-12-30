import { useState, useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { flush, getState, useStore } from '../store/store'

/** Merkt sich dauerhaft, dass eine neue Version bereitliegt. Geladen wird nur auf Knopfdruck und nie mitten im Training. */
let ready = false, reg: ServiceWorkerRegistration | undefined
let update: (reload?: boolean) => Promise<void> = async () => {}
const subs = new Set<() => void>()
export function startUpdates() {
  update = registerSW({
    onNeedRefresh() { ready = true; subs.forEach(f => f()) },
    onRegisteredSW(_u, r) { reg = r; if (r) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine) r.update().catch(() => {}) }) },
  })
}
const useReady = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => ready)
const load = async () => { if (getState().active) return; await flush(); await update(true) }

export function UpdateCard() {
  const on = useReady(), active = useStore(s => !!s.active), [busy, setBusy] = useState(false)
  if (!on) return null
  return <section className="card mt12" role="status" aria-label="Update"><p className="b">Eine neue Version ist da</p><p className="q s mt8">{active ? 'Beende zuerst dein Training. Danach kannst du sie laden.' : 'Deine Daten bleiben erhalten.'}</p>
    {!active && <button className="btn t mt12" disabled={busy} onClick={() => { setBusy(true); void load() }}>{busy ? 'Wird geladen …' : 'Jetzt laden'}</button>}</section>
}
/** Von Hand nach einer neuen Version suchen */
export function UpdateCheck() {
  const on = useReady(), [t, setT] = useState('')
  if (on || !reg) return null
  const look = async () => {
    if (!navigator.onLine) { setT('Dafür brauchst du Internet.'); return }
    setT('Suche läuft …')
    try { const r = await reg!.update() as ServiceWorkerRegistration | undefined ?? reg!; setT(r.installing || r.waiting ? 'Neue Version gefunden, sie wird vorbereitet.' : 'Du hast die neueste Version.') } catch { setT('Die Suche hat nicht geklappt. Versuche es später noch einmal.') }
  }
  return <><button className="link s" onClick={() => void look()}>Nach neuer Version suchen</button>{t && <p className="q s" role="status">{t}</p>}</>
}
