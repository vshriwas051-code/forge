import type { Arm, Leg, Pose, V } from './pose'

/** Things that can stand in the scene around the figure. */
export type Prop =
  | { k: 'bench'; y: number; z: number; len: number; tilt: number; seat?: [number, number, number] }
  | { k: 'seat'; y: number; z: number; back?: number }
  | { k: 'highbar'; y: number; z: number; low?: boolean }
  | { k: 'dipbars'; y: number }
  | { k: 'cable'; from: V; wide?: number; split?: boolean }
  | { k: 'box'; h: number; z: number; d: number; w?: number }
  | { k: 'pad'; at: 'ankles' | 'thighs' | 'back' | 'feet' }
  | { k: 'onback' | 'onhips' | 'mat' | 'bike' | 'treadmill' | 'rower' | 'stairs' | 'sled' | 'roller' | 'wheel' | 'rope' | 'wall' | 'ball' }

export interface Move {
  /** rep: 0→1→0, cycle: 0→1 looping, hold: gentle breathing */
  mode: 'rep' | 'cycle' | 'hold'
  sec: number
  /** eq is what is being lifted: a dumbbell can turn in the hand, a bar cannot */
  pose: (t: number, eq?: string) => Pose
  /** with a barbell, it rests across the shoulders */
  back?: true
  /** where the far end of a long bar is planted on the floor */
  pivot?: V
  /** cables and bands are strapped to the ankle, not held */
  strap?: true
  /** snap: explosive, no pause at the top */
  feel?: 'snap'
  props?: Prop[]
  /** what the hands hold when the equipment allows it */
  hold?: 'two' | 'one' | 'none'
  cam?: { yaw?: number; y?: number; h?: number }
}

const R = Math.PI / 180
const { sin, cos, asin, sqrt, PI } = Math
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mv = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const IN: V = [-1, 0, 0], OUT: V = [1, 0, 0], FWD: V = [0, 0, 1], UP: V = [0, 1, 0]
const FORE = 0.236, ARM = 0.468, LEG = 0.845, TORSO = 0.46

/** Blends two poses field by field; both must use the same frames. */
export function blend<T>(a: T, b: T, t: number): T {
  if (typeof a === 'number') return mix(a, (b as number) ?? a, t) as T
  if (Array.isArray(a)) return a.map((x, i) => blend(x, (b as unknown[])[i], t)) as T
  if (a && typeof a === 'object') {
    const o: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(a), ...Object.keys((b as object) ?? {})])) {
      const x = (a as Record<string, unknown>)[k], y = (b as Record<string, unknown>)?.[k]
      o[k] = x === undefined ? (typeof y === 'number' ? mix(0, y, t) : y) : y === undefined ? (typeof x === 'number' ? mix(x, 0, t) : x) : blend(x, y, t)
    }
    return o as T
  }
  return a
}
const keys = (ps: Pose[], t: number) => { const s = t * (ps.length - 1), i = Math.min(ps.length - 2, Math.floor(s)); const u = s - i; return blend(ps[i], ps[i + 1], u * u * (3 - 2 * u)) }

const FEET: Leg = { p: [0.13, 0.085, 0], yaw: 9 }
const HANG: Arm = { p: [0.27, -0.46, 0.03], thumb: [-0.25, 0, 1], pole: [0.2, 0, -1] }
const stand = (o: Partial<Pose> = {}): Pose => ({ hip: [0, 0.925, 0], arm: HANG, leg: FEET, ...o })
const seated = (o: Partial<Pose> = {}): Pose => ({ hip: [0, 0.55, 0], arm: HANG, leg: { p: [0.17, 0.085, 0.44], yaw: 12, pole: [0.25, 0.6, 1] }, ...o })
const lying = (o: Partial<Pose> = {}, tilt = 90, y = 0.56): Pose => ({ hip: [0, y, 0], pitch: -tilt, neck: tilt > 70 ? 6 : 12, arm: HANG, leg: { p: [0.23, 0.085, 0.42], yaw: 16, pole: [0.3, 1, 0.6] }, ...o })
const floorBack = (o: Partial<Pose> = {}): Pose => ({ hip: [0, 0.115, 0], pitch: -90, neck: 4, arm: { p: [0.3, -0.42, -0.02], pole: [1, 0, -0.4], thumb: IN, hand: [0.1, -1, 0] }, grip: 0.1, leg: { p: [0.15, 0.085, 0.42], yaw: 6, pole: [0.1, 1, 0.3] }, ...o })
/** Shoulder position for a hip point and torso pitch. */
const sh = (y: number, z: number, pitch: number) => [y + TORSO * cos(pitch * R), z + TORSO * sin(pitch * R)] as const
const hangFrom = (y: number, z: number, pitch: number, x = 0.2, r = ARM): V => { const [a, b] = sh(y, z, pitch); return [x, a - r, b + 0.01] }
const FLATB: Prop = { k: 'bench', y: 0.45, z: -0.26, len: 1.15, tilt: 0 }
const incline = (tilt: number): Prop => ({ k: 'bench', y: 0.44, z: 0.02, len: 0.8, tilt: 90 - tilt, seat: [0.42, 0.06, 0.34] })
const MAT: Prop = { k: 'mat' }

const arc = (a: V, b: V, c: V, t: number): V => { const u = 1 - t; return [0, 1, 2].map((k) => u * u * a[k] + 2 * u * t * b[k] + t * t * c[k]) as V } // a → c, pulled towards b
const free = (eq?: string) => eq === 'dumbbell' || eq === 'kettlebells'
/** Down to the lower chest, up and slightly back over the shoulders. */
const pressArm = (t: number, wide = 0, eq?: string): Arm => ({ p: arc([(free(eq) ? 0.37 : 0.33) + wide, -0.13, 0.15], [0.34 + wide, -0.13, 0.34], [(free(eq) ? 0.2 : 0.27) + wide * 0.7, -0.02, ARM - 0.008], t), pole: [1, -0.85, -0.5], thumb: free(eq) ? [-1, 0.45 * (1 - t), 0] : IN })
const flyArm = (t: number, r = 0.44): Arm => { const a = mix(-4, 80, t) * R; return { p: [0.186 + r * cos(a), -0.05, r * sin(a) + 0.02], pole: [0.4, -0.6, -1], thumb: [0, 1, 0.15] } }
/** The bar travels around the face, then settles over the ears. */
const ohpArm = (t: number, z = 0.14, eq?: string): Arm => free(eq)
  ? { p: arc([0.33, 0.02, 0.05], [0.37, 0.3, 0.05], [0.2, ARM - 0.006, 0.0], t), pole: [0.9, -1, 0.05], thumb: [-1, 0, 0.35 * (1 - t)] }
  : { p: arc([0.27, -0.01, z], [0.28, 0.24, z + 0.10], [0.25, ARM - 0.008, -0.005], t), pole: [0.6, -1, 0.25], thumb: IN }
const ohpBody = (t: number): Partial<Pose> => ({ pitch: -3 + 5 * t, neck: -16 * sin(Math.min(1, t * 1.5) * PI) + 5 * t, shrug: 5 * t, bend: -3 })
const curlArm = (t: number, thumb: 'sup' | 'neutral' | 'pro' = 'sup', el: V = [0.21, -0.25, 0.02], a0 = 12, a1 = 138): Arm => {
  const a = mix(a0, a1, t) * R, z = el[2] + 0.035 * t * t // the elbow drifts forward a touch at the top
  return { p: [el[0] + 0.02 - 0.015 * t, el[1] - FORE * cos(a) + 0.012 * t, z + FORE * sin(a)], pole: [0.1, -0.35, -1], thumb: thumb === 'sup' ? OUT : thumb === 'pro' ? IN : [-0.1, sin(a), cos(a)] }
}
const pushLine = (sy: number, ay = 0.13, az = -1.27) => { // straight body between toes and shoulders
  const L = TORSO + LEG, z = az + sqrt(L * L - (sy - ay) ** 2), al = asin((sy - ay) / L)
  return { pitch: 90 - al / R, hip: [0, sy - TORSO * sin(al), z - TORSO * cos(al)] as V, z }
}
const TOES: Leg = { p: [0.1, 0.13, -1.27], pitch: 72, yaw: 0, pole: [0, -1, 0.2] }
const FLATHAND = { hand: [0.12, 0, 1] as V, thumb: [-1, 0, 0.1] as V }
const swing = (deg: number, side = 0.115): Leg => ({ f: 'hips', p: [side, -LEG * cos(deg * R), LEG * sin(deg * R)], pole: [0, 0.4, 1], yaw: 4 })

