import { describe, expect, it } from 'vitest'
import { add, key, monday, weekday } from '../src/lib/date'
import { findExercise, LIBRARY, missingStaples, staplesFor } from '../src/lib/exercises'
import { devOn, e1rm, shapeOn, softness, timeline } from '../src/lib/growth'
import { plates, showWeight } from '../src/lib/plates'
import { coverage, dayIndex, move, nextUp, own, planOn, preset, PRESETS, setLoop, suggest, withExercise, withParts } from '../src/lib/split'
import { FIELDS, readBackup, snapshot, useStore } from '../src/lib/store'
import { act, redo, undo, useUndo, watch } from '../src/lib/undo'
import { lastTime, mark, records, span, streak, summarise } from '../src/lib/stats'
import { PARTS, type Data, type Day } from '../src/lib/types'
import pictures from '../src/assets/moves.json'
import { Blink, beat } from '../src/three/motion'
import { MOVES, poseAt, type Move } from '../src/three/moves'

const START = '2026-01-05' // a Monday
const base = (days: Record<string, Day> = {}): Data => ({
  prefs: { theme: 'light', text: 'm', calm: false, saver: false, haptics: true, autoRest: true, awake: true }, v: 1, lang: 'en', unit: 'kg', rest: 90, figureName: '', custom: [], days, weights: { [START]: 75 }, split: preset('ppl'), mine: [], old: [],
  look: { skin: '', hair: 'bald', hairColor: '', outfit: 'tee', beard: 'none' }, profile: { name: 'T', sex: 'male', born: 2000, height: 178, level: 0, started: START },
})
const bench = (kg: number, n = 5): Day => ({ gym: true, ex: [{ id: 'barbell-bench-press-medium-grip', sets: Array.from({ length: n }, () => [kg, 8] as [number, number]) }] })
const C = PARTS.indexOf('chest'), Q = PARTS.indexOf('quads'), T = PARTS.indexOf('triceps')
const every = (n: number, step: number, f = (i: number) => bench(60 + i)) => Object.fromEntries(Array.from({ length: n }, (_, i) => [add(START, i * step), f(i)]))

describe('dates', () => {
  it('weeks start on Monday and survive month ends', () => { expect(weekday(START)).toBe(0); expect(monday('2026-01-11')).toBe(START); expect(add('2026-02-28', 1)).toBe('2026-03-01'); expect(key(new Date(2026, 0, 5, 23, 59))).toBe(START) })
  it('spans cover whole periods', () => { expect(span('month', -1, '2026-03-31')).toEqual({ from: '2026-02-01', to: '2026-02-28' }); expect(span('week', 0, '2026-01-07')).toEqual({ from: START, to: '2026-01-11' }); expect(span('year', -1, '2026-06-01').from).toBe('2025-01-01') })
})

describe('muscle development', () => {
  it('grows the trained muscle, helpers less, others not at all', () => {
    const t = timeline(base(every(8, 3)), add(START, 22)), a = t.days[0], b = devOn(t, add(START, 22))
    expect(b[C]).toBeGreaterThan(a[C] + 0.04); expect(b[T] - a[T]).toBeLessThan(b[C] - a[C]); expect(b[T]).toBeGreaterThan(a[T]); expect(b[Q]).toBeLessThanOrEqual(a[Q])
  })
  it('shrinks after a long break but not in the first week', () => {
    const end = add(START, 21), t = timeline(base(every(8, 3)), add(START, 80))
    expect(devOn(t, add(end, 7))[C]).toBeCloseTo(devOn(t, end)[C], 6); expect(devOn(t, add(end, 50))[C]).toBeLessThan(devOn(t, end)[C] - 0.01)
  })
  it('stays inside 0..1 over years of training', () => { const t = timeline(base(every(700, 2)), add(START, 1400)); const v = devOn(t, add(START, 1400))[C]; expect(v).toBeGreaterThan(0.85); expect(v).toBeLessThan(1) })
  it('follows edits: removing a workout removes its growth', () => { expect(devOn(timeline(base({}), START), START)[C]).toBe(devOn(timeline(base({ [START]: { gym: true, ex: [] } }), START), START)[C]) })
  it('weight gain softens the figure, muscle at the same weight leans it out', () => { expect(softness(95, 178, 0.4, 'male')).toBeGreaterThan(softness(72, 178, 0.4, 'male')); expect(softness(80, 178, 0.8, 'male')).toBeLessThan(softness(80, 178, 0.3, 'male')) })
  it('height never changes the shape inputs over time', () => { const d = base(every(8, 3)), t = timeline(d, add(START, 30)); const s = shapeOn(d, t, add(START, 30)); expect(s.muscles).toHaveLength(13); expect(s.age).toBe(26) })
})

