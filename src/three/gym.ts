import * as THREE from 'three'
import type { Move, Prop } from './moves'
import type { Solved } from './pose'

export type Equipment = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'kettlebells' | 'bands' | 'medicine ball' | 'exercise ball' | 'e-z curl bar' | 'foam roll' | 'body only' | 'other'

const steel = new THREE.MeshStandardMaterial({ color: '#b9bcc2', metalness: 0.95, roughness: 0.28 })
const dark = new THREE.MeshStandardMaterial({ color: '#24262a', metalness: 0.5, roughness: 0.5 })
const rubber = new THREE.MeshStandardMaterial({ color: '#141517', roughness: 0.8 })
const vinyl = new THREE.MeshStandardMaterial({ color: '#2b2d31', roughness: 0.62 })
const red = new THREE.MeshStandardMaterial({ color: '#cf1b26', roughness: 0.55 })
const chalk = new THREE.MeshStandardMaterial({ color: '#8f9298', roughness: 0.9 })

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o }
const cyl = (r: number, l: number, m: THREE.Material, axis: 'x' | 'y' | 'z' = 'y', seg = 20) => { const o = mesh(new THREE.CylinderGeometry(r, r, l, seg), m); if (axis === 'x') o.rotation.z = Math.PI / 2; if (axis === 'z') o.rotation.x = Math.PI / 2; return o }
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o }
/** Rounded slab, used for every pad and cushion. */
const slab = (w: number, h: number, d: number, m: THREE.Material) => {
  const r = Math.min(0.022, h / 2.2), s = new THREE.Shape(), a = w / 2 - r, b = d / 2 - r
  s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, 1.5 * Math.PI); s.absarc(a, -b, r, 1.5 * Math.PI, 2 * Math.PI)
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 0.016), bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 5 })
  g.rotateX(-Math.PI / 2); g.translate(0, -(h - 0.016) / 2, 0)
  return mesh(g, m)
}
const beam = (a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, r: number, m: THREE.Material) => { const o = cyl(r, 1, m); stretch(o, new THREE.Vector3(...a), new THREE.Vector3(...b)); return o }
/** Posts and cables between the light and the body would paint stripes on it, so they throw no shadow. */
const still = <T extends THREE.Object3D>(...o: T[]) => { o.forEach((k) => k.traverse((m) => { m.castShadow = false })); return o }
function stretch(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a), l = d.length() || 1e-4
  o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(Y, d.multiplyScalar(1 / l)); o.scale.set(1, l, 1)
}

export function plate(r: number, w: number, m: THREE.Material, seg = 36) {
  const g = new THREE.Group(), ring = mesh(new THREE.TorusGeometry(r * 0.86, r * 0.13, seg > 36 ? 24 : 10, seg), m)
  ring.rotation.y = Math.PI / 2; ring.scale.z = w / (r * 0.26)
  g.add(cyl(r * 0.88, w * 0.55, m, 'x', seg), ring, cyl(r * 0.22, w * 1.15, steel, 'x'))
  return g
}
export function barbell(ez = false) {
  const g = new THREE.Group(), L = ez ? 0.62 : 0.98
  if (ez) {
    const pts = [-0.5, -0.24, -0.17, -0.07, 0.07, 0.17, 0.24, 0.5].map((x, i) => new THREE.Vector3(x, [0, 0, 0.03, 0, 0, 0.03, 0, 0][i], 0))
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1), 60, 0.013, 10), steel))
  } else g.add(cyl(0.014, 1.3, steel, 'x'))
  for (const s of [-1, 1]) {
    g.add(at(cyl(0.024, L - 0.64 + (ez ? 0.18 : 0), steel, 'x'), s * (ez ? 0.56 : L - 0.15), 0, 0))
    const r = ez ? 0.115 : 0.205, x0 = ez ? 0.5 : 0.68
    g.add(at(plate(r, 0.042, rubber), s * x0, 0, 0), at(plate(r * 0.8, 0.03, red), s * (x0 + 0.045), 0, 0), at(cyl(0.034, 0.025, dark, 'x'), s * (x0 + 0.08), 0, 0))
  }
  return g
}
export function dumbbell() {
  const g = new THREE.Group(); g.add(cyl(0.015, 0.14, steel, 'x'))
  for (const s of [-1, 1]) { const h = mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.07, 6), rubber, s * 0.1); h.rotation.z = Math.PI / 2; g.add(h, at(cyl(0.03, 0.074, red, 'x', 6), s * 0.1, 0, 0)) }
  return g
}
export function kettlebell() {
  const g = new THREE.Group()
  const h = mesh(new THREE.TorusGeometry(0.052, 0.014, 10, 26, Math.PI * 1.25), dark, 0, -0.045, 0); h.rotation.z = -Math.PI * 0.125
  g.add(h, at(mesh(new THREE.SphereGeometry(0.088, 24, 18), rubber), 0, -0.155, 0), at(cyl(0.05, 0.02, red, 'y'), 0, -0.238, 0))
  return g
}
const ball = (r: number, m: THREE.Material) => mesh(new THREE.SphereGeometry(r, 30, 22), m)
const grip = () => { const g = new THREE.Group(); g.add(cyl(0.017, 0.13, rubber, 'x')); return g }

