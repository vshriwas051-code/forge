import { MOVES } from './three/moves'
import * as THREE from 'three'
import { barbell, dumbbell, kettlebell, plate } from './three/gym'
import { stage } from './three/stage'
// Bench for tools/render_thumbs.py and visual checks. Not shipped with the app.
const s = stage(); const host = document.createElement('div'); host.style.cssText = 'position:fixed;inset:0'; document.body.append(host)
await s.ready
;(window as any).setup = (look: object, shape: object, fit: object) => {
  s.use('me'); s.setLook({ skin: '#8f939a', hair: 'bald', hairColor: '#1a1a1c', outfit: 'shorts', beard: 'none', ...look } as never)
  s.setShape({ sex: 'male', age: 26, fat: 0.36, muscles: Array(13).fill(0.8), ...shape } as never)
  s.attach(host, fit)
}
/** Puts the exercise mannequin on the stage. */
;(window as any).guide = (sex: 'male' | 'female', fit: object) => { s.attach(host, fit); s.use('guide', sex) }
;(window as any).shot = (id: string, eq: string, t: number, glow: Record<number, number> | null, yaw?: number, transparent = true) => {
  s.still(id, eq as never, t, glow); if (yaw != null) { (s as any).goal.yaw = yaw; s.refit((s as any).fit); (s as any).stop(); s.still(id, eq as never, t, glow) }
  return s.canvas.toDataURL(transparent ? 'image/png' : 'image/jpeg')
}
/** One frame of the real, living movement at a share of its first repetition. */
;(window as any).film = (id: string, eq: string, share: number, frames: number, glow: Record<number, number> | null, yaw?: number) => {
  const m = MOVES[id], rep = m.sec * (m.mode === 'rep' && m.feel !== 'snap' ? 1.12 : 1)
  s.film(id, eq as never, rep * share, rep / frames, glow); if (yaw != null) { (s as any).goal.yaw = yaw; s.refit((s as any).fit); s.film(id, eq as never, rep * share, rep / frames, glow) }
  return s.canvas.toDataURL('image/png')
}
/** Turns the figure into cast iron, for the app icon and artwork. */
;(window as any).iron = (floor: boolean) => {
  const a = s.avatar as any, metal = (m: any, c: string, r: number) => { m.metalness = 0.94; m.roughness = r; m.sheen = 0; m.envMapIntensity = 1.5; m.color?.set(c); m.needsUpdate = true }
  metal(a.body.material, '#ffffff', 0.4); metal(a.cloth.material, '#ffffff', 0.62); metal(a.eyes[0].material, '#6f737a', 0.4); a.eyes[0].material.map = null; a.eyes[0].material.clearcoat = 0; a.lash.visible = false
  ;(s as any).scene.children.forEach((o: any) => { if (o.geometry?.type === 'CircleGeometry' || o.geometry?.type === 'PlaneGeometry') o.visible = floor })
}
/** Lights and lens for a picture. */
;(window as any).light = (key: number, rim: number, env: number) => { const q = s as any; q.key.intensity = key; q.rimL.intensity = rim; q.rimR.intensity = rim * 0.6; q.scene.environmentIntensity = env }
/** A picture from an exact camera position. `props` puts plates and weights in the scene; `body: false` hides the figure. */
let props: THREE.Group | null = null
;(window as any).picture = (o: { move: string; eq?: string; t?: number; glow?: Record<number, number> | null; yaw: number; tilt: number; dist: number; at: number[]; body?: boolean; props?: { k: string; at: number[]; turn?: number[]; size?: number }[] }) => {
  const q = s as any; if (props) q.scene.remove(props)
  props = new THREE.Group(); const red = new THREE.MeshStandardMaterial({ color: '#c8101c', roughness: 0.42 }), black = new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.6 })
  for (const p of o.props ?? []) { const m = p.k === 'plate' ? plate(0.225, 0.05, red, 120) : p.k === 'black' ? plate(0.225, 0.05, black, 120) : p.k === 'barbell' ? barbell() : p.k === 'dumbbell' ? dumbbell() : kettlebell(); m.position.set(...(p.at as [number, number, number])); m.rotation.set(...((p.turn ?? [0, 0, 0]) as [number, number, number])); m.scale.setScalar(p.size ?? 1); props.add(m) }
  q.scene.add(props); q.avatar.group.visible = o.body !== false; q.gym.group.visible = o.body !== false
  s.still(o.move, (o.eq ?? 'body only') as never, o.t ?? 0.5, o.glow ?? null)
  for (const v of [q.view, q.goal]) { v.yaw = o.yaw; v.tilt = o.tilt; v.dist = o.dist; v.target.set(...(o.at as [number, number, number])) }
  q.step(0, o.t ?? 0.5); if (o.glow) { q.avatar.uniforms.uGlow.value = 1; q.r.render(q.scene, q.cam) }
  const url = s.canvas.toDataURL('image/png'); q.avatar.group.visible = q.gym.group.visible = true; return url
}
document.title = 'ready'
