import * as THREE from 'three'
import type { BodyData } from './bodyData'
import type { BodyShape, Fine } from './shape'

/** The figure that demonstrates exercises: one athletic build, no face, so all attention goes to the muscles. */
export const guideShape = (sex: 'male' | 'female'): BodyShape => sex === 'male'
  ? { sex, age: 25, fat: 0.24, muscles: [0.8, 0.8, 0.86, 0.62, 0.86, 0.82, 0.72, 0.8, 0.7, 0.66, 0.78, 0.74, 0.74] }
  : { sex, age: 25, fat: 0.3, muscles: [0.55, 0.66, 0.68, 0.5, 0.62, 0.6, 0.55, 0.7, 0.6, 0.72, 0.68, 0.66, 0.62] }

const sm = (a: number, b: number, t: number) => { const s = Math.min(1, Math.max(0, (t - a) / (b - a))); return s * s * (3 - 2 * s) }
/** Smooth functions on a sphere, the same left and right. */
const POW: [number, number, number][] = []
for (const c of [0, 1]) for (const a of [0, 2, 4]) for (let b = 0; a + b + c <= 5; b++) POW.push([a, b, c])
const basis = (x: number, y: number, z: number, out: Float64Array = new Float64Array(POW.length)) => {
  const x2 = x * x, x4 = x2 * x2
  for (let i = 0; i < POW.length; i++) { const [a, b, c] = POW[i]; let v = a === 4 ? x4 : a === 2 ? x2 : 1; for (let k = 0; k < b; k++) v *= y; out[i] = c ? v * z : v }
  return out
}

/** Least squares by Gaussian elimination, with a little ridge so sparse directions stay tame. */
function fit(rows: Float64Array[], want: number[], weight: number[]) {
  const n = POW.length, A = Array.from({ length: n }, () => new Float64Array(n + 1))
  rows.forEach((r, k) => { for (let i = 0; i < n; i++) { const w = r[i] * weight[k], q = A[i]; for (let j = 0; j < n; j++) q[j] += w * r[j]; q[n] += w * want[k] } })
  const total = weight.reduce((a, b) => a + b, 0); for (let i = 1; i < n; i++) A[i][i] += total * 2e-4
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
    [A[i], A[p]] = [A[p], A[i]]
    for (let j = 0; j < n; j++) if (j !== i) { const k = A[j][i] / A[i][i]; for (let q = i; q <= n; q++) A[j][q] -= k * A[i][q] }
  }
  return A.map((r, i) => r[n] / r[i])
}

/** How much each point of the fine body belongs to the head, 0..1. */
export function headWeight(d: BodyData) {
  const n = d.bodySub.count, hw = new Float32Array(n), isHead = d.meta.bones.map((b) => b.name === 'head' || b.name.startsWith('orbic'))
  for (let v = 0; v < n; v++) for (let k = 0; k < 4; k++) if (isHead[d.bodySkinIndex[v * 4 + k]]) hw[v] += d.bodySkinWeight[v * 4 + k] / 255
  return hw
}

/**
 * Turns the head into a smooth, faceless one: a gentle surface is fitted through the skull, cheeks and jaw
 * while nose, eyes, lips and ears are left out, and everything on the head moves onto it. Pauses now and then so it can be spread over frames.
 */