/** Benches, bars, cables and whatever is in the figure's hands. */
export class Gym {
  readonly group = new THREE.Group()
  private held: THREE.Object3D | null = null
  private updaters: ((s: Solved, t: number) => void)[] = []
  /** what the hands must keep clear of the body */
  load: 'bar' | 'free' | 'none' = 'none'

  clear() {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    this.group.clear(); this.updaters = []; this.held = null
  }

  build(move: Move, eq: Equipment) {
    this.clear()
    const props = move.props ?? [], g = this.group
    const onBack = !!move.back && eq === 'barbell', long = move.pivot && eq === 'barbell', strap = move.strap && (eq === 'cable' || eq === 'bands')
    const hold = onBack ? 'none' : move.hold ?? 'two'
    this.load = hold === 'two' && !long && props.some((p) => p.k === 'cable' && p.wide) && eq !== 'bands' ? 'bar' : hold === 'two' && !long && (eq === 'barbell' || eq === 'e-z curl bar') ? 'bar' : hold !== 'none' && (eq === 'dumbbell' || eq === 'kettlebells') ? 'free' : 'none'
    const big = eq === 'exercise ball'
    if (onBack) this.prop({ k: 'onback' }, eq)
    if (strap) this.strapped(props, eq)
    for (const p of props) {
      if (strap && p.k === 'cable') continue
      if (big && (p.k === 'bench' || p.k === 'box') && !(p.k === 'bench' && p.tilt > 100)) { g.add(at(ball(0.27, chalk), 0, 0.2, p.z - (p.k === 'bench' ? 0.12 : 0))); continue }
      if (p.k === 'cable' && !['cable', 'machine', 'bands', 'other'].includes(eq)) continue
      this.prop(p, eq, hold === 'one')
    }
    if (hold === 'none') return
    const hands: (0 | 1)[] = hold === 'one' ? [0] : [0, 1]
    const mid = (s: Solved) => s.grip[0].clone().add(s.grip[1]).multiplyScalar(0.5)
    const hasCable = props.some((p) => p.k === 'cable')

    if (long) { // one end on the floor, the other in the hands
      const b = new THREE.Group(), to = new THREE.Vector3(...move.pivot!); b.add(at(cyl(0.014, 2, steel, 'x'), 0.96, 0, 0), at(cyl(0.024, 0.36, steel, 'x'), 0.12, 0, 0), at(plate(0.205, 0.042, rubber), 0.24, 0, 0), at(plate(0.164, 0.03, red), 0.195, 0, 0)); g.add(b)
      this.updaters.push((s) => { const h = hold === 'one' ? s.grip[0] : mid(s); b.position.copy(h); b.quaternion.setFromUnitVectors(X, to.clone().multiplyScalar(s.scale).sub(h).normalize()) })
    } else if (eq === 'barbell' || eq === 'e-z curl bar') {
      const b = barbell(eq !== 'barbell'); g.add(b); this.held = b
      if (hold === 'one') this.updaters.push((s) => { b.position.copy(s.grip[0]); b.quaternion.setFromUnitVectors(X, s.thumb[0]) })
      else this.updaters.push((s) => { b.position.copy(mid(s)); b.quaternion.setFromUnitVectors(X, s.grip[0].clone().sub(s.grip[1]).normalize()) })
    } else if (eq === 'dumbbell' || eq === 'kettlebells') {
      const items = hands.map(() => (eq === 'dumbbell' ? dumbbell() : kettlebell())); g.add(...items)
      this.updaters.push((s) => {
        const close = hold === 'two' && s.grip[0].distanceTo(s.grip[1]) < 0.23
        items.forEach((d, i) => {
          if (close && i) { d.visible = false; return }
          d.visible = true; d.position.copy(close ? mid(s) : s.grip[i])
          const ax = close && eq === 'kettlebells' ? X : s.thumb[i]
          if (eq === 'dumbbell') { d.quaternion.setFromUnitVectors(X, close ? s.thumb[0].clone().add(s.thumb[1]).normalize() : ax); d.scale.setScalar(close ? 1.25 : 1) }
          else d.rotation.y = Math.atan2(-ax.z, ax.x)
        })
      })
    } else if (eq === 'medicine ball' || eq === 'exercise ball') {
      const b = ball(eq === 'medicine ball' ? 0.12 : 0.27, eq === 'medicine ball' ? red : chalk)
      if (eq === 'medicine ball') { g.add(b); this.updaters.push((s) => { b.position.copy(mid(s)) }) }
    } else if (eq === 'cable' || eq === 'bands' || eq === 'machine') {
      const items = hands.map(() => grip()); g.add(...items)
      this.updaters.push((s) => items.forEach((d, i) => { d.position.copy(s.grip[i]); d.quaternion.setFromUnitVectors(X, s.thumb[i]) }))
      if (!hasCable && eq !== 'machine') this.prop(eq === 'bands' ? { k: 'cable', from: [0, 0.02, 0.05] } : { k: 'cable', from: [0, 0.16, 0.95] }, eq, hold === 'one')
      if (eq === 'machine' && !hasCable) {
        const arms = hands.map(() => cyl(0.018, 1, dark)); g.add(...arms)
        this.updaters.push((s) => arms.forEach((d, i) => stretch(d, s.grip[i], new THREE.Vector3((i ? -1 : 1) * 0.46, 1.62, -0.42))))
        for (const x of [-0.46, 0.46]) g.add(beam([x, 0, -0.42], [x, 1.66, -0.42], 0.03, dark))
        g.add(beam([-0.46, 1.64, -0.42], [0.46, 1.64, -0.42], 0.03, dark), at(slab(0.3, 0.6, 0.14, rubber), 0, 0.36, -0.52))
      }
    }
  }

