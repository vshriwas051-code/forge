import { diff, weekday } from './date'
import { findExercise, staplesFor } from './exercises'
import { PARTS, type Data, type Day, type Exercise, type Part, type Planned, type Split, type SplitDay } from './types'

type D = [string, Part[]]
const PUSH: D = ['push', ['chest', 'shoulders', 'triceps']], PULL: D = ['pull', ['back', 'traps', 'biceps', 'forearms']], LEGS: D = ['legs', ['quads', 'hamstrings', 'glutes', 'calves']], REST: D = ['rest', []]
const UPPER: D = ['upper', ['chest', 'back', 'shoulders', 'biceps', 'triceps']], LOWER: D = ['lower', ['quads', 'hamstrings', 'glutes', 'calves', 'abs']]
const FULL: D = ['full', ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'abs']]
const PRE: Record<string, D[]> = {
  ppl: [PUSH, PULL, LEGS, PUSH, PULL, LEGS, REST],
  bro: [['chest', ['chest', 'abs']], ['back', ['back', 'traps', 'lowerback']], ['shoulders', ['shoulders', 'abs']], ['arms', ['biceps', 'triceps', 'forearms']], LEGS, REST, REST],
  ul: [UPPER, LOWER, REST, UPPER, LOWER, REST, REST],
  full: [FULL, REST, FULL, REST, FULL, REST, REST],
  arnold: [['chestback', ['chest', 'back']], ['shoulderarms', ['shoulders', 'biceps', 'triceps']], LEGS, ['chestback', ['chest', 'back']], ['shoulderarms', ['shoulders', 'biceps', 'triceps']], LEGS, REST],
}
export const PRESETS = Object.keys(PRE)
const day = ([label, parts]: D): SplitDay => ({ label, parts: [...parts] })
export const preset = (id: string): Split => ({ preset: id, days: PRE[id].map(day) })

/** One tap fills a day with these. */
export const QUICK: SplitDay[] = [PUSH, PULL, LEGS, UPPER, LOWER, FULL, ['arms', ['biceps', 'triceps', 'forearms']] as D, REST].map(day)
export const rest = (): SplitDay => day(REST)
export const MAX_DAYS = 14

const newId = () => `s${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
/** An editable split of your own, optionally starting from a copy. */
export function own(name: string, from?: Split, start?: string): Split {
  const days = from ? from.days.map((d) => ({ ...d, parts: [...d.parts], ...(d.ex ? { ex: d.ex.map((e) => ({ ...e })) } : {}) })) : Array.from({ length: start ? 4 : 7 }, rest), loop = from ? from.start : start
  return { preset: 'custom', id: newId(), name, days, ...(loop ? { start: loop } : {}) }
}

export const dayIndex = (s: Split, date: string) => { if (!s.start) return weekday(date); const n = s.days.length; return ((diff(s.start, date) % n) + n) % n }
/** What was, is or will be planned on a date. */
export function planOn(d: Pick<Data, 'split'> & Partial<Pick<Data, 'old'>>, date: string): SplitDay {
  const s = d.old?.find((o) => date <= o.until)?.split ?? d.split
  return s.days[dayIndex(s, date)] ?? rest()
}
export const trainingDays = (s: Split) => s.days.filter((q) => q.parts.length).length

/** Switches between fixed weekdays and a loop of 2 to 14 days, or changes the length of the loop. */
export function setLoop(s: Split, start: string | null, length = s.days.length): Split {
  const n = start ? Math.max(2, Math.min(MAX_DAYS, length)) : 7, days = s.days.slice(0, n)
  while (days.length < n) days.push(rest())
  const { start: _, ...rest_ } = s; void _
  return start ? { ...rest_, days, start } : { ...rest_, days }
}
export function move<T>(list: T[], from: number, to: number) { const a = [...list], [x] = a.splice(from, 1); a.splice(to, 0, x); return a }

/** How often each muscle is trained, and with how many planned sets, in an average week. */
export function coverage(s: Split, custom: Exercise[] = []) {
  const k = 7 / s.days.length, times = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<Part, number>, sets = { ...times }
  for (const d of s.days) { for (const p of d.parts) times[p] += k; for (const e of d.ex ?? []) sets[findExercise(e.id, custom).part] += e.sets * k }
  return { times, sets, missing: PARTS.filter((p) => !times[p]) }
}

export const target = (x: Exercise): Planned => ({ id: x.id, sets: x.kind === 'cardio' ? 1 : 3, reps: x.kind === 'cardio' ? 20 : x.kind === 'time' ? 40 : x.eq === 'barbell' ? 8 : 10 })
/** Changing muscles keeps the plan honest: exercises of a removed muscle go with it. */
export function withParts(d: SplitDay, parts: Part[], custom: Exercise[] = []): SplitDay {
  const keep = d.ex?.filter((e) => parts.includes(findExercise(e.id, custom).part)); const { ex: _, ...bare } = d; void _
  return { ...bare, parts: [...parts], ...(keep?.length ? { ex: keep } : {}) }
}
export function withExercise(d: SplitDay, x: Exercise): SplitDay {
  const has = d.ex?.some((e) => e.id === x.id), ex = has ? d.ex!.filter((e) => e.id !== x.id) : [...(d.ex ?? []), target(x)]
  return { ...d, label: d.parts.length ? d.label : '', parts: has || d.parts.includes(x.part) ? d.parts : [...d.parts, x.part], ex }
}
/** Fills a day with staples for its muscles, preferring ones the rest of the split does not use yet. */
export function suggest(s: Split, i: number, custom: Exercise[] = []): Planned[] {
  const d = s.days[i], n = d.parts.length, used = new Map<string, number>(), have = d.ex ?? []
  s.days.forEach((q, j) => { if (j !== i) for (const e of q.ex ?? []) used.set(e.id, (used.get(e.id) ?? 0) + 1) })
  const want = (p: Part) => (n >= 6 ? 1 : p === 'chest' || p === 'back' || p === 'quads' ? (n > 3 ? 2 : 3) : p === 'shoulders' || p === 'biceps' || p === 'triceps' || p === 'hamstrings' ? 2 : 1)
  const out = [...have]
  for (const p of d.parts) {
    let left = want(p) - have.filter((e) => findExercise(e.id, custom).part === p).length
    for (const x of staplesFor(p).map((e, k) => [(used.get(e.id) ?? 0) * 100 + k, e] as const).sort((a, b) => a[0] - b[0])) { if (left <= 0) break; if (!out.some((e) => e.id === x[1].id)) { out.push(target(x[1])); left-- } }
  }
  return out
}

/** Planned exercises of a day with how many sets are already done. */
export function progress(plan: SplitDay, done?: Day) { return (plan.ex ?? []).map((e) => { const n = done?.ex.find((q) => q.id === e.id)?.sets.length ?? 0; return { ...e, n, ok: n >= e.sets } }) }
/** The next unfinished exercise after this one, wrapping round to any that were skipped. */
export function nextUp(plan: SplitDay, done?: Day, after?: string) {
  const list = progress(plan, done), i = list.findIndex((e) => e.id === after)
  return [...list.slice(i + 1), ...list.slice(0, Math.max(0, i))].find((e) => !e.ok && e.id !== after)
}
