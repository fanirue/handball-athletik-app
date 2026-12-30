/**
 * Strichfiguren für alle Übungen. Jede Übung besteht aus wenigen Schlüsselposen.
 * Knie und Ellbogen berechnet eine einfache Zwei-Knochen-Kinematik, dadurch bleiben Gliedmaßen immer gleich lang.
 */
export type V = [number, number]
export interface Pose {
  hip: V; t: number // Rumpfneigung in Grad, positiv = nach vorn
  f: number[]; h: number[] // Knöchel absolut, Hände relativ zur Schulter: [nah x, nah y, fern x, fern y]
  fa: number[]; el?: number[]; kn?: number[]; ball?: V; hd: number
  ms: number; hold: number
}
type PropT =
  | { p: 'bar' | 'backbar' | 'frontbar' | 'hipbar' | 'db' | 'db1' | 'goblet' | 'kb' | 'hands' }
  | { p: 'cable'; a: V; one?: boolean } | { p: 'bench'; x: number; y: number; w: number; back?: number } | { p: 'box'; x: number; y: number; w: number }
  | { p: 'wall'; x: number } | { p: 'ball' } | { p: 'pole'; x: number; y: number } | { p: 'landmine'; a: V } | { p: 'pullbar'; y: number; front?: boolean } | { p: 'slider' } | { p: 'pad'; x: number; y: number }
  | { p: 'sled' } | { p: 'legpad' } | { p: 'mat' }
export interface Anim { front?: boolean; top?: boolean; kb?: number[]; eb?: number[]; keys: Pose[]; props: PropT[]; special?: 'fingers' | 'wrist' }
export interface Solved { hip: V; hips: V[]; sh: V; shs: V[]; head: V; knees: V[]; feet: V[]; toes: V[]; elbows: V[]; hands: V[]; ball?: V; t: number }

const L = { thigh: 30, shank: 30, torso: 36, upper: 19, fore: 19, foot: 11 }
const four = (a: number[], dx = -3): number[] => (a.length === 4 ? a : [a[0], a[1], a[0] + dx, a[1]])
interface O { fa?: number[] | number; el?: number[]; kn?: number[]; ball?: V; hd?: number; ms?: number; hold?: number }
const k = (hx: number, hy: number, t: number, f: number[], h: number[], o: O = {}): Pose => ({
  hip: [hx, hy], t, f: four(f), h: four(h, 0), fa: Array.isArray(o.fa) ? o.fa : [o.fa ?? 0, o.fa ?? 0], el: o.el && four(o.el, 0), kn: o.kn && four(o.kn), ball: o.ball, hd: o.hd ?? 0, ms: o.ms ?? 900, hold: o.hold ?? 250,
})
/** Knöchel bei angehobener Ferse, Zehen bleiben stehen */
const heel = (ankleX: number, r: number): number[] => { const tx = ankleX + 10.6, y = 3 + r; return [tx - Math.sqrt(Math.max(0, 121 - y * y)), 134 - r] }
const G = 134

