import { useMemo } from 'react'
import { daysAgo } from '../lib/stats'
import { parse } from '../lib/date'
import { LB } from '../lib/plates'
import { useStore } from '../lib/store'
import type { Lang } from '../lib/types'
import en from './en.json'
import hi from './hi.json'
import kn from './kn.json'
import ta from './ta.json'
import te from './te.json'

export const LANGS: [Lang, string, string][] = [['en', 'English', 'English'], ['hi', 'हिन्दी', 'Hindi'], ['kn', 'ಕನ್ನಡ', 'Kannada'], ['ta', 'தமிழ்', 'Tamil'], ['te', 'తెలుగు', 'Telugu']]
export const STRINGS: Record<Lang, Record<string, string>> = { en, hi, kn, ta, te }

/** Looks a text up in the chosen language, falling back to English. */
export function useT() {
  const lang = useStore((s) => s.lang)
  return useMemo(() => (k: string, v?: Record<string, string | number>) => {
    const one = v?.n === 1 ? STRINGS[lang][`${k}_1`] : undefined // "1 set", where a language needs it
    let s = one ?? STRINGS[lang][k] ?? STRINGS.en[k] ?? k
    if (v) for (const q in v) s = s.replace(`{${q}}`, () => String(v[q]))
    return s
  }, [lang])
}

const STYLE: Record<string, Intl.DateTimeFormatOptions> = {
  long: { weekday: 'long', day: 'numeric', month: 'long' }, medium: { day: 'numeric', month: 'short', year: 'numeric' }, short: { day: 'numeric', month: 'short' },
  month: { month: 'long', year: 'numeric' }, mon: { month: 'short' }, weekday: { weekday: 'long' },
}
/** Dates, numbers and weights in the chosen language and unit. */
export function useFmt() {
  const lang = useStore((s) => s.lang), unit = useStore((s) => s.unit)
  return useMemo(() => {
    const loc = `${lang}-IN-u-nu-latn`, num = (v: number, dp = 0) => new Intl.NumberFormat(loc, { maximumFractionDigits: dp }).format(v), day = (k: string, style: keyof typeof STYLE) => new Intl.DateTimeFormat(loc, STYLE[style]).format(parse(k)), conv = (kg: number) => (unit === 'kg' ? kg : kg * LB)
    return {
      num, day,
      weekday: (k: string) => new Intl.DateTimeFormat(loc, { weekday: lang === 'en' || lang === 'hi' ? 'short' : 'narrow' }).format(parse(k)),
      weightNum: (kg: number) => +conv(kg).toFixed(1),
      weight: (kg: number) => `${num(conv(kg), 1)} ${unit}`,
      volume: (kg: number) => { const v = conv(kg); return unit === 'kg' && v >= 10000 ? `${num(v / 1000, 1)} t` : `${num(v)} ${unit}` },
      ago: (k: string) => { const n = daysAgo(k); return n < 7 ? new Intl.RelativeTimeFormat(loc, { numeric: 'auto' }).format(-n, 'day') : day(k, 'short') },
    }
  }, [lang, unit])
}
/** "back" is both a muscle and a button, so the muscle has its own entry. */
export const partKey = (p: string) => (p === 'back' ? 'part_back' : p)
