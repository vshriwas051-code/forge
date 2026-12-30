import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import moves from '../assets/moves.json'
import movesUrl from '../assets/moves.webp'
import partsUrl from '../assets/parts.webp'
import { useT } from '../i18n'
import { tap } from '../lib/device'
import { hideBar, redo, undo, useUndo } from '../lib/undo'
import { back, onBack, openMenu } from '../lib/nav'
import { PARTS, type Exercise, type Part } from '../lib/types'

const PATHS: Record<string, string> = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l4.5 4.5',
  next: 'M9 5l7 7-7 7', trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12', play: 'M8 5.5v13l10.5-6.5z', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', edit: 'M5 19l1-4L16 5l3 3L9 18z', up: 'M7 14l5-5 5 5', down: 'M7 10l5 5 5-5',
  today: 'M4 10v4M7 7v10M17 7v10M20 10v4M7 12h10', split: 'M5 6h14M5 12h14M5 18h8', figure: 'M12 4a2.2 2.2 0 100 4.4A2.2 2.2 0 0012 4zM5.5 10.5c2 1 4 1.4 6.5 1.4s4.5-.4 6.5-1.4M9.5 11.8V20M14.5 11.8V20M9.5 15.5h5', progress: 'M5 19V11M10 19V6M15 19v-6M20 19V9', library: 'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z', scale: 'M5 5h14v14H5zM9 10a4 4 0 016 0M12 10.5l1.5-2',
  menu: 'M4 7h16M4 12h16M4 17h10', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M18.4 5.6l-1.1 1.1M6.7 17.3l-1.1 1.1', globe: 'M12 4a8 8 0 100 16 8 8 0 000-16zM4 12h16M12 4c2.4 2.3 3.4 5 3.4 8s-1 5.700-3.400 8c-2.400-2.300-3.400-5-3.400-8s1-5.700 3.400-8z', save: 'M12 4v10M8 10.500l4 4 4-4M5 19h14', info: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 11v5M12 8v.1',
  undo: 'M9 14L4.5 9.5 9 5M5 9.5h9a5.5 5.5 0 010 11h-3', redo: 'M15 14l4.5-4.5L15 5M19 9.5h-9a5.5 5.5 0 000 11h3', grip: 'M6 9h12M6 15h12', copy: 'M9 9h10v10H9zM15 9V5H5v10h4', flip: 'M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5', spark: 'M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2',
}
export const Icon = ({ n, size = 24 }: { n: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={n === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[n]} /></svg>
)

export function Thumb({ x, size = 64 }: { x: Pick<Exercise, 'move' | 'eq'>; size?: number }) {
  const at = moves.at as Record<string, number>, i = at[`${x.move}|${x.eq}`] ?? at[Object.keys(at).find((k) => k.startsWith(x.move + '|')) ?? ''] ?? 0
  const c = i % moves.cols, r = Math.floor(i / moves.cols)
  return <span className="thumb" aria-hidden style={{ width: size, height: size, backgroundImage: `url(${movesUrl}), var(--ember)`, backgroundSize: `${moves.cols * 100}% ${moves.rows * 100}%, 100% 100%`, backgroundPosition: `${(c / (moves.cols - 1)) * 100}% ${(r / (moves.rows - 1)) * 100}%, 0 0` }} />
}
export const PartPic = ({ part }: { part: Part }) => <span className="part-pic" aria-hidden style={{ backgroundImage: `url(${partsUrl})`, backgroundPosition: `${(PARTS.indexOf(part) / 12) * 100}% 0` }} />

/** Opens the side menu; sits at the left of every main screen. */
export function MenuButton({ dark }: { dark?: boolean }) {
  const t = useT()
  return <button className={`icon-btn menu-btn${dark ? ' on-dark' : ''}`} onClick={() => { tap(); openMenu(true) }} aria-label={t('menu')} aria-haspopup="dialog"><Icon n="menu" /></button>
}

export function TopBar({ title, right, dark, onClose }: { title?: ReactNode; right?: ReactNode; dark?: boolean; onClose?: () => void }) {
  const t = useT()
  return (
    <header className={`topbar${dark ? ' on-dark' : ''}`}>
      <button className="icon-btn" onClick={onClose ?? back} aria-label={t('back')}><Icon n="back" /></button>
      <h1>{title}</h1>
      <div className="topbar-right">{right}</div>
    </header>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  const [live, setLive] = useState(open), box = useRef<HTMLDivElement>(null), t = useT()
  useEffect(() => { if (open) { setLive(true); return onBack(onClose) } const id = setTimeout(() => setLive(false), 240); return () => clearTimeout(id) }, [open]) // eslint-disable-line
  useEffect(() => { if (open && live) box.current?.focus() }, [open, live])
  if (!live) return null
  return (
    <div className={`sheet-wrap${open ? '' : ' closing'}`} onClick={onClose} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="sheet" role="dialog" aria-modal tabIndex={-1} ref={box} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label={t('close')}><Icon n="close" /></button></div>
        {children}
      </div>
    </div>
  )
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  const i = Math.max(0, options.findIndex((o) => o[0] === value))
  return (
    <div className="seg" role="radiogroup" aria-label={label} style={{ '--n': options.length, '--i': i } as React.CSSProperties}>
      {options.map(([v, l]) => <button key={v} role="radio" aria-checked={v === value} onClick={() => { tap(); onChange(v) }}>{l}</button>)}
    </div>
  )
}

/** Undo and redo for a page's top bar. */
export function UndoButtons() {
  const t = useT(), past = useUndo((s) => s.past.length), future = useUndo((s) => s.future.length)
  return <><button className="icon-btn" disabled={!past} onClick={() => { tap(); undo() }} aria-label={t('undo')}><Icon n="undo" size={22} /></button><button className="icon-btn" disabled={!future} onClick={() => { tap(); redo() }} aria-label={t('redo')}><Icon n="redo" size={22} /></button></>
}
/** Says what just changed and offers to take it back. */
export function UndoBar({ place }: { place: 'tabs' | 'foot' | 'top' }) {
  const t = useT(), bar = useUndo((s) => s.bar), n = bar?.n
  useEffect(() => { if (n === undefined) return; const id = setTimeout(() => hideBar(n), 5200); return () => clearTimeout(id) }, [n])
  if (!bar) return null
  const text = t(...bar.text), done = bar.kind === 'undone'
  return <div className={`undo-bar at-${place}`} key={bar.n} role="status"><span>{bar.kind === 'did' ? text : t(done ? 'undone' : 'redone', { x: text })}</span><button onClick={() => { tap(); if (done) redo(); else undo() }}><Icon n={done ? 'redo' : 'undo'} size={18} />{t(done ? 'redo' : 'undo')}</button></div>
}

/** Drag a row by its handle, or move it with the arrow keys. */
export function useReorder(n: number, onMove: (from: number, to: number) => void) {
  const box = useRef<HTMLOListElement>(null), at = useRef<{ y: number; top: number; rows: DOMRect[]; to: number; el: Element | null } | null>(null), [drag, setDrag] = useState<{ from: number; to: number; dy: number } | null>(null)
  const end = (from: number, ok: boolean) => { const s = at.current; at.current = null; setDrag(null); if (ok && s && s.to !== from) { tap(); onMove(from, s.to) } }
  const grip = (i: number) => ({
    className: 'grip', type: 'button' as const,
    onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); const el = box.current!.closest('.scroll, .screen'); at.current = { y: e.clientY, top: el?.scrollTop ?? 0, el, to: i, rows: [...box.current!.children].slice(0, n).map((r) => r.getBoundingClientRect()) }; tap(); setDrag({ from: i, to: i, dy: 0 }) },
    onPointerMove: (e: React.PointerEvent) => {
      const s = at.current; if (!s) return
      if (s.el) { const b = s.el.getBoundingClientRect(); if (e.clientY < b.top + 90) s.el.scrollTop -= 9; else if (e.clientY > b.bottom - 110) s.el.scrollTop += 9 }
      const dy = e.clientY - s.y + (s.el?.scrollTop ?? 0) - s.top, mid = s.rows[i].top + s.rows[i].height / 2 + dy, k = s.rows.findIndex((r) => mid < r.bottom); s.to = k < 0 ? n - 1 : k; setDrag({ from: i, to: s.to, dy })
    },
    onPointerUp: () => end(i, true), onPointerCancel: () => end(i, false),
    onKeyDown: (e: React.KeyboardEvent) => { const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (d && i + d >= 0 && i + d < n) { e.preventDefault(); onMove(i, i + d) } },
  })
  const row = (i: number): React.CSSProperties | undefined => {
    if (!drag) return undefined
    const z = +getComputedStyle(document.documentElement).getPropertyValue('--zoom') || 1 // rows are measured on screen but moved inside zoomed text
    if (i === drag.from) return { transform: `translateY(${drag.dy / z}px)`, zIndex: 3, position: 'relative', transition: 'none' }
    const h = at.current?.rows[drag.from]?.height ?? 0, by = i > drag.from && i <= drag.to ? -h : i < drag.from && i >= drag.to ? h : 0
    return { transform: `translateY(${by / z}px)`, transition: 'transform .2s' }
  }
  return { box, grip, row, held: drag?.from }
}

/** Remembers how far a long list was scrolled when you come back to it. */
const scrolls = new Map<string, number>()
export function useScrollMemory(id: string) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const el = ref.current; if (el) el.scrollTop = scrolls.get(id) ?? 0; return () => { if (el) scrolls.set(id, el.scrollTop) } }, [id])
  return ref
}

/** Counts up to a number when it changes. */
export function Count({ to, format }: { to: number; format: (n: number) => string }) {
  const el = useRef<HTMLSpanElement>(null), from = useRef(0)
  useLayoutEffect(() => {
    const a = from.current; from.current = to
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('calm') || a === to) { el.current!.textContent = format(to); return }
    const t0 = performance.now(); let raf = 0
    const f = (n: number) => { const p = Math.min(1, (n - t0) / 520); if (el.current) el.current.textContent = format(a + (to - a) * (1 - (1 - p) ** 3)); if (p < 1) raf = requestAnimationFrame(f) }
    f(t0); raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf)
  }, [to]) // eslint-disable-line
  return <span ref={el} />
}