export const ANIMS: Record<string, Anim> = {
  // Sprünge
  jump: { props: [], keys: [k(97, 75, 3, [97, G], [2, 36], { ms: 500 }), k(80, 104, 40, [97, G], [-24, 24], { ms: 550, hold: 60 }), k(100, 72, 3, heel(97, 6), [14, -33], { ms: 190, hold: 0, fa: 40 }), k(101, 55, 2, [100, 114], [13, -34], { ms: 220, hold: 120, fa: 55 }), k(86, 98, 32, [97, G], [22, 22], { ms: 260, hold: 900 })] },
  boxjump: { props: [{ p: 'box', x: 112, y: 108, w: 44 }], keys: [k(80, 75, 3, [80, G], [2, 36], { ms: 600 }), k(64, 104, 40, [80, G], [-24, 24], { ms: 500, hold: 60 }), k(96, 54, 12, [96, 104], [20, -28], { ms: 260, hold: 0, fa: 30, kn: [118, 78] }), k(110, 78, 34, [122, 104], [28, 10], { ms: 230, hold: 500 }), k(122, 45, 2, [122, 104], [2, 36], { ms: 500, hold: 500 })] },
  broadjump: { props: [], keys: [k(48, 75, 4, [48, G], [2, 36], { ms: 600 }), k(32, 104, 45, [48, G], [-26, 20], { ms: 500, hold: 60 }), k(88, 66, 28, [62, 116], [28, -20], { ms: 280, hold: 0, fa: 50 }), k(118, 78, 22, [136, 118], [32, 4], { ms: 230, hold: 0, fa: -10 }), k(130, 102, 38, [147, G], [26, 18], { ms: 200, hold: 1000 })] },
  latbound: { front: true, props: [], keys: [k(58, 88, -6, [58, G, 82, 116], [10, 22, 8, 24], { ms: 500, hold: 300 }), k(98, 68, 8, [116, 112, 74, 116], [22, 12, -18, 18], { ms: 330, hold: 0 }), k(142, 90, 6, [118, 116, 142, G], [-8, 24, -10, 22], { ms: 300, hold: 1000 })] },
  pogo: { props: [], keys: [k(99, 76, 1, [98, G], [-3, 37], { ms: 170, hold: 0 }), k(100, 64, 1, [100, 123], [4, 36], { ms: 190, hold: 40, fa: 45 })] },
  // Schnellkraft
  cablepress: { props: [{ p: 'cable', a: [18, 50] }], eb: [1, 1], keys: [k(92, 82, 4, [116, G, 70, 131], [2, 10, -1, 10], { fa: [0, 22], hold: 350 }), k(98, 83, 10, [116, G, 70, 131], [37, 3, 30, 6], { fa: [0, 24], ms: 380, hold: 450 })] },
  medrot: { front: true, props: [{ p: 'wall', x: 176 }, { p: 'ball' }], keys: [k(82, 84, -8, [98, G, 66, G], [-26, 24, -6, 30], { ball: [60, 78], hold: 300 }), k(94, 80, 8, [106, G, 72, G], [24, 14, 34, 16], { ball: [138, 58], ms: 260, hold: 0 }), k(95, 80, 8, [106, G, 72, G], [26, 12, 36, 14], { ball: [166, 56], ms: 160, hold: 60 }), k(88, 82, 0, [102, G, 68, G], [10, 26, 14, 28], { ball: [106, 74], ms: 420, hold: 100 })] },
  medchest: { props: [{ p: 'ball' }, { p: 'wall', x: 178 }], keys: [k(74, 92, 16, [84, G], [12, 10], { ball: [104, 70], hold: 250 }), k(86, 74, 8, heel(84, 3), [36, 0], { fa: 14, ball: [134, 38], ms: 240, hold: 0 }), k(86, 74, 6, [84, G], [34, 4], { ball: [168, 42], ms: 160, hold: 250 }), k(80, 82, 8, [84, G], [22, 8], { ball: [112, 60], ms: 500, hold: 100 })] },
  hangpull: { props: [{ p: 'bar' }], keys: [k(97, 75, 2, [97, G], [6, 36]), k(80, 86, 48, [97, G], [-2, 37], { hold: 80 }), k(101, 70, -4, heel(97, 6), [11, 8], { fa: 38, ms: 300, hold: 200, el: [-4, -10] })] },
  dbsnatch: { props: [{ p: 'db1' }], keys: [k(76, 104, 48, [92, G], [-2, 37, 10, 30]), k(95, 72, 0, heel(92, 5), [10, 4, -8, 34], { fa: 34, ms: 330, hold: 0, el: [0, -14, -8, 17] }), k(92, 80, 4, [92, G], [2, -37, -8, 34], { ms: 240, hold: 700 })] },
  swing: { props: [{ p: 'kb' }], keys: [k(76, 88, 62, [94, G], [-24, 26], { ms: 520, hold: 0 }), k(96, 75, -3, [94, G], [36, 6], { ms: 460, hold: 120 })] },
  // Kniebeugen
  squat: { props: [], keys: [k(97, 75, 3, [97, G], [30, 16]), k(78, 110, 36, [97, G], [36, 2], { ms: 1300, hold: 300 })] },
  backsquat: { props: [{ p: 'backbar' }], keys: [k(97, 75, 5, [97, G], [3, 3], { el: [-12, 15] }), k(78, 110, 38, [97, G], [3, 3], { el: [-16, 12], ms: 1500, hold: 200 })] },
  frontsquat: { props: [{ p: 'frontbar' }], keys: [k(98, 75, 1, [97, G], [6, 0], { el: [18, 6] }), k(80, 110, 20, [97, G], [6, 0], { el: [18, 5], ms: 1500, hold: 200 })] },
  goblet: { props: [{ p: 'goblet' }], keys: [k(97, 75, 3, [97, G], [12, 10]), k(80, 111, 24, [97, G], [12, 10], { ms: 1500, hold: 300 })] },
  boxsquat: { props: [{ p: 'bench', x: 44, y: 112, w: 40 }, { p: 'backbar' }], keys: [k(97, 75, 5, [100, G], [3, 3], { el: [-12, 15] }), k(74, 104, 34, [100, G], [3, 3], { el: [-16, 12], ms: 1500, hold: 400 })] },
  legpress: { props: [{ p: 'bench', x: 40, y: 122, w: 52, back: -50 }, { p: 'sled' }], keys: [k(80, 114, -48, [128, 74], [18, 30], { fa: -50 }), k(80, 114, -48, [104, 86], [18, 30], { fa: -50, ms: 1300, hold: 200 })] },
  // Hüfte
  deadlift: { props: [{ p: 'bar' }], keys: [k(74, 101, 56, [94, G], [-2, 37], { hold: 350 }), k(95, 75, 0, [94, G], [6, 36], { ms: 1100, hold: 400 })] },
  rdl: { props: [{ p: 'bar' }], keys: [k(97, 75, 0, [97, G], [6, 36]), k(76, 79, 68, [97, G], [0, 37], { ms: 1500, hold: 200 })] },
  dbrdl: { props: [{ p: 'db' }], keys: [k(97, 75, 0, [97, G], [5, 36]), k(76, 79, 68, [97, G], [0, 37], { ms: 1500, hold: 200 })] },
  hipthrust: { props: [{ p: 'bench', x: 34, y: 108, w: 34 }, { p: 'hipbar' }], keys: [k(88, 126, -62, [126, G], [26, 24]), k(92, 100, -92, [126, G], [36, 4], { ms: 900, hold: 700 })] },
  bridge: { props: [{ p: 'mat' }], keys: [k(88, 131, -88, [122, G, 112, 96], [33, 2], { fa: [0, -60], el: [17, 3] }), k(92, 112, -118, [122, G, 118, 76], [33, 4], { el: [17, 5], fa: [0, -60], ms: 800, hold: 700 })] },
  // Einbeinig
  bulgarian: { props: [{ p: 'bench', x: 26, y: 110, w: 40 }, { p: 'db' }], keys: [k(92, 80, 6, [106, G, 58, 106], [2, 37], { fa: [0, 150] }), k(84, 106, 18, [106, G, 58, 106], [1, 37], { fa: [0, 150], ms: 1300, hold: 200 })] },
  lunge: { props: [{ p: 'db' }], keys: [k(106, 75, 1, [106, G, 104, G], [2, 37]), k(90, 104, 8, [112, G, 60, 130], [2, 37], { fa: [0, 55], ms: 1000, hold: 300 })] },
  latlunge: { front: true, props: [{ p: 'goblet' }], keys: [k(84, 75, 0, [92, G, 76, G], [-9, 12, 9, 12]), k(116, 102, 6, [136, G, 66, G], [-9, 12, 9, 12], { ms: 1100, hold: 250 })] },
  stepup: { props: [{ p: 'bench', x: 100, y: 108, w: 50 }, { p: 'db' }], keys: [k(88, 78, 14, [112, 104, 82, G], [1, 37]), k(114, 46, 2, [114, 104, 110, 104], [2, 37], { ms: 1100, hold: 350 }), k(92, 80, 18, [112, 104, 82, G], [0, 37], { ms: 1100, hold: 100 })] },
  legcurl: { props: [{ p: 'bench', x: 52, y: 108, w: 88 }, { p: 'legpad' }], keys: [k(92, 102, 90, [34, 100], [14, 12], { fa: 90 }), k(92, 102, 90, [66, 76], [14, 12], { fa: -20, ms: 1000, hold: 300 })], kb: [1, 1] },
  nordic: { props: [{ p: 'pad', x: 46, y: 126 }], kb: [1, 1], keys: [k(82, 104, 0, [52, 132], [16, 14], { fa: 90, kn: [82, 134] }), k(108, 119, 60, [52, 132], [22, 18], { fa: 90, kn: [82, 134], ms: 2200, hold: 100 }), k(82, 104, 0, [52, 132], [16, 14], { fa: 90, kn: [82, 134], ms: 700, hold: 100 })] },
  slidercurl: { props: [{ p: 'mat' }, { p: 'slider' }], keys: [k(86, 114, -116, [112, 133], [32, 5], { fa: -20, el: [17, 4] }), k(84, 118, -110, [142, 133], [33, 5], { fa: -40, el: [17, 4], ms: 1700, hold: 200 })] },
  // Wade
  calf: { props: [{ p: 'wall', x: 142 }], keys: [k(100, 75, 2, [98, G], [36, 6]), k(103, 65, 2, heel(98, 9), [33, 14], { fa: 66, ms: 1200, hold: 900 })] },
  calf1: { props: [{ p: 'wall', x: 142 }, { p: 'db1' }], keys: [k(100, 75, 2, [98, G, 82, 118], [2, 37, 36, 6], { fa: [0, 60] }), k(103, 65, 2, [...heel(98, 9), 84, 109], [2, 37, 33, 14], { fa: [66, 60], ms: 1300, hold: 700 })] },
  soleus: { props: [{ p: 'bench', x: 44, y: 110, w: 46 }, { p: 'db1' }], keys: [k(78, 103, 4, [106, G], [28, 26], {}), k(78, 103, 4, heel(106, 8), [29, 20], { fa: 60, ms: 1200, hold: 700 })] },
  // Drücken
  bench: { props: [{ p: 'bench', x: 52, y: 112, w: 66 }, { p: 'pole', x: 50, y: 62 }, { p: 'bar' }], keys: [k(106, 106, -90, [132, G], [2, -37]), k(106, 106, -90, [132, G], [8, -10], { ms: 1400, hold: 200, el: [16, 6] })] },
  dbbench: { props: [{ p: 'bench', x: 52, y: 112, w: 66 }, { p: 'db' }], keys: [k(106, 106, -90, [132, G], [2, -37]), k(106, 106, -90, [132, G], [10, -10], { ms: 1400, hold: 200, el: [17, 8] })] },
  incline: { props: [{ p: 'bench', x: 82, y: 114, w: 34, back: -52 }, { p: 'db' }], keys: [k(100, 108, -48, [128, G], [8, -36]), k(100, 108, -48, [128, G], [14, -6], { ms: 1400, hold: 200, el: [8, 16] })] },
  pushup: { props: [], keys: [k(94, 104, 72, [40, 130], [3, 36], { fa: 70 }), k(99, 119, 84, [40, 131], [4, 12], { fa: 70, ms: 1100, hold: 200, el: [-14, -4] })] },
  landmine: { props: [{ p: 'landmine', a: [178, 136] }], keys: [k(86, 82, 6, [106, G, 66, 131], [12, 12, -4, 34], { fa: [0, 22] }), k(90, 82, 12, [106, G, 66, 131], [26, -24, -6, 34], { fa: [0, 22], ms: 700, hold: 400 })] },
  dbohp: { props: [{ p: 'db1' }], keys: [k(92, 104, 0, [118, G, 62, 131], [6, 2, 0, 36], { fa: [0, 60], kn: [120, 104, 90, 134], el: [2, 19, -8, 17] }), k(92, 104, 0, [118, G, 62, 131], [2, -37, 0, 36], { fa: [0, 60], kn: [120, 104, 90, 134], ms: 1100, hold: 400 })] },
  ohp: { props: [{ p: 'bar' }], keys: [k(98, 75, -2, [97, G], [9, -1], { el: [6, 17] }), k(98, 75, 0, [97, G], [2, -36], { ms: 1100, hold: 400 })] },
  // Ziehen
  cablerow: { props: [{ p: 'bench', x: 44, y: 118, w: 44 }, { p: 'cable', a: [186, 84] }], keys: [k(70, 112, 8, [122, 112], [37, 6], { fa: -70 }), k(70, 112, -4, [122, 112], [10, 24], { fa: -70, ms: 900, hold: 400, el: [-12, 15] })] },
  dbrow: { props: [{ p: 'bench', x: 96, y: 108, w: 62 }, { p: 'db1' }], keys: [k(84, 86, 74, [70, G, 100, 103], [0, 37, 8, 24], { fa: [0, 150], kn: [82, 108, 104, 104] }), k(84, 86, 74, [70, G, 100, 103], [-14, 14, 8, 24], { fa: [0, 150], kn: [82, 108, 104, 104], ms: 900, hold: 350, el: [-18, -4, 14, 12] })] },
  chestrow: { props: [{ p: 'bench', x: 88, y: 126, w: 30, back: 48 }, { p: 'db' }], keys: [k(82, 104, 48, [50, 130], [0, 37], { fa: 60 }), k(82, 104, 48, [50, 130], [-8, 14], { fa: 60, ms: 900, hold: 400, el: [-17, 0] })] },
  bbrow: { props: [{ p: 'bar' }], keys: [k(78, 84, 62, [96, G], [0, 37]), k(78, 84, 62, [96, G], [-8, 16], { ms: 800, hold: 350, el: [-18, 0] })] },
  rower: { props: [{ p: 'cable', a: [180, 98] }, { p: 'slider' }], keys: [k(94, 114, 22, [136, 118], [36, 10], { fa: -40, ms: 1200, hold: 80 }), k(76, 114, -14, [136, 118], [14, 22], { fa: -40, ms: 750, hold: 150, el: [-12, 15] })] },
  latpull: { props: [{ p: 'bench', x: 78, y: 114, w: 40 }, { p: 'cable', a: [104, -8] }], keys: [k(94, 107, -4, [122, G], [8, -36]), k(94, 107, -12, [122, G], [12, 0], { ms: 900, hold: 400, el: [2, 19] })] },
  pullup: { front: true, props: [{ p: 'pullbar', y: 2, front: true }], keys: [k(100, 76, 0, [104, 135, 96, 135], [10, -36, -10, -36]), k(100, 48, 0, [104, 107, 96, 107], [10, -8, -10, -8], { ms: 1100, hold: 300, el: [15, 10, -15, 10] })] },
  cablelat: { props: [{ p: 'cable', a: [142, -8], one: true }], keys: [k(82, 104, 6, [108, G, 52, 131], [24, -28, 4, 34], { fa: [0, 60], kn: [110, 104, 80, 134] }), k(82, 104, 0, [108, G, 52, 131], [9, 14, 4, 34], { fa: [0, 60], kn: [110, 104, 80, 134], ms: 900, hold: 400, el: [-10, 16, -8, 17] })] },
  pronepull: { top: true, front: true, props: [], keys: [k(100, 77, 0, [106, 137, 94, 137], [8, -36, -8, -36]), k(100, 77, 0, [106, 137, 94, 137], [12, -6, -12, -6], { ms: 1000, hold: 500, el: [16, 11, -16, 11] })] },
  // Schulter
  er: { front: true, props: [{ p: 'cable', a: [30, 60], one: true }], keys: [k(110, 75, 0, [120, G, 100, G], [-14, 18, -4, 36], { el: [2, 19, -5, 18] }), k(110, 75, 0, [120, G, 100, G], [20, 18, -4, 36], { el: [2, 19, -5, 18], ms: 1200, hold: 400 })] },
  facepull: { props: [{ p: 'cable', a: [184, 28] }], keys: [k(84, 77, -3, [98, G, 70, G], [37, -4]), k(84, 77, -5, [98, G, 70, G], [9, -14], { ms: 1000, hold: 500, el: [-10, -4] })] },
  sideer: { front: true, props: [{ p: 'mat' }, { p: 'db1' }], kb: [1, 1], keys: [k(104, 120, -90, [158, 128, 158, 132], [16, 9, -14, 4], { el: [18, -2, -10, 6] }), k(104, 120, -90, [158, 128, 158, 132], [16, -20, -14, 4], { el: [18, -2, -10, 6], ms: 1200, hold: 400 })] },
  ytw: { front: true, top: true, props: [], keys: [k(100, 77, 0, [106, 137, 94, 137], [18, -33, -18, -33], { hold: 600 }), k(100, 77, 0, [106, 137, 94, 137], [38, 0, -38, 0], { ms: 900, hold: 600 }), k(100, 77, 0, [106, 137, 94, 137], [17, -8, -17, -8], { ms: 900, hold: 600, el: [13, 13, -13, 13] })] },
  scapwall: { front: true, props: [], keys: [k(100, 75, 0, [109, G, 91, G], [18, -18, -18, -18], { el: [19, 1, -19, 1] }), k(100, 75, 0, [109, G, 91, G], [13, -35, -13, -35], { ms: 1300, hold: 400 })] },
  // Rumpf
  woodchop: { front: true, props: [{ p: 'cable', a: [22, -4], one: true }], keys: [k(102, 77, -4, [118, G, 86, G], [-34, -12, -18, -28]), k(108, 84, 10, [118, G, 88, G], [10, 34, 26, 26], { ms: 800, hold: 350 })] },
  lowhigh: { front: true, props: [{ p: 'cable', a: [22, 130], one: true }], keys: [k(98, 88, -12, [118, G, 86, G], [-28, 24, -8, 36]), k(106, 76, 5, [118, G, 86, G], [14, -34, 30, -22], { ms: 800, hold: 350 })] },
  pallof: { front: true, props: [{ p: 'cable', a: [22, 62], one: true }], keys: [k(108, 78, 0, [122, G, 94, G], [-9, 14, 9, 14]), k(108, 78, 0, [122, G, 94, G], [-9, 22, 9, 22], { ms: 1100, hold: 700, el: [6, 14, -6, 14] })] },
  deadbug: { props: [{ p: 'mat' }], keys: [k(104, 130, -90, [128, 101, 128, 101], [0, -37], { fa: -60, kn: [104, 100, 104, 100] }), k(104, 130, -90, [128, 101, 161, 124], [0, -37, -36, -8], { fa: [-60, -60], kn: [104, 100, 132, 126], ms: 1300, hold: 500 }), k(104, 130, -90, [128, 101, 128, 101], [0, -37], { fa: -60, kn: [104, 100, 104, 100], ms: 1100, hold: 100 })] },
  sideplank: { front: true, props: [{ p: 'mat' }], kb: [1, 1], keys: [k(108, 124, -78, [162, 129, 162, 131], [24, -18, -15, 7], { el: [10, -16, 2, 7] }), k(108, 108, -84, [170, 127, 166, 133], [2, -37, -16, 25], { el: [1, -19, 2, 25], ms: 800, hold: 1400 })] },
  plank: { props: [], keys: [k(96, 114, 84, [38, 130], [18, 24], { fa: 70, el: [2, 24], hold: 1000 }), k(95, 112, 83, [38, 130], [18, 25], { fa: 70, el: [2, 25], ms: 1400, hold: 800 })] },
  copenhagen: { front: true, props: [{ p: 'bench', x: 132, y: 104, w: 44 }], kb: [1, 1], keys: [k(100, 120, -74, [152, 100, 146, 130], [24, -14, -15, 14], { el: [10, -15, 1, 14] }), k(98, 102, -88, [154, 100, 148, 116], [2, -37, -16, 29], { el: [1, -19, 0, 29], ms: 900, hold: 1300 })] },
  carry: { front: false, props: [{ p: 'db1' }], keys: [k(84, 75, 1, [98, G, 66, 130], [2, 37, 8, 34], { fa: [-8, 25], ms: 560, hold: 0 }), k(100, 73, 1, [98, G, 98, 118], [2, 37, 2, 35], { fa: [0, 30], ms: 420, hold: 0 }), k(116, 75, 1, [98, 130, 130, G], [2, 37, -6, 34], { fa: [25, -8], ms: 420, hold: 0 }), k(116, 75, 1, [98, 130, 130, G], [2, 37, -6, 34], { fa: [25, -8], ms: 10, hold: 200 })] },
  // Hand
  wristiso: { special: 'wrist', props: [], keys: [k(0, 0, 0, [0, 0], [0, 0], { hold: 900 }), k(1, 0, 0, [0, 0], [0, 0], { hold: 900 })] },
  fingers: { special: 'fingers', props: [], keys: [k(0, 0, 0, [0, 0], [0, 0], { hold: 300 }), k(1, 0, 0, [0, 0], [0, 0], { ms: 700, hold: 500 })] },
  // Balance
  sls: { props: [{ p: 'ball' }], keys: [k(98, 76, 2, [98, G, 82, 108], [30, 18], { fa: [0, 60], ball: [134, 56] }), k(98, 76, -1, [98, G, 82, 108], [14, -30, 18, -28], { fa: [0, 60], ball: [114, 4], ms: 900, hold: 100 }), k(98, 76, 3, [98, G, 82, 108], [30, 18], { fa: [0, 60], ball: [134, 56], ms: 900, hold: 100 })] },
  slsreach: { props: [], keys: [k(98, 76, 1, [98, G, 90, 112], [2, 36], { fa: [0, 60] }), k(84, 92, 62, [98, G, 34, 100], [22, 30], { fa: [0, 100], ms: 1400, hold: 500 })] },
  softland: { props: [], keys: [k(101, 66, 0, heel(97, 8), [10, -35], { fa: 58, hold: 500 }), k(85, 100, 32, [97, G], [18, 28], { ms: 330, hold: 1100 })] },
  // Beweglichkeit
  anklemob: { props: [{ p: 'wall', x: 146 }], keys: [k(84, 104, 6, [116, G, 58, 131], [36, 4], { fa: [0, 60], kn: [113, 104, 82, 134] }), k(94, 105, 6, [116, G, 58, 131], [34, 8], { fa: [0, 60], kn: [124, 105, 85, 134], ms: 1000, hold: 400 })] },
  wgs: { props: [], keys: [k(86, 106, 58, [120, G, 34, 129], [3, 37, 12, 36], { fa: [0, 60] }), k(86, 106, 54, [120, G, 34, 129], [-3, -36, 12, 34], { fa: [0, 60], ms: 1100, hold: 700 })] },
  tspine: { top: true, front: true, props: [], kb: [1, 1], keys: [k(110, 88, -90, [132, 112, 130, 116], [2, 37, 2, 37], { kn: [120, 116, 118, 120] }), k(110, 88, -90, [132, 112, 130, 116], [-6, -36, 2, 37], { kn: [120, 116, 118, 120], ms: 1500, hold: 700, hd: -10 })] },
  hipflexor: { props: [{ p: 'mat' }], keys: [k(88, 104, 0, [116, G, 58, 131], [8, 32], { fa: [0, 60], kn: [116, 104, 86, 134] }), k(97, 105, -5, [116, G, 58, 131], [8, 32], { fa: [0, 60], kn: [121, 105, 86, 134], ms: 1600, hold: 1200 })] },
  catcow: { props: [{ p: 'mat' }], keys: [k(78, 104, 82, [50, 133], [2, 34], { fa: 80, kn: [80, 134], hd: -30 }), k(76, 102, 96, [50, 133], [0, 31], { fa: 80, kn: [80, 134], hd: 40, ms: 1500, hold: 500 })] },
  hip9090: { front: true, props: [{ p: 'mat' }], keys: [k(100, 124, 0, [138, 132, 62, 132], [16, 30, -16, 30], { kn: [128, 106, 72, 106] }), k(100, 124, 0, [142, 133, 78, 133], [16, 30, -16, 30], { kn: [130, 130, 98, 114], ms: 1100, hold: 300 }), k(100, 124, 0, [138, 132, 62, 132], [16, 30, -16, 30], { kn: [128, 106, 72, 106], ms: 900, hold: 50 }), k(100, 124, 0, [122, 133, 58, 133], [16, 30, -16, 30], { kn: [102, 114, 70, 130], ms: 1100, hold: 300 })] },
  legswing: { props: [{ p: 'wall', x: 150 }], keys: [k(98, 75, 4, [68, 120, 98, G], [36, 6, 36, 6], { fa: [50, 0], ms: 650, hold: 0 }), k(98, 75, -4, [134, 116, 98, G], [37, 2, 37, 2], { fa: [-30, 0], ms: 650, hold: 0 })] },
}

