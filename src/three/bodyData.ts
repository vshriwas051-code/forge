import { Subdivision } from './subdivide'

/** Loads the packed human body (see tools/build_body.py) exactly once. */
export interface BodyData {
  meta: {
    groups: string[]; bones: { name: string; parent: number; head: number[]; tail: number[] }[]
    counts: { verts: number; body: number; cloth: number }; q: number; shapes: string[]; eyes: number[][]; eyeRef: number[]; nipple: number[]
  }
  base: Float32Array; ref: Float32Array; shapes: Int16Array; infl: Uint8Array; glow: Uint8Array; scalp: Float32Array
  bodyQuads: Uint16Array; clothQuads: Uint16Array
  relief: Int16Array; crease: Uint8Array; ao: Uint8Array; clothRelief: Int16Array
  bodySkinIndex: Uint8Array; bodySkinWeight: Uint8Array; clothSkinIndex: Uint8Array; clothSkinWeight: Uint8Array
  lashVert: Uint16Array; lashUv: Float32Array; lashQuads: Uint16Array; lashSkinIndex: Uint8Array; lashSkinWeight: Uint8Array
  /** derived once at start-up */
  bodySub: Subdivision; clothSub: Subdivision; bodyRef: Float32Array; clothRef: Float32Array; scalpFine: Float32Array
}

const TYPES = { float32: Float32Array, int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array } as const
let pending: Promise<BodyData> | null = null

/** The buttocks and crotch stay with the pelvis when the thighs come up, so a deep bend does not hollow out the seat. */
function seat(ref: Float32Array, idx: Uint8Array, wt: Uint8Array, bones: { name: string }[]) {
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, root = bones.findIndex((b) => b.name === 'root'), leg = bones.map((b) => b.name.startsWith('upperleg'))
  for (let v = 0; v < idx.length / 4; v++) {
    const x = Math.abs(ref[v * 3]), y = ref[v * 3 + 1], z = ref[v * 3 + 2]; if (y < -0.6 || y > 2.6) continue
    const k = Math.max(0.6 * sm(-1.3, 1.1, y) * sm(0.9, -0.7, z), 0.38 * sm(0.95, 0, x) * sm(-0.6, 0.5, y)); if (k < 0.01) continue
    let home = -1, moved = 0; for (let i = 0; i < 4; i++) if (idx[v * 4 + i] === root) home = i
    if (home < 0) { home = 0; for (let i = 1; i < 4; i++) if (wt[v * 4 + i] < wt[v * 4 + home]) home = i; if (wt[v * 4 + home] > 8) continue; moved = wt[v * 4 + home]; wt[v * 4 + home] = 0; idx[v * 4 + home] = root }
    for (let i = 0; i < 4; i++) if (leg[idx[v * 4 + i]]) { const m = Math.round(wt[v * 4 + i] * k); wt[v * 4 + i] -= m; moved += m }
    wt[v * 4 + home] += moved
  }
}

export function loadBody(): Promise<BodyData> {
  pending ??= (async () => {
    const url = (f: string) => new URL(`data/${f}`, document.baseURI).href
    const [meta, buf] = await Promise.all([fetch(url('body.json')).then((r) => r.json()), fetch(url('body.bin')).then((r) => r.arrayBuffer())])
    const out: Record<string, unknown> = { meta }
    for (const [name, [offset, length, type]] of Object.entries(meta.arrays as Record<string, [number, number, keyof typeof TYPES]>)) out[name] = new TYPES[type](buf, offset, length)
    const d = out as unknown as BodyData, { body, cloth } = meta.counts
    d.bodySub = new Subdivision(d.bodyQuads, body); d.clothSub = new Subdivision(d.clothQuads, cloth)
    d.bodyRef = d.bodySub.apply(d.ref.subarray(0, body * 3), 3); d.clothRef = d.clothSub.apply(d.ref.subarray(body * 3, (body + cloth) * 3), 3)
    seat(d.bodyRef, d.bodySkinIndex, d.bodySkinWeight, meta.bones); seat(d.clothRef, d.clothSkinIndex, d.clothSkinWeight, meta.bones)
    // biceps and triceps light up on the arm only, not where they reach into the shoulder and chest
    for (let v = 0; v < body; v++) { const t = (Math.abs(d.ref[v * 3]) - 1.86) * 0.74 - (d.ref[v * 3 + 1] - 5.6) * 0.67, k = Math.min(1, Math.max(0, (t - 0.25) / 0.6)); d.glow[v * 13 + 4] *= k; d.glow[v * 13 + 5] *= k }
    d.scalpFine = d.bodySub.apply(d.scalp, 1)
    return d
  })()
  pending.catch(() => { pending = null })
  return pending
}
