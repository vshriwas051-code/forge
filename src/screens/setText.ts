import { useT } from '../i18n'
import { showWeight, tidy } from '../lib/plates'
import { useStore } from '../lib/store'
import type { Exercise, SetEntry } from '../lib/types'

/** "3 × 8 × 60 kg" style summaries, grouping equal sets. */
export function useSetText() {
  const t = useT(), unit = useStore((s) => s.unit)
  const one = (x: Exercise, [a, b]: SetEntry) => x.kind === 'cardio' ? `${tidy(a, 1)} ${t('min')}${b ? `, ${tidy(b, 2)} km` : ''}` : x.kind === 'time' ? `${b} ${t('sec')}${a ? ` +${showWeight(a, unit)} ${unit}` : ''}` : x.kind === 'reps' ? `${b} ${t('repsWord')}${a ? ` +${showWeight(a, unit)} ${unit}` : ''}` : `${showWeight(a, unit)} ${unit} × ${b}`
  const all = (x: Exercise, sets: SetEntry[]) => {
    const g: { s: SetEntry; n: number }[] = []
    for (const s of sets) { const l = g[g.length - 1]; if (l && l.s[0] === s[0] && l.s[1] === s[1]) l.n++; else g.push({ s, n: 1 }) }
    return g.map(({ s, n }) => (n > 1 ? `${n} × (${one(x, s)})` : one(x, s))).join(', ')
  }
  return Object.assign(all, { one })
}
