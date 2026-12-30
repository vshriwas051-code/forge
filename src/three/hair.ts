import * as THREE from 'three'
import type { BodyData } from './bodyData'
import type { HairStyle } from './look'
import type { FigureUniforms } from './materials'

type V3 = [number, number, number]
/** Where a strand grows, in head coordinates: side (0 middle, 1 ear), up (0 eye line, 1 crown), front (-1 nape, 1 forehead). */
interface Root { p: V3; n: V3; side: number; up: number; front: number; x: number; edge: number; r: () => number }
interface Strand { len: number; dir: V3; lift: number; width: number; fall: number; coil?: number }
interface Style { cards: number; segs: number; tint: [number, number]; core?: number; grow: (r: Root) => Strand | null }

const sm = (a: number, b: number, t: number) => { const s = Math.min(1, Math.max(0, (t - a) / (b - a))); return s * s * (3 - 2 * s) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** `tint` darkens the scalp: [crown, sides]. Lengths are metres. */
const STYLES: Record<HairStyle, Style | null> = {
  bald: null,
  buzz: { cards: 0, segs: 1, tint: [0.86, 0.8], grow: () => null },
  fade: { cards: 3200, segs: 3, tint: [1, 0.55], grow: (r) => { const t = sm(0.42, 0.72, r.up); return t < 0.12 ? null : { len: mix(0.007, 0.027, t) * (0.8 + 0.4 * r.r()), dir: [r.x * 0.25, 0.1, 0.75 + 0.2 * r.r()], lift: 0.5 + 0.35 * r.r(), width: 0.009, fall: 0.3 } } },
  crop: { cards: 3000, segs: 4, tint: [1, 0.92], grow: (r) => { const t = sm(0.3, 0.75, r.up); return { len: mix(0.013, 0.036, t) * (0.8 + 0.4 * r.r()), dir: [r.x * mix(0.15, 0.4, t) + 0.25 * (r.r() - 0.5), mix(-0.9, -0.1, t), mix(-0.25, 0.95, t)], lift: mix(0.22, 0.42, t), width: 0.009, fall: 0.5 } } },
  quiff: { cards: 2900, segs: 5, tint: [1, 0.62], grow: (r) => { const t = sm(0.42, 0.72, r.up), f = sm(-0.5, 0.75, r.front); return t < 0.1 ? null : { len: mix(0.01, mix(0.034, 0.062, f), t) * (0.85 + 0.3 * r.r()), dir: [r.x * 0.35 + 0.14, 0.2, -0.95], lift: mix(0.35, 1.25, f) * mix(0.6, 1, t), width: 0.011, fall: 0.35 } } },
  curls: { cards: 2600, segs: 9, tint: [1, 0.95], core: 0.8, grow: (r) => { const t = sm(0.25, 0.7, r.up); return { len: mix(0.016, 0.042, t) * (0.8 + 0.4 * r.r()), dir: [r.x * 0.5 + 1.2 * (r.r() - 0.5), 0.1, 0.3 + 1.2 * (r.r() - 0.5)], lift: 0.55, width: 0.0085, fall: 0.6, coil: 0.0075 } } },
  afro: { cards: 2600, segs: 9, tint: [1, 1], core: 0.8, grow: (r) => ({ len: 0.026 * (0.8 + 0.4 * r.r()), dir: [r.r() - 0.5, r.r() - 0.5, r.r() - 0.5], lift: 0.6, width: 0.0075, fall: 0, coil: 0.0062 }) },
  mohawk: { cards: 2000, segs: 4, tint: [0.7, 0.42], grow: (r) => { const t = 1 - sm(0.12, 0.3, Math.abs(r.x)); return t < 0.2 || r.up < 0.1 ? null : { len: 0.062 * (0.85 + 0.25 * r.r()) * mix(0.75, 1, sm(-0.9, 0.4, r.front)), dir: [-r.x * 0.9, 0.35, -0.15], lift: 1.5, width: 0.0085, fall: 0 } } },
  long: { cards: 2200, segs: 14, tint: [1, 1], grow: (r) => ({ len: mix(0.24, 0.36, sm(-0.2, 0.9, r.up)) * (0.9 + 0.2 * r.r()), dir: [Math.sign(r.x || 1) * mix(0.8, 0.12, sm(0.1, 0.8, Math.abs(r.x))) * mix(0.12, 1, sm(-0.55, 0.15, r.front)), -0.75, mix(-0.75, -0.3, sm(-0.3, 0.6, r.front))], lift: 0.05, width: 0.014, fall: 1 }) },
  ponytail: { cards: 2800, segs: 7, tint: [1, 1], grow: () => ({ len: 0, dir: [0, 0, -1], lift: 0.1, width: 0.012, fall: 0 }) },
  bun: { cards: 2800, segs: 7, tint: [1, 1], grow: () => ({ len: 0, dir: [0, 0, -1], lift: 0.1, width: 0.012, fall: 0 }) },
}

/** Hair made of a few thousand thin ribbons, each cut into strands in the shader. */
export class Hair {
  private mesh: THREE.Mesh; private core: THREE.Mesh; private tail = new THREE.Group()
  private mat: THREE.MeshStandardMaterial; private coreMat: THREE.MeshStandardMaterial
  private style: HairStyle = 'bald'; private built = ''; private spot: number[] = []; private time = 0
  private roots: { a: number; b: number; c: number; u: number; v: number; seed: number }[] = []
  private last: { pos: Float32Array; nor: Float32Array; head: THREE.Vector3 } | null = null

  constructor(private d: BodyData, head: THREE.Bone, private u: FigureUniforms) {
    this.mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, alphaTest: 0.35, alphaToCoverage: true, envMapIntensity: 0.22 })
    this.mat.onBeforeCompile = (s) => {
      s.uniforms.uHair = this.u.uHair
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aH; attribute vec3 aT; varying vec4 vH; varying vec3 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aH; vT = normalMatrix * aT;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec4 vH; varying vec3 vT; uniform vec3 uHair; float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }`)
        .replace('#include <color_fragment>', `
          // x across, y along, z random, w how deep in the hair it sits
          float k = 5., id = floor(vH.x*k), f = fract(vH.x*k)-.5, rn = h11(id+vH.z*91.7), tip = .72+.28*rn;
          float w = (.52-.10*rn)*(1.-smoothstep(tip-.35, tip, vH.y)); float strand = 1. - smoothstep(w-.14, w+.02, abs(f));
          diffuseColor.a = strand;
          diffuseColor.rgb = (uHair*(.55+.75*rn) + .004)*mix(.22, 1., vH.w)*(.78+.3*vH.y);`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .10; reflectedLight.indirectSpecular *= .3;')
        .replace('#include <opaque_fragment>', `
          vec3 T = normalize(vT), L = normalize(vec3(.35,.8,.55)), Hf = normalize(L+normalize(vViewPosition)); float th = dot(T,Hf), sp = sqrt(max(0.,1.-th*th));
          float spec = pow(sp,70.)*.22 + pow(sp,18.)*.08; outgoingLight += (mix(uHair*3., vec3(1.), .07)*spec)*vH.w*(.6+.8*rn);
          #include <opaque_fragment>`)
    }
    this.coreMat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.2 })
    this.coreMat.onBeforeCompile = (s) => { s.uniforms.uHair = this.u.uHair; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHair;').replace('#include <color_fragment>', 'diffuseColor.rgb = uHair*.22+.002;') }
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.core = new THREE.Mesh(new THREE.BufferGeometry(), this.coreMat); this.mesh.castShadow = this.core.castShadow = true
    head.add(this.mesh, this.core, this.tail)
    this.scatter(3200)
  }

  /** Even, repeatable spread of roots over the scalp. */
  private scatter(n: number) {
    const { bodySub, bodyRef: R, scalpFine: S } = this.d, I = bodySub.index, tri: number[] = [], cum: number[] = []; let sum = 0
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [I[i], I[i + 1], I[i + 2]]; if (S[a] < 0.1 || S[b] < 0.1 || S[c] < 0.1 || Math.abs(R[a * 3]) > 0.7) continue
      const ux = R[b * 3] - R[a * 3], uy = R[b * 3 + 1] - R[a * 3 + 1], uz = R[b * 3 + 2] - R[a * 3 + 2], vx = R[c * 3] - R[a * 3], vy = R[c * 3 + 1] - R[a * 3 + 1], vz = R[c * 3 + 2] - R[a * 3 + 2]
      sum += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); tri.push(i); cum.push(sum)
    }
    for (let k = 0; k < n; k++) {
      const t = (((k * 0.61803398875) % 1)) * sum; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < t) lo = m + 1; else hi = m }
      let u = (k * 0.7548776662) % 1, v = (k * 0.5698402909) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v }
      const i = tri[lo]; this.roots.push({ a: I[i], b: I[i + 1], c: I[i + 2], u, v, seed: k })
    }
  }

  set(style: HairStyle) {
    this.style = style; const s = STYLES[style]; this.u.uTint.value.set(s ? s.tint[0] : 0, s ? s.tint[1] : 0)
    if (this.last) this.update(this.last.pos, this.last.nor, this.last.head)
  }

  /** `pos`/`nor` are the subdivided body. Rebuilds only when the head or the style changed. */
  update(pos: Float32Array, nor: Float32Array, head: THREE.Vector3) {
    this.last = { pos, nor, head }
    const s = STYLES[this.style], spot = [7, 200, 900].flatMap((r) => [0, 1, 2].map((k) => pos[this.roots[r].a * 3 + k] - head.getComponent(k)))
    if (this.built === this.style && spot.every((v, i) => Math.abs(v - this.spot[i]) < 0.0007)) return
    this.built = this.style; this.spot = spot; this.mesh.visible = !!s?.cards; this.core.visible = !!s?.core; this.tail.clear()
    if (!s) return
    const { bodyRef: R, scalpFine: S, meta } = this.d, ey = meta.eyeRef[1]
    const at = (A: Float32Array, r: { a: number; b: number; c: number; u: number; v: number }, k: number) => A[r.a * 3 + k] * (1 - r.u - r.v) + A[r.b * 3 + k] * r.u + A[r.c * 3 + k] * r.v
    // fitted skull, for hair that lies on the head
    const lo = [9, 9, 9], hi = [-9, -9, -9]
    for (const r of this.roots) for (let k = 0; k < 3; k++) { const q = at(pos, r, k) - head.getComponent(k); lo[k] = Math.min(lo[k], q); hi[k] = Math.max(hi[k], q) }
    const C: V3 = [0, mix(lo[1], hi[1], 0.45), (lo[2] + hi[2]) / 2], E: V3 = [(hi[0] - lo[0]) / 2, hi[1] - mix(lo[1], hi[1], 0.45), (hi[2] - lo[2]) / 2]
    const push = (p: V3, m: number) => { const q = [0, 1, 2].map((k) => (p[k] - C[k]) / (E[k] * m)), l = Math.hypot(q[0], q[1], q[2]); if (l < 1) for (let k = 0; k < 3; k++) p[k] = C[k] + (q[k] / l) * E[k] * m }

    if (s.cards) {
      const list: { pts: V3[]; side: V3; w: number; seed: number; deep: number; n: V3 }[] = [], tied = this.style === 'ponytail' || this.style === 'bun', knot: V3 = this.style === 'ponytail' ? [0, C[1] + E[1] * 0.42, C[2] - E[2] * 1.02] : [0, C[1] + E[1] * 0.72, C[2] - E[2] * 0.86]
      for (let i = 0; i < Math.min(s.cards, this.roots.length); i++) {
        const o = this.roots[i]; let q = o.seed * 7919 + 13; const rnd = () => { q = (q * 16807) % 2147483647; return q / 2147483647 }
        const p: V3 = [at(pos, o, 0) - head.x, at(pos, o, 1) - head.y, at(pos, o, 2) - head.z], n: V3 = [at(nor, o, 0), at(nor, o, 1), at(nor, o, 2)], rx = at(R, o, 0), edge = S[o.a]
        const root: Root = { p, n, side: Math.abs(rx) / 0.75, up: (at(R, o, 1) - ey) / 1.06, front: (at(R, o, 2) - 0.25) / 1.1, x: rx / 0.75, edge, r: rnd }
        const g = s.grow(root); if (!g) continue
        const lifted = s.core ? this.bulk(edge, root.up, s.core) * 0.9 : -0.001, pts: V3[] = [[p[0] + n[0] * lifted, p[1] + n[1] * lifted, p[2] + n[2] * lifted]]
        if (tied) { // combed flat to the tie
          for (let k = 1; k <= s.segs; k++) { const t = k / s.segs, v: V3 = [mix(p[0], knot[0], t), mix(p[1], knot[1], t), mix(p[2], knot[2], t)]; push(v, 1.045 + 0.02 * rnd() - 0.01 * t); pts.push(v) }
        } else {
          let d: V3 = [...g.dir]; const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; for (let k = 0; k < 3; k++) d[k] += n[k] * (g.lift - dn)
          let l = Math.hypot(...d) || 1; d = d.map((v) => v / l) as V3
          const soft = g.len * Math.min(1, 0.35 + Math.max(0, edge) * 0.5), step = soft / s.segs, a: V3 = [d[1], -d[0], 0]; l = Math.hypot(...a) || 1; for (let k = 0; k < 3; k++) a[k] /= l
          const b: V3 = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]], ph = rnd() * 6.28, spine: V3 = [...pts[0]]
          for (let k = 1; k <= s.segs; k++) {
            const t = k / s.segs; for (let c = 0; c < 3; c++) spine[c] += d[c] * step
            if (g.fall) { d[1] -= g.fall * (this.style === 'long' ? 0.55 : 0.28 * t); l = Math.hypot(...d); d = d.map((v) => v / l) as V3 }
            if (this.style === 'long') {
              push(spine, 1.03 + 0.05 * ((o.seed * 0.37) % 1))
              const y = spine[1] - (C[1] - E[1]); if (y < 0.03) { const need = 0.068 + Math.max(0, -y - 0.03) * 0.75 + 0.018 * ((o.seed * 0.37) % 1), h = Math.hypot(spine[0], spine[2] - C[2] * 0.4); if (h < need) { const f = need / (h || 1e-3); spine[0] *= f; spine[2] = C[2] * 0.4 + (spine[2] - C[2] * 0.4) * f } if (spine[2] > C[2] + 0.045 && y < -0.02) spine[2] = mix(spine[2], C[2] + 0.045, 0.35) }
              if (spine[2] > C[2] + 0.035 && spine[1] < C[1] + 0.045) { const w = 0.066 * sm(C[1] + 0.045, C[1] - 0.02, spine[1]); if (Math.abs(spine[0]) < w) spine[0] = Math.sign(spine[0] || rx) * w } // keep the face free
              pts.push([spine[0], spine[1], spine[2]])
            } else if (g.coil) { const an = ph + t * 11, c = g.coil * Math.min(1, t * 3); pts.push([0, 1, 2].map((q) => spine[q] + (a[q] * Math.cos(an) + b[q] * Math.sin(an)) * c) as V3) }
            else pts.push([...spine])
          }
        }
        const t0: V3 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]], tw = (rnd() - 0.5) * (g.coil ? 3 : 0.9)
        let sd: V3 = [t0[1] * n[2] - t0[2] * n[1], t0[2] * n[0] - t0[0] * n[2], t0[0] * n[1] - t0[1] * n[0]]; const sl = Math.hypot(...sd) || 1; sd = sd.map((v, k) => v / sl + n[k] * tw) as V3
        const s2 = Math.hypot(...sd) || 1; list.push({ pts, side: sd.map((v) => v / s2) as V3, w: g.width * (0.75 + 0.5 * rnd()), seed: rnd(), deep: rnd(), n })
      }
      this.mesh.geometry.dispose(); this.mesh.geometry = this.ribbons(list, s.segs, C)
    }

    if (s.core) {
      const g = new THREE.BufferGeometry(), I = this.d.bodySub.index, map = new Map<number, number>(), P: number[] = [], idx: number[] = []
      for (let i = 0; i < I.length; i += 3) {
        if (S[I[i]] < 0.35 || S[I[i + 1]] < 0.35 || S[I[i + 2]] < 0.35 || Math.abs(R[I[i] * 3]) > 0.7) continue
        for (let k = 0; k < 3; k++) {
          const v = I[i + k]; let m = map.get(v)
          if (m === undefined) {
            m = map.size; map.set(v, m); const up = (R[v * 3 + 1] - ey) / 1.06, L = this.bulk(S[v], up, s.core), bump = 1 + 0.12 * Math.sin(R[v * 3] * 13 + R[v * 3 + 1] * 17) * Math.sin(R[v * 3 + 2] * 15)
            for (let c = 0; c < 3; c++) P.push(pos[v * 3 + c] - head.getComponent(c) + nor[v * 3 + c] * L * bump)
          }
          idx.push(m)
        }
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); this.core.geometry.dispose(); this.core.geometry = g
    }
    if (this.style === 'ponytail') this.pony(C, E); else if (this.style === 'bun') this.bun(C, E)
  }

  /** How far the mass of curly hair stands off the head. */
  private bulk(edge: number, up: number, k: number) { return (this.style === 'afro' ? mix(0.045, 0.088, sm(-0.1, 0.7, up)) : mix(0.012, 0.032, sm(0.25, 0.7, up))) * k * (1 - (1 - Math.min(1, Math.max(0, edge) * 0.3)) ** 2) }

  private ribbons(list: { pts: V3[]; side: V3; w: number; seed: number; deep: number; n: V3 }[], segs: number, C: V3, fade = 1) {
    const n = list.length, vs = (segs + 1) * 2, P = new Float32Array(n * vs * 3), N = new Float32Array(n * vs * 3), T = new Float32Array(n * vs * 3), H = new Float32Array(n * vs * 4), I = new Uint32Array(n * segs * 6); let w = 0
    list.forEach((c, i) => {
      for (let j = 0; j <= segs; j++) {
        const p = c.pts[j], q = c.pts[Math.min(segs, j + 1)], o = c.pts[Math.max(0, j - 1)], t = j / segs, tx = q[0] - o[0], ty = q[1] - o[1], tz = q[2] - o[2], tl = Math.hypot(tx, ty, tz) || 1
        let nx = p[0] - C[0] + c.n[0] * 0.05, ny = p[1] - C[1] + c.n[1] * 0.05, nz = p[2] - C[2] + c.n[2] * 0.05; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl
        for (let s = 0; s < 2; s++) {
          const v = i * vs + j * 2 + s, x = (s - 0.5) * c.w * (1 - 0.35 * t)
          for (let k = 0; k < 3; k++) P[v * 3 + k] = p[k] + c.side[k] * x
          N[v * 3] = nx; N[v * 3 + 1] = ny; N[v * 3 + 2] = nz; T[v * 3] = tx / tl; T[v * 3 + 1] = ty / tl; T[v * 3 + 2] = tz / tl
          H[v * 4] = s; H[v * 4 + 1] = t * fade; H[v * 4 + 2] = c.seed; H[v * 4 + 3] = Math.min(1, 0.25 + t * 0.9 + c.deep * 0.35)
        }
        if (j < segs) { const v = i * vs + j * 2; I.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], w); w += 6 }
      }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 3)); g.setAttribute('aH', new THREE.BufferAttribute(H, 4)); g.setIndex(new THREE.BufferAttribute(I, 1))
    return g
  }

  private tie(y: number, z: number, r: number) { const b = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.34, 10, 26), new THREE.MeshStandardMaterial({ color: '#b3121d', roughness: 0.7 })); b.position.set(0, y, z); return b }
  private pony(C: V3, E: V3) {
    const list: Parameters<Hair['ribbons']>[0] = []; let q = 77; const rnd = () => { q = (q * 16807) % 2147483647; return q / 2147483647 }
    for (let i = 0; i < 260; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.013, len = 0.3 * (0.82 + 0.25 * rnd()), pts: V3[] = [], spread = 0.6 + rnd() * 1.5, wave = rnd() * 6
      for (let k = 0; k <= 12; k++) { const t = k / 12, puff = r * (1 + spread * Math.sin(Math.min(1, t * 1.15) * Math.PI) * 1.3); pts.push([Math.cos(a) * puff + Math.sin(t * 5 + wave) * 0.003, 0.012 + Math.sin(a) * puff + 0.028 * Math.sin(t * 2.6) - t * t * len, -0.01 - 0.062 * Math.sin(Math.min(1, t * 1.6) * 1.57) + Math.sin(a) * puff * 0.5]) }
      list.push({ pts, side: [Math.cos(a + 1.57), 0.1, Math.sin(a + 1.57)], w: 0.013, seed: rnd(), deep: rnd(), n: [Math.cos(a), 0.2, Math.sin(a) - 0.5] })
    }
    const m = new THREE.Mesh(this.ribbons(list, 12, [0, -0.1, 0.01]), this.mat); m.castShadow = true; this.tail.add(m, this.tie(0.004, -0.004, 0.0165)); this.tail.position.set(0, C[1] + E[1] * 0.42, C[2] - E[2] * 1.03)
  }
  private bun(C: V3, E: V3) {
    const list: Parameters<Hair['ribbons']>[0] = []; let q = 31; const rnd = () => { q = (q * 16807) % 2147483647; return q / 2147483647 }, R = 0.036
    for (let i = 0; i < 420; i++) { // wound around like yarn
      const tilt = (rnd() - 0.5) * 1.5, a0 = rnd() * 6.283, sweep = 1.6 + rnd(), rr = R * (0.94 + 0.1 * rnd()), pts: V3[] = []
      for (let k = 0; k <= 8; k++) { const a = a0 + (k / 8) * sweep, h = Math.sin(tilt) * 0.85, c = Math.cos(tilt); pts.push([Math.cos(a) * c * rr, Math.sin(a) * c * rr, h * rr * 0.8]) }
      const a = a0 + sweep / 2; list.push({ pts, side: [Math.cos(a) * -Math.sin(tilt), Math.sin(a) * -Math.sin(tilt), Math.cos(tilt)], w: 0.011, seed: rnd(), deep: 0.6 + 0.4 * rnd(), n: [Math.cos(a), Math.sin(a), 0] })
    }
    const m = new THREE.Mesh(this.ribbons(list, 8, [0, 0, 0], 0.4), this.mat), core = new THREE.Mesh(new THREE.SphereGeometry(R * 0.93, 20, 14), this.coreMat); core.scale.z = 0.8; m.castShadow = true
const o = new THREE.Vector3(0, 0.62, -0.78); this.tail.add(core, m, this.tie(0, -0.027, 0.019)); this.tail.rotation.set(-2.47, 0, 0); this.tail.position.set(0, C[1] + E[1] * 0.66, C[2] - E[2] * 0.8).addScaledVector(o, 0.027)
  }

  /** `sway` is how hard the head just moved; a ponytail follows late. */
  tick(dt: number, swayX: number, swayZ: number) {
    if (this.style !== 'ponytail') return
    this.time += dt; this.tail.rotation.set(0.04 * Math.sin(this.time * 1.7) + swayZ, 0, 0.04 * Math.sin(this.time * 1.2) + swayX)
  }
}
