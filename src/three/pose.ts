import * as THREE from 'three'
import type { Avatar } from './avatar'

export type V = [number, number, number]
type Frame = 'torso' | 'world' | 'hips'
/**
 * Poses are written for the LEFT side (+x) and mirrored unless a right side is given.
 * Units are metres on a 1.74 m reference body: hips at 0.93, shoulders at 1.39.
 * `torso` is measured from the midpoint between the shoulders, `hips` from the hip centre.
 */
export interface Arm { f?: Frame; p: V; pole?: V; thumb?: V; hand?: V }
export interface Leg { f?: Frame; p: V; pole?: V; pitch?: number; yaw?: number }
export interface Pose {
  hip?: V; pitch?: number; yaw?: number; roll?: number
  bend?: number; twist?: number; side?: number; neck?: number; shrug?: number
  arm: Arm; armR?: Arm; leg: Leg; legR?: Leg
  /** −1 flat hand, 0 open and relaxed, 1 a closed fist, with or without a bar */
  grip?: number
  /** where the head turns on top of `neck`: yaw, pitch, tilt */
  gaze?: V
}

const D = Math.PI / 180
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
const vec = (v: V) => new THREE.Vector3(...v)
const mirror = (v: V): V => [-v[0], v[1], v[2]]
const SPINE = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01']

/** Rotation that carries the frame (a0, b0) onto (a, b); b only fixes the roll around a. */
function align(a0: THREE.Vector3, b0: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  const m = (u: THREE.Vector3, v: THREE.Vector3) => {
    const x = u.clone().normalize(), y = v.clone().addScaledVector(x, -v.dot(x)).normalize()
    return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))
  }
  return new THREE.Quaternion().setFromRotationMatrix(m(a, b).multiply(m(a0, b0).invert()))
}

const CURL = [58, 88, 48], REST = [7, 10, 6], THUMB = ['finger1-1', 'finger1-2', 'finger1-3']
interface Hand { palm: THREE.Vector3; curl: THREE.Vector3[]; close: THREE.Quaternion[]; thumb: THREE.Quaternion[]; open: THREE.Quaternion[] }
/** Works out, for this body, how each finger bends and where the thumb goes to lock a grip. */
function hand(a: Avatar, sd: 'L' | 'R'): Hand {
  const at = (b: string) => a.bind[`${b}.${sd}`], w = at('wrist'), h = at('finger3-1').clone().sub(w).normalize(), t = at('finger2-1').clone().sub(at('finger5-1')); t.addScaledVector(h, -t.dot(h)).normalize()
  const palm = sd === 'L' ? h.clone().cross(t) : t.clone().cross(h), curl: THREE.Vector3[] = [], close: THREE.Quaternion[] = []
  for (let i = 2; i <= 5; i++) {
    const d = at(`finger${i}-2`).clone().sub(at(`finger${i}-1`)).normalize(), flat = d.clone().addScaledVector(palm, -d.dot(palm)).normalize()
    curl.push(d.clone().cross(palm).normalize()); close.push(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(flat, h), 0.8))
  }
  // reach for a point across the fingers, joint by joint
  const reach = (goal: THREE.Vector3, rounds: number) => {
    const q = THUMB.map(() => new THREE.Quaternion()), off = THUMB.map((b, i) => (i ? at(b).clone().sub(at(THUMB[i - 1])) : at(b).clone())), end = at('finger1-3').clone().sub(at('finger1-2')).multiplyScalar(0.95)
    const solve = () => { const p = [off[0].clone()], r = [q[0].clone()]; for (let i = 1; i < 3; i++) { p.push(off[i].clone().applyQuaternion(r[i - 1]).add(p[i - 1])); r.push(r[i - 1].clone().multiply(q[i])) } return { p, r, tip: end.clone().applyQuaternion(r[2]).add(p[2]) } }
    for (let k = 0; k < rounds; k++) for (let i = 2; i >= 0; i--) {
      const { p, r, tip } = solve(), u = tip.sub(p[i]).normalize(), v = goal.clone().sub(p[i]).normalize(), turn = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(u, v), [0.55, 0.5, 0.3][i]), par = i ? r[i - 1] : new THREE.Quaternion()
      q[i].copy(par.clone().invert().multiply(turn).multiply(r[i]))
    }
    return q
  }
  // the thumb locks over the middle of the curled index and middle fingers
  const over = [2, 3].map((i) => {
    const [a, b, c] = [1, 2, 3].map((j) => at(`finger${i}-${j}`)), turn = (j: number) => new THREE.Quaternion().setFromAxisAngle(curl[i - 2], (CURL[j] + REST[j]) * D)
    const q1 = turn(0).multiply(close[i - 2]), q2 = q1.clone().multiply(turn(1)), p = b.clone().sub(a).applyQuaternion(q1).add(a)
    return p.addScaledVector(c.clone().sub(b).applyQuaternion(q2), 0.5).addScaledVector(palm.clone().applyQuaternion(q2), -0.017)
  })
  return { palm, curl, close, thumb: reach(over[0].lerp(over[1], 0.35), 16), open: reach(at('finger1-3').clone().addScaledVector(h, 0.03).addScaledVector(t, -0.012).addScaledVector(palm, 0.012), 3) }
}

