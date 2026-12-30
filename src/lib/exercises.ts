import raw from '../data/exercises.json'
import type { Exercise, Kind, Part } from './types'

type Row = [string, string, Part, Part[], string, string, Kind, 1 | 2 | 3, Exercise['cat']]
export const LIBRARY: Exercise[] = (raw as unknown as Row[]).map(([id, name, part, helpers, eq, move, kind, level, cat]) => ({ id, name, part, helpers, eq, move, kind, level, cat }))
const byId = new Map(LIBRARY.map((e) => [e.id, e]))

export const EQUIPMENT = ['barbell', 'dumbbell', 'cable', 'machine', 'body only', 'kettlebells', 'bands', 'e-z curl bar', 'medicine ball', 'exercise ball', 'foam roll', 'other'] as const

export function findExercise(id: string, custom: Exercise[] = []): Exercise {
  return byId.get(id) ?? custom.find((e) => e.id === id) ?? { id, name: id, part: 'chest', helpers: [], eq: 'other', move: 'idle', kind: 'weight', level: 1, cat: 'l' }
}

/** Staples first, so the list opens on what most people actually do. */
const STAPLES = new Set(`barbell-bench-press-medium-grip dumbbell-bench-press incline-dumbbell-press barbell-incline-bench-press-medium-grip machine-chest-press cable-crossover pec-deck-fly dips-chest-version pushups
wide-grip-lat-pulldown pullups bent-over-barbell-row seated-cable-rows one-arm-dumbbell-row chin-up straight-arm-pulldown chest-supported-t-bar-row
standing-military-press dumbbell-shoulder-press side-lateral-raise cable-lateral-raise front-dumbbell-raise reverse-pec-deck face-pull arnold-dumbbell-press
barbell-shrug dumbbell-shrug barbell-curl dumbbell-bicep-curl hammer-curls preacher-curl incline-dumbbell-curl concentration-curls bayesian-cable-curl
triceps-pushdown triceps-pushdown-rope-attachment ez-bar-skullcrusher overhead-cable-triceps-extension close-grip-barbell-bench-press dips-triceps-version tricep-dumbbell-kickback bench-dips
palms-up-barbell-wrist-curl-over-a-bench palms-down-wrist-curl-over-a-bench farmer-s-walk dead-hang reverse-barbell-curl
crunches plank hanging-leg-raise cable-crunch ab-wheel-rollout russian-twist hanging-knee-raise barbell-deadlift hyperextensions-back-extensions good-morning superman
barbell-hip-thrust cable-glute-kickback thigh-abductor thigh-adductor butt-lift-bridge
barbell-squat leg-press leg-extensions hack-squat front-barbell-squat bulgarian-split-squat dumbbell-lunges goblet-squat running-treadmill
romanian-deadlift lying-leg-curls seated-leg-curl-machine stiff-legged-barbell-deadlift nordic-hamstring-curl kettlebell-swing
standing-calf-raises seated-calf-raise calf-press-on-the-leg-press-machine`.split(/\s+/))
/** What to suggest for a muscle, best choice first. */
const FIRST: Record<Part, string> = {
  chest: 'barbell-bench-press-medium-grip incline-dumbbell-press cable-crossover machine-chest-press dumbbell-bench-press pec-deck-fly dips-chest-version pushups',
  back: 'wide-grip-lat-pulldown bent-over-barbell-row seated-cable-rows pullups one-arm-dumbbell-row straight-arm-pulldown',
  shoulders: 'dumbbell-shoulder-press side-lateral-raise standing-military-press face-pull reverse-pec-deck cable-lateral-raise',
  traps: 'barbell-shrug dumbbell-shrug',
  biceps: 'barbell-curl hammer-curls incline-dumbbell-curl dumbbell-bicep-curl preacher-curl concentration-curls',
  triceps: 'triceps-pushdown-rope-attachment overhead-cable-triceps-extension ez-bar-skullcrusher close-grip-barbell-bench-press bench-dips',
  forearms: 'palms-up-barbell-wrist-curl-over-a-bench palms-down-wrist-curl-over-a-bench farmer-s-walk',
  abs: 'hanging-leg-raise cable-crunch plank crunches ab-wheel-rollout',
  lowerback: 'hyperextensions-back-extensions superman',
  glutes: 'barbell-hip-thrust cable-glute-kickback butt-lift-bridge thigh-abductor',
  quads: 'barbell-squat leg-press leg-extensions bulgarian-split-squat hack-squat front-barbell-squat',
  hamstrings: 'romanian-deadlift lying-leg-curls seated-leg-curl-machine stiff-legged-barbell-deadlift',
  calves: 'standing-calf-raises seated-calf-raise calf-press-on-the-leg-press-machine',
}
export const staplesFor = (p: Part) => FIRST[p].split(' ').map((id) => byId.get(id)!).filter(Boolean)
export const isStaple = (id: string) => STAPLES.has(id)
export const missingStaples = () => [...STAPLES].filter((id) => !byId.has(id))

let how: Promise<Record<string, string[]>> | null = null
export const loadHow = () => (how ??= fetch(new URL('data/how.json', document.baseURI)).then((r) => r.json()))