/** q = 1 at the bottom. Hips break first and sit back, then the knees travel out over the toes. */
const squat = (q: number, o: Partial<Pose> = {}, w = 0.17, depth = 0.43): Pose => {
  const lead = sin(Math.min(1, Math.max(0, q)) * PI * 0.5) ** 0.85
  return { hip: [0, mix(0.925, depth, q), mix(0.0, -0.225, lead)], pitch: mix(2, 37, lead) - 2 * q, bend: 2 * q, neck: mix(-2, -24, lead), arm: HANG, leg: { p: [w, 0.085, 0], yaw: 10 + w * 80, pole: [w * (1.7 + 1.3 * q), 0, 1] }, ...o }
}
const backBar: Arm = { p: [0.36, -0.028, -0.142], pole: [0.35, -1, -0.45], thumb: IN, hand: [0.05, 1, 0.12] }
const rack: Arm = { p: [0.24, -0.02, 0.15], pole: [0.25, -0.6, 1], thumb: IN, hand: [0.05, 0.75, -0.5] }
const goblet: Arm = { p: [0.07, -0.16, 0.19], pole: [0.55, -1, 0], thumb: [-0.05, 1, 0.12] }
const hinge = (t: number, o: Partial<Pose> = {}, deep = 74, soft = 0.86): Pose => {
  const y = mix(0.925, soft, t), z = mix(0, -0.2, t), p = mix(2, deep, t)
  return { hip: [0, y, z], pitch: p, neck: -p * 0.4, arm: { f: 'world', p: hangFrom(y, z, p, 0.23), thumb: IN, pole: [0.2, 0, -1] }, leg: { ...FEET, p: [0.12, 0.085, 0] }, ...o }
}
/** Floor to standing: the legs push first while the back angle stays, then the hips drive through. */
const pull = (t: number): Pose => {
  const k = Math.min(1, Math.max(0, t / 0.52)), h = Math.max(0, (t - 0.42) / 0.58), e = h * h * (3 - 2 * h), y = mix(mix(0.545, 0.735, k), 0.928, e), z = mix(mix(-0.275, -0.235, k), 0.02, e), p = mix(mix(62, 54, k), -3, e), g = hangFrom(y, z, p, 0.26)
  return { hip: [0, y, z], pitch: p, bend: 3 * (1 - e), neck: -p * 0.42, shrug: -3 + 4 * e, arm: { f: 'world', p: [g[0], Math.max(g[1], 0.29), Math.max(g[2], mix(0.085, 0.10, t))], thumb: IN, pole: [0.2, 0, -1] }, leg: { p: [0.14, 0.085, 0], yaw: 14, pole: [0.38, 0, 1] } }
}
const hangPose = (t: number, wide = 0.33, thumb: V = IN): Pose => {
  const y = mix(1.12, 1.475, t), p = mix(2, -17, t), lead = Math.min(1, t * 5)
  return { hip: [0, y, mix(0.015, -0.06, t)], pitch: p, bend: -6 * t, shrug: 9 * (1 - lead), neck: mix(-8, -18, t), arm: { f: 'world', p: [wide, 2.02, 0.03], pole: [0.8, -0.8, wide < 0.25 ? 0.9 : 0.1], thumb, hand: [0, 1, 0.05] }, leg: { f: 'hips', p: [0.06, -0.74, -0.24 + 0.05 * t], pole: [0, 0, 1], pitch: 40, yaw: 2 } }
}
const quad = (o: Partial<Pose> = {}): Pose => ({ hip: [0, 0.47, 0], pitch: 86, neck: -16, grip: -1, arm: { f: 'world', p: [0.19, 0.05, 0.46], pole: [0.3, 0, -1], ...FLATHAND }, leg: { p: [0.1, 0.07, -0.41], pole: [0, -1, 0.2], pitch: 88, yaw: 0 }, ...o })
const kneel = (o: Partial<Pose> = {}): Pose => ({ hip: [0, 0.48, 0], arm: HANG, leg: { p: [0.12, 0.07, -0.41], pole: [0, -0.4, 1], pitch: 88, yaw: 0 }, ...o })
const splitStance = (t: number, o: Partial<Pose> = {}): Pose => ({
  hip: [0, mix(0.87, 0.5, t), 0], pitch: 5, arm: HANG, leg: { p: [0.12, 0.085, 0.42], yaw: 3, pole: [0.1, 0, 1] },
  legR: { p: [-0.12, 0.17, -0.47], pitch: 46, yaw: -2, pole: [-0.05, -0.5, 1] }, ...o,
})
/** One leg over a stride. ph 0 = foot lands, then it rolls back under the body, pushes off, and swings through. */
const legAt = (ph: number, x: number, run: number): Leg => {
  const f = ph - Math.floor(ph), stance = mix(0.6, 0.38, run), front = mix(0.23, 0.26, run), rear = mix(-0.27, -0.42, run)
  if (f < stance) { const k = f / stance, roll = Math.max(0, (k - 0.55) / 0.45) ** 1.6; return { p: [x, 0.085 + roll * mix(0.075, 0.10, run), mix(front, rear, k)], pitch: mix(-14 * (1 - run * 0.5), 0, Math.min(1, k * 5)) + roll * mix(38, 52, run), yaw: 4 * Math.sign(x), pole: [0.05 * Math.sign(x), 0, 1] } }
  const k = (f - stance) / (1 - stance), e = k * k * (3 - 2 * k), lift = sin(Math.min(1, k * 1.15) * PI) ** 1.2 * mix(0.09, 0.40, run) * (1 - 0.45 * k)
  return { p: [x, 0.085 + mix(0.075, 0.10, run) * (1 - k) ** 2 + lift, mix(rear, front, e) - run * 0.10 * sin(k * PI)], pitch: mix(mix(40, 60, run), -14 * (1 - run * 0.5), e), yaw: 4 * Math.sign(x), pole: [0.05 * Math.sign(x), 0.15, 1] }
}
const gait = (t: number, run: number, o: Partial<Pose>, arms = true): Pose => {
  const w = t * 2 * PI, sw = cos(w), step = run ? 0.035 * cos(2 * w + 2.4) : 0.014 * cos(2 * w + PI)
  const a = (q: number, x: number): Arm => { // elbows stay near 90 degrees and drive back
    if (!run) return { p: [x * 0.255, -0.455 + 0.02 * Math.abs(q), 0.04 + 0.15 * q], pole: [x * 0.2, 0, -1], thumb: [x * -0.3, 0, 1] }
    const up = (q * 34 - 14) * R, lo = up + (92 + 12 * q) * R, e: V = [x * 0.225, -0.24 * cos(up), 0.24 * sin(up)]
    return { p: [e[0] - x * (0.05 + 0.05 * q), e[1] - FORE * cos(lo), e[2] + FORE * sin(lo)], pole: [x * 0.25, -0.35, -1], thumb: [x * -0.35, 0.9, 0.4] }
  }
  return { hip: [0.012 * sin(w) * (1 - run), mix(0.895, 0.885, run) + step, 0], pitch: mix(3, 9, run), yaw: 5 * sw, roll: 2.4 * sin(w + 0.6), twist: -mix(8, 13, run) * sw, neck: -mix(2, 6, run), leg: legAt(t, 0.085, run), legR: legAt(t + 0.5, -0.085, run), arm: arms ? a(-sw, 1) : HANG, armR: arms ? a(sw, -1) : undefined, grip: 0.7, ...o }
}

/** The pose at a moment, with the bar moved onto the back where the exercise asks for it. */
export const poseAt = (m: Move, t: number, eq: string): Pose => { const p = m.pose(t, eq); return m.back && eq === 'barbell' ? { ...p, arm: backBar, armR: undefined, shrug: 4, grip: 1 } : p }

