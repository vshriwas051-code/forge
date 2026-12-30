import { useEffect, useLayoutEffect, useRef } from 'react'
import { partKey, useT } from '../i18n'
import { PARTS, type Part } from '../lib/types'
import { stage } from '../three/stage'

/** Names the working muscles with a line to each one that follows the movement. The first is the main muscle. */
export function Pins({ parts, bottom = 12, move }: { parts: Part[]; bottom?: number; move: string }) {
  const t = useT(), box = useRef<HTMLDivElement>(null), names = parts.map((p) => t(partKey(p))), id = names.join()
  const at = useRef<{ x: number; y: number }[]>([])
  useLayoutEffect(() => { at.current = [] }, [move])
  useEffect(() => {
    const s = stage(), el = box.current!; let off = () => {}, live = true
    s.ready.then(() => {
      if (!live) return
      const pills = [...el.querySelectorAll<HTMLElement>('span')], dots = [...el.querySelectorAll<HTMLElement>('i')], lines = [...el.querySelectorAll('path')]
      off = s.label(pills.map((p, i) => ({ g: PARTS.indexOf(parts[i]), w: p.offsetWidth, h: p.offsetHeight })), { top: 58, bottom }, (tags) => {
        tags.forEach((g, i) => {
          // the label glides to a new place, the line stays on the muscle
          const p = (at.current[i] ??= { x: g.px, y: g.py }), far = Math.abs(p.x - g.px) > 60; if (far) { p.x = g.px; p.y = g.py } else { p.x += (g.px - p.x) * 0.14; p.y += (g.py - p.y) * 0.14 }
          const edge = p.x - (g.side * g.w) / 2, dx = g.x - edge, knee = edge - g.side * Math.min(16, Math.abs(dx) * 0.35)
          pills[i].style.transform = `translate(${p.x - g.w / 2}px,${p.y - g.h / 2}px)`; dots[i].style.transform = `translate(${g.x}px,${g.y}px)`; dots[i].style.opacity = String(0.35 + 0.65 * g.seen)
          lines[i].setAttribute('d', `M${edge} ${p.y}H${knee}L${g.x} ${g.y}`)
        })
        el.classList.add('on')
      })
    }, () => {})
    return () => { live = false; off(); el.classList.remove('on') }
  }, [id, bottom, move]) // eslint-disable-line
  return (
    <div className="pins" ref={box}>
      <svg aria-hidden>{names.map((n, i) => <path key={n} className={i ? '' : 'main'} />)}</svg>
      {names.map((n, i) => <i key={n} aria-hidden className={i ? '' : 'main'} />)}
      {names.map((n, i) => <span key={n} className={i ? '' : 'main'}>{n}</span>)}
    </div>
  )
}
