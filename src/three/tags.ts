import * as THREE from 'three'
import type { Avatar } from './avatar'

/** A muscle with a label. Positions are pixels on the stage; the component draws them. */
export interface Tag {
  g: number
  /** size of the label */
  w: number; h: number
  /** the muscle right now, and how much it faces the viewer, 0..1 */
  x: number; y: number; seen: number
  /** where the label rests: its centre, and the side of the stage it sits on */
  px: number; py: number; side: 1 | -1
}
interface Spot { v: number; mean: THREE.Vector3; n: THREE.Vector3 }
const MARGIN = 14, GAP = 7

/** Finds quiet places for the labels beside the moving figure and follows the muscles. */
export class Tags {
  list: Tag[] = []
  private spots: Spot[][] = []; private pick: number[] = []; private cloud: THREE.Vector3[] = []; private laid = NaN
  private p = new THREE.Vector3(); private q = new THREE.Vector3()
  top = 56; bottom = 14

  set(want: { g: number; w: number; h: number }[]) { this.list = want.map((t) => ({ ...t, x: 0, y: 0, seen: 1, px: 0, py: 0, side: 1 })); this.pick = want.map(() => -1); this.laid = NaN }

  private at(a: Avatar, v: number, out: THREE.Vector3) { return a.body.getVertexPosition(v, out).applyMatrix4(a.body.matrixWorld) }

  /** Learns where the body and its muscles are during the whole movement; `pose(i)` puts the figure in the i-th sample. */
  learn(a: Avatar, marks: number[][], samples: number, pose: (i: number) => void) {
    const nor = a.body.geometry.getAttribute('normal'), pos = a.body.geometry.getAttribute('position'), n = a.d.meta.counts.body
    this.spots = this.list.map((t) => marks[t.g].map((v) => ({ v, mean: new THREE.Vector3(), n: new THREE.Vector3() }))); this.cloud = []
    for (let i = 0; i < samples; i++) {
      pose(i); a.group.updateMatrixWorld(true)
      for (const s of this.spots.flat()) {
        this.at(a, s.v, this.p); s.mean.addScaledVector(this.p, 1 / samples)
        this.q.fromBufferAttribute(pos, s.v).addScaledVector(new THREE.Vector3().fromBufferAttribute(nor, s.v), 0.02)
        a.body.applyBoneTransform(s.v, this.q); s.n.add(this.q.applyMatrix4(a.body.matrixWorld).sub(this.p))
      }
      for (let v = 0; v < n; v += 197) this.cloud.push(this.at(a, v, new THREE.Vector3()))
    }
    this.spots.flat().forEach((s) => s.n.normalize()); this.laid = NaN
  }

  private facing(s: Spot, cam: THREE.Camera) { return s.n.dot(this.q.copy(cam.position).sub(s.mean).normalize()) }

  /** Chooses a place for every label: near its muscle, off the body, never on top of another one. */
  private layout(cam: THREE.PerspectiveCamera, w: number, h: number) {
    const px = (v: THREE.Vector3) => { this.p.copy(v).project(cam); return [((this.p.x + 1) / 2) * w, ((1 - this.p.y) / 2) * h] }
    const body = this.cloud.map(px), mid = body.reduce((s, b) => s + b[0], 0) / (body.length || 1), taken: { side: number; y: number }[] = []
    this.list.forEach((t, i) => {
      const sp = this.spots[i]; if (!sp?.length) return
      let best = 1e9
      sp.forEach((s, k) => {
        const face = this.facing(s, cam), [mx, my] = px(s.mean)
        for (const side of [1, -1] as const) for (let y = this.top + t.h / 2; y <= h - this.bottom - t.h / 2; y += 12) {
          if (taken.some((o) => o.side === side && Math.abs(o.y - y) < t.h + GAP)) continue
          const x0 = side > 0 ? w - MARGIN - t.w : MARGIN, x1 = x0 + t.w, inner = side > 0 ? x0 : x1; let hit = 0
          for (const [bx, by] of body) if (bx > x0 - 8 && bx < x1 + 8 && Math.abs(by - y) < t.h / 2 + 6) hit++
          const cost = (Math.hypot(inner - mx, (y - my) * 1.15) / h) + (hit / body.length) * 22 + (face > 0.15 ? 0 : 0.7 - face) + ((mx - mid) * side < 0 ? 0.12 : 0) + (Math.abs(y - my) < 14 ? 0.05 : 0)
          if (cost < best) { best = cost; t.side = side; t.py = y; t.px = x0 + t.w / 2; this.pick[i] = k }
        }
      })
      taken.push({ side: t.side, y: t.py })
    })
    // labels on one side follow the order of their muscles, so lines never cross
    for (const side of [1, -1]) {
      const here = this.list.map((t, i) => ({ t, y: this.pick[i] < 0 ? 0 : px(this.spots[i][this.pick[i]].mean)[1] })).filter((o) => o.t.side === side), rows = here.map((o) => o.t.py).sort((a, b) => a - b)
      here.sort((a, b) => a.y - b.y).forEach((o, i) => { o.t.py = rows[i] })
    }
  }

  /** Call after rendering, when all bones are in place. */
  follow(a: Avatar, cam: THREE.PerspectiveCamera, yaw: number, w: number, h: number) {
    if (!(Math.abs(yaw - this.laid) < 0.22)) { this.laid = yaw; this.layout(cam, w, h) }
    this.list.forEach((t, i) => {
      const s = this.spots[i]?.[this.pick[i]]; if (!s) return
      t.seen = THREE.MathUtils.smoothstep(this.facing(s, cam), -0.25, 0.1)
      this.at(a, s.v, this.p).project(cam); t.x = ((this.p.x + 1) / 2) * w; t.y = ((1 - this.p.y) / 2) * h
    })
  }
}