const only = (a: string, ...p: PropT['p'][]): Anim => ({ ...ANIMS[a], props: ANIMS[a].props.filter(q => p.includes(q.p)) })
// Varianten ohne Geräte
ANIMS.lungebw = only('lunge')
ANIMS.bulgarianbw = only('bulgarian', 'bench')
ANIMS.calf1bw = only('calf1', 'wall')
ANIMS.packrow = { ...ANIMS.dbrow, props: [ANIMS.dbrow.props[0], { p: 'kb' }] }
ANIMS.slthrust = { props: [{ p: 'bench', x: 34, y: 108, w: 34 }], keys: [k(88, 126, -62, [126, G, 122, 98], [-14, 10], { fa: [0, -60] }), k(92, 100, -92, [126, G, 134, 62], [-10, 12], { fa: [0, -60], ms: 900, hold: 700 })] }
ANIMS.feetpushup = { props: [{ p: 'box', x: 22, y: 110, w: 30 }], keys: [k(94, 102, 82, [36, 104], [4, 37], { fa: 70 }), k(97, 113, 94, [36, 104], [2, 19], { fa: 70, ms: 1100, hold: 200, el: [-14, 1] })] }
ANIMS.pike = { props: [], keys: [k(84, 76, 130, [62, 130], [8, 34], { fa: 50 }), k(88, 80, 138, [62, 130], [7, 26], { fa: 50, ms: 1200, hold: 200 })] }
ANIMS.chairsquat = { props: [{ p: 'bench', x: 40, y: 112, w: 40 }], keys: [k(97, 75, 3, [97, G, 122, 126], [30, 14], { fa: [0, -30] }), k(73, 104, 36, [97, G, 131, 112], [36, 2], { fa: [0, -30], ms: 1500, hold: 300 })] }

