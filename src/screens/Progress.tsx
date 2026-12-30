import { useMemo, useState } from 'react'
import { partKey, useFmt, useT } from '../i18n'
import { add, diff, key, parse, weekday } from '../lib/date'
import { findExercise } from '../lib/exercises'
import { go } from '../lib/nav'
import { attended, mark, mostTrained, setCount, span, strengthLine, summarise, volume, type Range } from '../lib/stats'
import { useStore } from '../lib/store'
import { Scene } from '../ui/art'
import { PARTS } from '../lib/types'
import { Count, Icon, MenuButton, Seg, Sheet, Thumb, useScrollMemory } from '../ui/bits'
import { Bars, Line } from '../ui/charts'
import { DayLabel } from './Split'
import { WeighSheet } from './WeighSheet'

type Metric = 'volume' | 'sets' | 'sessions'
export function Progress() {
  const t = useT(), f = useFmt(), s = useStore(), today = key(), [range, setRange] = useState<Range>('week'), [off, setOff] = useState(0), [metric, setMetric] = useState<Metric>('volume'), [sel, setSel] = useState<number | null>(null), [lift, setLift] = useState<string | null>(null), [choose, setChoose] = useState(false), [weigh, setWeigh] = useState(false)
  const ref = useScrollMemory('progress'), sum = useMemo(() => summarise(s, range, off, today), [s.days, s.split, s.old, s.custom, s.profile, range, off, today]), prev = useMemo(() => summarise(s, range, off - 1, today, off ? undefined : add(span(range, -1, today).from, diff(span(range, 0, today).from, today))), [s.days, s.split, s.old, s.custom, s.profile, range, off, today]) // eslint-disable-line
  const { from, to } = span(range, off, today), title = range === 'week' ? `${f.day(from, 'short')} – ${f.day(to, 'short')}` : range === 'month' ? f.day(from, 'month') : from.slice(0, 4)
  const cur = sum.buckets.findIndex((b) => b.from <= today && today <= b.to), active = sel ?? (cur >= 0 ? cur : sum.buckets.length - 1), fmt = (v: number) => (metric === 'volume' ? f.volume(v) : f.num(v))
  const label = (k: string, i: number) => (range === 'week' ? f.weekday(k) : range === 'month' ? String(parse(k).getDate()) : f.day(k, 'mon').slice(0, i < 0 ? 3 : 3))
  const maxPart = Math.max(1, ...PARTS.map((p) => sum.parts[p])), lifts = useMemo(() => mostTrained(s.days).filter((id) => findExercise(id, s.custom).kind !== 'cardio' && findExercise(id, s.custom).cat !== 's'), [s.days, s.custom])
  const liftId = lift ?? lifts[0], x = liftId ? findExercise(liftId, s.custom) : null, line = useMemo(() => (x ? strengthLine(s.days, x) : []), [s.days, x])
  const weights = Object.keys(s.weights).sort().map((k) => ({ x: diff('2000-01-01', k), v: f.weightNum(s.weights[k]), title: k }))
  const sessions = Object.keys(s.days).filter((k) => k >= from && k <= to && attended(s.days[k])).sort().reverse()
  const cells = Array.from({ length: diff(from, to) + 1 }, (_, i) => add(from, i)), change = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : null), dv = change(sum.volume, prev.volume)
  const reset = (r: Range) => { setRange(r); setOff(0); setSel(null) }
  return (
    <div className="screen plain">
      <header className="page-head"><MenuButton /><h1>{t('progress')}</h1></header>
      <div className="scroll pad-x" ref={ref}>
        <Seg label={t('period')} value={range} onChange={reset} options={[['week', t('week')], ['month', t('month')], ['year', t('year')]]} />
        <div className="period"><button className="icon-btn" onClick={() => { setOff(off - 1); setSel(null) }} aria-label={t('earlier')}><Icon n="back" /></button><b>{title}</b><button className="icon-btn" disabled={off >= 0} onClick={() => { setOff(off + 1); setSel(null) }} aria-label={t('later')}><Icon n="next" /></button></div>
        <div className="numbers"><div><b><Count to={sum.sessions} format={(v) => f.num(Math.round(v))} />{sum.planned > 0 && <small>/{sum.planned}</small>}</b><span>{t('gymDays')}</span></div><div><b><Count to={sum.sets} format={(v) => f.num(Math.round(v))} /></b><span>{t('sets')}</span></div><div><b><Count to={sum.volume} format={f.volume} /></b><span>{t('lifted')}</span></div></div>
        {dv !== null && sum.volume > 0 && <p className="hint">{dv >= 0 ? t('moreThan', { n: dv }) : t('lessThan', { n: -dv })}</p>}

        <section><div className="chips">{(['volume', 'sets', 'sessions'] as Metric[]).map((m) => <button key={m} aria-pressed={m === metric} onClick={() => setMetric(m)}>{t(m === 'volume' ? 'lifted' : m === 'sets' ? 'sets' : 'gymDays')}</button>)}</div>
          <Bars key={range + off + metric} label={t('progress')} active={active} onPick={setSel} format={fmt} items={sum.buckets.map((b, i) => ({ v: b[metric], label: label(b.from, i), title: `${f.day(b.from, 'medium')}: ${fmt(b[metric])}` }))} /></section>

        <section><h3>{t('attendance')}</h3>
          {range === 'year' ? <div className="heat" role="img" aria-label={t('gymDays') + ` ${sum.sessions}`}>{Array.from({ length: weekday(from) }, (_, i) => <i key={'b' + i} className="blank" />)}{cells.map((k) => <i key={k} className={mark(s, k, today)} />)}</div>
            : <div className={`cal ${range}`}>{Array.from({ length: 7 }, (_, i) => <span key={i}>{f.weekday(add('2026-01-05', i))}</span>)}{range === 'month' && Array.from({ length: weekday(from) }, (_, i) => <i key={'b' + i} />)}{cells.map((k) => { const m = mark(s, k, today); return <button key={k} className={`${m}${k === today ? ' now' : ''}`} disabled={k > today} onClick={() => go({ p: 'day', date: k })} aria-label={`${f.day(k, 'long')}: ${t(`mark_${m}`)}`}>{parse(k).getDate()}</button> })}</div>}
          <ul className="key"><li className="done">{t('mark_done')}</li><li className="missed">{t('mark_missed')}</li><li className="rest">{t('mark_rest')}</li></ul></section>

        <section><h3>{t('setsPerMuscle')}</h3>{sum.sets ? <ul className="muscles flat">{PARTS.filter((p) => sum.parts[p]).sort((a, b) => sum.parts[b] - sum.parts[a]).map((p) => <li key={p}><div><span>{t(partKey(p))}</span><i style={{ '--v': `${(sum.parts[p] / maxPart) * 100}%` } as React.CSSProperties} /><b>{sum.parts[p]}</b></div></li>)}</ul> : <div className="blank"><Scene id="empty" /><p className="hint">{t('nothingHere')}</p></div>}</section>

        <section><h3>{t('strength')}</h3>{x && line.length ? <><button className="pick-lift" onClick={() => setChoose(true)}><Thumb x={x} size={52} /><div><b>{x.name}</b><span>{x.kind === 'weight' ? t('e1rm') : x.kind === 'time' ? t('bestSeconds') : t('bestReps')}</span></div><Icon n="down" /></button>
          <Line key={x.id} label={`${t('strength')}: ${x.name}`} points={line.map((q) => ({ x: diff('2000-01-01', q.date), v: x.kind === 'weight' ? f.weightNum(q.v) : q.v, title: q.date }))} format={(v) => (x.kind === 'weight' ? `${f.num(v, 1)} ${s.unit}` : f.num(v))} dates={[f.day(line[0].date, 'short'), f.day(line[line.length - 1].date, 'short')]} /></> : <p className="hint">{t('strengthEmpty')}</p>}</section>

        <section><div className="plan-head"><h3>{t('bodyWeight')}</h3><button className="link" onClick={() => setWeigh(true)}>{t('add')}</button></div>{weights.length > 0 && <Line label={t('bodyWeight')} points={weights} format={(v) => `${f.num(v, 1)} ${s.unit}`} dates={[f.day(weights[0].title, 'short'), f.day(weights[weights.length - 1].title, 'short')]} />}</section>

        <section><h3>{t('sessions')}</h3>{sessions.length ? <ul className="rows">{sessions.slice(0, 60).map((k) => <li key={k}><button onClick={() => go({ p: 'day', date: k })}><span className="date-box"><b>{parse(k).getDate()}</b>{f.day(k, 'mon')}</span><div><b><DayLabel day={dayTitle(s.days[k], s.custom)} /></b><span>{t('nSets', { n: setCount(s.days[k]) })}, {f.volume(volume(s.days[k], s.custom))}</span></div><Icon n="next" size={18} /></button></li>)}</ul> : <p className="hint">{t('nothingHere')}</p>}</section>
      </div>
      <Sheet open={choose} onClose={() => setChoose(false)} title={t('strength')}><ul className="rows">{lifts.slice(0, 40).map((id) => { const e = findExercise(id, s.custom); return <li key={id}><button onClick={() => { setLift(id); setChoose(false) }}><Thumb x={e} size={52} /><div><b>{e.name}</b><span>{t(partKey(e.part))}</span></div>{id === liftId && <Icon n="check" size={20} />}</button></li> })}</ul></Sheet>
      <WeighSheet open={weigh} onClose={() => setWeigh(false)} date={today} />
    </div>
  )
}

/** Names a past session after what was really trained, not after today's plan. */
export function dayTitle(d: { ex: { id: string; sets: unknown[] }[] } | undefined, custom: Parameters<typeof findExercise>[1]) {
  const n = new Map<string, number>()
  for (const e of d?.ex ?? []) { const p = findExercise(e.id, custom).part; n.set(p, (n.get(p) ?? 0) + e.sets.length) }
  const parts = [...n].sort((a, b) => b[1] - a[1]).map(([p]) => p as (typeof PARTS)[number])
  return parts.length ? { label: '', parts } : { label: 'gymday', parts: ['chest' as const] }
}
