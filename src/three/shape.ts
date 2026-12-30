import type { BodyData } from './bodyData'
import { normalsOf } from './subdivide'

/** Everything that decides the silhouette. Muscles are 0..1 (0.5 = untrained average). */
export interface BodyShape { sex: 'male' | 'female'; age: number; fat: number; muscles: number[] }

const G = { chest: 0, back: 1, shoulders: 2, traps: 3, biceps: 4, triceps: 5, forearms: 6, abs: 7, lowerback: 8, glutes: 9, quads: 10, hamstrings: 11, calves: 12 }
const NG = 13
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lean = (fat: number) => clamp(1.22 - fat * 1.3, 0.08, 1)

/** Blends the whole-body shapes into `out` (metres, y-up). `mus` receives how trained each point is. */
export function blendShape(d: BodyData, s: BodyShape, out: Float32Array, mus: Float32Array) {
  const { meta, base, shapes, infl } = d, nv = meta.counts.verts, k = 1 / meta.q, at = (name: string) => meta.shapes.indexOf(name) * nv * 3
  const old = clamp((s.age - 28) / 62) * 0.9, f = clamp(s.fat) * 2, fi = Math.min(1, Math.floor(f)), ft = f - fi, W = ['min', 'average', 'max']
  const layers: { w: number; lo: number; mid: number; hi: number }[] = []
  for (const [age, aw] of [['young', 1 - old], ['old', old]] as const)
    for (const [wn, ww] of [[W[fi], 1 - ft], [W[fi + 1], ft]] as const)
      if (aw * ww > 0.001) layers.push({ w: aw * ww * k, lo: at(`${s.sex}-${age}-min-${wn}`), mid: at(`${s.sex}-${age}-average-${wn}`), hi: at(`${s.sex}-${age}-max-${wn}`) })

  const m = s.muscles, over = (...g: number[]) => clamp((Math.max(...g.map((i) => m[i])) - 0.5) * 2), avg = m.reduce((a, b) => a + b, 0) / NG, fem = s.sex === 'female' ? 0.45 : 1
  const extra = ([
    [at('d-chest'), over(G.chest) * 0.55 * fem], [at('d-back'), over(G.back) * 0.7 * fem], [at('d-shoulders'), over(G.shoulders) * 0.6 * fem], [at('d-arms'), over(G.biceps, G.triceps) * 0.5 * fem], [at('d-forearms'), over(G.forearms) * 0.5 * fem],
    [at('d-thighs'), over(G.quads, G.hamstrings) * 0.4], [at('d-calves'), over(G.calves) * 0.4], [at('d-glutes'), over(G.glutes) * 0.4], [at('d-vshape'), clamp((avg - 0.4) * 1.5) * 0.55 * fem],
  ] as [number, number][]).filter((e) => e[1] > 0.01)

  const n3 = nv * 3, step = (part ??= new Float32Array(nv)); out.set(base.subarray(0, n3))
  for (let v = 0, i = 0; v < nv; v++) { let mv = 0; for (let g = 0; g < NG; g++, i++) mv += infl[i] * m[g]; mus[v] = mv / 255; step[v] = mv < 127.5 ? mv / 127.5 : mv / 127.5 - 1 }
  for (const L of layers) for (let v = 0, i = 0; v < nv; v++) {
    const t = step[v], lo = mus[v] < 0.5; let p = (lo ? L.lo : L.mid) + i, q = (lo ? L.mid : L.hi) + i; const w1 = L.w * (1 - t), w2 = L.w * t
    out[i++] += shapes[p++] * w1 + shapes[q++] * w2; out[i++] += shapes[p++] * w1 + shapes[q++] * w2; out[i++] += shapes[p] * w1 + shapes[q] * w2
  }
  for (const [o, w] of extra) { const kw = w * k; for (let i = 0; i < n3; i++) out[i] += shapes[o + i] * kw }
  for (let i = 0; i < n3; i++) out[i] *= 0.1
}
let part: Float32Array | null = null

export interface Fine { body: Float32Array; bodyN: Float32Array; cloth: Float32Array; clothN: Float32Array }
export const newFine = (d: BodyData): Fine => ({ body: new Float32Array(d.bodySub.count * 3), bodyN: new Float32Array(d.bodySub.count * 3), cloth: new Float32Array(d.clothSub.count * 3), clothN: new Float32Array(d.clothSub.count * 3) })

