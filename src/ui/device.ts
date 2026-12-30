/** Töne, Bildschirm und Teilen. Alles optional: Fehlt eine Funktion, läuft die App weiter. */
let ctx: AudioContext | null = null
export function unlockAudio(overMute: boolean) {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } }
    // „ambient“ lässt laufende Musik weiterspielen, „transient“ ist auch bei Stummschaltung hörbar
    if (nav.audioSession) nav.audioSession.type = overMute ? 'transient' : 'ambient'
    ctx ??= new AudioContext()
    if (ctx.state !== 'running') void ctx.resume()
  } catch { ctx = null }
}
export function beep(kind: 'end' | 'tick' = 'end') {
  if (!ctx || ctx.state !== 'running') return
  const t0 = ctx.currentTime
  for (const [i, f] of (kind === 'end' ? [660, 880, 1175] : [660]).entries()) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + i * 0.16
    o.frequency.value = f; o.connect(g).connect(ctx.destination)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15)
    o.start(t); o.stop(t + 0.16)
  }
}
let lock: { release(): Promise<void>; addEventListener(t: string, f: () => void): void } | null = null
let want = false
async function acquire() {
  if (!want || lock || document.visibilityState !== 'visible') return
  try { const w = (navigator as unknown as { wakeLock?: { request(t: string): Promise<NonNullable<typeof lock>> } }).wakeLock; if (!w) return; lock = await w.request('screen'); lock.addEventListener('release', () => { lock = null }) } catch { lock = null }
}
export function keepAwake(on: boolean) { want = on; if (on) void acquire(); else { void lock?.release().catch(() => {}); lock = null } }
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => void acquire())

export async function shareFile(name: string, text: string, type: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([text], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared' } catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled' }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(file)
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000)
  return 'saved'
}
/**
 * iOS-Fehler: Mit durchsichtiger Statusleiste meldet die Homescreen-App manchmal eine Höhe ohne Statusleiste, obwohl die Seite
 * den ganzen Bildschirm füllt. Fenster, die am unteren Rand hängen, liegen dann je nach Zustand zu hoch oder zu tief.
 * Deshalb wird alles von oben mit der echten Bildschirmhöhe gemessen, egal welche Höhe iOS gerade meldet.
 */
export function fixHeight() {
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')
  const f = () => {
    const full = (navigator as { standalone?: boolean }).standalone && innerWidth === screen.width && Math.abs(screen.height - innerHeight) <= 80
    document.documentElement.style.setProperty('--h', full ? screen.height + 'px' : '100%')
    document.documentElement.classList.toggle('gap', !!full)
  }
  // Die Seite selbst darf nicht verrutschen, gescrollt wird nur innerhalb der Bereiche
  const top = () => { if (!typing() && (scrollY || document.documentElement.scrollTop)) scrollTo(0, 0) }
  f(); setTimeout(f, 400)
  for (const e of ['resize', 'orientationchange', 'pageshow']) window.addEventListener(e, f)
  document.addEventListener('visibilitychange', f)
  window.addEventListener('scroll', top); document.addEventListener('focusout', () => setTimeout(top, 100))
}
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export const askPersist = async () => { try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false } catch { return false } }
