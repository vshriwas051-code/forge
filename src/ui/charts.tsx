import { useLayoutEffect, useRef, useState } from 'react'

function useWidth() {
  const ref = useRef<HTMLDivElement>(null), [w, set] = useState(0)
  useLayoutEffect(() => { const el = ref.current!; set(el.clientWidth); const r = new ResizeObserver(() => set(el.clientWidth)); r.observe(el); return () => r.disconnect() }, [])
  return [ref, w] as const
}
const nice = (m: number) => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)); return ([1, 1.5, 2, 3, 4, 5, 8, 10].find((k) => k * p >= m) ?? 10) * p }

export function Bars({ items, active, onPick, format, label }: { items: { label: string; v: number; title: string }[]; active: number; onPick: (i: number) => void; format: (v: number) => string; label: string }) {
  const [ref, w] = useWidth(), H = 156, top = 22, max = nice(Math.max(...items.map((i) => i.v))), step = w / items.length, bw = Math.min(34, step * 0.62)
  return (
    <div ref={ref} className="chart">
      {w > 0 && <svg width={w} height={H + 24} role="img" aria-label={label}>
        <line x1="0" x2={w} y1={H} y2={H} className="axis" />
        {items.map((it, i) => {
          const h = (it.v / max) * (H - top), x = i * step + (step - bw) / 2
          return (
            <g key={i} onClick={() => onPick(i)} className={`bar-g${i === active ? ' on' : ''}`}>
              <title>{it.title}</title><rect x={i * step} y="0" width={step} height={H + 24} fill="transparent" />
              {it.v > 0 && <rect x={x} width={bw} y={H - h} height={h} rx={Math.min(4, h / 2)} className="bar-r" style={{ '--h': `${h}px`, animationDelay: `${i * 18}ms` } as React.CSSProperties} />}
              {i === active && it.v > 0 && <text x={Math.min(w - 4, Math.max(4, x + bw / 2))} y={H - h - 7} textAnchor={i === 0 ? 'start' : i === items.length - 1 ? 'end' : 'middle'} className="bar-v">{format(it.v)}</text>}
              <text x={i * step + step / 2} y={H + 17} textAnchor="middle" className="bar-l">{it.label}</text>
            </g>
          )
        })}
      </svg>}
    </div>
  )
}

export function Line({ points, format, label, dates }: { points: { x: number; v: number; title: string }[]; format: (v: number) => string; label: string; dates: [string, string] }) {
  const [ref, w] = useWidth(), [at, setAt] = useState<number | null>(null), H = 150, P = 12
  const vs = points.map((p) => p.v), lo0 = Math.min(...vs), hi0 = Math.max(...vs), pad = Math.max((hi0 - lo0) * 0.15, hi0 * 0.02, 0.5), lo = lo0 - pad, hi = hi0 + pad
  const x0 = points[0]?.x ?? 0, x1 = points[points.length - 1]?.x ?? 1, X = (x: number) => P + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (w - 2 * P), Y = (v: number) => 24 + (1 - (v - lo) / (hi - lo)) * (H - 34)
  const sel = Math.min(points.length - 1, at ?? points.length - 1), s = points[sel]
  const pick = (cx: number) => { let b = 0; points.forEach((p, i) => { if (Math.abs(X(p.x) - cx) < Math.abs(X(points[b].x) - cx)) b = i }); setAt(b) }
  return (
    <div ref={ref} className="chart">
      {w > 0 && s && <svg width={w} height={H + 22} role="img" aria-label={label} onPointerDown={(e) => pick(e.nativeEvent.offsetX)} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') pick(e.nativeEvent.offsetX) }}>
        <line x1="0" x2={w} y1={H} y2={H} className="axis" />
        <path d={points.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('')} className="line" pathLength={1} />
        <line x1={X(s.x)} x2={X(s.x)} y1={Y(s.v)} y2={H} className="drop" /><circle cx={X(s.x)} cy={Y(s.v)} r="5" className="dot" />
        <text x={Math.min(w - 4, Math.max(4, X(s.x)))} y={Y(s.v) - 12} textAnchor={X(s.x) < 60 ? 'start' : X(s.x) > w - 60 ? 'end' : 'middle'} className="bar-v">{format(s.v)}</text>
        <text x="0" y={H + 17} className="bar-l">{dates[0]}</text><text x={w} y={H + 17} textAnchor="end" className="bar-l">{dates[1]}</text>
      </svg>}
    </div>
  )
}