const NEAR = 20
let hug: { v: number[]; w: number[]; near: Uint16Array } | null = null
/** Which cloth points belong to the elastic waistband, and the skin points each can rest on. */
function waistband(d: BodyData) {
  const B = d.bodyRef, C = d.clothRef, v: number[] = [], w: number[] = [], near: number[] = [], skin: number[] = []
  for (let i = 0; i < d.bodySub.count; i++) if (B[i * 3 + 1] > 0.6 && B[i * 3 + 1] < 3.2 && Math.abs(B[i * 3]) < 2.2) skin.push(i)
  for (let c = 0; c < d.clothSub.count; c++) {
    const x = C[c * 3], y = C[c * 3 + 1], z = C[c * 3 + 2]; if (y < 1.0 || y > 2.75 || Math.abs(x) > 2) continue
    const close = skin.map((i) => [i, (B[i * 3] - x) ** 2 + (B[i * 3 + 1] - y) ** 2 + (B[i * 3 + 2] - z) ** 2]).filter((q) => q[1] < 0.3).sort((p, q) => p[1] - q[1]), t = clamp((y - 1.0) / 0.8); if (!close.length) continue
    v.push(c); w.push(t * t * (3 - 2 * t)); for (let k = 0; k < NEAR; k++) near.push(close[Math.min(close.length - 1, k * 2)][0])
  }
  return { v, w, near: new Uint16Array(near) }
}

let musFine: Float32Array | null = null, chest: Float32Array | null = null
/**
 * Subdivides the blended shape and carves the muscle relief into it. The leaner and more trained, the deeper.
 * It pauses between stages, so a phone can spread the work over a few frames.
 */
export function* refine(d: BodyData, s: BodyShape, coarse: Float32Array, mus: Float32Array, out: Fine) {
  const { body: nb, cloth: nc } = d.meta.counts
  d.bodySub.apply(coarse.subarray(0, nb * 3), 3, out.body); normalsOf(out.body, d.bodySub.index, out.bodyN); yield
  musFine = d.bodySub.apply(mus.subarray(0, nb), 1, musFine ?? undefined)
  if (!chest) { const c = new Float32Array(nb); for (let i = 0; i < nb; i++) c[i] = d.glow[i * NG] / 255; chest = d.bodySub.apply(c, 1) }
  const k = 0.1 / d.meta.q, sharp = lean(s.fat), fem = s.sex === 'female', P = out.body, N = out.bodyN
  for (let v = 0; v < d.bodySub.count; v++) {
    if (!d.relief[v]) continue
    const h = d.relief[v] * k * clamp(0.1 + (musFine[v] - 0.22) * 1.3, 0.06, 1.15) * sharp * (fem ? 0.55 * (1 - 0.95 * Math.min(1, chest[v] * 1.4)) : 1), i = v * 3
    P[i] += N[i] * h; P[i + 1] += N[i + 1] * h; P[i + 2] += N[i + 2] * h
  }
  normalsOf(P, d.bodySub.index, N); yield

  d.clothSub.apply(coarse.subarray(nb * 3, (nb + nc) * 3), 3, out.cloth); normalsOf(out.cloth, d.clothSub.index, out.clothN)
  const C = out.cloth, M = out.clothN, avg = s.muscles.reduce((a, b) => a + b, 0) / NG, ck = k * 0.62 * sharp * clamp(0.1 + (avg - 0.22) * 1.3, 0, 1.1) * (fem ? 0.35 : 1)
  for (let v = 0; v < d.clothSub.count; v++) { const h = d.clothRelief[v] * ck, i = v * 3; C[i] += M[i] * h; C[i + 1] += M[i + 1] * h; C[i + 2] += M[i + 2] * h }
  hug ??= waistband(d)
  for (let j = 0; j < hug.v.length; j++) { // slide onto the skin along the body's normal
    const c = hug.v[j] * 3, x = C[c], y = C[c + 1], z = C[c + 2]; let best = 9, b = 0
    for (let k = j * NEAR; k < (j + 1) * NEAR; k++) { const i = hug.near[k], dy = P[i * 3 + 1] - y, dx = P[i * 3] - x, dz = P[i * 3 + 2] - z, e = dx * dx + dz * dz + dy * dy * 6; if (e < best) { best = e; b = i * 3 } }
    const nl = Math.hypot(N[b], N[b + 2]) || 1, nx = N[b] / nl, nz = N[b + 2] / nl, m = ((x - P[b]) * nx + (z - P[b + 2]) * nz - 0.003) * hug.w[j]
    if (m > 0 && best < 9) { C[c] -= nx * m; C[c + 2] -= nz * m }
  }
  normalsOf(C, d.clothSub.index, M)
}
