import { useEffect, useRef, useState } from 'react'
import { tap } from '../lib/device'
import { plates, tidy } from '../lib/plates'
import { Icon } from './bits'
import { useT } from '../i18n'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** − / + with press-and-hold, and a number you can simply type over. */
export function Stepper({ value, onChange, step, min = 0, max = 999, label, unit, big, dp = 2 }: { value: number; onChange: (v: number) => void; step: number; min?: number; max?: number; label: string; unit?: string; big?: boolean; dp?: number }) {
  const [text, setText] = useState<string | null>(null), hold = useRef(0), now = useRef(value), t = useT()
  now.current = value
  const bump = (d: number) => {
    const v = now.current, snapped = d > 0 ? Math.floor(v / step + 1e-6) * step + step : Math.ceil(v / step - 1e-6) * step - step
    const n = +clamp(snapped, min, max).toFixed(dp); if (n !== v) { now.current = n; tap(); onChange(n) }
  }
  const stop = () => { clearTimeout(hold.current); hold.current = 0 }
  const start = (d: number) => { stop(); bump(d); let wait = 340; const again = () => { bump(d); wait = Math.max(45, wait * 0.74); hold.current = window.setTimeout(again, wait) }; hold.current = window.setTimeout(again, wait) }
  useEffect(() => stop, [])
  const btn = (d: number, name: string) => (
    <button type="button" className="plate-btn" aria-label={`${name} ${label}`} disabled={d < 0 ? value <= min : value >= max}
      onPointerDown={(e) => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); start(d) } }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) bump(d) }}><Icon n={d < 0 ? 'minus' : 'plus'} size={big ? 26 : 20} /></button>
  )
  const commit = (s: string) => { const v = parseFloat(s.replace(',', '.')); if (Number.isFinite(v)) onChange(+clamp(v, min, max).toFixed(dp)) }
  return (
    <div className={`stepper${big ? ' big' : ''}`}>
      {btn(-1, t('less'))}
      <label className="stepper-mid">
        <span className="stepper-label">{label}{unit && <> ({unit})</>}</span>
        <input inputMode={dp ? 'decimal' : 'numeric'} enterKeyHint="done" value={text ?? tidy(value, dp)} aria-label={label}
          onFocus={(e) => { setText(tidy(value, dp)); const el = e.currentTarget; requestAnimationFrame(() => el.select()) }}
          onChange={(e) => { const s = e.target.value.replace(/[^\d.,]/g, '').slice(0, 7); setText(s); commit(s) }}
          onBlur={() => setText(null)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      </label>
      {btn(1, t('more'))}
    </div>
  )
}

/** A tape measure you slide with your thumb; the number can be typed too. */
export function Ruler({ value, onChange, min, max, step = 1, major = 10, label, format, dp = 0 }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; major?: number; label: string; format?: (v: number) => string; dp?: number }) {
  const GAP = 10, el = useRef<HTMLDivElement>(null), n = Math.round((max - min) / step), last = useRef(value), quiet = useRef(true), [text, setText] = useState<string | null>(null)
  const place = (v: number) => { quiet.current = true; if (el.current) el.current.scrollLeft = ((v - min) / step) * GAP; requestAnimationFrame(() => requestAnimationFrame(() => { quiet.current = false })) }
  useEffect(() => { place(value) }, []) // eslint-disable-line
  useEffect(() => { if (Math.abs(value - last.current) > step / 2) place(value); last.current = value }, [value]) // eslint-disable-line
  const onScroll = () => { if (quiet.current || !el.current) return; const v = +(min + clamp(Math.round(el.current.scrollLeft / GAP), 0, n) * step).toFixed(dp); if (v !== last.current) { last.current = v; tap(); onChange(v) } }
  const w = n * GAP
  return (
    <div className="ruler">
      <div className="ruler-head"><span>{label}</span><input inputMode="decimal" enterKeyHint="done" aria-label={label} value={text ?? (format ? format(value) : tidy(value, dp))}
        onFocus={(e) => { setText(tidy(value, dp)); const q = e.currentTarget; requestAnimationFrame(() => q.select()) }} onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))}
        onBlur={() => { const v = parseFloat((text ?? '').replace(',', '.')); if (Number.isFinite(v)) onChange(+clamp(v, min, max).toFixed(dp)); setText(null) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></div>
      <div className="ruler-scroll" ref={el} onScroll={onScroll} tabIndex={0} role="slider" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
        onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { e.preventDefault(); onChange(+clamp(value + d * step, min, max).toFixed(dp)) } }}>
        <svg width={w} height={44} style={{ margin: '0 50%', display: 'block', overflow: 'visible' }} aria-hidden>
          <defs><pattern id={`tick${major}`} width={GAP * major} height="44" patternUnits="userSpaceOnUse" x={-0.5}>{Array.from({ length: major }, (_, i) => <rect key={i} x={i * GAP} y="0" width={i ? 1 : 2} height={i === 0 ? 24 : i * 2 === major ? 17 : 11} fill="currentColor" />)}</pattern></defs>
          <rect width={w + 2} height="26" fill={`url(#tick${major})`} />
          {Array.from({ length: Math.floor(n / major) + 1 }, (_, i) => <text key={i} x={i * major * GAP} y="41" textAnchor="middle" fontSize="12" fill="currentColor">{tidy(min + i * major * step)}</text>)}
        </svg>
      </div>
      <i className="ruler-pin" />
    </div>
  )
}