describe('progress', () => {
  it('counts sessions, planned days, sets and volume', () => {
    const s = summarise(base({ [START]: bench(60), [add(START, 1)]: { gym: true, ex: [] } }), 'week', 0, add(START, 3))
    expect(s).toMatchObject({ sessions: 2, planned: 4, sets: 5, volume: 2400 }); expect(s.buckets).toHaveLength(7); expect(s.parts.chest).toBe(5)
  })
  it('a year has twelve bars', () => expect(summarise(base(), 'year', 0, '2026-06-10').buckets).toHaveLength(12))
  it('rest days keep a streak, missed days end it', () => {
    const d = Object.fromEntries([0, 1, 2, 3, 4, 5, 7].map((i) => [add(START, i), bench(60)]))
    expect(streak(base(d), add(START, 7))).toBe(7); expect(streak(base(d), add(START, 8))).toBe(7); expect(streak(base(d), add(START, 9))).toBe(0)
    expect(mark(base(d), add(START, 6), add(START, 9))).toBe('rest'); expect(mark(base(d), add(START, 8), add(START, 9))).toBe('missed')
  })
  it('an explicit "no" beats logged data', () => expect(mark(base({ [START]: { gym: false, ex: [] } }), START, START)).toBe('missed'))
  it('finds the last session and the record', () => { const d = every(3, 3), x = LIBRARY.find((e) => e.id === 'barbell-bench-press-medium-grip')!; expect(lastTime(d, x.id, add(START, 6))?.date).toBe(add(START, 3)); expect(records(d, x)).toBeCloseTo(e1rm(62, 8)) })
})

describe('weights', () => {
  it('loads the bar like a gym does', () => { expect(plates(100, 'kg').plates).toEqual([25, 15]); expect(plates(62.5, 'kg').plates).toEqual([20, 1.25]); expect(plates(225, 'lb').plates).toEqual([45, 45]); expect(plates(15, 'kg').plates).toEqual([]) })
  it('round-trips pounds without drift', () => expect(showWeight(135 / 2.2046226218, 'lb')).toBe('135'))
})

describe('library', () => {
  it('is complete: every exercise has a movement, a picture and a muscle', () => {
    expect(LIBRARY.length).toBeGreaterThan(900); expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length)
    for (const e of LIBRARY) { expect(MOVES[e.move], e.name).toBeTruthy(); expect((pictures.at as Record<string, number>)[`${e.move}|${e.eq}`], e.name).toBeTypeOf('number'); expect(PARTS).toContain(e.part) }
  })
  it('has every staple it promises to list first', () => expect(missingStaples()).toEqual([]))
  it('poses are finite for the whole cycle', () => { for (const [id, m] of Object.entries(MOVES)) for (const t of [0, 0.3, 0.5, 1]) expect(JSON.stringify(m.pose(t)), id).not.toMatch(/null/) })
  it('split presets cover seven days', () => { for (const p of PRESETS) expect(preset(p).days).toHaveLength(7) })
})

describe('languages', () => {
  it('translate every text and keep every placeholder', async () => {
    const all = await Promise.all(['en', 'hi', 'kn', 'ta', 'te'].map(async (l) => [l, (await import(`../src/i18n/${l}.json`)).default] as [string, Record<string, string>]))
    const en = all[0][1]
    for (const [l, d] of all) for (const k in en) if (!k.endsWith('_1')) { expect(d[k], `${l}.${k}`).toBeTruthy(); expect((d[k].match(/\{\w+\}/g) ?? []).sort(), `${l}.${k}`).toEqual((en[k].match(/\{\w+\}/g) ?? []).sort()) }
  })
})

