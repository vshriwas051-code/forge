import type { Move } from './moves'

const { sin, cos, PI, max, min, exp } = Math
const s3 = (x: number) => { const t = min(1, max(0, x)); return t * t * (3 - 2 * t) }
const s5 = (x: number) => { const t = min(1, max(0, x)); return t * t * t * (t * (6 * t - 15) + 10) }
/** Smooth wandering value in −1..1; different seeds never line up. */
export const drift = (t: number, seed: number) => sin(t * 0.61 + seed * 1.7) * 0.5 + sin(t * 1.13 + seed * 4.1) * 0.3 + sin(t * 1.97 + seed * 7.3) * 0.2

export interface Beat { /** position in the movement, slightly past 0 and 1 when it settles */ t: number; /** −1 lungs empty … 1 full */ breath: number; /** how hard the working muscle squeezes, 0..1 */ squeeze: number; /** 0..1 strain, for tiny shakes and the face */ effort: number }

/**
 * Turns a clock into one lifelike repetition: drive up fast out of the hard spot, squeeze,
 * lower under control, settle, breathe, go again. No two reps are exactly alike.
 */
export function beat(m: Move, clock: number): Beat {
  if (m.mode === 'cycle') { const f = clock / m.sec, t = f - Math.floor(f); return { t, breath: sin(clock * 2.6), squeeze: 0.55 + 0.45 * sin(t * PI * 2), effort: 0.3 } }
  if (m.mode === 'hold') { const t = 0.5 - 0.5 * cos((clock / m.sec) * PI * 2); return { t, breath: 1 - 2 * t, squeeze: 0.75 + 0.25 * t, effort: 0.25 } }
  const snap = m.feel === 'snap', sec = m.sec * (snap ? 1 : 1.12), rep = Math.floor(clock / sec), vary = 1 + 0.05 * drift(rep * 3.7, 2), f = clock / sec - rep
  const up = (snap ? 0.34 : 0.3) * vary, top = up + (snap ? 0.05 : 0.13), down = snap ? 0.86 : 0.93
  if (f < up) { // concentric: slow to break, quick through the middle, soft lockout
    const x = f / up, y = s5(x) * 0.55 + s3(x ** 1.25) * 0.45, hard = exp(-(((x - 0.42) / 0.22) ** 2))
    return { t: y + 0.018 * sin(max(0, x - 0.8) * 5 * PI) + hard * 0.0035 * sin(clock * 52), breath: 1 - 1.8 * s3(x * 1.2 - 0.2), squeeze: 0.35 + 0.65 * s3(x * 1.3), effort: hard }
  }
  if (f < top) { const x = (f - up) / (top - up); return { t: 1 + 0.012 * sin(x * PI) * exp(-x * 2) + 0.002 * sin(clock * 46), breath: -0.8, squeeze: 1, effort: 0.6 } }
  if (f < down) { const x = (f - top) / (down - top); return { t: 1 - (s3(x) * 0.6 + x * 0.4 * s3(x * 4) + 0.4 * x * (1 - s3(x * 4)) * s3(x * 4)) , breath: -0.8 + 1.8 * s3(x), squeeze: 1 - 0.65 * s3(x), effort: 0.25 } }
  const x = (f - down) / (1 - down); return { t: -0.016 * sin(x * PI) * (snap ? 0 : 1), breath: 1, squeeze: 0.35, effort: 0.1 }
}

/** Blinks come at uneven moments, sometimes twice in a row. Returns 0 open … 1 closed. */
export class Blink {
  private next = 1.4; private n = 1
  at(t: number) {
    const d = t - this.next
    if (d > 0.17) { this.n = (this.n * 16807) % 2147483647; const r = this.n / 2147483647; this.next = t + (r < 0.16 ? 0.12 : 1.7 + r * 3.6) }
    return d < 0 ? 0 : d < 0.06 ? s3(d / 0.06) : 1 - s3((d - 0.06) / 0.11)
  }
}

/** A value that chases its target with weight, used for the head, the bar and a ponytail. */
export class Spring {
  x = 0; private v = 0
  constructor(private k = 90, private c = 11) {}
  step(goal: number, dt: number) { const n = max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.k * (goal - this.x) - this.c * this.v) * h; this.x += this.v * h } return this.x }
  reset(x = 0) { this.x = x; this.v = 0 }
}
