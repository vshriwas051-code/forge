import * as THREE from 'three'
import type { BodyData } from './bodyData'
import { Hair } from './hair'
import type { Look, Outfit } from './look'
import { faceless, headWeight } from './mannequin'
import { clothShadow, makeUniforms, patchBody, patchCloth } from './materials'
import { blendShape, lean, newFine, refine, type BodyShape, type Fine } from './shape'
import { Shoes } from './shoes'

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const OUTFIT_ID: Record<Outfit, number> = { shorts: 0, tank: 1, tee: 2, sport: 3 }
const SIDES = ['L', 'R'] as const

/** What the skeleton and the loose parts need to know about one body shape. */
interface Frame { joints: THREE.Vector3[]; eyes: THREE.Vector3[]; eyeR: number; floor: number; front: Float32Array; side: Float32Array }
const BIN = 0.02, BINS = 110

interface Want { t: number; ms: number; done?: () => void }

/** The user's figure: skinned body, clothes, shoes, eyes and hair on one skeleton. */
export class Avatar {
  readonly group = new THREE.Group()
  readonly bones: Record<string, THREE.Bone> = {}
  readonly bind: Record<string, THREE.Vector3> = {}
  readonly uniforms = makeUniforms()
  readonly hair: Hair
  floor = 0
  shape!: BodyShape

  private list: THREE.Bone[] = []; private skeleton: THREE.Skeleton
  private coarse: Float32Array; private mus: Float32Array;
  readonly body: THREE.SkinnedMesh; private cloth: THREE.SkinnedMesh; private caster: THREE.SkinnedMesh; private lash: THREE.SkinnedMesh; private shoes: Shoes
  private eyes: THREE.Mesh[] = []; private lids = 0
  private a!: Frame; private b!: Frame
  private goal: Float32Array; private last!: Float32Array; readonly fine: Fine; private def = [0.5, 0.5]
  private anim: Want | null = null; private next: (Want & { s: BodyShape }) | null = null; private job: Generator | null = null
  /** goes up whenever the skeleton gets new proportions */
  version = 0

  /** `plain` makes the faceless mannequin that demonstrates exercises. */
  constructor(readonly d: BodyData, readonly plain = false) {
    const { verts, body } = d.meta.counts
    this.coarse = new Float32Array(verts * 3); this.goal = new Float32Array(verts * 3); this.mus = new Float32Array(verts); this.fine = newFine(d)
    d.meta.bones.forEach((b, i) => { const bone = new THREE.Bone(); bone.name = b.name; this.list[i] = this.bones[b.name] = bone; if (b.parent >= 0) this.list[b.parent].add(bone) })
    this.skeleton = new THREE.Skeleton(this.list)

    const skin = new THREE.MeshPhysicalMaterial({ roughness: 0.5, specularIntensity: 0.62, sheen: 0.12, sheenRoughness: 0.5, sheenColor: '#ffe6d8' }); patchBody(skin, this.uniforms)
    this.body = this.skinned(d.bodySub.count, d.bodySub.index, d.bodyRef, d.bodySkinIndex, d.bodySkinWeight, skin)
    const stat = new Uint8Array(d.bodySub.count * 2); for (let i = 0; i < d.bodySub.count; i++) { stat[i * 2] = d.ao[i]; stat[i * 2 + 1] = d.crease[i] }
    if (plain) headWeight(d).forEach((h, i) => { const k = Math.min(1, h * 1.6); stat[i * 2] += (255 - stat[i * 2]) * k; stat[i * 2 + 1] += (128 - stat[i * 2 + 1]) * k })
    this.body.geometry.setAttribute('aStat', new THREE.BufferAttribute(stat, 2, true)); this.body.receiveShadow = true

    const fabric = new THREE.MeshPhysicalMaterial({ roughness: 0.94, specularIntensity: 0.35, sheen: 0.35, sheenRoughness: 0.8, sheenColor: '#4a4c52', side: THREE.DoubleSide }); patchCloth(fabric, this.uniforms)
    this.cloth = this.skinned(d.clothSub.count, d.clothSub.index, d.clothRef, d.clothSkinIndex, d.clothSkinWeight, fabric)
    this.cloth.receiveShadow = this.cloth.castShadow = true; this.cloth.customDepthMaterial = clothShadow(this.uniforms)

    // the shadow of the body comes from the light version of the mesh
    const q = d.bodyQuads, ci = new Uint16Array((q.length / 4) * 6); for (let f = 0, w = 0; f < q.length; f += 4) { ci.set([q[f], q[f + 1], q[f + 2], q[f], q[f + 2], q[f + 3]], w); w += 6 }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(this.coarse.subarray(0, body * 3), 3)); cg.setIndex(new THREE.BufferAttribute(ci, 1))
    cg.setAttribute('skinIndex', new THREE.BufferAttribute(d.bodySkinIndex.subarray(0, body * 4), 4)); cg.setAttribute('skinWeight', new THREE.BufferAttribute(d.bodySkinWeight.subarray(0, body * 4), 4, true))
    this.caster = new THREE.SkinnedMesh(cg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); this.caster.castShadow = true; this.caster.frustumCulled = false; this.caster.bind(this.skeleton, new THREE.Matrix4())