describe('movement', () => {
  const at = (mode: 'rep' | 'cycle' | 'hold', feel?: 'snap') => ({ mode, feel, sec: 3, pose: () => ({}) }) as unknown as Move
  it('moves smoothly from rep to rep, without jumps', () => {
    for (const m of [at('rep'), at('rep', 'snap'), at('hold')]) {
      let last = beat(m, 0)
      for (let i = 1; i < 60 * 30; i++) { const b = beat(m, i / 60); expect(Math.abs(b.t - last.t)).toBeLessThan(0.075); expect(Math.abs(b.breath - last.breath)).toBeLessThan(0.45); expect(b.t).toBeGreaterThan(-0.05); expect(b.t).toBeLessThan(1.05); last = b }
    }
  })
  it('lifts faster than it lowers', () => {
    let up = 0, down = 0
    for (let i = 1; i < 600; i++) { const d = beat(at('rep'), i / 60).t - beat(at('rep'), (i - 1) / 60).t; if (d > 0.004) up++; if (d < -0.004) down++ }
    expect(down).toBeGreaterThan(up * 1.3)
  })
  it('blinks every few seconds and always opens again', () => {
    const b = new Blink(); let shut = 0, was = false
    for (let i = 0; i < 60 * 60; i++) { const c = b.at(i / 60); expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); if (c > 0.8 && !was) shut++; was = c > 0.8 }
    expect(shut).toBeGreaterThan(9); expect(shut).toBeLessThan(40)
  })
  it('has a finite pose for every exercise, all the way through', () => {
    const flat = (o: unknown): number[] => typeof o === 'number' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(flat) : []
    for (const [id, m] of Object.entries(MOVES)) for (const eq of ['barbell', 'dumbbell', 'body only']) for (const t of [-0.02, 0, 0.3, 0.7, 1, 1.02]) expect(flat(poseAt(m, t, eq)).every(Number.isFinite), `${id} ${eq} ${t}`).toBe(true)
  })
})

