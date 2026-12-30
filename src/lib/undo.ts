import { create } from 'zustand'
import { FIELDS, snapshot, useStore } from './store'
import type { Data } from './types'

type Text = [key: string, vars?: Record<string, string | number>]
interface Step { was: Data; now: Data; text: Text; group: string; at: number }
interface History { past: Step[]; future: Step[]; /** the note at the edge of the screen */ bar: { kind: 'did' | 'undone' | 'redone'; text: Text; n: number } | null }
export const useUndo = create<History>(() => ({ past: [], future: [], bar: null }))

const DEPTH = 60, TOGETHER = 1500
const NAMES: Partial<Record<keyof Data, string>> = { days: 'u_workout', weights: 'u_weight', split: 'u_split', mine: 'u_split', old: 'u_split', custom: 'u_custom', look: 'u_figure', figureName: 'u_figure', profile: 'u_figure' }
const QUIET = new Set(['u_figure', 'u_settings'])
let hint: { text: Text; group?: string; quiet?: boolean } | null = null, moving = false, n = 0

/**
 * Names the change made right after this call, for the undo note.
 * Changes with the same `group` in quick succession, like typing a name, become one step.
 */
export function act(text: string, vars?: Text[1], opt: { group?: string; quiet?: boolean } = {}) { hint = { text: [text, vars], ...opt }; const h = hint; queueMicrotask(() => { if (hint === h) hint = null }) }

/** Records every change to your data. The states share their unchanged parts, so a step costs almost nothing. */
export const watch = () => useStore.subscribe((s, p) => {
  if (moving || !s.loaded || !p.loaded) return
  const changed = FIELDS.filter((k) => k !== 'prefs' && s[k] !== p[k]); if (!changed.length) return
  if (!p.profile || !s.profile) { hint = null; useUndo.setState({ past: [], future: [], bar: null }); return } // set-up and "erase everything" are not steps
  const h = hint, text: Text = h?.text ?? [NAMES[changed[0]] ?? 'u_settings'], group = h ? h.group ?? '' : changed.join(), at = Date.now(); hint = null
  const { past } = useUndo.getState(), last = past[past.length - 1], quiet = h?.quiet ?? QUIET.has(text[0])
  const same = last && group && last.group === group && at - last.at < TOGETHER
  const step: Step = same ? { ...last, now: snapshot(s), text, at } : { was: snapshot(p), now: snapshot(s), text, group, at }
  useUndo.setState({ past: [...(same ? past.slice(0, -1) : past), step].slice(-DEPTH), future: [], bar: quiet ? null : { kind: 'did', text, n: ++n } })
})

function go(from: 'past' | 'future') {
  const h = useUndo.getState(), step = h[from][h[from].length - 1]; if (!step) return false
  moving = true; useStore.setState({ ...(from === 'past' ? step.was : step.now), prefs: useStore.getState().prefs }); moving = false
  const rest = h[from].slice(0, -1), bar = { kind: from === 'past' ? 'undone' : 'redone', text: step.text, n: ++n } as const
  useUndo.setState(from === 'past' ? { past: rest, future: [...h.future, { ...step, at: 0 }], bar } : { future: rest, past: [...h.past, { ...step, at: 0 }], bar })
  return true
}
export const undo = () => go('past')
export const redo = () => go('future')
export const hideBar = (id: number) => { if (useUndo.getState().bar?.n === id) useUndo.setState({ bar: null }) }