    const lq = d.lashQuads, li = new Uint16Array((lq.length / 4) * 6); for (let f = 0, w = 0; f < lq.length; f += 4) { li.set([lq[f], lq[f + 1], lq[f + 2], lq[f], lq[f + 2], lq[f + 3]], w); w += 6 }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d.lashVert.length * 3), 3)); lg.setAttribute('uv', new THREE.BufferAttribute(d.lashUv, 2)); lg.setIndex(new THREE.BufferAttribute(li, 1))
    lg.setAttribute('skinIndex', new THREE.BufferAttribute(d.lashSkinIndex, 4)); lg.setAttribute('skinWeight', new THREE.BufferAttribute(d.lashSkinWeight, 4, true))
    this.lash = new THREE.SkinnedMesh(lg, new THREE.MeshBasicMaterial({ color: '#0b0706', side: THREE.DoubleSide, transparent: true, opacity: 0.32 })); this.lash.frustumCulled = false; this.lash.bind(this.skeleton, new THREE.Matrix4())

    this.shoes = new Shoes(this.skeleton, (n) => d.meta.bones.findIndex((b) => b.name === n))
    this.group.add(this.list[0], this.caster, this.body, this.cloth, this.lash, ...this.shoes.meshes)

    const eyeMat = new THREE.MeshPhysicalMaterial({ map: eyeTexture(), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 })
    for (let i = 0; i < 2; i++) { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), eyeMat); e.receiveShadow = true; this.eyes.push(e); this.bones.head.add(e) }
    this.hair = new Hair(d, this.bones.head, this.uniforms)
    if (plain) {
      const u = this.uniforms; u.uPlain.value = 1; u.uSkin.value.set('#a3a3a5'); u.uOutfit.value = 4; this.lash.visible = false; this.shoes.meshes.forEach((m) => (m.visible = false)); this.eyes.forEach((e) => (e.visible = false))
      skin.roughness = 0.56; skin.specularIntensity = 0.5; skin.sheen = 0.3; skin.sheenRoughness = 0.6; skin.sheenColor.set('#ffffff'); fabric.roughness = 0.88; fabric.sheen = 0.12
    }
  }

  private skinned(n: number, idx: Uint16Array, ref: Float32Array, si: Uint8Array, sw: Uint8Array, mat: THREE.Material) {
    const g = new THREE.BufferGeometry(), dyn = (size: number) => { const a = new THREE.BufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); return a }
    for (const k of ['position', 'normal', 'aPosB', 'aNorB']) g.setAttribute(k, dyn(3))
    g.setAttribute('aFx', dyn(2)); g.setAttribute('aRef', new THREE.BufferAttribute(ref, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1))
    const m = new THREE.SkinnedMesh(g, mat); m.frustumCulled = false; m.bind(this.skeleton, new THREE.Matrix4()); return m
  }

  setLook(l: Look) {
    const u = this.uniforms
    u.uSkin.value.set(l.skin); u.uHair.value.set(l.hairColor); u.uBeard.value = l.beard === 'full' ? 0.95 : l.beard === 'stubble' ? 0.42 : 0; u.uOutfit.value = OUTFIT_ID[l.outfit]
    this.hair.set(l.hair)
  }

  /** Starts building a shape a little per frame while nobody is looking yet; `finish` does the rest at once. */
  prepare(s: BodyShape) { this.shape = s; this.job = this.build({ s, t: 0, ms: 0 }) }
  finish() { while (this.job) this.work() }
  get built() { return !!this.a && !this.job }
  work() { if (this.job?.next().done) this.job = null }

  /** Light up (and tighten) muscle groups. Keys are group indexes, values 0..1. */
  highlight(w: Record<number, number>) {
    const { d } = this, { body: nb, cloth: nc } = d.meta.counts, g = new Float32Array(nb), c = new Float32Array(nc), keys = Object.keys(w).map(Number)
    for (let v = 0; v < nb; v++) for (const k of keys) g[v] = Math.max(g[v], (d.glow[v * 13 + k] / 255) * w[k])
    for (let v = 0; v < nc; v++) { const y = d.ref[(nb + v) * 3 + 1]; for (const k of keys) if ((k !== 7 && k !== 8) || y > 1.35) c[v] = Math.max(c[v], Math.min(1, (d.infl[(nb + v) * 13 + k] / 255) * 1.25) * w[k]) }
    for (const [f, q] of [[g, d.bodyQuads], [c, d.clothQuads]] as const) feather(f, q)
    for (const [m, a] of [[this.body, d.bodySub.apply(g, 1)], [this.cloth, d.clothSub.apply(c, 1)]] as const) { const fx = m.geometry.getAttribute('aFx') as THREE.BufferAttribute; for (let i = 0; i < a.length; i++) (fx.array as Float32Array)[i * 2] = a[i]; fx.needsUpdate = true }
  }

  /** Apply a body shape. With a duration the work is spread over a few frames and the body then morphs on the GPU, so growth is visible and nothing stutters. */
  setShape(s: BodyShape, ms = 0, done?: () => void) {
    this.shape = s; const want = { s, t: 0, ms, done }
    if (ms && this.a) { this.next = want; return }
    this.next = null; this.job = null; this.anim = null; for (const _ of this.build(want)) void _
  }

  private *build(w: Want & { s: BodyShape }) {
    const { s } = w; blendShape(this.d, s, this.goal, this.mus); yield
    yield* refine(this.d, s, this.goal, this.mus, this.fine); if (this.plain) { yield; yield* faceless(this.d, this.fine); this.goal.set(this.fine.body.subarray(0, this.d.meta.counts.body * 3)); this.uniforms.uOutfit.value = s.sex === 'female' ? 3 : 4 } yield
    if (this.anim) this.freeze()
    this.b = this.measure(this.goal); this.version++
    for (const [m, p, n] of [[this.body, this.fine.body, this.fine.bodyN], [this.cloth, this.fine.cloth, this.fine.clothN]] as const)
      for (const [k, a] of [['aPosB', p], ['aNorB', n]] as const) { const t = m.geometry.getAttribute(k) as THREE.BufferAttribute; (t.array as Float32Array).set(a); t.needsUpdate = true }
    const u = this.uniforms, avg = s.muscles.reduce((a, b) => a + b, 0) / s.muscles.length; this.def = [w.ms ? u.uDef.value : 0, (0.25 + Math.min(1, avg * 1.1)) * (0.35 + 0.65 * lean(s.fat))]
    u.uFem.value = s.sex === 'female' ? 1 : 0; u.uAge.value = Math.min(1, Math.max(0, (s.age - 35) / 45)); this.last = this.goal.slice()
    if (w.ms) this.anim = w; else this.settle()
  }

  /** The target shape becomes the current one. */
  private settle() {
    for (const m of [this.body, this.cloth]) for (const [p, q] of [['position', 'aPosB'], ['normal', 'aNorB']]) { const t = m.geometry.getAttribute(p) as THREE.BufferAttribute; (t.array as Float32Array).set(m.geometry.getAttribute(q).array as Float32Array); t.needsUpdate = true }
    const C = this.coarse, { d } = this; C.set(this.last); this.anim = null; this.uniforms.uMix.value = 0; this.uniforms.uDef.value = this.def[1]; this.a = this.b; this.place(this.a, this.a, 0); this.version++
    ;(this.caster.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    const lp = this.lash.geometry.getAttribute('position') as THREE.BufferAttribute; d.lashVert.forEach((v, i) => { for (let c = 0; c < 3; c++) (lp.array as Float32Array)[i * 3 + c] = C[v * 3 + c] }); lp.needsUpdate = true
    this.hair.update(this.body.geometry.getAttribute('position').array as Float32Array, this.body.geometry.getAttribute('normal').array as Float32Array, this.bind.head)
    let z0 = 9, z1 = -9; for (let v = 0; v < d.meta.counts.body; v++) if (C[v * 3 + 1] < this.floor + 0.07) { const z = C[v * 3 + 2]; z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
    this.shoes.fit(SIDES.map((s) => this.bind[`foot.${s}`]), z1 - z0, this.floor)
  }
  /** A new shape arrived mid-morph: continue from what is on screen. */
  private freeze() {
    const k = this.uniforms.uMix.value
    for (const m of [this.body, this.cloth]) for (const [p, q] of [['position', 'aPosB'], ['normal', 'aNorB']]) { const A = m.geometry.getAttribute(p) as THREE.BufferAttribute, B = m.geometry.getAttribute(q).array, a = A.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] += (B[i] - a[i]) * k; A.needsUpdate = true }
    const mix = (x: THREE.Vector3[], y: THREE.Vector3[]) => x.map((p, i) => p.clone().lerp(y[i], k)); this.a = { joints: mix(this.a.joints, this.b.joints), eyes: mix(this.a.eyes, this.b.eyes), front: this.b.front, side: this.b.side, eyeR: this.a.eyeR + (this.b.eyeR - this.a.eyeR) * k, floor: this.a.floor + (this.b.floor - this.a.floor) * k }
    this.uniforms.uMix.value = 0; this.anim = null
  }

  private measure(P: Float32Array): Frame {
    const { d } = this, mean = (ids: number[]) => { const o = v3(); for (const i of ids) { o.x += P[i * 3]; o.y += P[i * 3 + 1]; o.z += P[i * 3 + 2] } return o.multiplyScalar(1 / ids.length) }
    const eyes = d.meta.eyes.map(mean); let eyeR = 0, lo = 9; for (const i of d.meta.eyes[0]) eyeR = Math.max(eyeR, v3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).distanceTo(eyes[0]))
    for (let v = 0; v < d.meta.counts.body; v++) if (P[v * 3 + 1] < lo) lo = P[v * 3 + 1]
    // how far the belly, thighs and shins reach forward and sideways at each height, so bars and dumbbells can stay clear of them
    const front = new Float32Array(BINS).fill(-1), side = new Float32Array(BINS)
    for (let v = 0; v < d.meta.counts.body; v++) { const x = Math.abs(P[v * 3]), i = Math.floor((P[v * 3 + 1] - lo) / BIN); if (x < 0.22 && i < BINS) front[i] = Math.max(front[i], P[v * 3 + 2]); if (x < 0.32 && i < BINS) side[i] = Math.max(side[i], x) }
    for (const a of [front, side]) { const c = a.slice(); for (let i = 0; i < BINS; i++) a[i] = Math.max(c[Math.max(0, i - 1)], c[i], c[Math.min(BINS - 1, i + 1)]) }
    // eyelids turn around the eyeball
    return { joints: d.meta.bones.map((b) => (b.name.startsWith('orbic') ? eyes[b.name.endsWith('L') ? 0 : 1].clone() : mean(b.head))), eyes, eyeR, floor: lo - (this.plain ? 0 : 0.016), front, side }
  }
  private place(a: Frame, b: Frame, k: number) {
    this.d.meta.bones.forEach((b0, i) => { const h = (this.bind[b0.name] ??= v3()); h.copy(a.joints[i]).lerp(b.joints[i], k); this.list[i].position.copy(h); if (b0.parent >= 0) this.list[i].position.sub(this.bind[this.d.meta.bones[b0.parent].name]); this.skeleton.boneInverses[i].makeTranslation(-h.x, -h.y, -h.z) })
    this.eyes.forEach((e, i) => { e.position.copy(a.eyes[i]).lerp(b.eyes[i], k).sub(this.bind.head); e.scale.setScalar((a.eyeR + (b.eyeR - a.eyeR) * k) * 0.985) })
    this.floor = a.floor + (b.floor - a.floor) * k
  }

  /** Front (z) or side (x) of the unposed body at a height, clothes included. */
  reach(what: 'front' | 'side', y: number) { const f = this.b[what], u = Math.min(BINS - 1.001, Math.max(0, (y - this.b.floor) / BIN - 0.5)), i = Math.floor(u); return f[i] + (f[i + 1] - f[i]) * (u - i) + 0.012 }

  /** Eyelids (0 open, 1 closed) and where the eyes point, in degrees. */
  face(blink: number, yaw: number, pitch: number) {
    this.lids = blink; const D = Math.PI / 180
    for (const s of SIDES) { this.bones[`orbicularis03.${s}`].rotation.x = (26 * blink - 2.5 + pitch * 0.45) * D; this.bones[`orbicularis04.${s}`].rotation.x = -6 * blink * D }
    for (const e of this.eyes) e.rotation.set(pitch * D, yaw * D, 0, 'YXZ')
    void this.lids
  }

  /** Returns true while a morph is running. */
  tick(dt: number) {
    if (!this.job && this.next) { this.job = this.build(this.next); this.next = null }
    if (this.job?.next().done) this.job = null
    if (!this.anim) return false
    const a = this.anim; a.t = Math.min(1, a.t + (dt * 1000) / a.ms); const k = a.ms < 300 ? a.t : ease(a.t); this.uniforms.uMix.value = k; this.uniforms.uDef.value = this.def[0] + (this.def[1] - this.def[0]) * k; this.place(this.a, this.b, k)
    if (a.t >= 1) { this.settle(); a.done?.() }
    return true
  }
}