function ik(a: V, b: V, l1: number, l2: number, sign: number): { j: V; e: V } {
  let dx = b[0] - a[0], dy = b[1] - a[1]
  let d = Math.hypot(dx, dy) || 0.001
  const max = l1 + l2 - 0.05
  let e = b
  if (d > max) { e = [a[0] + (dx / d) * max, a[1] + (dy / d) * max]; dx = e[0] - a[0]; dy = e[1] - a[1]; d = max }
  const m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m))
  const ux = dx / d, uy = dy / d
  return { j: [a[0] + ux * m + sign * uy * h, a[1] + uy * m - sign * ux * h], e }
}
const rad = Math.PI / 180
export function solve(an: Anim, p: Pose): Solved {
  const s = Math.sin(p.t * rad), c = Math.cos(p.t * rad)
  const sh: V = [p.hip[0] + L.torso * s, p.hip[1] - L.torso * c]
  const side = an.front
  const w = side ? 11 : 0, hw = side ? 6 : 0
  const px: V = [c, s] // rechtwinklig zum Rumpf
  const shs: V[] = [[sh[0] + px[0] * w, sh[1] + px[1] * w], [sh[0] - px[0] * w, sh[1] - px[1] * w]]
  const hips: V[] = [[p.hip[0] + px[0] * hw, p.hip[1] + px[1] * hw], [p.hip[0] - px[0] * hw, p.hip[1] - px[1] * hw]]
  const ht = (p.t + p.hd) * rad
  const head: V = [sh[0] + 13.5 * Math.sin(ht), sh[1] - 13.5 * Math.cos(ht)]
  const kb = an.kb ?? (side ? [1, -1] : [1, 1]), eb = an.eb ?? (side ? [1, -1] : [-1, -1])
  const knees: V[] = [], feet: V[] = [], toes: V[] = [], elbows: V[] = [], hands: V[] = []
  for (const i of [0, 1]) {
    const target: V = [p.f[i * 2], p.f[i * 2 + 1]]
    if (p.kn) { knees.push([p.kn[i * 2], p.kn[i * 2 + 1]]); feet.push(target) }
    else { const r = ik(hips[i], target, L.thigh, L.shank, kb[i]); knees.push(r.j); feet.push(r.e) }
    const f = feet[i], a = p.fa[i] * rad
    toes.push(side ? [f[0] + (an.top ? (i ? -2 : 2) : i ? -6 : 6), f[1] + (an.top ? 6 : 3)] : [f[0] + 10.6 * Math.cos(a) - 3 * Math.sin(a), f[1] + 10.6 * Math.sin(a) + 3 * Math.cos(a)])
    const hand: V = [shs[i][0] + p.h[i * 2], shs[i][1] + p.h[i * 2 + 1]]
    if (p.el) { elbows.push([shs[i][0] + p.el[i * 2], shs[i][1] + p.el[i * 2 + 1]]); hands.push(hand) }
    else { const r = ik(shs[i], hand, L.upper, L.fore, eb[i]); elbows.push(r.j); hands.push(r.e) }
  }
  return { hip: p.hip, hips, sh, shs, head, knees, feet, toes, elbows, hands, ball: p.ball, t: p.t }
}

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2)
const mix = (a: number, b: number, x: number) => a + (b - a) * x
const mixV = (a: V, b: V, x: number): V => [mix(a[0], b[0], x), mix(a[1], b[1], x)]
/** Zwischenposen werden an den Gelenken gemischt; dadurch springen vorgegebene Knie und Ellbogen nicht. */
export function mixSolved(a: Solved, b: Solved, x: number): Solved {
  const m = (p: V[], q: V[]) => p.map((v, i) => mixV(v, q[i], x))
  return { hip: mixV(a.hip, b.hip, x), hips: m(a.hips, b.hips), sh: mixV(a.sh, b.sh, x), shs: m(a.shs, b.shs), head: mixV(a.head, b.head, x), knees: m(a.knees, b.knees), feet: m(a.feet, b.feet), toes: m(a.toes, b.toes), elbows: m(a.elbows, b.elbows), hands: m(a.hands, b.hands), ball: a.ball && b.ball ? mixV(a.ball, b.ball, x) : a.ball ?? b.ball, t: mix(a.t, b.t, x) }
}
export const cycleMs = (an: Anim) => an.keys.reduce((s, p) => s + p.ms + p.hold, 0)
export function frameAt(an: Anim, time: number): Solved {
  let t = time % cycleMs(an)
  const n = an.keys.length
  // Reihenfolge: Halten der Pose i, dann Bewegung zu Pose i+1
  for (let i = 0; i < n; i++) {
    const a = an.keys[i], b = an.keys[(i + 1) % n]
    if (t < a.hold) return solve(an, a)
    t -= a.hold
    if (t < b.ms) {
      const x = ease(t / b.ms)
      if (a.kn || b.kn || a.el || b.el) return mixSolved(solve(an, a), solve(an, b), x)
      const g = (u: number[], v: number[]) => u.map((q, j) => mix(q, v[j], x))
      return solve(an, { ...a, hip: mixV(a.hip, b.hip, x), t: mix(a.t, b.t, x), f: g(a.f, b.f), h: g(a.h, b.h), fa: g(a.fa, b.fa), hd: mix(a.hd, b.hd, x), ball: a.ball && b.ball ? mixV(a.ball, b.ball, x) : undefined })
    }
    t -= b.ms
  }
  return solve(an, an.keys[0])
}
/** Pose mit der größten Bewegung, für Standbilder */
export const keyPose = (an: Anim): number => (an.keys.length === 2 ? 1 : Math.max(1, an.keys.reduce((b, p, i) => (p.hold > an.keys[b].hold && i > 0 ? i : b), 1)))
