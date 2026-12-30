import { add, diff } from './date'
import { findExercise } from './exercises'
import { PARTS, type Data, type Day, type Exercise, type Part } from './types'
import type { BodyShape } from '../three/shape'

/**
 * Muscle development, 0..1 per muscle group, replayed from the training log one day at a time.
 * Nothing here is stored: edit or delete a workout and the figure follows.
 *
 *  growth   Δ = GAIN · (1 − e^(−sets/6)) · (1 − dev) · overload
 *  decline  after GRACE days without training a muscle it drifts back towards its base level
 *
 * It is a motivation model shaped like the literature (diminishing returns per set, little loss in
 * the first week or two off). It does not measure real muscle.
 */
export const START = [0.3, 0.46, 0.62]
export const GAIN = 0.017
export const GRACE = 10
export const LOSS = 0.0035
const N = PARTS.length
const IDX = Object.fromEntries(PARTS.map((p, i) => [p, i])) as Record<Part, number>

/** Estimated one-rep max (Epley). */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + Math.min(reps, 15) / 30))

function dailySets(day: Day | undefined, custom: Exercise[], best: Map<string, { v: number; d: string }>, date: string) {
  const s = new Float32Array(N)
  for (const e of day?.ex ?? []) {
    const x = findExercise(e.id, custom)
    if (x.cat === 's' || !e.sets.length) continue
    let q = 0
    for (const [a, b] of e.sets) q += x.kind === 'cardio' ? Math.min(2, a / 20) : x.kind === 'time' ? Math.min(1, b / 45) : b >= 1 ? Math.min(1, 0.4 + b / 10) : 0
    if (x.kind === 'weight') {
      const top = Math.max(...e.sets.map(([a, b]) => e1rm(a, b))), prev = best.get(e.id)
      if (prev && top > 0 && diff(prev.d, date) < 60) q *= top > prev.v ? 1.25 : top < prev.v * 0.85 ? 0.85 : 1
      if (!prev || top >= prev.v || diff(prev.d, date) >= 60) best.set(e.id, { v: top, d: date })
    }
    s[IDX[x.part]] += q
    for (const h of x.helpers) s[IDX[h]] += q * 0.35
  }
  return s
}

export interface Timeline { from: string; days: Float32Array[] }

export function timeline(d: Pick<Data, 'profile' | 'days' | 'custom'>, until: string): Timeline {
  const base = START[d.profile?.level ?? 0], logged = Object.keys(d.days).filter((k) => d.days[k].ex.length).sort()
  const started = d.profile?.started ?? until, from = logged[0] && logged[0] < started ? logged[0] : started
  const dev = new Float32Array(N).fill(base), last = new Int32Array(N).fill(0), floor = base * 0.75
  const best = new Map<string, { v: number; d: string }>(), out: Float32Array[] = [dev.slice()]
  const n = Math.max(0, diff(from, until))
  for (let i = 0; i <= n; i++) {
    const date = add(from, i), s = dailySets(d.days[date], d.custom, best, date)
    for (let g = 0; g < N; g++) {
      if (s[g] > 0.3) { dev[g] += GAIN * (1 - Math.exp(-s[g] / 6)) * (1 - dev[g]); last[g] = i }
      else if (i - last[g] > GRACE) dev[g] -= LOSS * Math.max(0, dev[g] - floor)
    }
    out.push(dev.slice())
  }
  return { from, days: out } // days[0] is before the first day, days[i + 1] is the evening of day i
}

export const devOn = (t: Timeline, date: string) => t.days[Math.min(t.days.length - 1, Math.max(0, diff(t.from, date) + 1))]
export const mean = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length }

/** Last known body weight on a date (first entry if earlier). */
export function weightOn(weights: Record<string, number>, date: string): number {
  let best = '', first = ''
  for (const k in weights) { if (k <= date && k > best) best = k; if (!first || k < first) first = k }
  return weights[best || first] ?? 70
}

/** 0 lean … 1 heavy. The same scale weight reads leaner when more of it is muscle. */
export function softness(kg: number, cm: number, dev: number, sex: 'male' | 'female') {
  const bmi = kg / (cm / 100) ** 2
  return Math.min(1, Math.max(0, 0.42 + (bmi - (sex === 'male' ? 22.4 : 21.6) - (dev - 0.4) * 9) * 0.055))
}

/** Stretches development into the shape range, so a few months of work can be seen and not just read. */
export const visible = (d: number) => Math.min(1.12, Math.max(0.05, 0.36 + (d - 0.34) * 1.6))

export function shapeOn(d: Pick<Data, 'profile' | 'weights'>, t: Timeline, date: string): BodyShape {
  const p = d.profile!, dev = devOn(t, date)
  return { sex: p.sex, age: Math.max(14, Number(date.slice(0, 4)) - p.born), fat: softness(weightOn(d.weights, date), p.height, mean(dev), p.sex), muscles: Array.from(dev, visible) }
}