  /** A cuff around the working ankle, tied to a low pulley or to the other foot. */
  private strapped(props: Prop[], eq: Equipment) {
    const c = props.find((p) => p.k === 'cable'), cuff = mesh(new THREE.TorusGeometry(0.047, 0.013, 8, 24), eq === 'bands' ? red : rubber); cuff.rotation.x = Math.PI / 2; this.group.add(cuff)
    const [line] = still(cyl(eq === 'bands' ? 0.007 : 0.0035, 1, eq === 'bands' ? red : steel, 'y', 8)), low = c && 'from' in c ? new THREE.Vector3(...c.from) : new THREE.Vector3(-1.05, 0.14, 0), pair = eq === 'bands' && !c, other = pair ? cuff.clone() : null; this.group.add(line); if (other) this.group.add(other)
    const up = new THREE.Vector3(0, 0.05, 0)
    this.updaters.push((s) => { const a = s.ankle[0].clone().add(up); cuff.position.copy(a); if (other) other.position.copy(s.ankle[1]).add(up); stretch(line, pair ? s.ankle[1].clone().add(up) : low, a) })
    if (eq === 'cable') { const x = low.x + (Math.abs(low.x) > 0.5 ? Math.sign(low.x) * 0.1 : 0), z = low.z + (Math.abs(low.x) > 0.5 ? 0 : 0.1); this.group.add(...still(beam([x, 0, z], [x, 2.1, z], 0.034, dark)), at(slab(0.3, 0.03, 0.42, dark), x, 0.015, z), at(slab(0.17, 0.5, 0.11, rubber), x, 0.35, z + 0.14)) }
  }

