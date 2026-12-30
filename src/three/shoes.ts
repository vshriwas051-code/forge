import * as THREE from 'three'

/** A training shoe, lofted from horizontal outlines. Units are decimetres around the ankle joint, +z is forward, left foot. */
function build() {
  const P: number[] = [], C: number[] = [], I: number[] = [], RING = 44, sm = (a: number, b: number, t: number) => { const s = Math.min(1, Math.max(0, (t - a) / (b - a))); return s * s * (3 - 2 * s) }
  // half widths along the sole (heel → toe) and how far the middle leans inwards
  const Z0 = -0.62, Z1 = 2.2, half = (t: number, out: boolean) => { const w = 0.36 + 0.03 * Math.sin(t * 3) + 0.16 * sm(0.35, 0.72, t); return (out ? w + 0.02 * sm(0.4, 0.7, t) : w - 0.05 * Math.sin(Math.min(1, t * 1.7) * Math.PI)) }
  const outline = (a: number, z0: number, z1: number, shrink: number, grow = 0): [number, number] => {
    const c = Math.cos(a), s = Math.sin(a), u = Math.sign(c) * Math.abs(c) ** 0.86, zc = (z0 + z1) / 2, z = zc + (u * (z1 - z0)) / 2, t = Math.min(1, Math.max(0, (z - Z0) / (Z1 - Z0)))
    const round = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3.2)), x = Math.sign(s) * (half(t, s > 0) * shrink + grow) * round
    return [x + 0.05 * sm(0.45, 1, t) * (1 - sm(0.8, 1, t) * 0.6), z + (u > 0 ? grow : -grow) * 0.8]
  }
  const ring = (y: (t: number) => number, z0: number, z1: number, shrink: number, grow: number, col: (t: number, a: number) => [number, number, number]) => {
    const base = P.length / 3
    for (let i = 0; i < RING; i++) { const a = (i / RING) * Math.PI * 2, [x, z] = outline(a, z0, z1, shrink, grow), t = (z - Z0) / (Z1 - Z0); P.push(x, y(t), z); C.push(...col(t, a)) }
    return base
  }
  const join = (a: number, b: number) => { for (let i = 0; i < RING; i++) { const j = (i + 1) % RING; I.push(a + i, b + i, a + j, a + j, b + i, b + j) } }
  const spring = (t: number) => 0.10 * sm(0.72, 1, t) ** 1.5 + 0.03 * (1 - sm(0, 0.12, t)), F = -0.73
  const white: [number, number, number] = [0.78, 0.78, 0.79], sole: [number, number, number] = [0.05, 0.05, 0.055], knit: [number, number, number] = [0.028, 0.029, 0.033], red: [number, number, number] = [0.5, 0.012, 0.02]
  const flat = (c: [number, number, number]) => () => c
  // sole: closed underneath, with a step to the upper
  const under = P.length / 3; P.push(0, F + 0.01, 0.8); C.push(...sole)
  let r = ring((t) => F + spring(t), Z0, Z1, 0.93, 0, flat(sole)); for (let i = 0; i < RING; i++) I.push(under, r + i, r + ((i + 1) % RING))
  const rows: number[] = [r]
  for (const [y, g, c] of [[0.02, 0.015, sole], [0.055, 0.03, sole], [0.056, 0.036, white], [0.13, 0.05, white], [0.2, 0.046, white], [0.235, 0.03, white], [0.236, 0.004, knit]] as [number, number, [number, number, number]][]) rows.push(ring((t) => F + y + spring(t) * (1 - y) + 0.05 * (1 - sm(0.0, 0.3, t)) * (y / 0.24), Z0, Z1, 1, g, flat(c)))
  // upper: the front edge runs back up the laces to the collar
  const N = 18
  for (let i = 1; i <= N; i++) {
    const k = i / N, y = 0.24 + 0.68 * k ** 1.02, z1 = Z1 - 0.03 - (k < 0.32 ? 0.55 * (1 - Math.sqrt(1 - (k / 0.32) ** 2)) : 0.55 + 1.12 * ((k - 0.32) / 0.68) ** 0.78), z0 = Z0 + 0.03 + 0.07 * Math.sin(k * 2.6) + 0.02 * k, w = 1 - 0.10 * k - 0.16 * sm(0.25, 0.75, k) + 0.04 * sm(0.8, 1, k)
    rows.push(ring((t) => F + y + 0.10 * sm(0.55, 0.0, t) * sm(0.7, 1, k), z0, z1, w, k > 0.9 ? 0.012 : 0, (t) => (t < 0.13 && k > 0.35 && k < 0.95 ? red : k > 0.9 ? [0.045, 0.046, 0.05] : knit)))
  }
  for (let i = 0; i + 1 < rows.length; i++) join(rows[i], rows[i + 1])
  // collar lining folds inwards
  const lip = ring((t) => F + 0.87 + 0.08 * sm(0.55, 0, t), Z0 + 0.1, Z1 - 1.8, 0.62, 0, flat([0.02, 0.02, 0.022])); join(rows[rows.length - 1], lip)
  // laces
  for (let i = 0; i < 5; i++) {
    const k = 0.40 + i * 0.105, z = Z1 - 0.03 - (0.55 + 1.12 * ((k - 0.32) / 0.68) ** 0.78), y = F + 0.24 + 0.68 * k, wd = 0.17 - i * 0.008, b = P.length / 3
    for (let s = 0; s <= 6; s++) for (let e = 0; e < 5; e++) { const x = (s / 6 - 0.5) * 2 * wd, a = (e / 5) * 6.283, bow = 0.045 * (1 - (x / wd) ** 2); P.push(x + 0.045, y + 0.045 + bow * 0.55 + Math.sin(a) * 0.02, z + 0.0 + bow + Math.cos(a) * 0.026); C.push(0.72, 0.72, 0.73) }
    for (let s = 0; s < 6; s++) for (let e = 0; e < 5; e++) { const q = b + s * 5 + e, w = b + s * 5 + ((e + 1) % 5); I.push(q, w, q + 5, w, w + 5, q + 5) }
  }
  return { P: new Float32Array(P), C: new Float32Array(C), I: new Uint16Array(I) }
}

