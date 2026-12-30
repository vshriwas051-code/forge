import { useEffect, useRef, useState } from 'react'
import { key } from '../lib/date'
import { shapeOn, timeline, type Timeline } from '../lib/growth'
import { useStore } from '../lib/store'
import { PARTS, type Data, type Part } from '../lib/types'
import type { Look } from '../three/look'
import type { BodyShape } from '../three/shape'
import { stage, type Fit } from '../three/stage'

let memo: { days: Data['days']; profile: Data['profile']; custom: Data['custom']; date: string; t: Timeline } | null = null
/** The replayed training history up to today; recomputed only when the log changes. */
export function useTimeline(): Timeline {
  const days = useStore((s) => s.days), profile = useStore((s) => s.profile), custom = useStore((s) => s.custom), date = key()
  if (!memo || memo.days !== days || memo.profile !== profile || memo.custom !== custom || memo.date !== date) memo = { days, profile, custom, date, t: timeline({ days, profile, custom }, date) }
  return memo.t
}
export function useShape(date = key()): BodyShape {
  const t = useTimeline(), profile = useStore((s) => s.profile), weights = useStore((s) => s.weights)
  return shapeOn({ profile, weights }, t, date)
}

/** What the look allows for this person: no bare chest for women or anyone under 18. */
export function dress(l: Look, sex: 'male' | 'female', age: number): Look {
  const outfit = age < 18 ? (l.outfit === 'tank' ? 'tank' : 'tee') : sex === 'female' && l.outfit === 'shorts' ? 'sport' : sex === 'male' && l.outfit === 'sport' ? 'shorts' : l.outfit
  return { ...l, outfit, beard: sex === 'female' || age < 16 ? 'none' : l.beard }
}
export const glowOf = (parts: Partial<Record<Part, number>> | null) => (parts ? Object.fromEntries(Object.entries(parts).map(([p, v]) => [PARTS.indexOf(p as Part), v as number])) : null)

interface Props { shape: BodyShape; look: Look; move?: string; eq?: string; glow?: Partial<Record<Part, number>> | null; fit?: Fit; morph?: number; turn?: number | null; className?: string; label: string }
/** The faceless figure that shows how an exercise goes and which muscles do the work. */
export function Guide({ sex, move, eq, glow, fit = {}, label }: { sex: 'male' | 'female'; move: string; eq: string; glow: Partial<Record<Part, number>>; fit?: Fit; label: string }) {
  const host = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false), [failed, setFailed] = useState(false), s = stage(), glowKey = JSON.stringify(glow), fitKey = JSON.stringify(fit)
  useEffect(() => { let on = true; s.ready.then(() => on && setReady(true), () => on && setFailed(true)); return () => { on = false } }, [s])
  useEffect(() => { if (ready) s.use('guide', sex) }, [ready, s, sex])
  useEffect(() => { if (ready) s.play(move, eq as never) }, [ready, move, eq, s])
  useEffect(() => { if (ready) s.glow(glowOf(glow)) }, [ready, glowKey]) // eslint-disable-line
  useEffect(() => { if (!ready) return; const h = host.current!; s.attach(h, fit); return () => s.detach(h) }, [ready, s]) // eslint-disable-line
  useEffect(() => { if (ready) s.refit(fit) }, [ready, fitKey]) // eslint-disable-line
  return <div className={`figure${ready ? ' ready' : ''}`} ref={host} role="img" aria-label={label}>{failed && <p className="figure-fail">{NO3D}</p>}</div>
}

const NO3D = '3D needs WebGL. Update your browser or turn on hardware acceleration.'
export function Figure({ shape, look, move = 'idle', eq = 'body only', glow = null, fit = {}, morph = 0, turn = null, className = '', label }: Props) {
  const host = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false), [failed, setFailed] = useState(false), first = useRef(true)
  const s = stage(), shapeKey = `${shape.sex}${shape.age}|${shape.fat.toFixed(4)}|${shape.muscles.map((m) => m.toFixed(4)).join()}`, lookKey = JSON.stringify(look) + shape.sex + shape.age, glowKey = JSON.stringify(glow), fitKey = JSON.stringify(fit)
  useEffect(() => { let on = true; s.ready.then(() => on && setReady(true), () => on && setFailed(true)); return () => { on = false } }, [s])
  useEffect(() => { if (ready) s.use('me', shape.sex) }, [ready, s, shape.sex])
  useEffect(() => { if (ready) s.setLook(dress(look, shape.sex, shape.age)) }, [ready, lookKey]) // eslint-disable-line
  useEffect(() => { if (ready) { s.setShape(shape, first.current ? 0 : morph); first.current = false } }, [ready, shapeKey]) // eslint-disable-line
  useEffect(() => { if (ready) s.play(move, eq as never) }, [ready, move, eq, s])
  useEffect(() => { if (ready) s.glow(glowOf(glow)) }, [ready, glowKey]) // eslint-disable-line
  useEffect(() => { if (!ready) return; const h = host.current!; s.attach(h, fit); return () => s.detach(h) }, [ready, s]) // eslint-disable-line
  useEffect(() => { if (ready) s.refit(fit) }, [ready, fitKey]) // eslint-disable-line
  useEffect(() => { if (ready && turn !== null) s.turnTo(turn) }, [ready, turn, s])
  return <div className={`figure ${className}${ready ? ' ready' : ''}`} ref={host} role="img" aria-label={label}>{failed && <p className="figure-fail">{NO3D}</p>}</div>
}
