import type { Look } from '../three/look'

export const PARTS = ['chest', 'back', 'shoulders', 'traps', 'biceps', 'triceps', 'forearms', 'abs', 'lowerback', 'glutes', 'quads', 'hamstrings', 'calves'] as const
export type Part = (typeof PARTS)[number]
export type Kind = 'weight' | 'reps' | 'time' | 'cardio'
export type Lang = 'en' | 'hi' | 'kn' | 'ta' | 'te'

export interface Exercise { id: string; name: string; part: Part; helpers: Part[]; eq: string; move: string; kind: Kind; level: 1 | 2 | 3; cat: 'l' | 's' | 'c' | 'p'; custom?: boolean }

/** weight: [kg, reps] · reps: [added kg, reps] · time: [added kg, seconds] · cardio: [minutes, km] */
export type SetEntry = [number, number]
export interface LoggedExercise { id: string; sets: SetEntry[] }
export interface Day { gym?: boolean; ex: LoggedExercise[]; label?: string; parts?: Part[]; start?: number; end?: number }

export interface Profile { name: string; sex: 'male' | 'female'; born: number; height: number; level: 0 | 1 | 2; started: string }
/** An exercise you intend to do that day. `reps` is seconds for holds and minutes for cardio. */
export interface Planned { id: string; sets: number; reps: number }
export interface SplitDay { label: string; parts: Part[]; ex?: Planned[] }
/**
 * Ready-made plans only have a `preset`; your own have an `id` and a `name` as well.
 * Without `start` there are seven days, Monday first. With it the days repeat in a loop and day 1 falls on that date.
 */
export interface Split { preset: string; days: SplitDay[]; id?: string; name?: string; start?: string }
/** What the plan used to be, up to and including a date, so past days keep the plan they had. */
export interface OldPlan { until: string; split: Split }

/** How the app looks and behaves. Not part of undo. */
export interface Prefs {
  theme: 'light' | 'dark' | 'auto'; text: 's' | 'm' | 'l'; calm: boolean; saver: boolean
  haptics: boolean; autoRest: boolean; awake: boolean
}

export interface Data {
  prefs: Prefs
  v: 1
  lang: Lang; unit: 'kg' | 'lb'; rest: number
  profile: Profile | null; look: Look; figureName: string
  split: Split; mine: Split[]; old: OldPlan[]; days: Record<string, Day>; weights: Record<string, number>; custom: Exercise[]
}
