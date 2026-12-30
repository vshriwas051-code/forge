import * as THREE from 'three'
import { Avatar } from './avatar'
import { loadBody } from './bodyData'
import { Gym, type Equipment } from './gym'
import type { Look } from './look'
import { anchors, guideShape } from './mannequin'
import { Blink, Spring, beat, drift, type Beat } from './motion'
import { MOVES, poseAt, type Move } from './moves'
import { Rig, type Pose, type Solved, type V } from './pose'
import type { BodyShape } from './shape'
import { Tags, type Tag } from './tags'

const FOV = 22
interface View { yaw: number; tilt: number; target: THREE.Vector3; dist: number }
export interface Fit { /** share of the canvas height hidden behind UI at the bottom */ bottom?: number; top?: number; /** moves the figure sideways, share of the width */ shift?: number; /** `upper` comes closer and lets the legs run out of the picture, when the person stays upright */ focus?: 'body' | 'upper' | 'bust' | 'head'; interactive?: boolean }

/**
 * One renderer for the whole app. Screens borrow the canvas, so there is a single WebGL
 * context, a single avatar, and no reload between pages.
 */
class Stage {
  canvas = document.createElement('canvas')
  avatar!: Avatar
  /** `me` is the person's own figure, `guide` the mannequin that shows how an exercise goes. */
  private me!: Figure; private guide: Figure | null = null; private who: 'me' | 'guide' = 'me'; private sex: 'male' | 'female' = 'male'
  private tags = new Tags(); private onTags: ((t: Tag[]) => void) | null = null
  ready: Promise<void>
  private r!: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40)
  private rig!: Rig; private gym = new Gym(); private pool!: THREE.MeshBasicMaterial; private key!: THREE.DirectionalLight
  private rimL = new THREE.DirectionalLight('#e9f0ff', 2.6); private rimR = new THREE.DirectionalLight('#ffdcd6', 1.3); private rig3 = new THREE.Group()
  private host: HTMLElement | null = null; private ro: ResizeObserver
  private move: Move = MOVES.idle; private moveId = ''; private eq: Equipment = 'body only'; private clock = 0; private time = 0; private blend = 1;
  private blink = new Blink(); private bob = new Spring(120, 13); private swayX = new Spring(70, 6); private swayZ = new Spring(70, 6); private headAt = new THREE.Vector3(); private raf = 0; private last = 0
  private view: View = { yaw: 0.2, tilt: 0.05, target: new THREE.Vector3(0, 0.9, 0), dist: 6 }
  private goal: View = { yaw: 0.2, tilt: 0.05, target: new THREE.Vector3(0, 0.9, 0), dist: 6 }
  private fit: Fit = {}; private spin = 0; private wide = false; private shaped = ''; private glowGoal = 0; private snap = true
  private hq = location.search.includes('hq'); private slow = 0; private frames = 0; private dpr = Math.min(window.devicePixelRatio || 1, 2)
  private phoneCalm = matchMedia('(prefers-reduced-motion: reduce)').matches; private reduced = this.phoneCalm
  /** From the display settings: less motion, and a softer picture that uses less battery. */
  prefer(calm: boolean, saver: boolean) {
    this.reduced = calm || this.phoneCalm; const dpr = saver ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    if (saver !== this.saver) { this.saver = saver; this.dpr = dpr; this.resize() }
  }
  private saver = false

  constructor() {
    this.canvas.className = 'stage-canvas'
    this.ro = new ResizeObserver(() => this.resize())
    this.ready = this.init()
    this.bindPointer()
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()))
  }

  private async init() {
    this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.0
    this.r.shadowMap.enabled = true
    const pm = new THREE.PMREMGenerator(this.r)
    this.scene.environment = pm.fromScene(studio(), 0.03).texture; this.scene.environmentIntensity = 0.62; pm.dispose()

    const key = (this.key = new THREE.DirectionalLight('#fff8f1', 2.75))
    key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -0.0009; key.shadow.normalBias = 0.022; key.shadow.radius = 6; key.shadow.intensity = 0.86
    Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 2.0, bottom: -1.4, near: 0.5, far: 9 }); key.target.position.set(0, 0.8, 0)
    this.rimL.position.set(-2.4, 2.2, -2.4); this.rimR.position.set(2.6, 1.7, -2.2)
    this.scene.add(key, key.target, this.rig3)
    this.rig3.add(this.rimL, this.rimR)

    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.ShadowMaterial({ opacity: 0.36 }))
    floor.rotation.x = -Math.PI / 2; floor.position.y = 0.002; floor.receiveShadow = true
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), (this.pool = new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, depthWrite: false, toneMapped: false })))
    pool.rotation.x = -Math.PI / 2; pool.position.y = -0.002
    this.scene.add(pool, floor, this.gym.group)

    const body = await loadBody(); this.me = figure(new Avatar(body)); this.avatar = this.me.avatar; this.rig = this.me.rig; this.scene.add(this.avatar.group)
    this.avatar.setShape({ sex: 'male', age: 25, fat: 0.42, muscles: Array(13).fill(0.5) })
    // build the mannequin in quiet moments, so the first exercise opens without a wait
    const idle = (f: () => void) => setTimeout(f, 50), warm = () => { const g = this.guide; if (g?.avatar.built) { g.marks ??= anchors(g.avatar.d, g.avatar.fine); return } if (!g) this.coach(); else g.avatar.work(); idle(warm) }
    setTimeout(warm, 1800)
  }

  attach(host: HTMLElement, fit: Fit) {
    this.host = host; this.fit = fit; host.appendChild(this.canvas); this.ro.disconnect(); this.ro.observe(host)
    this.canvas.style.touchAction = fit.interactive === false ? 'auto' : 'pan-y'
    this.canvas.style.pointerEvents = fit.interactive === false ? 'none' : 'auto'
    this.snap = true; this.resize(); this.start()
  }
  detach(host: HTMLElement) { if (this.host === host) { this.host = null; this.ro.disconnect(); this.stop() } }
  refit(fit: Fit) { this.fit = fit; this.frame() }

  /** Makes sure the mannequin exists and has the right build. */
  private coach() {
    const g = (this.guide ??= figure(new Avatar(this.me.avatar.d, true)))
    if (g.sex !== this.sex) { g.sex = this.sex; g.avatar.prepare(guideShape(this.sex)); g.marks = null }
    return g
  }
  /** Puts the person's figure or the mannequin on the stage, each with its own light. */
  use(who: 'me' | 'guide', sex: 'male' | 'female' = this.sex) {
    this.sex = sex; const f = who === 'guide' ? this.coach() : this.me; if (who === 'guide') f.avatar.finish()
    if (this.who === who && this.avatar === f.avatar && f.avatar.group.parent) return
    this.who = who; this.scene.remove(this.avatar.group); this.avatar = f.avatar; this.rig = f.rig; this.rig.load = this.gym.load; this.scene.add(this.avatar.group); this.rig.release(1); this.blend = 1
    const g = who === 'guide', L = this.lit; this.key.intensity = g ? L.key * 1.16 : L.key; this.key.color.set(g ? '#ffffff' : '#fff8f1'); this.scene.environmentIntensity = g ? L.env * 0.38 : L.env; this.key.shadow.normalBias = g ? 0.046 : 0.022; this.key.shadow.bias = g ? -0.0016 : -0.0009
    this.rimL.intensity = L.rimL * (g ? 0.7 : 1); this.rimR.intensity = L.rimR * (g ? 1.1 : 1); this.rimR.color.set(g ? '#f1f1f2' : '#ffdcd6'); this.rimL.color.set(g ? '#f4f4f5' : '#e9f0ff'); this.pool.color.set(g ? '#74777d' : '#ffffff')
    this.snap = true; this.frame()
  }
  private lit = { key: 2.75, env: 0.62, rimL: 2.6, rimR: 1.3 }

  setLook(l: Look) { this.me.avatar.setLook(l) }
  setShape(s: BodyShape, ms = 0, done?: () => void) {
    const key = JSON.stringify(s); if (key === this.shaped) { done?.(); return } // screens often ask for the body that is already there
    this.shaped = key; this.me.avatar.setShape(s, this.reduced ? 0 : ms, done); if (!ms || this.reduced) { this.frame(); done?.() }
  }

  play(id: string, eq: Equipment = 'body only') {
    const key = `${id}|${eq}`
    if (key === this.moveId) return
    const from = this.move, seen = !!this.moveId && !!this.host
    this.moveId = key; this.move = MOVES[id] ?? MOVES.idle; this.eq = eq; this.clock = 0; this.wide = eq === 'barbell'; this.gym.build(this.move, eq); this.rig.load = this.gym.load
    // walk from one stance into the next instead of jumping; a bench or bar has to be there from the start
    if (seen && !this.reduced && from.mode === 'hold' && this.move.mode === 'hold') { this.rig.hold(); this.blend = 0 } else { this.rig.release(1); this.blend = 1 }
    this.goal.yaw = ((this.move.cam?.yaw ?? 0) * Math.PI) / 180; this.goal.tilt = 0.07; this.spin = 0; this.snap = true; this.frame()
  }
  turnTo(deg: number) { this.goal.yaw = (deg * Math.PI) / 180 + Math.round((this.view.yaw - (deg * Math.PI) / 180) / (2 * Math.PI)) * 2 * Math.PI; this.spin = 0; this.start() }
  glow(groups: Record<number, number> | null) { if (groups) this.avatar.highlight(groups); this.glowGoal = groups ? 1 : 0 }

  /** Chooses a camera distance that keeps the whole movement in view. */
  private frame() {
    if (!this.avatar || !this.host) return
    const { top = 0, shift = 0 } = this.fit, T = this.move.mode === 'cycle' ? [0, 0.25, 0.5, 0.75] : [0, 0.5, 1]; let { bottom = 0, focus = 'body' } = this.fit
    const near = focus === 'upper' && T.every((t) => { const s = this.rig.apply(poseAt(this.move, t, this.eq)); return s.hip.y > 0.74 && s.head.y - s.hip.y > 0.48 }); if (near) bottom = 0; else if (focus === 'upper') focus = 'body'
    const pts: THREE.Vector3[] = [], pad: number[] = [], S = (s: Solved) => {
      const add = (v: THREE.Vector3, p: number) => { pts.push(v); pad.push(p) }
      if (focus === 'head' || focus === 'bust') { add(s.head.clone().add(new THREE.Vector3(0, 0.16, 0)), 0.06); add(focus === 'head' ? s.head.clone().add(new THREE.Vector3(0, -0.16, 0)) : s.hip.clone().add(new THREE.Vector3(0, 0.12, 0)), 0.05); add(s.head, focus === 'head' ? 0.15 : 0.24); return }
      const up = s.head.clone().sub(s.chest).normalize()
      add(s.head.clone().addScaledVector(up, 0.12), 0.135); add(s.hip, 0.16); if (near) add(new THREE.Vector3(s.hip.x, s.hip.y - 0.36, s.hip.z), 0); else s.ankle.forEach((a) => { add(a, 0.13); if (a.y < 0.25) add(new THREE.Vector3(a.x, -0.035, a.z + 0.16), 0.035) }); s.grip.forEach((a) => add(a, 0.1))
      if (this.wide) { const c = this.gym.bar(s); if (c) for (const e of near ? [-0.64, 0.64] : [-0.98, -0.7, 0.7, 0.98]) add(new THREE.Vector3(e, 0, 0).applyQuaternion(c.q).add(c.p), Math.abs(e) < 0.8 ? 0.22 : 0.04) }
    }
    for (const t of T) S(this.rig.apply(poseAt(this.move, t, this.eq)))
    this.learn()
    const g = this.goal, w = this.host.clientWidth || 1, h = this.host.clientHeight || 1
    const f = new THREE.Vector3(-Math.sin(g.yaw), 0, -Math.cos(g.yaw)), right = new THREE.Vector3(-f.z, 0, f.x)
    if (focus === 'body') { pts.push(new THREE.Vector3(0, 0, 0)); pad.push(0.02) }
    const vis = 1 - bottom - top, tan = Math.tan((FOV * Math.PI) / 360), flat = pts.map((p) => [p.dot(right), p.y, p.dot(f)])
    let cx = 0, cy = 0.9, need = 2, z = 0; for (const p of flat) z += p[2] / flat.length
    for (let i = 0; i < 5; i++) { // things nearer the camera look bigger, so settle on the distance step by step
      const D = need / 2 / tan; let x0 = 9, x1 = -9, y0 = 9, y1 = -9
      flat.forEach(([x, y, d], j) => { const k = D / Math.max(D * 0.35, D + d - z), a = (x - cx) * k, b = (y - cy) * k, r = pad[j] * k; x0 = Math.min(x0, a - r); x1 = Math.max(x1, a + r); y0 = Math.min(y0, b - r); y1 = Math.max(y1, b + r) })
      cx += (x0 + x1) / 2; cy += (y0 + y1) / 2; need = Math.max((y1 - y0) / vis, (x1 - x0) / (w / h)) * 1.04
    }
    g.dist = need / 2 / tan
    g.target.copy(right).multiplyScalar(cx - shift * need * (w / h)).addScaledVector(f, z); g.target.y = cy - ((bottom - top) / 2) * need
    this.start()
  }

  /** Labels on the mannequin's muscles; `draw` runs after every frame. Returns a function that removes them. */
  label(list: { g: number; w: number; h: number }[], room: { top: number; bottom: number }, draw: (t: Tag[]) => void) {
    this.tags.set(list); Object.assign(this.tags, room); this.onTags = draw; this.learn(); this.start()
    return () => { if (this.onTags === draw) { this.onTags = null; this.tags.set([]) } }
  }
  private learn() {
    if (!this.onTags || !this.avatar.built) return
    const f = this.who === 'guide' ? this.guide! : this.me, T = this.move.mode === 'cycle' ? [0, 0.25, 0.5, 0.75] : [0, 0.5, 1]
    f.marks ??= anchors(f.avatar.d, f.avatar.fine)
    this.tags.learn(this.avatar, f.marks, T.length, (i) => void this.rig.apply(poseAt(this.move, T[i], this.eq)))
  }

  private resize() {
    if (!this.host || !this.r) return
    const w = this.host.clientWidth, h = this.host.clientHeight
    if (!w || !h) return
    this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix()
    this.snap = true; this.frame()
  }

  private start() { if (!this.raf && this.host && this.avatar && !document.hidden) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop) } }
  private stop() { cancelAnimationFrame(this.raf); this.raf = 0 }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop)
    const raw = Math.max(0, now - this.last), dt = Math.min(0.05, raw / 1000); this.last = now
    // drop resolution on phones that cannot keep up
    if (!this.hq && raw < 200 && ++this.frames > 40) { this.slow = this.slow * 0.95 + raw * 0.05; if (this.slow > 27 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.35); this.slow = 16; this.frames = 0; this.r.setPixelRatio(this.dpr); this.r.setSize(this.host!.clientWidth, this.host!.clientHeight, false) } }
    this.step(dt)
  }

  /** Adds what a living body does on top of the written movement. */
  private alive(p: Pose, b: Beat, held: boolean): Pose {
    if (this.reduced && held) return p
    const T = this.time, q = { ...p }, up = (p.hip?.[1] ?? 0.93) > 0.8 && (p.leg.f ?? 'world') === 'world', calm = held ? 1 : 0.35
    q.shrug = (p.shrug ?? 0) + 1.1 * b.breath * calm; q.bend = (p.bend ?? 0) - 0.9 * b.breath * calm
    if (up && this.move.mode !== 'cycle') { const h = p.hip ?? [0, 0.93, 0]; q.hip = [h[0] + 0.0055 * calm * drift(T, 1), h[1], h[2] + 0.004 * calm * drift(T, 2)] as V; q.roll = (p.roll ?? 0) + 0.5 * calm * drift(T, 3) }
    const g = p.gaze ?? [0, 0, 0]
    if (held) { const to = THREE.MathUtils.clamp(((wrap(this.view.yaw) * 180) / Math.PI - (p.yaw ?? 0)) * 0.62, -34, 34); q.gaze = [g[0] + to + 2.2 * drift(T * 0.6, 4), g[1] + 1.4 * drift(T * 0.7, 5), g[2] + 1.2 * drift(T * 0.5, 6)] }
    else q.gaze = [g[0] + 0.8 * drift(T, 4), g[1] - 1.6 * b.effort, g[2] + 0.5 * drift(T, 6)]
    return q
  }

  private step(dt: number, still?: number) {
    const held = this.move.mode === 'hold', u = this.avatar.uniforms
    this.clock += this.reduced && held ? 0 : dt; this.time += dt
    this.avatar.tick(dt)
    const b: Beat = still === undefined ? beat(this.move, this.clock) : { t: still, breath: 0, squeeze: 0.8, effort: 0 }
    const pose = poseAt(this.move, b.t, this.eq), s = this.rig.apply(still === undefined ? this.alive(pose, b, held) : pose)
    if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / 0.55); const k = this.blend; this.rig.release(k * k * (3 - 2 * k)) }
    this.gym.update(s, b.t)
    u.uBreath.value = this.bob.step(b.breath, dt); u.uFlex.value += (b.squeeze - u.uFlex.value) * (dt ? Math.min(1, dt * 14) : 1)
    u.uGlow.value += (this.glowGoal * (this.who === 'guide' ? 0.76 + 0.24 * b.squeeze : 0.5 + 0.5 * b.squeeze) - u.uGlow.value) * Math.min(1, dt * 7)
    const lead = held ? THREE.MathUtils.clamp((wrap(this.view.yaw) * 180) / Math.PI * 0.2, -14, 14) : 0
    this.avatar.face(still === undefined ? Math.max(this.blink.at(this.time), 0.34 * b.effort * (held ? 0 : 1)) : 0, lead + 2 * drift(this.time * 1.3, 9), 1.5 * drift(this.time, 8))
    // loose hair lags behind the head
    if (dt) { const vx = (s.head.x - this.headAt.x) / dt, vz = (s.head.z - this.headAt.z) / dt, vy = (s.head.y - this.headAt.y) / dt; this.avatar.hair.tick(dt, this.swayX.step(THREE.MathUtils.clamp(-vx * 0.5, -0.5, 0.5), dt), this.swayZ.step(THREE.MathUtils.clamp(-vz * 0.5 + vy * 0.25, -0.5, 0.5), dt)) }
    this.headAt.copy(s.head)

    const v = this.view, g = this.goal
    if (Math.abs(this.spin) > 0.0004) { g.yaw += this.spin; this.spin *= Math.pow(0.04, dt) }
    const k = this.snap ? 1 : 1 - Math.pow(0.0006, dt); this.snap = false
    v.yaw += (g.yaw - v.yaw) * k; v.tilt += (g.tilt - v.tilt) * k; v.dist += (g.dist - v.dist) * k; v.target.lerp(g.target, k)
    const yaw = v.yaw + (this.reduced || still !== undefined ? 0 : 0.035 * Math.sin(this.time * 0.35))
    this.cam.position.set(Math.sin(yaw) * Math.cos(v.tilt), Math.sin(v.tilt), Math.cos(yaw) * Math.cos(v.tilt)).multiplyScalar(v.dist).add(v.target)
    this.cam.lookAt(v.target)
    // the key light keeps its place relative to the viewer, so the figure is always well lit
    this.key.position.set(...(this.who === 'guide' ? RAKE : FRONT)).applyAxisAngle(UP, v.yaw); this.rig3.rotation.y = v.yaw
    this.r.render(this.scene, this.cam)
    if (this.onTags && this.host) { this.tags.follow(this.avatar, this.cam, v.yaw, this.host.clientWidth, this.host.clientHeight); this.onTags(this.tags.list) }
  }

  /** Renders one still frame; used for the exercise thumbnails and tests. */
  still(id: string, eq: Equipment, t: number, groups: Record<number, number> | null) {
    this.stop(); this.play(id, eq); this.rig.release(1); this.blend = 1; this.glow(groups); this.avatar.uniforms.uGlow.value = groups ? 1 : 0
    this.frame(); this.stop(); this.clock = 0
    this.snap = true; const gg = this.glowGoal; this.step(0, t); this.avatar.uniforms.uGlow.value = gg; this.r.render(this.scene, this.cam)
  }

  /** Renders the living movement some seconds in, one frame at a time; used for the moving pictures in the README. */
  film(id: string, eq: Equipment, seconds: number, step: number, groups: Record<number, number> | null) {
    this.stop(); this.play(id, eq); this.glow(groups); this.stop(); this.snap = true
    this.clock = seconds - step; this.time = 20 + seconds - step; this.step(step); return MOVES[id].sec
  }

  private bindPointer() {
    const c = this.canvas; let id = -1, x = 0, y = 0
    c.addEventListener('pointerdown', (e) => { id = e.pointerId; x = e.clientX; y = e.clientY; this.spin = 0 })
    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return
      const dx = (e.clientX - x) * 0.0105; x = e.clientX
      this.goal.yaw -= dx; this.view.yaw -= dx * 0.6; this.spin = -dx * 0.45
      if (e.pointerType === 'mouse') this.goal.tilt = Math.min(0.5, Math.max(-0.05, this.goal.tilt + (e.clientY - y) * 0.004)); y = e.clientY
    })
    const end = (e: PointerEvent) => { if (e.pointerId === id) id = -1 }
    window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end)
  }
}