/** Lets a glow fade out over the surface, so a muscle never ends in a hard line. */
function feather(f: Float32Array, q: Uint16Array) {
  const s = new Float32Array(f.length), n = new Uint8Array(f.length)
  for (let r = 0; r < 5; r++) {
    s.fill(0); n.fill(0)
    for (let i = 0; i < q.length; i += 4) { const m = (f[q[i]] + f[q[i + 1]] + f[q[i + 2]] + f[q[i + 3]]) / 4; for (let k = 0; k < 4; k++) { s[q[i + k]] += m; n[q[i + k]]++ } }
    for (let v = 0; v < f.length; v++) if (n[v]) f[v] += (s[v] / n[v] - f[v]) * 0.8
  }
}

/** Eye seen from the front: +z looks out of u = 0.25. */
function eyeTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512
  const g = c.getContext('2d')!, cx = 256, cy = 256, R = 80
  g.fillStyle = '#d9d2cc'; g.fillRect(0, 0, 1024, 512)
  const w = g.createRadialGradient(cx, cy, R, cx, cy, R * 2.6); w.addColorStop(0, 'rgba(255,255,255,.35)'); w.addColorStop(1, 'rgba(190,120,105,.55)'); g.fillStyle = w; g.fillRect(0, 0, 512, 512)
  const iris = g.createRadialGradient(cx, cy, 20, cx, cy, R); iris.addColorStop(0, '#38200f'); iris.addColorStop(0.45, '#4a2b15'); iris.addColorStop(0.8, '#2a170b'); iris.addColorStop(1, 'rgba(22,12,7,.9)')
  g.fillStyle = iris; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill()
  for (let i = 0; i < 150; i++) { const a = i * 2.399, r0 = 30 + (i % 7), r1 = 58 + ((i * 13) % 16); g.strokeStyle = i % 3 ? 'rgba(140,92,52,.22)' : 'rgba(20,10,5,.35)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke() }
  g.fillStyle = '#050303'; g.beginPath(); g.arc(cx, cy, 31, 0, 7); g.fill()
  const top = g.createLinearGradient(0, cy - 90, 0, cy + 30); top.addColorStop(0, 'rgba(20,8,5,.85)'); top.addColorStop(0.45, 'rgba(20,8,5,.28)'); top.addColorStop(1, 'rgba(20,8,5,0)'); g.fillStyle = top; g.fillRect(0, 0, 512, 512) // shade of the upper lid
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