  /** Where a long bar sits, so the camera can keep its ends in view. */
  bar(s: Solved) { this.update(s, 0); return this.held && { p: this.held.position, q: this.held.quaternion } }

  update(s: Solved, t: number) { for (const u of this.updaters) u(s, t) }

  private prop(p: Prop, eq: Equipment, one = false) {
    const g = this.group, add = (...o: THREE.Object3D[]) => g.add(...o)
    switch (p.k) {
      case 'bench': {
        const b = new THREE.Group(); b.add(slab(0.3, 0.07, p.len, vinyl)); const tilt = (p.tilt * Math.PI) / 180
        b.rotation.x = tilt
        if (p.seat) { // backrest hinged at the seat
          b.position.set(0, p.y + 0.02 + (p.len / 2) * Math.sin(tilt), p.z - 0.11 - (p.len / 2) * Math.cos(tilt)); b.children[0].position.y = -0.05
          add(at(slab(p.seat[2], 0.07, 0.34, vinyl), 0, p.seat[0], 0.08))
          add(beam([0, 0.03, 0.2], [0, p.y - 0.05, 0.05], 0.028, dark), beam([0, 0.03, -0.55], [0, p.y + 0.18, -0.42], 0.028, dark), at(cyl(0.022, 0.5, dark, 'x'), 0, 0.03, 0.2), at(cyl(0.022, 0.5, dark, 'x'), 0, 0.03, -0.55), beam([0, 0.03, 0.2], [0, 0.03, -0.55], 0.022, dark))
        } else {
          b.position.set(0, p.y - 0.035, p.z); add(b)
          if (p.tilt < 100) for (const e of [-1, 1]) { const z = p.z + e * p.len * 0.38, y = p.y - 0.06 - Math.sin(tilt) * e * p.len * 0.38; add(beam([0, 0.03, z], [0, y, z], 0.028, dark), at(cyl(0.022, 0.46, dark, 'x'), 0, 0.03, z)) }
          else add(beam([0, 0.03, p.z + 0.12], [0, p.y - 0.12, p.z + 0.03], 0.03, dark), at(cyl(0.022, 0.46, dark, 'x'), 0, 0.03, p.z + 0.12))
        }
        add(b); break
      }
      case 'seat':
        add(at(slab(0.36, 0.07, 0.36, vinyl), 0, p.y - 0.03, p.z + 0.06), beam([0, 0.03, p.z + 0.04], [0, p.y - 0.06, p.z + 0.04], 0.035, dark), at(slab(0.46, 0.035, 0.6, dark), 0, 0.02, p.z))
        if (p.back !== undefined) { const b = slab(0.3, 0.07, 0.62, vinyl); b.rotation.x = Math.PI / 2 + (p.back * Math.PI) / 180; const s = Math.sin((-p.back * Math.PI) / 180); add(at(b, 0, p.y + 0.4, p.z - 0.2 - 0.36 * s), beam([0, 0.03, p.z - 0.28], [0, p.y + 0.45, p.z - 0.26 - 0.38 * s], 0.03, dark)) }
        break
      case 'box': { const w = p.w ?? 0.56; add(at(slab(w, Math.max(0.05, p.h * 0.18), p.d, vinyl), 0, p.h - p.h * 0.09, p.z), at(slab(w * 0.82, p.h * 0.8, p.d * 0.8, dark), 0, p.h * 0.41, p.z)); break }
      case 'highbar': {
        const w = 0.72; add(at(cyl(0.016, w * 2, steel, 'x'), 0, p.y, p.z))
        for (const s of [-1, 1]) add(...still(beam([s * w, 0, p.z], [s * w, p.y + 0.02, p.z], 0.03, dark)), at(cyl(0.026, 0.6, dark, 'z'), s * w, 0.03, p.z))
        break
      }
      case 'dipbars': for (const s of [-1, 1]) { add(at(cyl(0.018, 0.62, steel, 'z'), s * 0.27, p.y, 0), beam([s * 0.27, 0, -0.3], [s * 0.27, p.y, -0.3], 0.024, dark), beam([s * 0.27, 0, 0.3], [s * 0.27, p.y, 0.3], 0.024, dark), at(cyl(0.024, 0.75, dark, 'z'), s * 0.27, 0.03, 0)) } break
      case 'mat': add(at(slab(0.72, 0.022, 2.1, vinyl), 0, 0.004, -0.2)); break
      case 'cable': {
        const m = eq === 'bands' ? red : steel, r = eq === 'bands' ? 0.007 : 0.0035
        const n = one ? 1 : 2, lines = Array.from({ length: n }, () => cyl(r, 1, m, 'y', 8)); add(...still(...lines))
        const [ax, ay, az] = p.from, from = (i: number) => new THREE.Vector3(p.split && i ? -ax : ax, ay, az)
        let bar: THREE.Object3D | null = null
        if (p.wide && eq !== 'bands') { bar = cyl(0.014, p.wide * 2, steel, 'x'); add(bar) }
        this.updaters.push((s) => {
          const mid = s.grip[0].clone().add(s.grip[1]).multiplyScalar(0.5)
          if (bar) { bar.position.copy(mid); lines.forEach((l) => stretch(l, from(0), mid)) } else lines.forEach((l, i) => stretch(l, from(i), s.grip[i]))
        })
        if (eq !== 'bands') for (const i of p.split ? [0, 1] : [0]) {
          const f = from(i), px = f.x + (Math.abs(f.x) > 0.5 ? Math.sign(f.x) * 0.1 : 0), pz = f.z + (Math.abs(f.x) > 0.5 ? 0 : f.z < 0.35 ? -0.02 : 0.1), H = Math.max(2.12, f.y + 0.1)
          if (f.z < 0.35 && Math.abs(f.x) < 0.5) { add(...still(beam([-0.55, 0, 0.62], [-0.55, H, 0.62], 0.028, dark), beam([0.55, 0, 0.62], [0.55, H, 0.62], 0.028, dark), beam([-0.55, H, 0.62], [0.55, H, 0.62], 0.028, dark), beam([0, H, 0.62], [0, H, f.z], 0.024, dark))) }
          else add(...still(beam([px, 0, pz], [px, H, pz], 0.034, dark)), at(slab(0.3, 0.03, 0.42, dark), px, 0.015, pz), at(slab(0.17, 0.5, 0.11, rubber), px, 0.35, pz + (Math.abs(f.x) > 0.5 ? -0.14 : 0.14)))
          const pul = mesh(new THREE.TorusGeometry(0.036, 0.012, 8, 22), dark, f.x, f.y, f.z); pul.rotation.y = Math.abs(f.x) > 0.5 ? 0 : Math.PI / 2; add(pul)
        }
        break
      }
      case 'pad':
        if (p.at === 'ankles') { const r = at(cyl(0.05, 0.42, vinyl, 'x'), 0, 0, 0); add(r); this.updaters.push((s) => { const a = s.ankle[0].clone().add(s.ankle[1]).multiplyScalar(0.5); r.position.copy(a); const up = s.hip.clone().sub(a).normalize(); r.position.addScaledVector(up, 0.09).add(new THREE.Vector3(0, a.y < 0.3 && s.hip.y > 0.8 ? 0.02 : 0.055, a.y < 0.3 && s.hip.y > 0.8 ? 0.085 : a.z < 0 ? -0.01 : 0.055)) }) }
        if (p.at === 'thighs') add(at(slab(0.42, 0.12, 0.26, vinyl), 0, 0.72, 0.14), beam([0, 0.03, 0.12], [0, 0.68, 0.14], 0.035, dark), at(slab(0.5, 0.035, 1.0, dark), 0, 0.02, -0.2), beam([-0.25, 0.03, -0.5], [-0.25, 0.32, -0.5], 0.022, dark), beam([0.25, 0.03, -0.5], [0.25, 0.32, -0.5], 0.022, dark))
        if (p.at === 'back') { const b = slab(0.38, 0.09, 0.8, vinyl); add(b, beam([-0.3, 0, -0.42], [-0.3, 1.9, -0.86], 0.028, dark), beam([0.3, 0, -0.42], [0.3, 1.9, -0.86], 0.028, dark), at(slab(0.7, 0.05, 0.5, dark), 0, 0.02, 0.28)); this.updaters.push((s) => { const c = s.hip.clone().lerp(s.chest, 0.62), n = Z.clone().applyQuaternion(s.torsoQ); b.position.copy(c).addScaledVector(n, -0.19); b.quaternion.copy(s.torsoQ).multiply(new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2)) }) }
        if (p.at === 'feet') { const f = slab(0.62, 0.05, 0.42, dark); add(f); this.updaters.push((s) => { const a = s.ankle[0].clone().add(s.ankle[1]).multiplyScalar(0.5), d = a.clone().sub(s.hip).normalize(); if (s.hip.y > 0.4 && a.y < 0.35) d.set(0, -0.25, 1).normalize(); f.position.copy(a).addScaledVector(d, 0.125); f.quaternion.setFromUnitVectors(Y, d) }) }
        break
      case 'onback': { const b = barbell(); add(b); this.held = b; this.updaters.push((s) => { b.position.copy(s.chest).add(new THREE.Vector3(0, 0.055, -0.115).multiplyScalar(s.scale).applyQuaternion(s.torsoQ)); b.quaternion.copy(s.torsoQ) }); break }
      case 'onhips': { const b = eq === 'barbell' ? barbell() : new THREE.Group(); add(b); this.held = eq === 'barbell' ? b : null; this.updaters.push((s) => { b.position.copy(s.hip).add(new THREE.Vector3(0, 0.03, 0.15).multiplyScalar(s.scale).applyQuaternion(s.torsoQ)) }); break }
      case 'wheel': { const w = new THREE.Group(); w.add(cyl(0.09, 0.05, rubber, 'x', 30), cyl(0.05, 0.056, red, 'x'), cyl(0.014, 0.34, steel, 'x')); add(w); this.updaters.push((s) => { const z = (s.grip[0].z + s.grip[1].z) / 2; w.position.set(0, 0.095, z); w.rotation.x = z / 0.09 }); break }
      case 'roller': add(at(cyl(0.09, 0.62, red, 'x', 30), 0, 0.09, 0.32)); break
      case 'ball': add(at(ball(0.27, chalk), 0, 0.27, 0)); break
      case 'wall': add(at(slab(1.3, 2.05, 0.05, dark), 0, 1.02, 0.78)); break
      case 'treadmill': add(at(slab(0.62, 0.05, 1.6, rubber), 0, -0.02, 0), at(slab(0.09, 0.09, 1.62, dark), 0.35, 0.01, 0), at(slab(0.09, 0.09, 1.62, dark), -0.35, 0.01, 0), beam([0.35, 0, 0.74], [0.35, 1.12, 0.86], 0.026, dark), beam([-0.35, 0, 0.74], [-0.35, 1.12, 0.86], 0.026, dark), at(slab(0.72, 0.18, 0.05, dark), 0, 1.14, 0.86), at(slab(0.3, 0.1, 0.056, red), 0, 1.14, 0.856)); break
      case 'stairs': add(at(slab(0.3, 0.05, 0.36, rubber), 0.13, 0.17, 0.2), at(slab(0.3, 0.05, 0.36, rubber), -0.13, 0.17, 0.2), at(slab(0.55, 0.15, 0.9, dark), 0, 0.07, 0.3), beam([0.27, 0.1, 0.62], [0.27, 1.3, 0.5], 0.024, dark), beam([-0.27, 0.1, 0.62], [-0.27, 1.3, 0.5], 0.024, dark), at(slab(0.6, 0.16, 0.05, dark), 0, 1.38, 0.56)); break
      case 'bike': {
        const w = new THREE.Group(); w.add(plate(0.23, 0.05, dark)); w.position.set(0, 0.34, 0.68); const c = new THREE.Group(); c.position.set(0, 0.36, 0.2)
        c.add(beam([0.07, 0, 0], [0.07, 0.17, 0], 0.012, steel), beam([-0.07, 0, 0], [-0.07, -0.17, 0], 0.012, steel), cyl(0.07, 0.04, red, 'x'))
        add(w, c, at(slab(0.22, 0.06, 0.27, vinyl), 0, 0.91, -0.1), beam([0, 0.05, -0.16], [0, 0.9, -0.1], 0.03, dark), beam([0, 0.36, 0.2], [0, 0.36, 0.68], 0.028, dark), beam([0, 0.05, 0.66], [0, 1.1, 0.52], 0.03, dark), beam([0, 0.05, -0.16], [0, 0.36, 0.2], 0.03, dark), at(cyl(0.016, 0.52, rubber, 'x'), 0, 1.1, 0.56), at(cyl(0.024, 0.5, dark, 'x'), 0, 0.03, -0.24), at(cyl(0.024, 0.5, dark, 'x'), 0, 0.03, 0.78), beam([0, 0.04, -0.24], [0, 0.04, 0.78], 0.024, dark))
        this.updaters.push((_s, t) => { c.rotation.x = t * Math.PI * 2; w.rotation.x = t * Math.PI * 6 }); break
      }
      case 'rower': { const seat = at(slab(0.3, 0.05, 0.24, vinyl), 0, 0.3, 0); add(seat, beam([0, 0.2, -0.75], [0, 0.24, 0.8], 0.032, dark), at(slab(0.44, 0.3, 0.3, dark), 0, 0.32, 0.98), at(cyl(0.02, 0.5, dark, 'x'), 0, 0.03, -0.72), beam([0, 0.03, -0.72], [0, 0.2, -0.72], 0.022, dark)); this.updaters.push((s) => { seat.position.z = s.hip.z }); break }
      case 'sled': {
        const q = new THREE.Group(); add(q); q.add(at(slab(0.72, 0.06, 0.95, dark), 0, 0.05, 0.42), beam([0.21, 0.05, 0.06], [0.21, 1.25, 0], 0.02, steel), beam([-0.21, 0.05, 0.06], [-0.21, 1.25, 0], 0.02, steel), ...[0.12, 0.17, 0.22].map((y, i) => { const d = plate(0.2, 0.045, i === 1 ? red : rubber); d.rotation.z = Math.PI / 2; return at(d, 0, y, 0.52) }))
        this.updaters.push((s) => { q.position.z = (s.grip[0].z + s.grip[1].z) / 2 }); break
      }
      case 'rope': {
        const pts = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI; return new THREE.Vector3(Math.cos(a) * 0.42, -Math.sin(a) * 1.02, 0) })
        const r = new THREE.Group(); r.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.005, 6), red)); add(r)
        this.updaters.push((s, t) => { r.position.copy(s.grip[0].clone().add(s.grip[1]).multiplyScalar(0.5)); r.rotation.x = (t - 0.5) * Math.PI * 2 }); break
      }
    }
  }
}
