import { Preferences } from '@capacitor/preferences'
import { create } from 'zustand'
import { currentSkin } from '../three/look'
import { add, key } from './date'
import { own, preset } from './split'
import type { Data, Day, Exercise, Lang, Part, Prefs, SetEntry, Split, SplitDay } from './types'

/** The app's first name lives on here, so data saved before the rename still opens. */
const KEY = 'loha.data.v1'
const LANGS: Lang[] = ['en', 'hi', 'kn', 'ta', 'te']
const guess = () => { const l = (navigator.language || 'en').slice(0, 2) as Lang; return LANGS.includes(l) ? l : 'en' }

export const blank = (): Data => ({
  v: 1, lang: guess(), unit: 'kg', rest: 90, profile: null, figureName: '',
  prefs: { theme: 'light', text: 'm', calm: false, saver: false, haptics: true, autoRest: true, awake: true },
  look: { skin: '#935f42', hair: 'fade', hairColor: '#0d0b0b', outfit: 'shorts', beard: 'none' },
  split: preset('ppl'), mine: [], old: [], days: {}, weights: {}, custom: [],
})

interface Actions {
  loaded: boolean; saveError: boolean
  set: (p: Partial<Data>) => void
  pref: (p: Partial<Prefs>) => void
  day: (date: string, fn: (d: Day) => Day) => void
  addSets: (date: string, id: string, set: SetEntry, times: number) => void
  editSet: (date: string, id: string, i: number, set: SetEntry | null) => void
  weigh: (date: string, kg: number) => void
  addCustom: (e: Exercise) => void
  /** start following a split from today */
  follow: (s: Split) => void
  /** add or change one of your own splits; the one in use changes with it */
  saveSplit: (s: Split, use?: boolean) => void
  dropSplit: (id: string) => void
  replace: (d: Data) => void
}
export type Store = Data & Actions

const bare = (s: Split) => ({ preset: s.preset, ...(s.start ? { start: s.start } : {}), days: s.days.map(({ label, parts }): SplitDay => ({ label, parts })) })
/** Follows a new plan from today on and remembers the previous one for the days before. */
function plan(s: Data, split: Split): Pick<Data, 'split' | 'old'> {
  const until = add(key(), -1), began = s.old.length ? add(s.old[s.old.length - 1].until, 1) : s.profile?.started ?? key(), was = bare(s.split)
  return { split, old: began <= until && JSON.stringify(was) !== JSON.stringify(bare(split)) ? [...s.old, { until, split: was }] : s.old }
}

export const useStore = create<Store>()((set) => ({
  ...blank(), loaded: false, saveError: false,
  set: (p) => set(p),
  pref: (p) => set((s) => ({ prefs: { ...s.prefs, ...p } })),
  day: (date, fn) => set((s) => ({ days: { ...s.days, [date]: fn(s.days[date] ?? { ex: [] }) } })),
  addSets: (date, id, entry, times) => set((s) => {
    const d = s.days[date] ?? { ex: [] }, had = d.ex.find((e) => e.id === id), add = Array.from({ length: times }, () => [...entry] as SetEntry), now = Date.now()
    const ex = had ? d.ex.map((e) => (e.id === id ? { ...e, sets: [...e.sets, ...add] } : e)) : [...d.ex, { id, sets: add }]
    const live = date === key() ? { start: d.start ?? now, end: now } : {}
    return { days: { ...s.days, [date]: { ...d, ...live, gym: true, ex } } }
  }),
  editSet: (date, id, i, entry) => set((s) => {
    const d = s.days[date]; if (!d) return {}
    const ex = d.ex.map((e) => (e.id !== id ? e : { ...e, sets: entry ? e.sets.map((q, j) => (j === i ? entry : q)) : e.sets.filter((_, j) => j !== i) })).filter((e) => e.sets.length)
    return { days: { ...s.days, [date]: { ...d, ex } } }
  }),
  weigh: (date, kg) => set((s) => ({ weights: { ...s.weights, [date]: kg } })),
  addCustom: (e) => set((s) => ({ custom: [...s.custom, e] })),
  follow: (n) => set((s) => plan(s, n)),
  saveSplit: (n, use) => set((s) => ({ mine: s.mine.some((q) => q.id === n.id) ? s.mine.map((q) => (q.id === n.id ? n : q)) : [n, ...s.mine], ...(use || s.split.id === n.id ? plan(s, n) : {}) })),
  dropSplit: (id) => set((s) => { const mine = s.mine.filter((q) => q.id !== id); return { mine, ...(s.split.id === id ? plan(s, mine[0] ?? preset('ppl')) : {}) } }),
  replace: (d) => set({ ...blank(), ...d }),
}))

export const FIELDS: (keyof Data)[] = ['v', 'lang', 'unit', 'rest', 'prefs', 'profile', 'look', 'figureName', 'split', 'mine', 'old', 'days', 'weights', 'custom']
export const snapshot = (s: Data = useStore.getState()) => Object.fromEntries(FIELDS.map((k) => [k, s[k]])) as unknown as Data

const sound = (s?: Split) => Array.isArray(s?.days) && (s.start ? s.days.length >= 2 && s.days.length <= 14 : s.days.length === 7) && s.days.every((d) => Array.isArray(d?.parts))
/** Accepts a parsed backup only if it has the right shape. */
export function readBackup(x: unknown): Data | null {
  const d = x as Data
  if (!d || typeof d !== 'object' || d.v !== 1 || typeof d.days !== 'object' || !d.days || !sound(d.split) || (d.mine && !(Array.isArray(d.mine) && d.mine.every(sound))) || (d.old && !(Array.isArray(d.old) && d.old.every((o) => sound(o?.split))))) return null
  for (const k in d.days) if (!/^\d{4}-\d\d-\d\d$/.test(k) || !Array.isArray(d.days[k]?.ex)) return null
  const out = { ...blank(), ...Object.fromEntries(FIELDS.filter((k) => k in d).map((k) => [k, d[k]])) } as Data
  // version 1.1 had one unnamed plan of your own
  if (out.split.preset === 'custom' && !out.split.id) { out.split = own('', out.split); out.mine = [out.split, ...out.mine] }
  return { ...out, prefs: { ...blank().prefs, ...(d.prefs ?? {}) }, look: { ...out.look, skin: currentSkin(out.look.skin) } }
}

let timer = 0, dirty = false
async function flush() {
  if (!dirty) return
  dirty = false; clearTimeout(timer)
  try { await Preferences.set({ key: KEY, value: JSON.stringify(snapshot()) }); if (useStore.getState().saveError) useStore.setState({ saveError: false }) }
  catch { dirty = true; useStore.setState({ saveError: true }) }
}

export async function boot() {
  try {
    const { value } = await Preferences.get({ key: KEY })
    const d = value ? readBackup(JSON.parse(value)) : null
    if (d) useStore.setState(d)
    else if (value) await Preferences.set({ key: KEY + '.unreadable', value }) // never overwrite data we could not read
  } catch { /* first run, or storage blocked: start empty */ }
  useStore.setState({ loaded: true })
  useStore.subscribe((s, p) => { if (FIELDS.some((k) => s[k] !== p[k])) { dirty = true; clearTimeout(timer); timer = window.setTimeout(flush, 250) } })
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush() })
  window.addEventListener('pagehide', () => void flush())
  navigator.storage?.persist?.().catch(() => {})
}
export const wipe = async () => { useStore.setState({ ...blank(), lang: useStore.getState().lang, prefs: useStore.getState().prefs }); dirty = true; await flush() }
export type { Part }
