import { add, diff, key, monday, parse, weekday } from './date'
import { findExercise } from './exercises'
import { e1rm } from './growth'
import { planOn } from './split'
import { PARTS, type Data, type Day, type Exercise, type Part } from './types'

export type Range = 'week' | 'month' | 'year'
export type Mark = 'done' | 'missed' | 'rest' | 'open' | 'future' | 'none'

export const attended = (d?: Day) => d?.gym ?? !!d?.ex.some((e) => e.sets.length)
export const setCount = (d?: Day) => d?.ex.reduce((n, e) => n + e.sets.length, 0) ?? 0
export function volume(d: Day | undefined, custom: Exercise[] = []) {
  let v = 0
  for (const e of d?.ex ?? []) { const k = findExercise(e.id, custom).kind; if (k === 'weight' || k === 'reps') for (const [a, b] of e.sets) v += a * b }
  return v
}

export function mark(data: Pick<Data, 'days' | 'split' | 'profile'> & Partial<Pick<Data, 'old'>>, date: string, today = key()): Mark {
  const d = data.days[date]
  if (attended(d)) return 'done'
  if (date > today) return 'future'
  if (data.profile && date < data.profile.started) return 'none'
  if (!planOn(data, date).parts.length) return 'rest'
  return date === today && d?.gym === undefined ? 'open' : 'missed'
}

/** Training days in a row. Planned rest days keep the streak alive, today only counts once done. */
export function streak(data: Pick<Data, 'days' | 'split' | 'profile'> & Partial<Pick<Data, 'old'>>, today = key()) {
  let n = 0
  for (let k = today, i = 0; i < 1500; k = add(k, -1), i++) {
    const m = mark(data, k, today)
    if (m === 'done') n++
    else if (m === 'missed' || m === 'none') break
  }
  return n
}

export function span(range: Range, offset: number, today = key()): { from: string; to: string } {
  const t = parse(today)
  if (range === 'week') { const m = add(monday(today), offset * 7); return { from: m, to: add(m, 6) } }
  if (range === 'month') { const a = new Date(t.getFullYear(), t.getMonth() + offset, 1, 12), b = new Date(t.getFullYear(), t.getMonth() + offset + 1, 0, 12); return { from: key(a), to: key(b) } }
  const y = t.getFullYear() + offset; return { from: `${y}-01-01`, to: `${y}-12-31` }
}

export interface Bucket { from: string; to: string; sessions: number; sets: number; volume: number }
export interface Summary { sessions: number; planned: number; sets: number; volume: number; minutes: number; buckets: Bucket[]; parts: Record<Part, number> }

export function summarise(data: Pick<Data, 'days' | 'split' | 'custom' | 'profile'> & Partial<Pick<Data, 'old'>>, range: Range, offset: number, today = key(), limit = '9999'): Summary {
  const { from, to } = span(range, offset, today), buckets: Bucket[] = [], parts = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>
  const out: Summary = { sessions: 0, planned: 0, sets: 0, volume: 0, minutes: 0, buckets, parts }
  for (let k = from; k <= to && k <= limit; k = add(k, 1)) {
    const start = range === 'week' || (range === 'month' && (k === from || weekday(k) === 0)) || (range === 'year' && k.endsWith('-01'))
    if (start) buckets.push({ from: k, to: k, sessions: 0, sets: 0, volume: 0 })
    const b = buckets[buckets.length - 1], d = data.days[k]; b.to = k
    if (k <= today && (!data.profile || k >= data.profile.started) && planOn(data, k).parts.length) out.planned++
    if (!attended(d)) continue
    const s = setCount(d), v = volume(d, data.custom)
    out.sessions++; b.sessions++; out.sets += s; b.sets += s; out.volume += v; b.volume += v
    if (d.start && d.end) out.minutes += Math.min(240, Math.max(0, (d.end - d.start) / 60000))
    for (const e of d.ex) { const x = findExercise(e.id, data.custom); parts[x.part] += e.sets.length }
  }
  return out
}

/** Most recent earlier session of an exercise. */
export function lastTime(days: Record<string, Day>, id: string, before: string): { date: string; sets: [number, number][] } | null {
  let best = ''
  for (const k in days) if (k < before && k > best && days[k].ex.some((e) => e.id === id && e.sets.length)) best = k
  return best ? { date: best, sets: days[best].ex.find((e) => e.id === id)!.sets } : null
}

export const lastWorkout = (days: Record<string, Day>, before: string) => Object.keys(days).filter((k) => k < before && setCount(days[k])).sort().pop()

/** Score used to compare sets: estimated max for weights, reps or seconds otherwise. */
export const score = (x: Exercise, [a, b]: [number, number]) => (x.kind === 'weight' ? e1rm(a, b) : x.kind === 'cardio' ? a : b + a)

export function records(days: Record<string, Day>, x: Exercise, before = '9999') {
  let best = 0
  for (const k in days) if (k < before) for (const e of days[k].ex) if (e.id === x.id) for (const s of e.sets) best = Math.max(best, score(x, s))
  return best
}
export function strengthLine(days: Record<string, Day>, x: Exercise) {
  return Object.keys(days).sort().flatMap((k) => { const e = days[k].ex.find((q) => q.id === x.id && q.sets.length); return e ? [{ date: k, v: Math.max(...e.sets.map((s) => score(x, s))) }] : [] })
}
export function mostTrained(days: Record<string, Day>) {
  const n = new Map<string, number>()
  for (const k in days) for (const e of days[k].ex) if (e.sets.length) n.set(e.id, (n.get(e.id) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1]).map(([id]) => id)
}
export const daysAgo = (date: string, today = key()) => diff(date, today)
