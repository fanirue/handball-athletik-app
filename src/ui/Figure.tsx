import { memo, useEffect, useRef, useState } from 'react'
import { ANIMS, cycleMs, frameAt, keyPose, solve, type Anim, type Solved, type V } from '../engine/figure'
import { exById } from '../engine/exercises'

const NEAR = '#F2F5F3', FAR = '#6F8488', OR = '#FF8A3D', DIM = '#2C3F43', MID = '#45595D'
const P = (...v: V[]) => v.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
const Limb = ({ pts, c, w = 6 }: { pts: V[]; c: string; w?: number }) => <polyline points={P(...pts)} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
const Plate = ({ c, r = 12 }: { c: V; r?: number }) => <><circle cx={c[0]} cy={c[1]} r={r} fill="none" stroke={OR} strokeWidth={4} /><circle cx={c[0]} cy={c[1]} r={2.5} fill={OR} /></>
const Db = ({ c, v }: { c: V; v?: boolean }) => <g transform={`translate(${c[0]} ${c[1]})${v ? ' rotate(90)' : ''}`}><path d="M-8 0H8" stroke={OR} strokeWidth={3} /><path d="M-8-5V5M8-5V5" stroke={OR} strokeWidth={5} strokeLinecap="round" /></g>
const mid = (a: V, b: V): V => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

function Back({ an, s }: { an: Anim; s: Solved }) {
  return <>
    {!an.top && <path d="M8 139H192" stroke={DIM} strokeWidth={2} strokeLinecap="round" />}
    {an.props.map((p, i) => {
      switch (p.p) {
        case 'mat': return <path key={i} d="M30 139H172" stroke={MID} strokeWidth={4} strokeLinecap="round" />
        case 'wall': return <path key={i} d={`M${p.x + 3} -8V139`} stroke={MID} strokeWidth={5} strokeLinecap="round" />
        case 'box': return <rect key={i} x={p.x} y={p.y} width={p.w} height={139 - p.y} rx={3} fill={DIM} stroke={MID} strokeWidth={2} />
        case 'bench': return <g key={i} stroke={MID} strokeLinecap="round" fill="none"><path d={`M${p.x} ${p.y + 3}H${p.x + p.w}`} strokeWidth={7} /><path d={`M${p.x + 6} ${p.y + 6}V138M${p.x + p.w - 6} ${p.y + 6}V138`} strokeWidth={3} />
          {p.back != null && <path d={p.back < 0 ? `M${p.x + 4} ${p.y + 2}l${46 * Math.sin((p.back * Math.PI) / 180)} ${-46 * Math.cos((p.back * Math.PI) / 180)}` : `M${p.x + 4} ${p.y - 6}l${44 * Math.sin((p.back * Math.PI) / 180)} ${-44 * Math.cos((p.back * Math.PI) / 180)}`} strokeWidth={6} />}</g>
        case 'pole': return <path key={i} d={`M${p.x} ${p.y}V138`} stroke={MID} strokeWidth={4} strokeLinecap="round" />
        case 'pullbar': return <path key={i} d={`M40 ${p.y}H160`} stroke={OR} strokeWidth={5} strokeLinecap="round" />
        case 'pad': return <rect key={i} x={p.x} y={p.y - 2} width={12} height={8} rx={4} fill={OR} />
        case 'cable': { const h = p.one ? (an.front ? mid(s.hands[0], s.hands[1]) : s.hands[0]) : s.hands[0]; const e = p.one && an.eb == null && an.props.length === 1 && Math.hypot(s.hands[0][0] - s.hands[1][0], s.hands[0][1] - s.hands[1][1]) > 14 ? s.hands[0] : h
          return <g key={i}><path d={`M${p.a[0]} ${p.a[1]}L${e[0]} ${e[1]}`} stroke={OR} strokeWidth={2} /><rect x={p.a[0] - 5} y={p.a[1] - 6} width={10} height={12} rx={3} fill={MID} /></g> }
        case 'landmine': return <path key={i} d={`M${p.a[0]} ${p.a[1]}L${s.hands[0][0]} ${s.hands[0][1]}`} stroke={OR} strokeWidth={4} strokeLinecap="round" />
        default: return null
      }
    })}
  </>
}
function Front({ an, s }: { an: Anim; s: Solved }) {
  return <>{an.props.map((p, i) => {
    const r = (s.t * Math.PI) / 180
    switch (p.p) {
      case 'bar': return <Plate key={i} c={s.hands[0]} />
      case 'backbar': return <Plate key={i} c={[s.sh[0] - 5 * Math.cos(r), s.sh[1] - 5 * Math.sin(r)]} />
      case 'frontbar': return <Plate key={i} c={[s.sh[0] + 7, s.sh[1] - 1]} />
      case 'hipbar': return <Plate key={i} c={[s.hip[0] + 3, s.hip[1] - 9]} r={11} />
      case 'db': return <g key={i}><Db c={s.hands[0]} /></g>
      case 'db1': return <Db key={i} c={s.hands[0]} />
      case 'goblet': return <Db key={i} c={an.front ? mid(s.hands[0], s.hands[1]) : [s.hands[0][0] + 3, s.hands[0][1]]} v />
      case 'kb': return <circle key={i} cx={s.hands[0][0] + (s.t < 20 ? 7 : -5)} cy={s.hands[0][1] + (s.t < 20 ? 0 : 5)} r={7} fill={OR} />
      case 'ball': return s.ball ? <circle key={i} cx={s.ball[0]} cy={s.ball[1]} r={8} fill={OR} /> : null
      case 'sled': return <path key={i} d={`M${s.feet[0][0] - 4} ${s.feet[0][1] - 22}l24 28`} stroke={OR} strokeWidth={6} strokeLinecap="round" />
      case 'legpad': return <circle key={i} cx={s.feet[0][0]} cy={s.feet[0][1] - 7} r={5} fill={OR} />
      case 'slider': return <path key={i} d={`M${s.feet[0][0] - 8} 138h18`} stroke={OR} strokeWidth={4} strokeLinecap="round" />
      default: return null
    }
  })}</>
}
function Body({ an, s }: { an: Anim; s: Solved }) {
  const far = an.front ? NEAR : FAR
  const limb = (i: number, c: string) => <><Limb pts={[s.hips[i], s.knees[i], s.feet[i]]} c={c} /><Limb pts={[s.feet[i], s.toes[i]]} c={c} w={5} /></>
  const arm = (i: number, c: string) => <Limb pts={[s.shs[i], s.elbows[i], s.hands[i]]} c={c} w={5} />
  return <>
    {arm(1, far)}{limb(1, far)}
    <Limb pts={[s.hip, s.sh]} c={NEAR} w={an.front ? 9 : 8} />
    {an.front && <><Limb pts={s.shs} c={NEAR} w={6} /><Limb pts={s.hips} c={NEAR} w={6} /></>}
    <circle cx={s.head[0]} cy={s.head[1]} r={7.5} fill={NEAR} />
    {limb(0, NEAR)}
    {an.front && arm(0, NEAR)}
    <Front an={an} s={s} />
    {!an.front && arm(0, NEAR)}
  </>
}
function Special({ kind, x }: { kind: 'fingers' | 'wrist'; x: number }) {
  if (kind === 'wrist') return <g strokeLinecap="round" strokeLinejoin="round" fill="none">
    <path d="M10 112H120" stroke={MID} strokeWidth={8} /><path d="M20 98H104" stroke={NEAR} strokeWidth={13} /><path d="M104 98H128" stroke={NEAR} strokeWidth={16} />
    <path d="M132 66V130" stroke={OR} strokeWidth={6} /><path d="M120 62H144M120 134H144" stroke={OR} strokeWidth={12} />
    <path d="M122 92h16M122 100h16" stroke={NEAR} strokeWidth={6} /><path d={`M30 ${76 - x * 3}H104`} stroke="#4FC3B0" strokeWidth={2.5} strokeDasharray="6 7" /></g>
  const o = 0.12 + x * 0.5, f = [-1.5, -0.5, 0.5, 1.5]
  return <g strokeLinecap="round" strokeLinejoin="round" fill="none"><path d="M100 146V108" stroke={NEAR} strokeWidth={20} /><path d="M92 104V84M100 104V82M108 104V84" stroke={NEAR} strokeWidth={14} />
    {f.map(a => { const g = a * o * 0.55; return <path key={a} d={`M${100 + a * 8} 80L${100 + a * 8 + Math.sin(g) * 42} ${80 - Math.cos(g) * 42}`} stroke={NEAR} strokeWidth={7.5} /> })}
    <path d={`M88 98L${80 - x * 20} ${70 + x * 10}`} stroke={NEAR} strokeWidth={8} />
    <ellipse cx={98 - x * 4} cy={64} rx={22 + x * 18} ry={6} stroke={OR} strokeWidth={3.5} /></g>
}
const labelOf = (an: Anim) => (an.top ? 'Blick von oben' : an.front ? 'Blick von vorn' : 'Blick von der Seite')