interface Figure { avatar: Avatar; rig: Rig; sex?: 'male' | 'female'; marks: number[][] | null }
const figure = (avatar: Avatar): Figure => ({ avatar, rig: new Rig(avatar), marks: null })

const UP = new THREE.Vector3(0, 1, 0)
/** Where the main light stands: in front for a person, further round the side to carve out the mannequin. */
const FRONT: V = [-1.7, 3.2, 2.5], RAKE: V = [-2.5, 3.0, 1.75]
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** A dark photo studio with softboxes: what the skin, steel and eyes reflect. */
function studio() {
  const s = new THREE.Scene(), box = (w: number, h: number, c: string, k: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.5, 0); s.add(m) }
  s.background = new THREE.Color('#1d1f23')
  box(5, 5, '#ffffff', 5, -5, 5, 5); box(2.4, 6, '#dfe8ff', 6, 6, 2, 1.5); box(2.2, 6, '#ffffff', 7, -6, 2.5, -4); box(2, 6, '#ffe2d8', 5, 6, 2, -5); box(7, 3, '#ffffff', 2.2, 0, 7, 0); box(14, 14, '#26262a', 1, 0, -3, 0)
  return s
}
function poolTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')!, r = g.createRadialGradient(128, 128, 8, 128, 128, 126)
  r.addColorStop(0, 'rgba(150,154,162,.42)'); r.addColorStop(0.45, 'rgba(120,124,132,.2)'); r.addColorStop(1, 'rgba(120,124,132,0)')
  g.fillStyle = r; g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

let instance: Stage | null = null
export const stage = () => (instance ??= new Stage())
