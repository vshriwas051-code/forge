import { useEffect, useRef, useState } from 'react'
import { partKey, useFmt, useT } from '../i18n'
import { add, diff, key } from '../lib/date'
import { tap } from '../lib/device'
import { devOn, shapeOn, weightOn } from '../lib/growth'
import { go } from '../lib/nav'
import { useStore } from '../lib/store'
import { PARTS, type Part } from '../lib/types'
import { Icon } from '../ui/bits'
import { Figure, useTimeline } from '../ui/figure'
import { WeighSheet } from './WeighSheet'

const BACK = new Set<Part>(['back', 'traps', 'triceps', 'lowerback', 'glutes', 'hamstrings', 'calves'])
export function FigureScreen() {
  const t = useT(), f = useFmt(), s = useStore(), tl = useTimeline(), today = key(), n = Math.max(0, diff(tl.from, today))
  const [at, setAt] = useState(n), [morph, setMorph] = useState(0), [pose, setPose] = useState<'idle' | 'biceps' | 'flex'>('idle'), [pick, setPick] = useState<Part | null>(null), [turn, setTurn] = useState<number | null>(null), [weigh, setWeigh] = useState(false), playing = useRef(0), [ghost, setGhost] = useState<number | null>(null)
  useEffect(() => { setAt(n) }, [n])
  useEffect(() => () => cancelAnimationFrame(playing.current), [])
  const date = add(tl.from, at), shown = ghost ?? at, seen = add(tl.from, shown), dev = devOn(tl, seen), week = devOn(tl, add(seen, -7)), kg = weightOn(s.weights, seen), p = s.profile!, bmi = kg / (p.height / 100) ** 2
  const stop = () => { cancelAnimationFrame(playing.current); setGhost(null) }
  // the figure morphs once from the first day to today while the slider and the numbers run along
  const play = () => {
    stop(); setMorph(0); setAt(0); setGhost(0); const t0 = performance.now() + 450; let going = false
    const f = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / 3000)); if (now >= t0 && !going) { going = true; setMorph(3000); setAt(n) }
      setGhost(Math.round(n * (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2))); if (k < 1) playing.current = requestAnimationFrame(f); else setGhost(null)
    }
    playing.current = requestAnimationFrame(f)
  }
  const choose = (q: Part) => { tap(); const on = pick === q ? null : q; setPick(on); if (on) setTurn(BACK.has(on) ? 180 : 0) }
  const rows = PARTS.map((q, i) => ({ q, v: dev[i] * 100, d: (dev[i] - week[i]) * 100 }))
  return (
    <div className="screen">
      <div className="stage-area fig-stage">
        <Figure shape={shapeOn(s, tl, date)} look={s.look} move={pose} morph={morph} turn={turn} glow={pick ? { [pick]: 1 } : null} fit={{ top: 0.1, bottom: n > 0 ? 0.13 : 0.04, shift: -0.07 }} label={t('figure')} />
        <div className="fig-head"><div><h1>{s.figureName || p.name}</h1><p>{p.height} cm, {f.weight(kg)}</p></div><button className="icon-btn on-dark" onClick={() => go({ p: 'edit' })} aria-label={t('editFigure')}><Icon n="edit" /></button><button className="icon-btn on-dark" onClick={() => go({ p: 'settings' })} aria-label={t('settings')}><Icon n="gear" /></button></div>
        <div className="poses" role="radiogroup" aria-label={t('pose')}>{(['idle', 'biceps', 'flex'] as const).map((k) => <button key={k} role="radio" aria-checked={pose === k} onClick={() => { tap(); setPose(k); setTurn(null) }}>{t(`pose_${k}`)}</button>)}<button onClick={() => { tap(); setTurn(turn === 180 ? 0 : 180) }}>{turn === 180 ? t('front') : t('backSide')}</button></div>
        {n > 0 && <div className="time"><button className="play" onClick={play} aria-label={t('playGrowth')}><Icon n="play" size={20} /></button><input type="range" min={0} max={n} value={shown} aria-label={t('timeTravel')} aria-valuetext={f.day(seen, 'medium')} onChange={(e) => { stop(); setMorph(170); setAt(+e.target.value) }} style={{ '--v': `${(shown / n) * 100}%` } as React.CSSProperties} /><span>{shown === n ? t('today') : f.day(seen, 'medium')}</span></div>}
      </div>
      <div className="panel">
        <div className="numbers"><button onClick={() => setWeigh(true)}><b>{f.weight(kg)}</b><span>{t('bodyWeight')}</span></button><div><b>{f.num(dev.reduce((a, b) => a + b, 0) / 0.13, 1)}</b><span>{t('muscleScore')}</span></div><div><b>{f.num(bmi, 1)}</b><span>BMI</span></div></div>
        <section><h3>{t('muscles')}</h3>
          <ul className="muscles">{rows.map(({ q, v, d }) => <li key={q}><button aria-pressed={pick === q} onClick={() => choose(q)}><span>{t(partKey(q))}</span><i style={{ '--v': `${v}%` } as React.CSSProperties} /><b>{f.num(v, 1)}</b><em className={d > 0.04 ? 'up' : d < -0.04 ? 'down' : ''}>{Math.abs(d) < 0.05 ? '–' : `${d > 0 ? '+' : '−'}${f.num(Math.abs(d), 1)}`}</em></button></li>)}</ul>
          <p className="hint small">{t('musclesNote')}</p>
        </section>
      </div>
      <WeighSheet open={weigh} onClose={() => setWeigh(false)} date={today} />
    </div>
  )
}