export interface Solved { grip: [THREE.Vector3, THREE.Vector3]; thumb: [THREE.Vector3, THREE.Vector3]; hip: THREE.Vector3; chest: THREE.Vector3; torsoQ: THREE.Quaternion; ankle: [THREE.Vector3, THREE.Vector3]; head: THREE.Vector3; scale: number }

export class Rig {
  private q: Record<string, THREE.Quaternion> = {}
  private hands: Record<'L' | 'R', Hand> | null = null
  private made = -1
  private from: { q: THREE.Quaternion[]; p: THREE.Vector3 } | null = null
  private w: Record<string, THREE.Vector3> = {}
  /** what is in the hands, so it can be kept out of the thighs and belly */
  load: 'bar' | 'free' | 'none' = 'none'
  constructor(private a: Avatar) {}

  /** Places a bone by its orientation in stage space; children follow. */
  private put(name: string, parent: string, q: THREE.Quaternion) {
    const { bones, bind } = this.a
    this.q[name] = q
    bones[name].quaternion.copy(this.q[parent]).invert().multiply(q)
    this.w[name] = bind[name].clone().sub(bind[parent]).applyQuaternion(this.q[parent]).add(this.w[parent])
  }
  private turn(name: string, parent: string, local: THREE.Quaternion) { this.put(name, parent, this.q[parent].clone().multiply(local)) }

  /** Remembers the pose on screen so the next movement can start from it. */
  hold() { const { bones } = this.a; this.from = { q: Object.values(bones).map((b) => b.quaternion.clone()), p: bones.root.position.clone() } }
  /** Eases out of the remembered pose: 0 is still the old one, 1 is done. */
  release(k: number) {
    if (!this.from || k >= 1) { this.from = null; return }
    const { bones } = this.a; Object.values(bones).forEach((b, i) => { const q = b.quaternion.clone(); b.quaternion.copy(this.from!.q[i]).slerp(q, k) }); bones.root.position.lerpVectors(this.from.p, bones.root.position.clone(), k)
  }