/** Draws what you are about to lift: a loaded bar, dumbbells, or a pinned stack. */
export function Load({ eq, value, unit }: { eq: string; value: number; unit: 'kg' | 'lb' }) {
  const lb = unit === 'lb' ? 0.4536 : 1, t = useT()
  if (eq === 'barbell') {
    const { plates: ps, left } = plates(value, unit), top = unit === 'kg' ? 25 : 45, H = (p: number) => 30 + 58 * Math.sqrt(Math.min(1, p / top)), W = (p: number) => 7 + 9 * Math.min(1, p / top)
    let x = 0; const at = ps.map((p) => { const a = x; x += W(p) + 2; return a })
    return (
      <div className="load">
        <svg viewBox="0 0 340 96" role="img" aria-label={ps.length ? `${ps.map((p) => tidy(p)).join(' + ')} ${unit} × 2` : t('emptyBar')}>
          <rect x="6" y="45" width="328" height="6" rx="3" className="bar" /><rect x="6" y="42" width="92" height="12" rx="3" className="sleeve" /><rect x="242" y="42" width="92" height="12" rx="3" className="sleeve" />
          <rect x="98" y="36" width="6" height="24" rx="2" className="collar" /><rect x="236" y="36" width="6" height="24" rx="2" className="collar" />
          {ps.map((p, i) => [-1, 1].map((d) => { const h = H(p), w = W(p), px = d > 0 ? 244 + at[i] : 96 - at[i] - w; return <g key={`${i}${d}${p}`} className="load-plate" style={{ '--d': `${d * 40}px` } as React.CSSProperties}><rect x={px} y={48 - h / 2} width={w} height={h} rx="3" className={p === top ? 'p-red' : i % 2 ? 'p-b' : 'p-a'} /></g> }))}
        </svg>
        <p>{ps.length ? <>{ps.map((p) => tidy(p)).join(' + ')} <span>{t('perSide')}</span></> : value > 0 && value < (unit === 'kg' ? 20 : 45) ? t('lightBar') : t('emptyBar')}{left > 0.01 && ps.length > 0 && <span> +{tidy(left)}</span>}</p>
      </div>
    )
  }
  if (eq === 'dumbbell' || eq === 'kettlebells') {
    const r = 14 + 26 * Math.sqrt(Math.min(1, (value * lb) / 50))
    return <div className="load"><svg viewBox="0 0 340 96" aria-hidden>{[95, 245].map((x) => eq === 'dumbbell' ? <g key={x}><rect x={x - 30} y="44" width="60" height="8" className="bar" />{[-1, 1].map((d) => <rect key={d} className="p-a grow" x={x + d * (26 + r * 0.32) - r * 0.36} y={48 - r} width={r * 0.72} height={r * 2} rx="5" />)}{[-1, 1].map((d) => <rect key={d} className="p-red grow" x={x + d * (26 + r * 0.32) - r * 0.08} y={48 - r} width={r * 0.16} height={r * 2} />)}</g> : <g key={x}><path d={`M${x - r * 0.5} ${62 - r * 0.6}C${x - r * 0.8} ${36 - r} ${x + r * 0.8} ${36 - r} ${x + r * 0.5} ${62 - r * 0.6}`} fill="none" strokeWidth="7" className="handle" /><circle className="p-a grow" cx={x} cy={62 - r * 0.02} r={r * 0.8} /><rect className="p-red" x={x - r * 0.4} y={58} width={r * 0.8} height="6" /></g>)}</svg><p><span>{t('eachHand')}</span></p></div>
  }
  if (eq === 'cable' || eq === 'machine') {
    const n = 12, pin = Math.min(n, Math.max(0, Math.round((value * lb) / 8)))
    return <div className="load"><svg viewBox="0 0 340 96" aria-hidden><rect x="168" y="0" width="4" height="96" className="bar" />{Array.from({ length: n }, (_, i) => <rect key={i} x="110" y={2 + i * 7.8} width="120" height="6.4" rx="1.5" className={i < pin ? 'p-b on' : 'p-off'} style={{ transitionDelay: `${i * 14}ms` }} />)}{pin > 0 && <g className="pin" style={{ transform: `translateY(${2 + (pin - 1) * 7.8}px)` }}><rect x="196" y="1.2" width="56" height="4" className="p-red" /><circle cx="256" cy="3.2" r="6" className="p-red" /></g>}</svg></div>
  }
  return null
}