export const Figure = memo(function Figure({ exId, play = false, className, ghost = true }: { exId: string; play?: boolean; className?: string; ghost?: boolean }) {
  const ex = exById(exId)
  const an = ANIMS[ex.anim]
  const [t, setT] = useState(0)
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const run = play && !reduced
  const raf = useRef(0)
  useEffect(() => {
    if (!run) return
    const start = performance.now()
    let last = 0
    const loop = (n: number) => { if (n - last > 30) { last = n; setT(n - start) } raf.current = requestAnimationFrame(loop) }
    raf.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf.current)
  }, [run, exId])
  const i = keyPose(an)
  const s = run ? frameAt(an, t) : solve(an, an.keys[i])
  const x = an.special ? (run ? (1 - Math.cos((t / cycleMs(an)) * 2 * Math.PI)) / 2 : 1) : 0
  return <svg viewBox="0 -14 200 160" className={className} role="img" aria-label={`${ex.name}, ${an.special ? 'Nahansicht' : labelOf(an)}`}>
    {an.special ? <Special kind={an.special} x={x} /> : <><Back an={an} s={s} />{!run && ghost && <g opacity={0.25}><Body an={an} s={solve(an, an.keys[0])} /></g>}<Body an={an} s={s} /></>}
  </svg>
})
export const viewLabel = (exId: string) => { const an = ANIMS[exById(exId).anim]; return an.special ? 'Nahansicht' : labelOf(an) }
export function Pose({ exId, i, w }: { exId: string; i: number; w: number }) {
  const an = ANIMS[exById(exId).anim], s = solve(an, an.keys[i])
  return <svg viewBox="0 -14 200 160" width={w}>{an.special ? <Special kind={an.special} x={i} /> : <><Back an={an} s={s} /><Body an={an} s={s} /></>}</svg>
}