  apply(p: Pose): Solved {
    if (this.made !== this.a.version || !this.hands) { this.made = this.a.version; this.hands = { L: hand(this.a, 'L'), R: hand(this.a, 'R') } }
    const { bind, bones, floor } = this.a
    const hipC = bind['upperleg01.L'].clone().add(bind['upperleg01.R']).multiplyScalar(0.5)
    const S = (hipC.y - floor) / 0.93
    const e = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * D, y * D, z * D, 'YXZ'))

    // pelvis
    const rootQ = e(p.pitch, p.yaw, p.roll)
    const hip = vec(p.hip ?? [0, 0.93, 0]).multiplyScalar(S)
    this.q.root = rootQ
    this.w.root = hip.clone().sub(hipC.clone().sub(bind.root).applyQuaternion(rootQ))
    bones.root.quaternion.copy(rootQ); bones.root.position.copy(this.w.root)

    // spine, neck, head
    let par = 'root'
    const b5 = e((p.bend ?? 0) / 5, (p.twist ?? 0) / 5, (p.side ?? 0) / 5)
    for (const s of SPINE) { this.turn(s, par, b5); par = s }
    const [gy, gp, gr] = p.gaze ?? [0, 0, 0], nk = e(((p.neck ?? 0) + gp) / 3, gy / 3, gr / 3)
    for (const s of ['neck01', 'neck03', 'head']) { this.turn(s, par, nk); par = s }
    const torsoQ = this.q.spine01
    const chestAt = () => {
      const c = bind['upperarm01.L'].clone().add(bind['upperarm01.R']).multiplyScalar(0.5)
      return c.sub(bind.spine01).applyQuaternion(torsoQ).add(this.w.spine01)
    }
    const chest = chestAt()
    const point = (f: Frame, v: V) => {
      const u = vec(v)
      return f === 'world' ? u.multiplyScalar(S) : u.multiplyScalar(S).applyQuaternion(f === 'torso' ? torsoQ : rootQ).add(f === 'torso' ? chest : hip)
    }
    const dir = (f: Frame, v: V) => (f === 'world' ? vec(v) : vec(v).applyQuaternion(f === 'torso' ? torsoQ : rootQ)).normalize()

    const out: Solved = { grip: [] as never, thumb: [] as never, ankle: [] as never, hip, chest, torsoQ, head: this.w.head.clone(), scale: S }
    ;(['L', 'R'] as const).forEach((sd, k) => {
      const flip = k === 1
      const leg = flip ? (p.legR ?? p.leg) : p.leg, lm = (v: V) => (flip && !p.legR ? mirror(v) : v)
      const f = leg.f ?? 'world', yaw = (leg.yaw ?? 8) * (flip ? -1 : 1)
      const U = `upperleg01.${sd}`, L = `lowerleg01.${sd}`, F = `foot.${sd}`, T = `toe1-1.${sd}`
      const at = bind[U].clone().sub(bind.root).applyQuaternion(rootQ).add(this.w.root)
      const r = this.twoBone(at, point(f, lm(leg.p)), dir(f, lm(leg.pole ?? [0.12, 0, 1])), bind[U].distanceTo(bind[L]), bind[L].distanceTo(bind[F]))
      const d0 = bind[L].clone().sub(bind[U]), s0 = bind[F].clone().sub(bind[L])
      this.put(U, 'root', align(d0, Z, r.d1, r.pole)); this.put(L, U, align(s0, Z, r.d2, r.pole))
      const footQ = f === 'world' ? e(leg.pitch ?? 0, yaw) : rootQ.clone().multiply(e(leg.pitch ?? 0, yaw))
      this.put(F, L, footQ)
      this.put(T, F, f === 'world' && (leg.pitch ?? 0) > 0 ? footQ.clone().multiply(e(-Math.min(55, leg.pitch!) * 0.9)) : footQ)
      out.ankle[k] = this.w[F].clone()
    })
    const push = [new THREE.Vector3(), new THREE.Vector3()], arms = () => (['L', 'R'] as const).forEach((sd, k) => {
      const flip = k === 1, arm = flip ? (p.armR ?? p.arm) : p.arm, mir = flip && !p.armR
      this.solveArm(sd, flip, arm, (v) => (mir ? mirror(v) : v), point, dir, torsoQ, p.shrug ?? 0, p.grip ?? 1, out, push[k])
    })
    arms()
    for (let i = 0; i < 3 && this.clear(out, hip, chest, push); i++) arms()
    return out
  }

  /** Moves the hands until a bar rests on the body instead of inside it, and dumbbells pass beside the legs. */
  private clear(o: Solved, hip: THREE.Vector3, chest: THREE.Vector3, push: THREE.Vector3[]) {
    const { bind, floor } = this.a, mid = new THREE.Vector3()
    const front = (g: THREE.Vector3, r: number) => {
      let best = 0.002; const out = new THREE.Vector3()
      const against = (a: THREE.Vector3, b: THREE.Vector3, a0: THREE.Vector3, b0: THREE.Vector3, up: number) => {
        const dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dy, dz) || 1, py = g.y - a.y, pz = g.z - a.z, k = (py * dy + pz * dz) / (l * l); if (k < 0 || k > 1.04) return
        const nz = (-dy / l) * up, ny = (dz / l) * up, y = a0.y + (b0.y - a0.y) * k, need = this.a.reach('front', y) - (a0.z + (b0.z - a0.z) * k) + r, d = need - (py * ny + pz * nz)
        if (d > best && d < need + 0.09) { best = d; out.set(0, ny * d, nz * d) }
      }
      for (const sd of ['L', 'R']) { const U = `upperleg01.${sd}`, K = `lowerleg01.${sd}`, F = `foot.${sd}`; against(this.w[U], this.w[K], bind[U], bind[K], 1); against(this.w[K], this.w[F], bind[K], bind[F], 1) }
      against(hip, chest, bind['upperleg01.L'].clone().setX(0), bind['upperarm01.L'].clone().setX(0), -1)
      return out
    }
    let moved = false; const shift = (k: number, v: THREE.Vector3) => { if (v.lengthSq() > 4e-6) { push[k].add(v); moved = true } }
    if (this.load === 'bar') { const v = front(mid.copy(o.grip[0]).add(o.grip[1]).multiplyScalar(0.5), 0.012); shift(0, v); shift(1, v); return moved }
    const close = o.grip[0].distanceTo(o.grip[1]) < 0.27
    ;(['L', 'R'] as const).forEach((sd, k) => {
      const a = this.w[`upperleg01.${sd}`], b = this.w[`lowerleg01.${sd}`], g = o.grip[k], sgn = k ? -1 : 1, f = (g.y - a.y) / (b.y - a.y), A = bind[`upperleg01.${sd}`], B = bind[`lowerleg01.${sd}`]
      if (this.load === 'free' && Math.abs(o.thumb[k].x) > 0.75) { if (!close && Math.abs(g.x) < 0.33) shift(k, front(g, 0.05)); return } // held across the thighs
      if (close || a.y - b.y < 0.2 || f < -0.35 || f > 1.1 || g.x * sgn < 0.08) return
      const y = Math.max(floor + 0.3, A.y + (B.y - A.y) * f), need = Math.abs(a.x + (b.x - a.x) * f) + this.a.reach('side', y) - Math.abs(A.x + (B.x - A.x) * f) + (this.load === 'free' ? 0.052 : 0.03)
      const d = (need - g.x * sgn) * (1 - THREE.MathUtils.smoothstep(Math.abs(g.z - (a.z + (b.z - a.z) * f)), 0.09, 0.2))
      if (d > 0) shift(k, mid.set(d * sgn, 0, 0))
    })
    return moved
  }

  private twoBone(a: THREE.Vector3, t: THREE.Vector3, pole: THREE.Vector3, l1: number, l2: number) {
    const v = t.clone().sub(a), len = Math.min(Math.max(v.length(), Math.abs(l1 - l2) * 1.05 + 0.01), (l1 + l2) * 0.997)
    v.normalize()
    const pp = pole.clone().addScaledVector(v, -pole.dot(v))
    if (pp.lengthSq() < 1e-6) pp.copy(Math.abs(v.z) < 0.9 ? Z : Y).addScaledVector(v, -(Math.abs(v.z) < 0.9 ? v.z : v.y))
    pp.normalize()
    const c = (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), s = Math.sqrt(Math.max(0, 1 - c * c))
    const d1 = v.clone().multiplyScalar(c).addScaledVector(pp, s)
    const d2 = v.clone().multiplyScalar(len).addScaledVector(d1, -l1).normalize()
    return { d1, d2, pole: pp }
  }

  private solveArm(sd: 'L' | 'R', flip: boolean, arm: Arm, mm: (v: V) => V, point: (f: Frame, v: V) => THREE.Vector3, dir: (f: Frame, v: V) => THREE.Vector3,
    torsoQ: THREE.Quaternion, shrug: number, grip: number, out: Solved, push: THREE.Vector3) {
    const { bind } = this.a, n = (b: string) => `${b}.${sd}`, f = arm.f ?? 'torso'
    const S0 = bind[n('upperarm01')], E0 = bind[n('lowerarm01')], W0 = bind[n('wrist')]
    const target = point(f, mm(arm.p)).add(push)
    const rest = S0.clone().sub(bind.spine01).applyQuaternion(torsoQ).add(this.w.spine01)

    // shoulder blade follows the arm: lifts overhead, slides forward on reaches
    const clavAt = bind[n('clavicle')].clone().sub(bind.spine01).applyQuaternion(torsoQ).add(this.w.spine01)
    const rel = target.clone().sub(clavAt).applyQuaternion(torsoQ.clone().invert()); const sgn = flip ? -1 : 1
    const reach = rel.length() || 1
    const lift = Math.max(0, rel.y / reach) * 26 + shrug, fwd = THREE.MathUtils.clamp(rel.z / reach, -0.6, 1) * 14
    this.turn(n('clavicle'), 'spine01', new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -fwd * D * sgn, lift * D * sgn)))
    const cq = this.q[n('clavicle')]
    const at = S0.clone().sub(bind[n('clavicle')]).applyQuaternion(cq).add(this.w[n('clavicle')])
    if (f === 'torso') target.add(at).sub(rest) // the hand travels with the shoulder blade

    const r = this.twoBone(at, target, dir(f, mm(arm.pole ?? [0.35, -0.5, -0.8])), S0.distanceTo(E0), E0.distanceTo(W0))
    const u0 = E0.clone().sub(S0).normalize(), f0 = W0.clone().sub(E0).normalize(), h0ax = u0.clone().cross(f0).normalize()
    const hinge = r.pole.clone().cross(r.d1).normalize()
    const full = align(u0, h0ax, r.d1, hinge)
    const swing = cq.clone().multiply(new THREE.Quaternion().setFromUnitVectors(u0, r.d1.clone().applyQuaternion(cq.clone().invert())))
    if (swing.dot(full) < 0) full.set(-full.x, -full.y, -full.z, -full.w)
    this.put(n('upperarm01'), n('clavicle'), swing.clone().slerp(full, 0.45))
    this.put(n('upperarm02'), n('upperarm01'), swing.clone().slerp(full, 0.85))
    const fore = align(f0, h0ax, r.d2, hinge)
    this.put(n('lowerarm01'), n('upperarm02'), fore)

    // hand
    const h0 = bind[n('finger3-1')].clone().sub(W0).normalize()
    const t0 = bind[n('finger2-1')].clone().sub(bind[n('finger5-1')]); t0.addScaledVector(h0, -t0.dot(h0)).normalize()
    const thumb = dir(f, mm(arm.thumb ?? [-0.2, 0, 1]))
    let hd = arm.hand ? dir(f, mm(arm.hand)) : r.d2.clone()
    if (!arm.hand) { hd.addScaledVector(thumb, -hd.dot(thumb) * 0.95).normalize() }
    const hq = arm.hand ? align(h0, t0, hd, thumb) : align(t0, h0, thumb.clone().addScaledVector(hd, -thumb.dot(hd) * 0), hd)
    const rq = fore.clone().invert().multiply(hq), d = rq.x * f0.x + rq.y * f0.y + rq.z * f0.z
    const tw = new THREE.Quaternion(f0.x * d, f0.y * d, f0.z * d, rq.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w)
    this.put(n('lowerarm02'), n('lowerarm01'), fore.clone().multiply(new THREE.Quaternion().slerp(tw, 0.6)))
    this.put(n('wrist'), n('lowerarm02'), hq)

    const H = this.hands![sd], palm0 = H.palm
    H.curl.forEach((axis, i) => {
      const g = THREE.MathUtils.clamp(grip, 0, 1); const flat = 1 - THREE.MathUtils.clamp(-grip, 0, 1), late = [0, 0.04, 0.1, 0.18][i] * (1 - g) // relaxed fingers fan out, a fist closes evenly
      CURL.forEach((a, j) => {
        const e = this.a.bones[n(`finger${i + 2}-${j + 1}`)].quaternion.setFromAxisAngle(axis, ((a * (g + late * 1.2)) + REST[j]) * flat * D)
        if (!j) e.multiply(new THREE.Quaternion().slerp(H.close[i], Math.min(1, g * 1.4)))
      })
    })
    THUMB.forEach((b, j) => this.a.bones[n(b)].quaternion.slerpQuaternions(H.open[j], H.thumb[j], THREE.MathUtils.clamp(grip * 1.05, 0, 1)))
    const k = flip ? 1 : 0
    out.grip[k] = h0.clone().multiplyScalar(0.082).addScaledVector(palm0, 0.03).applyQuaternion(hq).add(this.w[n('wrist')])
    out.thumb[k] = t0.clone().applyQuaternion(hq)
  }
}
