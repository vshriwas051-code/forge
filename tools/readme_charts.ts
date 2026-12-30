/** Draws docs/*.svg from the app's own growth model and library.  Usage: npx tsx tools/readme_charts.ts */
import { writeFileSync } from 'node:fs'
import { add } from '../src/lib/date'
import { LIBRARY } from '../src/lib/exercises'
import { timeline } from '../src/lib/growth'
import { PARTS, type Day } from '../src/lib/types'

const G = '#8b8f96', R = '#d1101d', font = 'font-family="Helvetica, Arial, sans-serif"'
const start = '2026-01-05', WEEKS = 52
const run = (perWeek: number[], stop = WEEKS) => {
  const days: Record<string, Day> = {}
  for (let w = 0; w < stop; w++) for (const d of perWeek) days[add(start, w * 7 + d)] = { gym: true, ex: [{ id: 'barbell-bench-press-medium-grip', sets: Array.from({ length: 8 }, () => [60, 9]) }] }
  const t = timeline({ days, custom: [], profile: { name: '', sex: 'male', born: 2000, height: 175, level: 0, started: start } }, add(start, WEEKS * 7))
  return t.days.map((d) => d[PARTS.indexOf('chest')] * 100)
}
const lines = [{ y: run([0, 3]), name: 'Twice a week', c: R, w: 3.5 }, { y: run([0]), name: 'Once a week', c: G, w: 2.5 }, { y: run([0, 3], 26), name: 'Twice a week, stops in week 26', c: G, w: 2.5, dash: '7 6' }]
const W = 820, H = 360, L = 46, B = 316, X = (i: number) => L + (i / (WEEKS * 7)) * (W - L - 206), Y = (v: number) => B - ((v - 20) / 70) * 280
let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${font} font-size="14" fill="${G}">`
for (const v of [20, 40, 60, 80]) s += `<line x1="${L}" x2="${W - 200}" y1="${Y(v)}" y2="${Y(v)}" stroke="${G}" stroke-opacity=".28"/><text x="${L - 10}" y="${Y(v) + 5}" text-anchor="end">${v}</text>`
for (const w of [0, 13, 26, 39, 52]) s += `<text x="${X(w * 7)}" y="${B + 24}" text-anchor="middle">${w ? `week ${w}` : 'start'}</text>`
for (const l of lines) { s += `<path d="${l.y.filter((_, i) => i % 3 === 0).map((v, i) => `${i ? 'L' : 'M'}${X(i * 3).toFixed(1)} ${Y(v).toFixed(1)}`).join('')}" fill="none" stroke="${l.c}" stroke-width="${l.w}" ${l.dash ? `stroke-dasharray="${l.dash}"` : ''} stroke-linejoin="round"/>`; const e = l.y[l.y.length - 1]; s += `<text x="${W - 192}" y="${Y(e) + 5}" fill="${l.c}" font-weight="${l.c === R ? 700 : 400}">${l.name.length > 20 ? 'Stops in week 26' : l.name}, ${Math.round(e)}</text>` }
writeFileSync('docs/growth.svg', s + '</svg>\n')

const NAMES: Record<string, string> = { lowerback: 'Lower back', glutes: 'Glutes and hips', traps: 'Traps and neck' }, n = PARTS.map((p) => ({ p, n: LIBRARY.filter((e) => e.part === p).length })).sort((a, b) => b.n - a.n), top = n[0].n
let q = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 ${n.length * 30 + 10}" ${font} font-size="15" fill="${G}">`
n.forEach((r, i) => { const y = i * 30 + 6, w = (r.n / top) * 560; q += `<text x="132" y="${y + 16}" text-anchor="end">${NAMES[r.p] ?? r.p[0].toUpperCase() + r.p.slice(1)}</text><rect x="144" y="${y}" width="${w}" height="21" rx="3" fill="${R}"/><text x="${144 + w + 9}" y="${y + 16}">${r.n}</text>` })
writeFileSync('docs/library.svg', q + '</svg>\n')
console.log(LIBRARY.length, lines.map((l) => [l.name, l.y[0], l.y[91], l.y[182], l.y[364]].join(' ')))