export const MOVES: Record<string, Move> = {
  // ---- press ----
  benchpress: { mode: 'rep', sec: 3, pose: (t, eq) => lying({ bend: -9, arm: pressArm(t, 0, eq) }), props: [FLATB], cam: { yaw: 58, y: 0.62, h: 1.55 } },
  closepress: { mode: 'rep', sec: 3, pose: (t) => lying({ arm: { p: mv([0.21, -0.18, 0.16], [0.18, -0.03, ARM], t), pole: [0.35, -1, -0.5], thumb: IN } }), props: [FLATB], cam: { yaw: 58, y: 0.62, h: 1.55 } },
  inclinepress: { mode: 'rep', sec: 3, pose: (t, eq) => lying({ bend: -5, arm: pressArm(t, 0, eq) }, 48, 0.54), props: [incline(48)], cam: { yaw: 55, y: 0.75, h: 1.6 } },
  declinepress: { mode: 'rep', sec: 3, pose: (t) => lying({ arm: { ...pressArm(t), p: mv([0.33, -0.16, 0.14], [0.27, -0.12, 0.45], t) }, leg: { p: [0.14, 0.5, 0.62], pole: [0, 1, 0], pitch: -30 } }, 108, 0.66), props: [{ k: 'bench', y: 0.47, z: -0.24, len: 1.15, tilt: -17 }], cam: { yaw: 62, y: 0.62, h: 1.6 } },
  chestmachine: { mode: 'rep', sec: 3, pose: (t) => seated({ pitch: -10, bend: -4, arm: pressArm(t) }), props: [{ k: 'seat', y: 0.44, z: 0.04, back: -10 }], cam: { yaw: 45, y: 0.78, h: 1.6 } },
  fly: { mode: 'rep', sec: 3.4, pose: (t) => lying({ arm: flyArm(t) }), props: [FLATB], cam: { yaw: 40, y: 0.62, h: 1.6 } },
  inclinefly: { mode: 'rep', sec: 3.4, pose: (t) => lying({ arm: flyArm(t) }, 48, 0.54), props: [incline(48)], cam: { yaw: 38, y: 0.75, h: 1.65 } },
  crossover: { mode: 'rep', sec: 3.2, pose: (t) => { const a = mix(8, 84, t) * R, r = 0.43; return splitStance(0, { hip: [0, 0.86, 0], pitch: 16, arm: { p: [0.186 + r * cos(a) * 0.96, mix(-0.08, -0.22, t), r * sin(a)], pole: [0.5, 0.2, -1], thumb: [0, 1, 0.4] } }) }, props: [{ k: 'cable', from: [1.15, 1.95, -0.25], split: true }], cam: { yaw: 25, y: 0.98, h: 2.1 } },
  pecdeck: { mode: 'rep', sec: 3, pose: (t) => seated({ pitch: -6, arm: flyArm(t, 0.41) }), props: [{ k: 'seat', y: 0.44, z: 0.04, back: -6 }], cam: { yaw: 30, y: 0.8, h: 1.6 } },
  pushup: { mode: 'rep', sec: 2.6, pose: (t) => { const L = pushLine(mix(0.54, 0.24, 1 - t)); return { hip: L.hip, pitch: L.pitch, neck: -14, grip: -1, arm: { f: 'world', p: [0.27, 0.055, 0.0], pole: [0.75, 0.2, -1], ...FLATHAND }, leg: TOES } }, props: [MAT], hold: 'none', cam: { yaw: 68, y: 0.4, h: 1.5 } },
  pushup1: { mode: 'rep', sec: 2.6, pose: (t) => { const L = pushLine(mix(0.72, 0.5, 1 - t)); return { hip: L.hip, pitch: L.pitch, neck: -14, grip: -1, arm: { f: 'world', p: [0.27, 0.285, 0.0], pole: [0.75, 0.2, -1], ...FLATHAND }, leg: TOES } }, props: [MAT, { k: 'box', h: 0.23, z: 0.08, d: 0.34 }], hold: 'none', cam: { yaw: 68, y: 0.45, h: 1.55 } },
  dip: { mode: 'rep', sec: 2.8, pose: (t) => { const p = mix(32, 10, t), sy = mix(1.29, 1.57, t); return { hip: [0, sy - TORSO * cos(p * R), 0.02 - TORSO * sin(p * R)], pitch: p, neck: -p * 0.6, arm: { f: 'world', p: [0.27, 1.13, 0.0], pole: [0.35, 0.3, -1], thumb: FWD, hand: [0, -1, 0.15] }, leg: { f: 'hips', p: [0.09, -0.62, -0.34], pole: [0, 0, 1], pitch: 45, yaw: 0 } } }, props: [{ k: 'dipbars', y: 1.05 }], hold: 'none', cam: { yaw: 45, y: 0.95, h: 2.0 } },
  benchdip: { mode: 'rep', sec: 2.6, pose: (t) => { const y = mix(0.26, 0.5, t); return { hip: [0, y, 0.2], pitch: -4, neck: 0, grip: 0.2, arm: { f: 'world', p: [0.21, 0.51, -0.02], pole: [0.2, 0.3, -1], thumb: IN, hand: [0, -0.5, 0.9] }, leg: { p: [0.12, 0.09, 0.98], pole: [0, 1, 0.2], pitch: -35, yaw: 4 } } }, props: [{ k: 'box', h: 0.45, z: -0.2, d: 0.36, w: 0.9 }], hold: 'none', cam: { yaw: 62, y: 0.55, h: 1.5 } },

  // ---- shoulders ----
  ohp: { mode: 'rep', sec: 3, pose: (t, eq) => stand({ ...ohpBody(t), arm: ohpArm(t, 0.14, eq), leg: { p: [0.15, 0.085, 0], yaw: 12 } }), cam: { yaw: 28, y: 1.08, h: 2.35 } },
  seatedpress: { mode: 'rep', sec: 3, pose: (t, eq) => seated({ ...ohpBody(t), pitch: -7, arm: ohpArm(t, 0.12, eq) }), props: [{ k: 'seat', y: 0.44, z: 0.04, back: -6 }], cam: { yaw: 32, y: 0.85, h: 1.95 } },
  landmine: { mode: 'rep', sec: 2.8, hold: 'one', pivot: [0, 0.03, 1.75], pose: (t) => splitStance(0.12 * (1 - t), { pitch: 8 + 6 * t, twist: -10 + 16 * t, arm: { p: mv([0.21, -0.06, 0.13], [0.12, 0.25, 0.37], t), pole: [0.5, -1, 0], thumb: [-0.5, 0.6, -0.7] }, armR: { p: [-0.25, -0.38, 0.05], pole: [-1, 0, -0.5], thumb: FWD } }), cam: { yaw: 42, y: 1.0, h: 2.1 } },
  lateral: { mode: 'rep', sec: 3, pose: (t) => { const a = mix(9, 86, t) * R; return stand({ pitch: 5, bend: 3, neck: -7, shrug: -2 * t, arm: { p: [0.186 + 0.445 * sin(a), -0.445 * cos(a) + 0.01, 0.05 + 0.05 * t], pole: [0, 0.35 * t, -1], thumb: [0, -0.28 * t, 1] } }) }, cam: { yaw: 14, y: 0.95, h: 2.05 } },
  front: { mode: 'rep', sec: 3, pose: (t) => { const a = mix(10, 90, t) * R; return stand({ pitch: 2 - 5 * t, neck: 2 * t, arm: { p: [0.2, -0.46 * cos(a), 0.46 * sin(a)], pole: [0.4, -0.6, -0.8], thumb: IN } }) }, cam: { yaw: 50, y: 0.95, h: 2.05 } },
  reardelt: { mode: 'rep', sec: 3, pose: (t) => { const a = mix(4, 86, t) * R; return hinge(1, { arm: { p: [0.186 + 0.44 * sin(a), -0.03, 0.44 * cos(a)], pole: [0.2, -0.3, -1], thumb: [0, 1, 0] } }, 72) }, cam: { yaw: 35, y: 0.8, h: 1.8 } },
  facepull: { mode: 'rep', sec: 2.8, pose: (t) => stand({ pitch: -4, arm: { p: mv([0.09, 0.03, 0.47], [0.24, 0.11, 0.17], t), pole: [1, 0.15, -0.6], thumb: [0, 1, -0.2] } }), props: [{ k: 'cable', from: [0, 1.6, 1.4] }], cam: { yaw: 45, y: 0.98, h: 2.05 } },
  uprightrow: { mode: 'rep', sec: 2.8, pose: (t) => stand({ arm: { p: mv([0.13, -0.45, 0.12], [0.13, -0.09, 0.15], t), pole: [1, 0.8, 0.1], thumb: IN } }), cam: { yaw: 25, y: 0.95, h: 2.0 } },
  shrug: { mode: 'rep', sec: 2.2, pose: (t) => stand({ shrug: -2 + t * 19, neck: -t * 4, pitch: 3 - 2 * t, arm: { p: [0.27, -0.46 + t * 0.055, 0.06], thumb: IN, pole: [0.2, 0, -1] } }), cam: { yaw: 25, y: 0.95, h: 2.0 } },
  rotator: { mode: 'rep', sec: 2.6, hold: 'one', pose: (t) => { const a = mix(-35, 48, t) * R; return stand({ arm: { p: [0.2 + 0.235 * sin(a), -0.25, 0.02 + 0.235 * cos(a)], pole: [0.1, -1, -0.6], thumb: UP }, armR: { p: [-0.25, -0.36, 0.04], pole: [-1, 0, -0.5], thumb: FWD } }) }, props: [{ k: 'cable', from: [-1.2, 1.12, 0.25] }], cam: { yaw: 14, y: 0.95, h: 2.0 } },

  // ---- pull ----
  pullup: { mode: 'rep', sec: 3, pose: (t) => hangPose(t), props: [{ k: 'highbar', y: 2.1, z: 0.05 }], hold: 'none', cam: { yaw: 155, y: 1.2, h: 2.4 } },
  chinup: { mode: 'rep', sec: 3, pose: (t) => hangPose(t, 0.2, OUT), props: [{ k: 'highbar', y: 2.1, z: 0.05 }], hold: 'none', cam: { yaw: 32, y: 1.2, h: 2.4 } },
  pulldown: { mode: 'rep', sec: 3, pose: (t) => seated({ pitch: mix(-5, -14, t), neck: -6, arm: { p: mv([0.39, 0.4, 0.09], [0.34, 0.03, 0.16], t), pole: [0.7, -1, 0], thumb: IN } }), props: [{ k: 'seat', y: 0.44, z: 0 }, { k: 'cable', from: [0, 2.15, 0.2], wide: 0.5 }], cam: { yaw: 150, y: 1.05, h: 2.25 } },
  straightarm: { mode: 'rep', sec: 2.8, pose: (t) => { const a = mix(122, 18, t) * R; return stand({ hip: [0, 0.9, -0.06], pitch: 20, neck: -8, arm: { p: [0.2, -0.45 * cos(a), 0.45 * sin(a)], pole: [0.8, 0.2, -0.6], thumb: IN } }) }, props: [{ k: 'cable', from: [0, 2.05, 1.05], wide: 0.3 }], cam: { yaw: 62, y: 1.05, h: 2.2 } },
  row: { mode: 'rep', sec: 2.8, pose: (t) => { const y = 0.84, z = -0.18, p = 62, [a, b] = sh(y, z, p); return hinge(1, { hip: [0, y, z], pitch: p, arm: { f: 'world', p: mv([0.24, a - 0.46, b], [0.25, a - 0.2, b - 0.19], t), pole: [0.5, 1, -0.6], thumb: IN } }) }, cam: { yaw: 60, y: 0.8, h: 1.8 } },
  dbrow: { mode: 'rep', sec: 2.8, hold: 'one', pivot: [0.24, 0.03, -1.7], pose: (t) => { const y = 0.8, z = -0.16, p = 74, [a, b] = sh(y, z, p); return { hip: [0, y, z], pitch: p, neck: -26, arm: { f: 'world', p: mv([0.22, a - 0.46, b], [0.23, a - 0.17, b - 0.22], t), pole: [0.3, 1, -0.6], thumb: FWD }, armR: { f: 'world', p: [-0.2, 0.55, b + 0.06], pole: [-0.5, 0, -1], thumb: [1, 0, 0.2], hand: [0, -0.4, 0.9] }, leg: { p: [0.16, 0.085, -0.3], yaw: 8 }, legR: { p: [-0.13, 0.085, 0.12], yaw: -8 } } }, props: [{ k: 'box', h: 0.47, z: 0.38, d: 0.7, w: 0.32 }], cam: { yaw: 52, y: 0.75, h: 1.75 } },
  cablerow: { mode: 'rep', sec: 2.8, pose: (t) => ({ hip: [0, 0.42, 0], pitch: mix(10, -8, t), arm: { p: mv([0.1, -0.14, 0.44], [0.17, -0.27, 0.12], t), pole: [0.45, -0.5, -1], thumb: UP }, leg: { p: [0.14, 0.3, 0.76], pole: [0.1, 1, 0.2], pitch: -22, yaw: 4 } }), props: [{ k: 'box', h: 0.31, z: -0.02, d: 0.42, w: 0.36 }, { k: 'pad', at: 'feet' }, { k: 'cable', from: [0, 0.78, 1.45] }], cam: { yaw: 68, y: 0.7, h: 1.75 } },
  invertedrow: { mode: 'rep', sec: 2.6, pose: (t) => { const sy = mix(0.55, 0.87, t), L = TORSO + LEG, al = asin((sy - 0.13) / L); return { hip: [0, sy - TORSO * sin(al), TORSO * cos(al) - 0.02], pitch: -(90 - al / R), neck: 6, arm: { f: 'world', p: [0.29, 1.0, -0.02], pole: [0.8, -1, 0.2], thumb: IN, hand: [0, 1, 0] }, leg: { p: [0.1, 0.12, L * cos(al) - 0.02], pole: [0, 1, 0.1], pitch: -62, yaw: 4 } } }, props: [{ k: 'highbar', y: 1.08, z: 0, low: true }], hold: 'none', cam: { yaw: 62, y: 0.6, h: 1.7 } },
  pullover: { mode: 'rep', sec: 3.2, pose: (t) => { const a = mix(162, 88, t) * R; return lying({ arm: { p: [0.09, -0.45 * cos(a), 0.45 * sin(a)], pole: [1, 0.2, 0], thumb: [-0.3, 1, 0] } }) }, props: [FLATB], cam: { yaw: 66, y: 0.6, h: 1.6 } },

  // ---- hinge ----
  deadlift: { mode: 'rep', sec: 3.4, pose: (t) => pull(t), cam: { yaw: 48, y: 0.85, h: 1.95 } },
  rdl: { mode: 'rep', sec: 3.4, pose: (t) => hinge(1 - t), cam: { yaw: 62, y: 0.88, h: 1.95 } },
  goodmorning: { mode: 'rep', sec: 3.4, pose: (t) => hinge(1 - t, { arm: backBar }, 68), props: [{ k: 'onback' }], hold: 'none', cam: { yaw: 58, y: 0.9, h: 2.0 } },
  swing: { mode: 'rep', feel: 'snap', sec: 1.7, pose: (t) => { const y = mix(0.78, 0.925, t), z = mix(-0.2, 0, t), p = mix(56, -2, t), a = mix(-24, 84, t) * R, [sy, sz] = sh(y, z, p); return { hip: [0, y, z], pitch: p, neck: -p * 0.4, arm: { f: 'world', p: [0.05, sy - 0.45 * cos(a), sz + 0.45 * sin(a)], pole: [1, 0, -0.4], thumb: IN }, leg: { p: [0.2, 0.085, 0], yaw: 20, pole: [0.5, 0, 1] } } }, cam: { yaw: 55, y: 0.92, h: 2.0 } },
  hyper: { mode: 'rep', sec: 3, pose: (t) => ({ hip: [0, 0.88, 0], pitch: mix(118, 48, t), neck: -8, arm: { p: [0.07, -0.12, 0.12], pole: [1, -0.6, 0], thumb: [-0.5, 1, 0] }, leg: { p: [0.1, 0.28, -0.58], pole: [0, 0.2, 1], pitch: 42, yaw: 2 } }), props: [{ k: 'pad', at: 'thighs' }, { k: 'pad', at: 'ankles' }], cam: { yaw: 68, y: 0.8, h: 1.85 } },
  superman: { mode: 'rep', sec: 2.8, pose: (t) => ({ hip: [0, 0.12, 0], pitch: 90, bend: -26 * t, neck: -10 - 8 * t, grip: -1, arm: { p: [0.2, 0.45, 0.02], pole: [1, 0, 0], thumb: [0, 0, -1] }, leg: { f: 'hips', p: [0.1, -LEG * 0.99, -0.02 - 0.2 * t], pole: [0, 0, 1], pitch: 40, yaw: 0 } }), props: [MAT], hold: 'none', cam: { yaw: 64, y: 0.3, h: 1.5 } },

  // ---- arms ----
  curl: { mode: 'rep', sec: 2.8, pose: (t, eq) => { const a = curlArm(t); if (free(eq)) { const k = Math.min(1, Math.max(0, t / 0.5)), n = curlArm(t, 'neutral').thumb!; a.thumb = mv(n, OUT, k * k * (3 - 2 * k)); a.p = [a.p[0] + 0.03 * (1 - k), a.p[1], a.p[2]] } return stand({ pitch: 3 - 6 * sin(t * PI) - t, neck: 3 * t, shrug: 1.5 * t, arm: a }) }, cam: { yaw: 38, y: 0.95, h: 2.0 } },
  hammer: { mode: 'rep', sec: 2.8, pose: (t) => stand({ pitch: 3 - 5 * sin(t * PI), neck: 2 * t, arm: curlArm(t, 'neutral') }), cam: { yaw: 38, y: 0.95, h: 2.0 } },
  reversecurl: { mode: 'rep', sec: 2.8, pose: (t) => stand({ pitch: 3 - 5 * sin(t * PI), arm: curlArm(t, 'pro') }), cam: { yaw: 38, y: 0.95, h: 2.0 } },
  inclinecurl: { mode: 'rep', sec: 2.8, pose: (t) => lying({ arm: { ...curlArm(t, 'sup', [0.22, -0.2, -0.14], 25, 140), pole: [0.1, -0.6, -1] } }, 42, 0.54), props: [incline(42)], cam: { yaw: 52, y: 0.72, h: 1.6 } },
  preacher: { mode: 'rep', sec: 2.8, pose: (t) => seated({ pitch: 16, neck: 4, arm: { ...curlArm(t, 'sup', [0.17, -0.17, 0.18], 42, 148), pole: [0, -1, 0.2] } }), props: [{ k: 'seat', y: 0.44, z: 0 }, { k: 'bench', y: 0.8, z: 0.36, len: 0.36, tilt: 128 }], cam: { yaw: 52, y: 0.8, h: 1.65 } },
  concentration: { mode: 'rep', sec: 2.8, hold: 'one', pose: (t) => { const a = mix(6, 128, t) * R, [sy, sz] = sh(0.55, 0, 44); return seated({ pitch: 44, neck: 6, arm: { f: 'world', p: [0.14 - 0.1 * sin(a), sy - 0.24 - FORE * cos(a), sz + 0.03 + 0.2 * sin(a)], pole: [0.3, -0.7, -0.5], thumb: [0.6, 0, 1] }, armR: { f: 'world', p: [-0.24, 0.62, 0.36], pole: [-1, 0.3, 0], thumb: [1, 0, 0.3] }, leg: { p: [0.3, 0.085, 0.36], yaw: 30, pole: [0.8, 0.5, 1] } }) }, props: [{ k: 'seat', y: 0.44, z: 0 }], cam: { yaw: 28, y: 0.7, h: 1.55 } },
  pushdown: { mode: 'rep', sec: 2.6, pose: (t) => stand({ pitch: 12 + 3 * t, neck: -6, shrug: -2 * t, hip: [0, 0.91, -0.04], arm: curlArm(1 - t, 'pro', [0.2, -0.25, 0.03], 6, 112) }), props: [{ k: 'cable', from: [0, 2.05, 0.55], wide: 0.22 }], cam: { yaw: 52, y: 1.0, h: 2.15 } },
  overheadext: { mode: 'rep', sec: 2.8, pose: (t) => { const a = mix(132, 8, t) * R; return stand({ arm: { p: [0.14, 0.235 + FORE * cos(a), 0.06 - FORE * sin(a)], pole: [0.35, 0.5, 1], thumb: IN } }) }, cam: { yaw: 62, y: 1.05, h: 2.2 } },
  skullcrusher: { mode: 'rep', sec: 2.8, pose: (t) => { const a = mix(108, 4, t) * R; return lying({ arm: { p: [0.19, 0.03 + FORE * sin(a), 0.235 + FORE * cos(a)], pole: [0.15, -0.5, 1], thumb: IN } }) }, props: [FLATB], cam: { yaw: 64, y: 0.65, h: 1.6 } },
  kickback: { mode: 'rep', sec: 2.6, pose: (t) => { const a = mix(4, 90, t) * R; return hinge(1, { arm: { p: [0.2, -0.235 - FORE * sin(a), -0.05 + FORE * cos(a)], pole: [0.1, -0.3, -1], thumb: [0, cos(a), sin(a)] } }, 68) }, cam: { yaw: 64, y: 0.82, h: 1.8 } },
  wristcurl: { mode: 'rep', sec: 2, pose: (t) => { const a = mix(-58, 48, t) * R; return seated({ pitch: 30, neck: 6, arm: { f: 'world', p: [0.16, 0.69, 0.47], pole: [0.4, -0.4, -1], thumb: OUT, hand: [0, sin(a), cos(a)] } }) }, props: [{ k: 'seat', y: 0.44, z: 0 }], cam: { yaw: 45, y: 0.65, h: 1.5 } },
  wristext: { mode: 'rep', sec: 2, pose: (t) => { const a = mix(-52, 42, t) * R; return seated({ pitch: 30, neck: 6, arm: { f: 'world', p: [0.16, 0.7, 0.47], pole: [0.4, -0.4, -1], thumb: IN, hand: [0, sin(a), cos(a)] } }) }, props: [{ k: 'seat', y: 0.44, z: 0 }], cam: { yaw: 45, y: 0.65, h: 1.5 } },

  // ---- legs ----
  squat: { mode: 'rep', sec: 3.3, pose: (t) => squat(1 - t, { arm: backBar, shrug: 4 }), props: [{ k: 'onback' }], hold: 'none', cam: { yaw: 42, y: 0.88, h: 1.95 } },
  frontsquat: { mode: 'rep', sec: 3.2, pose: (t) => squat(1 - t, { pitch: mix(2, 19, 1 - t), neck: -12 * (1 - t), hip: [0, mix(0.925, 0.43, 1 - t), mix(0, -0.14, 1 - t)], arm: rack }), cam: { yaw: 42, y: 0.88, h: 1.95 } },
  goblet: { mode: 'rep', sec: 3, pose: (t) => squat(1 - t, { pitch: mix(2, 22, 1 - t), arm: goblet }), cam: { yaw: 38, y: 0.88, h: 1.95 } },
  airsquat: { mode: 'rep', back: true, sec: 2.8, pose: (t) => squat(1 - t, { grip: 0.1, arm: { p: mv([0.13, -0.08, 0.46], [0.25, -0.45, 0.06], t), pole: [0.4, -0.8, -0.2], thumb: [-0.4, 1, 0.2] } }), hold: 'none', cam: { yaw: 42, y: 0.88, h: 1.95 } },
  dbsquat: { mode: 'rep', sec: 3, pose: (t) => squat(1 - t, { pitch: mix(2, 28, 1 - t), arm: { f: 'world', p: hangFrom(mix(0.925, 0.45, 1 - t), mix(0, -0.23, 1 - t), mix(2, 28, 1 - t), 0.3), thumb: FWD, pole: [0.3, 0, -1] } }), cam: { yaw: 42, y: 0.88, h: 1.95 } },
  widesquat: { mode: 'rep', sec: 3, pose: (t) => { const q = 1 - t, y = mix(0.87, 0.48, q), z = mix(0, -0.12, q), p = mix(3, 26, q); return squat(q, { hip: [0, y, z], pitch: p, arm: { f: 'world', p: hangFrom(y, z, p, 0.09), thumb: IN, pole: [1, 0, -0.5] }, leg: { p: [0.36, 0.085, 0], yaw: 38, pole: [0.9, 0, 0.8] } }) }, cam: { yaw: 24, y: 0.86, h: 1.9 } },
  hacksquat: { mode: 'rep', sec: 3, pose: (t) => { const q = 1 - t; return { hip: [0, mix(0.9, 0.5, q), mix(-0.1, -0.2, q)], pitch: -14, neck: 8, arm: { p: [0.24, -0.03, 0.12], pole: [0.8, -1, 0.2], thumb: IN }, leg: { p: [0.17, 0.12, 0.24], yaw: 12, pitch: -8, pole: [0.3, 0.2, 1] } } }, props: [{ k: 'pad', at: 'back' }], hold: 'none', cam: { yaw: 52, y: 0.88, h: 1.95 } },
  legpress: { mode: 'rep', sec: 3, pose: (t) => { const d = mix(0.56, 0.83, t); return { hip: [0, 0.36, 0], pitch: -46, neck: 14, arm: { p: [0.29, -0.43, 0.02], pole: [1, 0, -0.5], thumb: FWD }, leg: { p: [0.17, 0.36 + d * 0.5, d * 0.866], pole: [0.35, 0.9, -0.3], pitch: -118, yaw: 0 } } }, props: [{ k: 'bench', y: 0.25, z: 0.0, len: 0.85, tilt: 42, seat: [0.24, 0.06, 0.34] }, { k: 'pad', at: 'feet' }], hold: 'none', cam: { yaw: 68, y: 0.62, h: 1.75 } },
  lunge: { mode: 'rep', back: true, sec: 3, pose: (t) => splitStance(1 - t, { arm: { f: 'world', p: hangFrom(mix(0.87, 0.5, 1 - t), 0, 5, 0.29), thumb: FWD, pole: [0.3, 0, -1] } }), cam: { yaw: 58, y: 0.86, h: 1.95 } },
  barlunge: { mode: 'rep', sec: 3, pose: (t) => splitStance(1 - t, { arm: backBar }), props: [{ k: 'onback' }], hold: 'none', cam: { yaw: 58, y: 0.86, h: 1.95 } },
  sidelunge: { mode: 'rep', back: true, sec: 3, pose: (t) => { const q = 1 - t; return { hip: [0.26 * q, mix(0.84, 0.56, q), -0.15 * q], pitch: 24 * q + 3, neck: -8 * q, arm: goblet, leg: { p: [0.38, 0.085, 0], yaw: 16, pole: [0.35, 0, 1] }, legR: { p: [-0.42, 0.085, 0], yaw: -10, pole: [-0.2, 0, 1] } } }, cam: { yaw: 14, y: 0.85, h: 1.95 } },
  stepup: { mode: 'rep', back: true, sec: 2.8, pose: (t) => ({ hip: [0, mix(0.9, 1.31, t), mix(-0.06, 0.3, t)], pitch: mix(16, 4, t), arm: HANG, leg: { p: [0.12, 0.485, 0.33], yaw: 4, pole: [0.1, 0, 1] }, legR: { p: mv([-0.12, 0.085, -0.2], [-0.12, 0.485, 0.27], t), pitch: mix(18, 0, t), yaw: -4 } }), props: [{ k: 'box', h: 0.4, z: 0.36, d: 0.46, w: 0.7 }], cam: { yaw: 55, y: 1.0, h: 2.3 } },
  legext: { mode: 'rep', sec: 2.8, pose: (t) => { const a = mix(6, 84, t) * R; return seated({ pitch: -12, arm: { p: [0.25, -0.43, 0.02], pole: [0.8, 0, -1], thumb: FWD }, leg: { p: [0.12, 0.55 - 0.42 * cos(a), 0.42 + 0.42 * sin(a)], pole: [0, 1, 0.6], pitch: -a / R * 0.95, yaw: 2 } }) }, props: [{ k: 'seat', y: 0.44, z: 0.06, back: -12 }, { k: 'pad', at: 'ankles' }], hold: 'none', cam: { yaw: 62, y: 0.68, h: 1.65 } },
  legcurl: { mode: 'rep', sec: 2.8, pose: (t) => { const a = mix(6, 118, t) * R; return { hip: [0, 0.57, 0], pitch: 90, neck: -14, arm: { p: [0.25, 0.16, 0.24], pole: [1, -0.4, 0], thumb: IN }, leg: { p: [0.12, 0.55 + 0.42 * sin(a), -0.42 - 0.42 * cos(a)], pole: [0, -1, -0.2], pitch: 90 + a / R, yaw: 0 } } }, props: [{ k: 'bench', y: 0.46, z: 0.1, len: 1.2, tilt: 0 }, { k: 'pad', at: 'ankles' }], hold: 'none', cam: { yaw: 66, y: 0.6, h: 1.65 } },
  nordic: { mode: 'rep', sec: 3.4, pose: (t) => { const a = mix(56, 4, t) * R; return kneel({ hip: [0, 0.05 + 0.43 * cos(a), 0.43 * sin(a)], pitch: a / R, arm: { p: [0.13, -0.2, 0.18], pole: [1, -1, 0], thumb: [0, 1, 0] }, grip: 0.1, leg: { p: [0.12, 0.07, -0.42], pole: [0, -0.4, 1], pitch: 88, yaw: 0 } }) }, props: [MAT], hold: 'none', cam: { yaw: 66, y: 0.6, h: 1.7 } },
  hipthrust: { mode: 'rep', sec: 2.8, pose: (t) => { const y = mix(0.23, 0.49, t), dz = sqrt(TORSO * TORSO - (0.5 - y) ** 2); return { hip: [0, y, dz - 0.45], pitch: -(90 - asin((0.5 - y) / TORSO) / R), neck: mix(8, 24, t), arm: { p: [0.31, -0.36, 0.19], pole: [1, 0, -0.4], thumb: IN, hand: [0, -0.8, -0.4] }, leg: { p: [0.17, 0.085, 0.42], yaw: 14, pole: [0.25, 1, 0.4] } } }, props: [{ k: 'box', h: 0.42, z: -0.6, d: 0.36, w: 1.0 }, { k: 'onhips' }], hold: 'none', cam: { yaw: 66, y: 0.5, h: 1.55 } },
  bridge: { mode: 'rep', sec: 2.6, pose: (t) => { const y = mix(0.12, 0.36, t); return floorBack({ hip: [0, y, 0], pitch: -(90 + asin((y - 0.115) / TORSO) / R), neck: 4 + 24 * t, arm: { f: 'world', p: [0.31, 0.055, -0.04], pole: [1, 0.2, 0], hand: [0.05, 0.04, 1], thumb: IN } }) }, props: [MAT], hold: 'none', cam: { yaw: 64, y: 0.32, h: 1.45 } },
  donkey: { mode: 'rep', sec: 2.4, pose: (t) => quad({ leg: { f: 'world', p: mv([0.1, 0.09, -0.39], [0.1, 0.82, -0.5], t), pole: [0, -1, -0.4 * t], pitch: 95 + 70 * t, yaw: 0 }, legR: { p: [-0.1, 0.07, -0.41], pole: [0, -1, 0.2], pitch: 88, yaw: 0 } }), props: [MAT], hold: 'none', cam: { yaw: 64, y: 0.45, h: 1.5 } },
  legkick: { mode: 'rep', strap: true, sec: 2.4, pose: (t) => stand({ pitch: 14, neck: -6, hip: [0, 0.935, 0], arm: { p: [0.17, -0.14, 0.38], pole: [0.4, -1, 0], thumb: IN }, leg: swing(-14 - 34 * t), legR: { p: [-0.09, 0.085, 0], yaw: -4 } }), props: [{ k: 'cable', from: [0.1, 0.14, 1.0] }], hold: 'none', cam: { yaw: 66, y: 0.88, h: 1.95 } },
  abduct: { mode: 'rep', strap: true, sec: 2.4, pose: (t) => { const a = (4 + 34 * t) * R; return stand({ hip: [-0.05, 0.935, 0], side: 4 * t, grip: 0.4, arm: { p: [0.25, -0.36, 0.03], pole: [1, 0, -0.5], thumb: FWD }, leg: { f: 'hips', p: [0.1 + LEG * sin(a), -LEG * cos(a), 0], pole: [0.1, 0, 1], yaw: 2 }, legR: { p: [-0.12, 0.085, 0], yaw: -4 } }) }, hold: 'none', cam: { yaw: 10, y: 0.88, h: 1.95 } },
  abductmachine: { mode: 'rep', sec: 2.6, pose: (t) => seated({ pitch: -10, arm: { p: [0.26, -0.42, 0.03], pole: [1, 0, -0.5], thumb: FWD }, leg: { p: [mix(0.12, 0.34, t), 0.12, 0.42], pole: [mix(0.05, 1.1, t), 0.7, 0.9], yaw: 5 + 25 * t } }), props: [{ k: 'seat', y: 0.44, z: 0.04, back: -10 }], hold: 'none', cam: { yaw: 14, y: 0.75, h: 1.6 } },
  adductmachine: { mode: 'rep', sec: 2.6, pose: (t) => MOVES.abductmachine.pose(1 - t), props: [{ k: 'seat', y: 0.44, z: 0.04, back: -10 }], hold: 'none', cam: { yaw: 14, y: 0.75, h: 1.6 } },
  calf: { mode: 'rep', back: true, sec: 2.2, pose: (t) => stand({ hip: [0, 0.925 + 0.075 * t, 0.02 * t], leg: { p: [0.12, 0.085 + 0.075 * t, 0], pitch: 40 * t, yaw: 6 } }), cam: { yaw: 130, y: 0.9, h: 2.0 } },
  seatedcalf: { mode: 'rep', sec: 2.2, pose: (t) => seated({ pitch: 6, arm: { f: 'world', p: [0.16, 0.7, 0.33], pole: [0.8, 0, -1], thumb: IN }, leg: { p: [0.14, 0.085 + 0.075 * t, 0.4], pitch: 40 * t, yaw: 4, pole: [0.1, 1, 0.8] } }), props: [{ k: 'seat', y: 0.44, z: 0 }], cam: { yaw: 58, y: 0.65, h: 1.55 } },

  // ---- core ----
  crunch: { mode: 'rep', sec: 2.4, pose: (t) => floorBack({ bend: 52 * t, neck: 6 + 14 * t, grip: 0.1, arm: { p: [0.17, 0.12, 0.0], pole: [1, 0.25, -0.1], thumb: [0, -1, -0.4] } }), props: [MAT], hold: 'none', cam: { yaw: 62, y: 0.32, h: 1.45 } },
  situp: { mode: 'rep', sec: 2.8, pose: (t) => floorBack({ pitch: mix(-90, -26, t), bend: 40 * sin(t * PI * 0.75), neck: 10, grip: 0.1, arm: { p: [0.12, -0.1, 0.17], pole: [0.8, -1, 0.1], thumb: [-0.4, 1, 0] } }), props: [MAT], cam: { yaw: 62, y: 0.42, h: 1.55 } },
  legraise: { mode: 'rep', sec: 2.8, pose: (t) => { const a = mix(6, 86, t) * R; return floorBack({ leg: { p: [0.07, 0.115 + LEG * sin(a), LEG * cos(a)], pole: [0, cos(a), -sin(a)], pitch: -(90 + a / R) + 25, yaw: 0 } }) }, props: [MAT], hold: 'none', cam: { yaw: 64, y: 0.45, h: 1.55 } },
  hangraise: { mode: 'rep', sec: 2.8, pose: (t) => ({ ...hangPose(0.04), pitch: -4 - 14 * t, leg: { f: 'hips', p: [0.07, -LEG * cos(mix(0, 88, t) * R), LEG * sin(mix(0, 88, t) * R)], pole: [0, 1, 1], pitch: -mix(0, 88, t) + 25, yaw: 0 } }), props: [{ k: 'highbar', y: 2.1, z: 0.05 }], hold: 'none', cam: { yaw: 58, y: 1.2, h: 2.4 } },
  kneeraise: { mode: 'rep', sec: 2.4, pose: (t) => ({ ...hangPose(0.04), pitch: -4 - 12 * t, bend: 14 * t, leg: { f: 'hips', p: mv([0.08, -0.82, 0], [0.08, -0.22, 0.26], t), pole: [0, 1, 1], pitch: 15, yaw: 0 } }), props: [{ k: 'highbar', y: 2.1, z: 0.05 }], hold: 'none', cam: { yaw: 58, y: 1.2, h: 2.4 } },
  bicycle: { mode: 'cycle', sec: 2.4, pose: (t) => { const s = sin(t * 2 * PI), f = (k: number, x: number): Leg => ({ p: [x, mix(0.3, 0.42, k), mix(0.8, 0.22, k)], pole: [0, 1, -0.2], pitch: -95, yaw: 0 }); return floorBack({ bend: 40, twist: -26 * s, neck: 16, grip: 0.1, arm: { p: [0.17, 0.12, 0.02], pole: [1, 0.25, 0.1], thumb: [0, -1, -0.4] }, leg: f((1 - s) / 2, 0.1), legR: f((1 + s) / 2, -0.1) }) }, props: [MAT], hold: 'none', cam: { yaw: 58, y: 0.36, h: 1.5 } },
  plank: { mode: 'hold', sec: 4, pose: (t) => { const L = pushLine(0.31 + 0.006 * t); return { hip: L.hip, pitch: L.pitch, neck: -12, grip: 0.6, arm: { f: 'world', p: [0.15, 0.055, 0.2], pole: [0.25, -1, -0.9], hand: [-0.3, 0, 1], thumb: [0, 1, 0] }, leg: TOES } }, props: [MAT], hold: 'none', cam: { yaw: 66, y: 0.32, h: 1.5 } },
  sideplank: { mode: 'rep', sec: 3.2, pose: (t) => { // on the left forearm, body in one line from the feet to the shoulders
    const y = mix(0.2, 0.345, t), a = asin((0.46 - y) / TORSO) / R, k = (asin((y - 0.11) / LEG) / R - a) * R, L = (x: number, z: number): Leg => ({ f: 'hips', p: [x + LEG * sin(k), -LEG * cos(k), z], pole: [0, 0, 1], yaw: 0 })
    return { hip: [0, y, 0], roll: a - 90, neck: 0, grip: 0.5, arm: { f: 'world', p: [0.5, 0.045, 0.235], pole: [0.1, -1, -0.3], hand: [0, 0, 1], thumb: [0, 1, 0] }, armR: { f: 'world', p: [mix(0.28, 0.4, t), 1.07, 0.01], pole: [-1, 0, -0.2], thumb: [0, 0, 1] }, leg: L(0.055, -0.03), legR: L(-0.055, 0.03) }
  }, props: [MAT], hold: 'none', cam: { yaw: 12, y: 0.5, h: 1.6 } },
  sidebend: { mode: 'rep', back: true, sec: 2.8, hold: 'one', pose: (t) => stand({ side: mix(-24, 10, t), arm: { p: [0.28, -0.46, 0.03], pole: [0.2, 0, -1], thumb: FWD }, armR: { p: [-0.18, 0.14, -0.02], pole: [-1, 0, -0.2], thumb: [0, -1, 0] } }), cam: { yaw: 8, y: 0.95, h: 2.0 } },
  twist: { mode: 'cycle', back: true, sec: 2.8, pose: (t) => { const s = sin(t * 2 * PI); return { hip: [0, 0.12, 0], pitch: -34, bend: 14, twist: 44 * s, neck: 6, arm: { p: [0.06, -0.2, 0.3], pole: [1, -0.6, 0], thumb: [0, 1, 0.2] }, leg: { p: [0.09, 0.3, 0.52], pole: [0.1, 1, 0.1], pitch: -18, yaw: 2 } } }, props: [MAT], cam: { yaw: 32, y: 0.42, h: 1.45 } },
  chop: { mode: 'rep', sec: 2.6, pivot: [0, 0.03, 1.7], pose: (t) => stand({ twist: mix(38, -42, t), pitch: mix(0, 14, t), arm: { p: mv([0.05, 0.25, 0.36], [0.05, -0.26, 0.38], t), pole: [1, -0.4, 0], thumb: IN }, leg: { p: [0.2, 0.085, 0], yaw: 12 } }), props: [{ k: 'cable', from: [1.2, 1.95, 0.35] }], cam: { yaw: 18, y: 1.0, h: 2.15 } },
  cablecrunch: { mode: 'rep', sec: 2.6, pose: (t) => kneel({ hip: [0, 0.46, -0.05 * t], pitch: 14 + 18 * t, bend: 8 + 58 * t, neck: 8 + 10 * t, arm: { p: [0.1, 0.12, 0.13], pole: [0.8, -1, 0.5], thumb: [0, 0.3, -1] } }), props: [MAT, { k: 'cable', from: [0, 2.0, 0.6] }], cam: { yaw: 60, y: 0.85, h: 2.0 } },
  rollout: { mode: 'rep', sec: 3.2, pose: (t) => { const q = 1 - t; return kneel({ hip: [0, mix(0.47, 0.3, q), mix(-0.06, 0.27, q)], pitch: mix(74, 95, q), neck: -8, arm: { f: 'world', p: [0.13, 0.13, mix(0.44, 1.12, q)], pole: [0.6, 0.6, -0.6], thumb: IN, hand: [0, -0.3, 1] } }) }, props: [MAT, { k: 'wheel' }], hold: 'none', cam: { yaw: 66, y: 0.38, h: 1.6 } },
  climber: { mode: 'cycle', sec: 1.4, pose: (t) => { const L = pushLine(0.54), s = sin(t * 2 * PI), f = (k: number, x: number): Leg => ({ p: mv([x, 0.13, -1.25], [x, 0.24, -0.62], k), pitch: 68, yaw: 0, pole: [0, -0.7, 1] }); return { hip: [0, L.hip[1] + 0.06, L.hip[2]], pitch: L.pitch + 4, neck: -14, grip: -1, arm: { f: 'world', p: [0.21, 0.055, 0.02], pole: [0.75, 0.2, -1], ...FLATHAND }, leg: f((1 + s) / 2, 0.1), legR: f((1 - s) / 2, -0.1) } }, props: [MAT], hold: 'none', cam: { yaw: 62, y: 0.42, h: 1.55 } },
  vup: { mode: 'rep', sec: 2.8, pose: (t) => { const a = mix(4, 62, t) * R; return floorBack({ pitch: mix(-90, -42, t), bend: 22 * t, neck: 8, grip: 0.1, arm: { p: mv([0.15, 0.45, 0.08], [0.15, 0.06, 0.45], t), pole: [1, 0, 0], thumb: [0, 0, -1] }, leg: { p: [0.07, 0.115 + LEG * sin(a), LEG * cos(a)], pole: [0, cos(a), -sin(a)], pitch: -(65 + a / R), yaw: 0 } }) }, props: [MAT], hold: 'none', cam: { yaw: 64, y: 0.45, h: 1.6 } },

  // ---- power & conditioning ----
  clean: { mode: 'rep', sec: 3, pose: (t) => keys([pull(0), pull(1), { ...squat(0.35), pitch: 8, arm: { f: 'world', p: [0.24, 1.2, 0.18], pole: [0.25, -0.6, 1], thumb: IN } }, { ...stand(), arm: { f: 'world', p: [0.24, 1.38, 0.17], pole: [0.25, -0.6, 1], thumb: IN } }], t), cam: { yaw: 45, y: 0.95, h: 2.1 } },
  cleanjerk: { mode: 'rep', sec: 3.8, pose: (t) => keys([pull(0), pull(1), { ...stand(), arm: { f: 'world', p: [0.24, 1.38, 0.17], pole: [0.4, -0.8, 0.8], thumb: IN } }, { ...stand(), arm: { f: 'world', p: [0.27, 1.85, 0.02], pole: [0.6, -0.8, 0.2], thumb: IN } }], t), cam: { yaw: 40, y: 1.08, h: 2.45 } },
  snatch: { mode: 'rep', sec: 3.2, pose: (t) => keys([pull(0), pull(1), { ...squat(0.4), pitch: 12, arm: { f: 'world', p: [0.36, 1.5, 0.12], pole: [0.8, -0.4, 0.2], thumb: IN } }, { ...stand(), arm: { f: 'world', p: [0.36, 1.81, 0.0], pole: [0.8, -0.4, 0.1], thumb: IN } }], t), cam: { yaw: 40, y: 1.08, h: 2.45 } },
  thruster: { mode: 'rep', sec: 3, pose: (t) => { const q = Math.max(0, 1 - t * 1.7), u = Math.max(0, (t - 0.45) / 0.55); return squat(q, { pitch: mix(2, 20, q), arm: ohpArm(u) }) }, cam: { yaw: 35, y: 1.05, h: 2.35 } },
  jump: { mode: 'rep', back: true, feel: 'snap', sec: 1.7, pose: (t) => { const q = Math.max(0, 1 - t * 2), u = Math.max(0, (t - 0.5) / 0.5), h = u * 0.34; return squat(q * 0.75, { hip: [0, mix(0.925, 0.58, q) + h, -0.16 * q], grip: 0.1, arm: { p: mv([0.25, -0.38, -0.22], [0.2, 0.36, 0.22], t), pole: [0.5, -0.4, -0.6], thumb: [0, 0.4, 1] }, leg: { p: [0.15, 0.085 + h * 1.0 + 0.02 * u, 0], pitch: 42 * u, yaw: 10, pole: [0.3, 0, 1] } }) }, hold: 'none', cam: { yaw: 45, y: 1.05, h: 2.4 } },
  jack: { mode: 'rep', feel: 'snap', sec: 1.1, pose: (t) => { const a = mix(14, 160, t) * R; return stand({ hip: [0, 0.9 + 0.05 * sin(t * PI) - 0.03 * t, 0], grip: 0.1, arm: { p: [0.186 + 0.45 * sin(a), -0.45 * cos(a), 0.03], pole: [0, 0, -1], thumb: [0, 0, 1] }, leg: { p: [mix(0.09, 0.36, t), 0.1 + 0.05 * sin(t * PI), 0], yaw: 10, pitch: 12 } }) }, hold: 'none', cam: { yaw: 10, y: 1.05, h: 2.35 } },
  run: { mode: 'cycle', sec: 0.74, pose: (t) => gait(t, 1, {}), props: [{ k: 'treadmill' }], hold: 'none', cam: { yaw: 58, y: 0.95, h: 2.1 } },
  walk: { mode: 'cycle', sec: 1.25, pose: (t) => gait(t, 0, { grip: 1, twist: 0 }, false), cam: { yaw: 40, y: 0.92, h: 2.0 } },
  sled: { mode: 'cycle', sec: 1.3, pose: (t) => gait(t, 0.35, { hip: [0, 0.76, -0.12], pitch: 46, neck: -22, twist: 0, yaw: 0, roll: 0, grip: 1, armR: undefined, arm: { p: [0.2, 0.18, 0.4], pole: [0.8, -1, 0], thumb: [0, 1, 0] } }), props: [{ k: 'sled' }], hold: 'none', cam: { yaw: 62, y: 0.8, h: 2.0 } },
  bike: { mode: 'cycle', sec: 1.1, pose: (t) => { const a = t * 2 * PI, f = (p: number, x: number): Leg => ({ p: [x, 0.43 + 0.17 * cos(p), 0.2 + 0.17 * sin(p)], pitch: 14 + 14 * sin(p), yaw: 0, pole: [0, 0.4, 1] }); return { hip: [0, 1.02, -0.08], pitch: 34, neck: -18, arm: { p: [0.2, -0.05, 0.42], pole: [0.6, -1, -0.2], thumb: IN }, leg: f(a, 0.1), legR: f(a + PI, -0.1) } }, props: [{ k: 'bike' }], hold: 'none', cam: { yaw: 62, y: 0.88, h: 2.0 } },
  rower: { mode: 'rep', sec: 2.4, pose: (t) => { const l = Math.min(1, t * 1.6), p = Math.max(0, (t - 0.45) / 0.55); return { hip: [0, 0.42, mix(0.28, -0.16, l)], pitch: mix(26, -18, Math.max(0, (t - 0.25) / 0.75)), arm: { p: mv([0.1, -0.1, 0.46], [0.16, -0.24, 0.12], p), pole: [0.5, -0.6, -1], thumb: IN }, leg: { p: [0.12, 0.3, 0.62], pole: [0.1, 1, 0.1], pitch: -34, yaw: 3 } } }, props: [{ k: 'rower' }, { k: 'cable', from: [0, 0.62, 1.0], wide: 0.24 }], hold: 'none', cam: { yaw: 66, y: 0.6, h: 1.7 } },
  stairs: { mode: 'cycle', sec: 1.5, pose: (t) => { const s = sin(t * 2 * PI), f = (k: number, x: number): Leg => ({ p: [x, mix(0.3, 0.52, k), 0.14], yaw: 2, pole: [0, 0, 1], pitch: 6 }); return { hip: [0, 1.09 + 0.02 * cos(t * 4 * PI), 0], pitch: 12, neck: -4, arm: { p: [0.25, -0.24, 0.3], pole: [0.5, -0.6, -1], thumb: FWD }, leg: f((1 + s) / 2, 0.11), legR: f((1 - s) / 2, -0.11) } }, props: [{ k: 'stairs' }], hold: 'none', cam: { yaw: 58, y: 1.05, h: 2.2 } },
  ropejump: { mode: 'cycle', sec: 0.62, pose: (t) => { const h = Math.max(0, sin(t * PI)) * 0.1; return stand({ hip: [0, 0.9 + h, 0], arm: { p: [0.32, -0.3, 0.09], pole: [0.2, -0.5, -1], thumb: [0.8, 0, 0.5] }, leg: { p: [0.07, 0.1 + h, 0], pitch: 22 + h * 160, yaw: 3 } }) }, props: [{ k: 'rope' }], hold: 'none', cam: { yaw: 28, y: 1.0, h: 2.3 } },
  chestpass: { mode: 'rep', feel: 'snap', sec: 1.6, pose: (t) => splitStance(0, { pitch: 6, hip: [0, 0.86, 0], arm: { p: mv([0.1, -0.12, 0.16], [0.1, 0.0, 0.45], t), pole: [0.9, -0.8, 0], thumb: [-0.3, 1, 0] } }), cam: { yaw: 52, y: 0.95, h: 2.0 } },
  slam: { mode: 'rep', feel: 'snap', sec: 2, pose: (t) => { const p = mix(-4, 58, t), y = mix(0.94, 0.74, t), z = mix(0, -0.22, t); return { hip: [0, y, z], pitch: p, arm: { p: mv([0.09, 0.44, 0.08], [0.09, -0.16, 0.42], t), pole: [1, 0, 0], thumb: [0, 0.4, 1] }, leg: { p: [0.17, 0.085, 0], yaw: 14 } } }, cam: { yaw: 52, y: 1.0, h: 2.35 } },
  windmill: { mode: 'rep', sec: 3.4, hold: 'one', pose: (t) => { const s = 52 * t; return stand({ hip: [0.08 * t, 0.89, -0.06 * t], side: 0, roll: 0, twist: 34 * t, pitch: s, neck: -20 * t, arm: { f: 'world', p: [0.2 + 0.05 * t, mix(1.86, 1.62, t), 0.0 + 0.2 * t], pole: [0.6, -0.4, -0.4], thumb: IN }, armR: { p: [-0.2, -0.44, 0.1 + 0.16 * t], pole: [-0.4, 0, -1], thumb: FWD }, leg: { p: [0.24, 0.085, 0], yaw: 22 } }) }, cam: { yaw: 22, y: 1.05, h: 2.35 } },

  // ---- stretches ----
  s_fold: { mode: 'hold', sec: 5, pose: (t) => ({ hip: [0, 0.915, -0.13], pitch: 96 + 4 * t, bend: 34 + 6 * t, neck: 10, grip: 0.1, arm: { f: 'world', p: [0.17, 0.3 - 0.03 * t, 0.12], pole: [0.6, 0, -1], thumb: IN }, leg: { p: [0.1, 0.085, 0], yaw: 4 } }), hold: 'none', cam: { yaw: 62, y: 0.7, h: 1.7 } },
  s_quad: { mode: 'hold', sec: 5, pose: (t) => stand({ hip: [0, 0.93, 0], leg: { f: 'hips', p: [0.11, -0.06 + 0.02 * t, -0.25], pole: [0, -1, 0.1], pitch: 150, yaw: 0 }, legR: { p: [-0.09, 0.085, 0], yaw: -4 }, arm: { p: [0.15, -0.4, -0.23], pole: [0.6, 0, -1], thumb: IN }, armR: { p: [-0.25, -0.37, 0.05], pole: [-1, 0, -0.5], thumb: FWD }, grip: 0.4 }), hold: 'none', cam: { yaw: 58, y: 0.92, h: 2.0 } },
  s_chest: { mode: 'hold', sec: 5, pose: (t) => stand({ bend: -6 - 4 * t, neck: -4, grip: -1, arm: { p: [0.6, 0.02, -0.16 - 0.04 * t], pole: [0, -0.8, -1], thumb: UP } }), hold: 'none', cam: { yaw: 20, y: 0.98, h: 2.05 } },
  s_side: { mode: 'hold', sec: 5, pose: (t) => stand({ side: -20 - 7 * t, grip: 0.1, arm: { p: [0.02, 0.46, 0.02], pole: [1, 0, 0], thumb: [0, 0, 1] }, armR: { p: [-0.23, -0.4, 0.04], pole: [-1, 0, -0.3], thumb: FWD }, leg: { p: [0.18, 0.085, 0], yaw: 10 } }), hold: 'none', cam: { yaw: 5, y: 1.02, h: 2.2 } },
  s_seatfold: { mode: 'hold', sec: 5, pose: (t) => ({ hip: [0, 0.12, -0.3], pitch: 24 + 5 * t, bend: 44 + 6 * t, neck: 6, grip: 0.2, arm: { f: 'world', p: [0.13, 0.27, 0.42 + 0.03 * t], pole: [1, 0.3, 0], thumb: IN }, leg: { p: [0.09, 0.09, 0.53], pole: [0, 1, 0], pitch: -84, yaw: 3 } }), props: [MAT], hold: 'none', cam: { yaw: 62, y: 0.35, h: 1.4 } },
  s_straddle: { mode: 'hold', sec: 5, pose: (t) => ({ hip: [0, 0.12, -0.2], pitch: 14 + 6 * t, bend: 26 + 8 * t, neck: 4, grip: 0.1, arm: { f: 'world', p: [0.17, 0.07, 0.42 + 0.04 * t], pole: [1, 0.4, 0], ...FLATHAND }, leg: { p: [0.62, 0.09, 0.36], pole: [0, 1, 0.1], pitch: -84, yaw: 52 } }), props: [MAT], hold: 'none', cam: { yaw: 18, y: 0.38, h: 1.5 } },
  s_butterfly: { mode: 'hold', sec: 5, pose: (t) => ({ hip: [0, 0.13, -0.1], pitch: 4 + 4 * t, bend: 8, arm: { f: 'world', p: [0.09, 0.17, 0.26], pole: [1, 0, -0.4], thumb: [-0.6, 0.6, 0.4] }, leg: { p: [0.05, 0.09, 0.28], pole: [1, 0.22 - 0.1 * t, 0.4], pitch: -40, yaw: 58 } }), props: [MAT], hold: 'none', cam: { yaw: 16, y: 0.42, h: 1.35 } },
  s_child: { mode: 'hold', sec: 5, pose: (t) => ({ hip: [0, 0.27, -0.3], pitch: 88, bend: 12 + 3 * t, neck: -16, grip: -1, arm: { f: 'world', p: [0.2, 0.06, 0.53 + 0.03 * t], pole: [1, 0.4, 0], ...FLATHAND }, leg: { p: [0.13, 0.105, -0.42], pole: [0.25, -0.1, 1], pitch: 92, yaw: 0 } }), props: [MAT], hold: 'none', cam: { yaw: 62, y: 0.3, h: 1.4 } },
  s_cobra: { mode: 'hold', sec: 5, pose: (t) => ({ hip: [0, 0.13, 0], pitch: 78 - 4 * t, bend: -42 - 6 * t, neck: -18, grip: -1, arm: { f: 'world', p: [0.24, 0.055, 0.34], pole: [0.5, 0, -1], ...FLATHAND }, leg: { p: [0.1, 0.1, -LEG], pole: [0, -1, 0.1], pitch: 88, yaw: 0 } }), props: [MAT], hold: 'none', cam: { yaw: 62, y: 0.38, h: 1.5 } },
  s_cat: { mode: 'rep', sec: 4.4, pose: (t) => quad({ bend: mix(-20, 42, t), pitch: mix(88, 74, t), neck: mix(-26, 24, t) }), props: [MAT], hold: 'none', cam: { yaw: 66, y: 0.42, h: 1.4 } },
  s_knee: { mode: 'hold', sec: 5, pose: (t) => floorBack({ grip: 0.5, arm: { p: [0.09, -0.27, 0.29 - 0.02 * t], pole: [1, 0, 0], thumb: IN }, armR: { p: [-0.09, -0.27, 0.29 - 0.02 * t], pole: [-1, 0, 0], thumb: OUT }, leg: { p: [0.1, 0.4, 0.2 - 0.03 * t], pole: [0, 1, -1.4], pitch: -100, yaw: 0 }, legR: { p: [-0.1, 0.1, 0.84], pole: [0, 1, 0], pitch: -70, yaw: -6 } }), props: [MAT], hold: 'none', cam: { yaw: 62, y: 0.34, h: 1.45 } },
  s_shoulder: { mode: 'hold', sec: 5, pose: (t) => stand({ grip: 0.2, arm: { p: [-0.22 - 0.02 * t, -0.06, 0.2], pole: [0.8, -0.2, 0.6], thumb: UP }, armR: { p: [0.04, -0.05, 0.27], pole: [-0.8, -1, 0.2], thumb: UP } }), hold: 'none', cam: { yaw: 14, y: 0.98, h: 2.0 } },
  s_triceps: { mode: 'hold', sec: 5, pose: (t) => stand({ side: -4 * t, grip: 0.2, arm: { p: [0.08, 0.1, -0.13], pole: [0.2, 1, 0], thumb: IN }, armR: { p: [0.12, 0.26, 0.0], pole: [-1, 0.6, 0.1], thumb: [0, 1, 0.2] } }), hold: 'none', cam: { yaw: 20, y: 1.02, h: 2.1 } },
  s_hipflexor: { mode: 'hold', sec: 5, pose: (t) => ({ hip: [0, 0.5 - 0.03 * t, 0.02 + 0.05 * t], pitch: 0, bend: -5, arm: { p: [0.1, -0.36, 0.26], pole: [1, -0.2, 0], thumb: IN }, grip: 0.3, leg: { p: [0.12, 0.085, 0.42], yaw: 2, pole: [0.05, 0, 1] }, legR: { p: [-0.11, 0.07, -0.55], pole: [0, -1, 0.4], pitch: 88, yaw: 0 } }), props: [MAT], hold: 'none', cam: { yaw: 62, y: 0.62, h: 1.6 } },
  s_calf: { mode: 'hold', sec: 5, pose: (t) => ({ hip: [0, 0.84, 0.03 + 0.03 * t], pitch: 20, neck: -8, grip: -1, arm: { f: 'world', p: [0.21, 1.33, 0.66], pole: [0.6, -1, 0], hand: [0, 1, 0.05], thumb: IN }, leg: { p: [0.11, 0.085, 0.24], yaw: 2, pole: [0, 0, 1] }, legR: { p: [-0.11, 0.085, -0.4], yaw: -2 } }), props: [{ k: 'wall' }], hold: 'none', cam: { yaw: 66, y: 0.9, h: 2.0 } },
  s_neck: { mode: 'rep', sec: 4.6, pose: (t) => seated({ neck: mix(-34, 46, t), arm: { f: 'world', p: [0.17, 0.72, 0.3], pole: [0.8, 0, -1], thumb: IN }, grip: 0.1 }), props: [{ k: 'seat', y: 0.44, z: 0 }], hold: 'none', cam: { yaw: 50, y: 0.85, h: 1.5 } },
  s_wrist: { mode: 'rep', sec: 3.4, pose: (t) => stand({ grip: -1, arm: { p: [0.2, -0.03, 0.45], pole: [0.3, -1, 0], thumb: IN, hand: [0, mix(-1, 1, t), 0.25] } }), hold: 'none', cam: { yaw: 48, y: 1.0, h: 1.95 } },
  s_circles: { mode: 'cycle', sec: 2.2, pose: (t) => { const a = t * 2 * PI; return stand({ grip: 0.2, arm: { p: [0.6, 0.02 + 0.13 * sin(a), 0.13 * cos(a)], pole: [0, -0.4, -1], thumb: [0, 0.3, 1] } }) }, hold: 'none', cam: { yaw: 16, y: 1.0, h: 2.05 } },
  s_figure4: { mode: 'hold', sec: 5, pose: (t) => floorBack({ grip: 0.4, arm: { p: [0.12, -0.3, 0.27], pole: [1, 0, 0], thumb: IN }, leg: { p: [-0.09, 0.44 + 0.02 * t, 0.29], pole: [1, 0.6, 0], pitch: -80, yaw: 60 }, legR: { p: [-0.1, 0.38, 0.62], pole: [0, 1, -0.8], pitch: -80, yaw: 0 } }), props: [MAT], hold: 'none', cam: { yaw: 50, y: 0.34, h: 1.4 } },
  roll: { mode: 'rep', sec: 3.6, pose: (t) => ({ hip: [0, 0.3, mix(-0.12, 0.12, t)], pitch: -30, neck: 6, grip: -1, arm: { f: 'world', p: [0.24, 0.05, -0.36], pole: [0.4, 0, -1], hand: [0.2, 0, -1], thumb: [-1, 0, 0] }, leg: { p: [0.1, 0.2, mix(0.68, 0.92, t)], pole: [0, 1, 0], pitch: -60, yaw: 4 } }), props: [MAT, { k: 'roller' }], hold: 'none', cam: { yaw: 62, y: 0.38, h: 1.5 } },

  hang: { mode: 'hold', sec: 4, pose: (t) => ({ ...hangPose(0.0), hip: [0, 1.12, 0.012 * t], leg: { f: 'hips', p: [0.08, -0.83, 0.02], pole: [0, 0, 1], pitch: 30, yaw: 2 } }), props: [{ k: 'highbar', y: 2.1, z: 0.05 }], hold: 'none', cam: { yaw: 32, y: 1.2, h: 2.4 } },
  wallsit: { mode: 'hold', sec: 4, pose: (t) => ({ hip: [0, 0.52, 0.02], pitch: -1 - t, neck: 2, grip: 0.2, arm: { p: [0.2, -0.38, 0.22], pole: [1, 0, -0.6], thumb: IN }, leg: { p: [0.14, 0.085, 0.44], yaw: 8, pole: [0.15, 1, 1] } }), props: [{ k: 'box', h: 1.6, z: -0.29, d: 0.3, w: 1.1 }], hold: 'none', cam: { yaw: 58, y: 0.75, h: 1.7 } },
  hollow: { mode: 'hold', sec: 4, pose: (t) => { const a = (16 + 3 * t) * R; return floorBack({ bend: 26 + 3 * t, neck: 10, grip: 0.1, arm: { p: [0.2, 0.44, 0.06], pole: [1, 0, 0], thumb: [0, 0, 1] }, leg: { p: [0.07, 0.115 + LEG * sin(a), LEG * cos(a)], pole: [0, cos(a), -sin(a)], pitch: -80, yaw: 0 } }) }, props: [MAT], hold: 'none', cam: { yaw: 64, y: 0.4, h: 1.5 } },

  // ---- avatar poses ----
  // weight on the right leg, left knee soft, shoulders tipped the other way
  idle: { mode: 'hold', sec: 4.6, pose: (t) => ({ hip: [-0.028, 0.921 - 0.002 * t, 0], pitch: 1, roll: 2.6, yaw: 3, side: -4.2, bend: -2.5 - 0.8 * t, twist: -7, neck: -1 + 0.8 * t, shrug: 1.2 * t, grip: 0.34, arm: { p: [0.262, -0.45, 0.055], pole: [0.25, 0, -1], thumb: [-0.35, 0, 1] }, armR: { p: [-0.265, -0.455, 0.035], pole: [-0.25, 0, -1], thumb: [0.35, 0, 1] }, leg: { p: [0.155, 0.085, 0.075], yaw: 20, pole: [0.32, 0, 1] }, legR: { p: [-0.11, 0.085, -0.02], yaw: -12, pole: [-0.1, 0, 1] } }), hold: 'none', cam: { yaw: 14, y: 0.9, h: 1.98 } },
  // a rest day: sitting on the bench, forearms on the knees, breathing slowly
  resting: { mode: 'hold', sec: 5.4, pose: (t) => ({ hip: [0, 0.545, -0.08], pitch: 31 - 1.2 * t, bend: 13 - 1.5 * t, neck: -21 + 1.5 * t, shrug: 1.5 * t, roll: 1, side: -1.5, grip: 0.3, arm: { f: 'world', p: [0.13, 0.565, 0.47], pole: [1, -0.25, -0.35], hand: [-0.5, -0.62, 0.55], thumb: [-0.35, 0.55, 0.45] }, armR: { f: 'world', p: [-0.12, 0.545, 0.44], pole: [-1, -0.25, -0.35], hand: [0.6, -0.5, 0.5], thumb: [0.3, 0.6, 0.4] }, leg: { p: [0.235, 0.085, 0.36], yaw: 20, pole: [0.45, 0.6, 1] }, legR: { p: [-0.215, 0.085, 0.45], yaw: -16, pole: [-0.4, 0.6, 1] } }), hold: 'none', props: [{ k: 'bench', y: 0.45, z: -0.42, len: 1.15, tilt: 0 }], cam: { yaw: 24, y: 0.7, h: 1.6 } },
  biceps: { mode: 'hold', sec: 3.4, pose: (t) => ({ hip: [-0.02, 0.918, 0], pitch: -1, roll: 1.8, side: -2.5, bend: -6, twist: -4, neck: 1, shrug: 2 + 2.5 * t, arm: { p: [0.325 - 0.012 * t, 0.205 + 0.012 * t, 0.055], pole: [1, -0.02, 0.12], thumb: [-0.15, 0.1, -1] }, leg: { p: [0.17, 0.085, 0.07], yaw: 22, pole: [0.34, 0, 1] }, legR: { p: [-0.13, 0.085, -0.02], yaw: -16, pole: [-0.2, 0, 1] } }), hold: 'none', cam: { yaw: 0, y: 0.95, h: 2.1 } },
  flex: { mode: 'hold', sec: 3.2, pose: (t) => ({ hip: [0, 0.905, -0.03], pitch: 9, bend: 8 + 2 * t, neck: -12, shrug: 7 + 3 * t, arm: { p: [0.115, -0.31 + 0.012 * t, 0.215], pole: [1, 0.12, -0.15], thumb: [-0.35, 1, 0.3] }, leg: { p: [0.18, 0.085, 0.09], yaw: 20, pole: [0.35, 0, 1] }, legR: { p: [-0.16, 0.085, -0.06], yaw: -18, pole: [-0.3, 0, 1] } }), hold: 'none', cam: { yaw: 0, y: 0.92, h: 2.05 } },
}
export type MoveId = keyof typeof MOVES