export function* faceless(d: BodyData, f: Fine) {
  const P = f.body, N = f.bodyN, R = d.bodyRef, I = d.bodySub.index, n = d.bodySub.count, hw = headWeight(d)
  let y0 = 9, y1 = -9, z0 = 9, z1 = -9
  for (let v = 0; v < n; v++) if (hw[v] > 0.98) { y0 = Math.min(y0, P[v * 3 + 1]); y1 = Math.max(y1, P[v * 3 + 1]); if (Math.abs(R[v * 3]) > 0.3 && R[v * 3 + 1] > 8.3) { z0 = Math.min(z0, P[v * 3 + 2]); z1 = Math.max(z1, P[v * 3 + 2]) } }
  const cy = y1 - (y1 - y0) * 0.46, cz = (z0 + z1) / 2 + 0.006, area = new Float32Array(n)
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if (hw[I[i]] < 0.9) continue
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], s = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
    area[I[i]] += s; area[I[i + 1]] += s; area[I[i + 2]] += s
  }
  yield
  const rows: Float64Array[] = [], want: number[] = [], weight: number[] = []; let mean = 0, m = 0
  for (let v = 0; v < n; v += 3) {
    if (hw[v] < 0.98) continue
    const rx = Math.abs(R[v * 3]), ry = R[v * 3 + 1], rz = R[v * 3 + 2], x = P[v * 3], y = P[v * 3 + 1] - cy, z = P[v * 3 + 2] - cz, l = Math.hypot(x, y, z)
    if ((x * N[v * 3] + y * N[v * 3 + 1] + z * N[v * 3 + 2]) / l < 0.35 || rx > 0.7) continue // inside of the mouth, ears
    if (rz > 0.8 && ((rx < 0.34 && ry > 7.02 && ry < 8.12) || (rx < 0.62 && ry > 7.72 && ry < 8.26))) continue // nose, lips, eye sockets
    rows.push(basis(x / l, y / l, z / l)); want.push(l); weight.push(area[v]); mean += l; m++
  }
  const w = weight.reduce((a, b) => a + b, 0) / 90; mean /= m
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, s = i % 2 ? 0.55 : 0.25; rows.push(basis(Math.cos(a) * s, -Math.sqrt(1 - s * s), Math.sin(a) * s)); want.push(mean * 0.98); weight.push(w) } // close it where the neck goes in
  yield
  const K = fit(rows, want, weight), tmp = new Float64Array(K.length), radius = (x: number, y: number, z: number) => { basis(x, y, z, tmp); let r = 0; for (let i = 0; i < K.length; i++) r += K[i] * tmp[i]; return r }
  yield; let work = 0
  const at = (u: THREE.Vector3) => u.clone().multiplyScalar(radius(u.x, u.y, u.z)), u = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), e = 0.02, band: number[] = [], soft = new Uint8Array(n)
  for (let v = 0; v < n; v++) {
    if (hw[v] < 0.05) continue
    if (++work % 2500 === 0) yield
    const k = sm(0.3, 0.92, hw[v]), i = v * 3; u.set(P[i], P[i + 1] - cy, P[i + 2] - cz).normalize()
    const p = at(u); t1.set(0, 1, 0).cross(u); if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0); t1.normalize(); t2.copy(u).cross(t1)
    const a = at(u.clone().addScaledVector(t1, e).normalize()), b = at(u.clone().addScaledVector(t2, e).normalize()), nn = a.sub(p).cross(b.sub(p)).normalize(); if (nn.dot(u) < 0) nn.negate()
    P[i] += (p.x - P[i]) * k; P[i + 1] += (p.y + cy - P[i + 1]) * k; P[i + 2] += (p.z + cz - P[i + 2]) * k
    N[i] = nn.x; N[i + 1] = nn.y; N[i + 2] = nn.z
    if (hw[v] < 0.985) { band.push(v); soft[v] = 1 }
  }
  yield
  // relax the seam to the neck
  const near = new Map<number, Set<number>>(band.map((v) => [v, new Set<number>()]))
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) { const s = near.get(I[i + k]); if (s) { s.add(I[i + ((k + 1) % 3)]); s.add(I[i + ((k + 2) % 3)]) } }
  for (let r = 0; r < 14; r++) for (const v of band) { const s = near.get(v)!; let x = 0, y = 0, z = 0; for (const q of s) { x += P[q * 3]; y += P[q * 3 + 1]; z += P[q * 3 + 2] } const h = 0.6 * sm(0, 0.15, hw[v]); P[v * 3] += (x / s.size - P[v * 3]) * h; P[v * 3 + 1] += (y / s.size - P[v * 3 + 1]) * h; P[v * 3 + 2] += (z / s.size - P[v * 3 + 2]) * h }
  const Q = new Float32Array(band.length * 3), idx = new Map(band.map((v, i) => [v, i]))
  for (let i = 0; i < I.length; i += 3) {
    if (!soft[I[i]] && !soft[I[i + 1]] && !soft[I[i + 2]]) continue
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (let k = 0; k < 3; k++) { const q = idx.get(I[i + k]); if (q !== undefined) { Q[q * 3] += x; Q[q * 3 + 1] += y; Q[q * 3 + 2] += z } }
  }
  band.forEach((v, q) => { const l = Math.hypot(Q[q * 3], Q[q * 3 + 1], Q[q * 3 + 2]) || 1, k = sm(0.8, 0.985, hw[v]), i = v * 3; for (let c = 0; c < 3; c++) N[i + c] = N[i + c] * k + (Q[q * 3 + c] / l) * (1 - k); const s = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; for (let c = 0; c < 3; c++) N[i + c] /= s })
}

/** A point on each muscle for its label: [left, right] or a single one in the middle, as fine vertex indexes. */
export function anchors(d: BodyData, f: Fine): number[][] {
  const n = d.meta.counts.body, P = f.body
  return d.meta.groups.map((_, g) => {
    const mid = g === 7 || g === 8, sides = mid ? [0] : [1, -1]
    return sides.map((s) => {
      let x = 0, y = 0, z = 0, w = 0; const ok = (v: number) => (s ? P[v * 3] * s > 0.01 : true)
      for (let v = 0; v < n; v++) { const k = (d.glow[v * 13 + g] / 255) ** 3; if (k > 0.05 && ok(v)) { x += P[v * 3] * k; y += P[v * 3 + 1] * k; z += P[v * 3 + 2] * k; w += k } }
      if (!w) return 0; x /= w; y /= w; z /= w; let best = 9, at = 0
      for (let v = 0; v < n; v++) if (d.glow[v * 13 + g] > 150 && ok(v)) { const e = Math.hypot(P[v * 3] - x, P[v * 3 + 1] - y, P[v * 3 + 2] - z); if (e < best) { best = e; at = v } }
      return at
    })
  })
}