describe('your own split', () => {
  const loop = { ...own('3 on, 1 off', undefined, START), days: [preset('ppl').days[0], preset('ppl').days[1], preset('ppl').days[2], preset('ppl').days[6]] }
  it('repeats in a cycle of any length, forwards and backwards', () => {
    expect([0, 1, 2, 3, 4, 7, 8].map((n) => dayIndex(loop, add(START, n)))).toEqual([0, 1, 2, 3, 0, 3, 0]); expect(dayIndex(loop, add(START, -1))).toBe(3)
    expect(planOn({ split: loop }, add(START, 7)).parts).toEqual([]); expect(mark({ ...base(), split: loop }, add(START, 7), add(START, 9))).toBe('rest'); expect(mark({ ...base(), split: loop }, add(START, 6), add(START, 9))).toBe('missed')
  })
  it('copies are independent of the original', () => { const a = preset('ppl'), b = own('x', a); b.days[0].parts.push('abs'); expect(a.days[0].parts).not.toContain('abs'); expect(preset('ppl').days[0].parts).not.toContain('abs'); expect(b.id).not.toBe(own('x', a).id) })
  it('switches between weeks and cycles', () => { const s = setLoop(own('x', preset('ppl')), START, 5); expect(s.days).toHaveLength(5); expect(s.start).toBe(START); const w = setLoop(s, null); expect(w.days).toHaveLength(7); expect('start' in w).toBe(false) })
  it('past days keep the plan they had', () => {
    const d = { ...base(), split: preset('full'), old: [{ until: add(START, 6), split: preset('ppl') }] }
    expect(planOn(d, add(START, 1)).label).toBe('pull'); expect(planOn(d, add(START, 8)).parts).toEqual([]); expect(mark(d, add(START, 1), add(START, 20))).toBe('missed'); expect(mark(d, add(START, 8), add(START, 20))).toBe('rest')
  })
  it('counts how often each muscle is trained per week', () => { const c = coverage(preset('ppl')); expect(c.times.chest).toBe(2); expect(c.missing).toEqual(['abs', 'lowerback']); expect(coverage(loop).times.chest).toBeCloseTo(7 / 4) })
  it('keeps muscles and exercises in step', () => {
    let d = withExercise({ label: 'rest', parts: [] }, findExercise('barbell-squat')); expect(d.parts).toEqual(['quads']); expect(d.label).toBe(''); expect(d.ex).toEqual([{ id: 'barbell-squat', sets: 3, reps: 8 }])
    d = withParts(d, ['chest']); expect(d.ex).toBeUndefined(); expect(withExercise(withExercise(d, findExercise('pushups')), findExercise('pushups')).ex).toEqual([])
  })
  it('knows a good exercise for every muscle', () => { for (const p of PARTS) { const s = staplesFor(p); expect(s.length, p).toBeGreaterThan(1); for (const x of s) expect(x.part, x.id).toBe(p) } })
  it('suggests real exercises for exactly the muscles of the day, and varies them', () => {
    for (const p of PRESETS) preset(p).days.forEach((d, i) => { const ex = suggest(preset(p), i); expect(new Set(ex.map((e) => e.id)).size).toBe(ex.length); expect(new Set(ex.map((e) => findExercise(e.id).part))).toEqual(new Set(d.parts)); expect(ex.length).toBeLessThanOrEqual(10) })
    const s = preset('ppl'); s.days[0].ex = suggest(s, 0); expect(suggest(s, 3)[0].id).not.toBe(s.days[0].ex[0].id)
  })
  it('leads from one planned exercise to the next and back to skipped ones', () => {
    const plan = { label: '', parts: [], ex: ['a', 'b', 'c'].map((id) => ({ id, sets: 2, reps: 8 })) }, done = (o: Record<string, number>): Day => ({ ex: Object.entries(o).map(([id, n]) => ({ id, sets: Array(n).fill([10, 8]) })) })
    expect(nextUp(plan)?.id).toBe('a'); expect(nextUp(plan, done({ a: 2 }), 'a')?.id).toBe('b'); expect(nextUp(plan, done({ a: 1, c: 2 }), 'c')?.id).toBe('a'); expect(nextUp(plan, done({ a: 2, b: 2, c: 2 }), 'c')).toBeUndefined()
  })
  it('moves days', () => { expect(move([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]) })
})

describe('undo', () => {
  const S = () => useStore.getState(), data = () => JSON.stringify(snapshot(S())), today = key(); let on = false
  const fresh = () => { useStore.setState({ ...base(), profile: { ...base().profile!, started: add(today, -20) }, loaded: true }); if (!on) { watch(); on = true } useUndo.setState({ past: [], future: [], bar: null }) }
  it('takes back and repeats every kind of change', () => {
    fresh(); const start = data(), steps: (() => void)[] = [
      () => S().addSets(today, 'pushups', [0, 12], 2), () => S().editSet(today, 'pushups', 0, null), () => S().weigh(today, 70), () => S().day(today, (d) => ({ ...d, gym: false })),
      () => S().saveSplit(own('Mine', preset('ul'))), () => S().follow(S().mine[0]), () => S().saveSplit({ ...S().split, name: 'Other' }), () => S().dropSplit(S().mine[0].id!), () => S().set({ unit: 'lb' }), () => S().replace({ ...base(), figureName: 'B' }),
    ]
    const seen = steps.map((f, i) => { act('u_split', { n: i }); f(); return data() }); expect(useUndo.getState().past).toHaveLength(steps.length)
    for (let i = steps.length - 1; i >= 0; i--) { expect(data()).toBe(seen[i]); expect(undo()).toBe(true) } expect(data()).toBe(start); expect(undo()).toBe(false)
    for (const want of seen) { expect(redo()).toBe(true); expect(data()).toBe(want) } expect(redo()).toBe(false)
  })
  it('a new change clears what could be repeated', () => { fresh(); S().weigh(today, 70); undo(); act('u_weight'); S().weigh(today, 71); expect(useUndo.getState().future).toHaveLength(0) })
  it('typing a name is one step', () => { fresh(); const before = data(); for (const n of ['A', 'Ab', 'Abs']) { act('u_name', undefined, { group: 'name' }); S().set({ figureName: n }) } expect(useUndo.getState().past).toHaveLength(1); undo(); expect(data()).toBe(before) })
  it('changing the plan today leaves yesterday alone, once', () => {
    fresh(); S().follow(preset('full')); S().follow(preset('ul')); expect(S().old).toHaveLength(1); expect(S().old[0].until).toBe(add(today, -1)); expect(planOn(S(), add(today, -1)).label).toBe(preset('ppl').days[weekday(add(today, -1))].label)
  })
  it('deleting the split in use falls back to another', () => { fresh(); const m = own('Mine', preset('ul')); S().saveSplit(m, true); expect(S().split.id).toBe(m.id); S().dropSplit(m.id!); expect(S().split.preset).toBe('ppl'); expect(S().mine).toEqual([]) })
  it('reads version 1.1 backups and refuses broken splits', () => {
    const v11 = { ...base(), split: { preset: 'custom', days: preset('ul').days } } as Partial<Data>; delete v11.mine; delete v11.old
    const d = readBackup(JSON.parse(JSON.stringify(v11)))!; expect(d.split.id).toBeTruthy(); expect(d.mine).toHaveLength(1); expect(d.old).toEqual([])
    expect(readBackup({ ...base(), split: { preset: 'x', days: [] } })).toBeNull(); expect(readBackup({ ...base(), mine: [{ days: 4 }] })).toBeNull(); expect(FIELDS).toContain('mine')
  })
})