export class Shoes {
  readonly meshes: THREE.SkinnedMesh[] = []
  private src = build()
  constructor(skeleton: THREE.Skeleton, bone: (n: string) => number) {
    const { P, C, I } = this.src, n = P.length / 3, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide })
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLoc;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat kn = sin(vLoc.x*2600.)*sin((vLoc.y+vLoc.z)*2600.)*smoothstep(.0012,.0003,length(fwidth(vLoc))); diffuseColor.rgb *= 1. + .22*kn; if (!gl_FrontFacing) diffuseColor.rgb *= .4;')
    }
    for (const sd of ['L', 'R']) {
      const g = new THREE.BufferGeometry(), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), a = bone(`foot.${sd}`), b = bone(`toe1-1.${sd}`)
      for (let i = 0; i < n; i++) { const t = Math.min(1, Math.max(0, (P[i * 3 + 2] - 1.05) / 0.4)), w = Math.round(t * t * (3 - 2 * t) * 255); si.set([a, b, 0, 0], i * 4); sw.set([255 - w, w, 0, 0], i * 4) }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true))
      const idx = I.slice(); if (sd === 'R') for (let i = 0; i < idx.length; i += 3) { const q = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = q }
      g.setIndex(new THREE.BufferAttribute(idx, 1))
      const m = new THREE.SkinnedMesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.bind(skeleton, new THREE.Matrix4()); this.meshes.push(m)
    }
  }
  /** Fits the pair to the feet: ankle position and foot length in metres. */
  fit(ankles: THREE.Vector3[], length: number, sole: number) {
    const { P } = this.src
    this.meshes.forEach((m, k) => {
      const A = m.geometry.getAttribute('position') as THREE.BufferAttribute, o = A.array as Float32Array, a = ankles[k], s = (length * 1.07) / 2.82, up = (a.y - sole) / 0.73
      for (let i = 0; i < P.length; i += 3) { o[i] = a.x + P[i] * s * (k ? -1 : 1); o[i + 1] = a.y + P[i + 1] * (P[i + 1] < 0 ? up : s); o[i + 2] = a.z + P[i + 2] * s }
      A.needsUpdate = true; m.geometry.computeVertexNormals()
    })
  }
}
