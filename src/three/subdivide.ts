/** One Catmull-Clark step on an all-quad mesh: four times the faces and a smooth silhouette. */
export class Subdivision {
  readonly count: number
  readonly index: Uint16Array
  private edges: Uint16Array; private edgeFaces: Uint16Array; private valence: Uint8Array; private rim: Uint8Array

  constructor(private quads: Uint16Array, private n: number) {
    const nf = quads.length / 4, seen = new Map<number, number>(), ed: number[] = [], ef: number[] = [], faceEdge = new Uint32Array(nf * 4)
    this.valence = new Uint8Array(n); this.rim = new Uint8Array(n)
    for (let f = 0; f < nf; f++) for (let k = 0; k < 4; k++) {
      const a = quads[f * 4 + k], b = quads[f * 4 + ((k + 1) & 3)], key = Math.min(a, b) * 65536 + Math.max(a, b); let e = seen.get(key)
      if (e === undefined) { e = ed.length / 2; seen.set(key, e); ed.push(Math.min(a, b), Math.max(a, b)); ef.push(f, f) } else ef[e * 2 + 1] = f
      faceEdge[f * 4 + k] = e; this.valence[a]++
    }
    this.edges = new Uint16Array(ed); this.edgeFaces = new Uint16Array(ef)
    const ne = ed.length / 2; this.count = n + ne + nf
    for (let e = 0; e < ne; e++) if (ef[e * 2] === ef[e * 2 + 1]) this.rim[ed[e * 2]] = this.rim[ed[e * 2 + 1]] = 1
    this.index = new Uint16Array(nf * 24); let w = 0
    for (let f = 0; f < nf; f++) for (let k = 0; k < 4; k++) {
      const a = quads[f * 4 + k], b = n + faceEdge[f * 4 + k], c = n + ne + f, d = n + faceEdge[f * 4 + ((k + 3) & 3)]
      this.index.set([a, b, c, a, c, d], w); w += 6
    }
  }

  apply(src: Float32Array, size: number, out: Float32Array = new Float32Array(this.count * size)) {
    const { quads: q, edges: E, edgeFaces: G, valence, rim, n } = this, nf = q.length / 4, ne = E.length / 2, F0 = (n + ne) * size, E0 = n * size
    out.fill(0, 0, E0)
    const soft = new Float32Array(E0)
    for (let f = 0; f < nf; f++) for (let c = 0; c < size; c++) {
      const v = (src[q[f * 4] * size + c] + src[q[f * 4 + 1] * size + c] + src[q[f * 4 + 2] * size + c] + src[q[f * 4 + 3] * size + c]) * 0.25
      out[F0 + f * size + c] = v
      for (let k = 0; k < 4; k++) out[q[f * 4 + k] * size + c] += v
    }
    for (let e = 0; e < ne; e++) {
      const a = E[e * 2] * size, b = E[e * 2 + 1] * size, f = F0 + G[e * 2] * size, g = F0 + G[e * 2 + 1] * size, edge = f === g
      for (let c = 0; c < size; c++) {
        const mid = (src[a + c] + src[b + c]) * 0.5
        out[E0 + e * size + c] = edge ? mid : mid * 0.5 + (out[f + c] + out[g + c]) * 0.25
        soft[a + c] += mid; soft[b + c] += mid
      }
    }
    for (let v = 0; v < n; v++) {
      const m = valence[v]
      for (let c = 0; c < size; c++) {
        const i = v * size + c
        out[i] = !m || rim[v] ? src[i] : ((out[i] + 2 * soft[i]) / m + (m - 3) * src[i]) / m
      }
    }
    return out
  }
}

export function normalsOf(pos: Float32Array, idx: Uint16Array, out: Float32Array) {
  out.fill(0)
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    out[a] += x; out[a + 1] += y; out[a + 2] += z; out[b] += x; out[b + 1] += y; out[b + 2] += z; out[c] += x; out[c + 1] += y; out[c + 2] += z
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.sqrt(out[i] * out[i] + out[i + 1] * out[i + 1] + out[i + 2] * out[i + 2]) || 1
    out[i] /= l; out[i + 1] /= l; out[i + 2] /= l
  }
}
