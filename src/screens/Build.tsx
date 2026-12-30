import { useEffect, useMemo, useState } from 'react'
import { partKey, useFmt, useT } from '../i18n'
import { add, key, monday } from '../lib/date'
import { tap, thud } from '../lib/device'
import { findExercise } from '../lib/exercises'
import { back, go } from '../lib/nav'
import { coverage, dayIndex, MAX_DAYS, move, own, QUICK, rest, setLoop, suggest, withExercise, withParts } from '../lib/split'
import { useStore } from '../lib/store'
import { PARTS, type Part, type Planned, type Split, type SplitDay } from '../lib/types'
import { act } from '../lib/undo'
import { Icon, PartPic, Seg, Sheet, Thumb, TopBar, UndoButtons, useReorder, useScrollMemory } from '../ui/bits'
import { Figure, useShape } from '../ui/figure'
import { Stepper } from '../ui/inputs'
import { DayPics, KNOWN, useDayName, useDaySummary, useSplitName } from './Split'
import { ExerciseList } from './Workout'

/**
 * The split being edited. `active` is the one in use: changing a ready-made plan quietly makes it
 * your own copy first. Leaves the page if undo took the split away.
 */
function useSplit(id: string) {
  const t = useT(), active = useStore((s) => s.split), mine = useStore((s) => s.mine), save = useStore((s) => s.saveSplit), nameOf = useSplitName()
  const split = id === 'active' ? active : mine.find((s) => s.id === id)
  useEffect(() => { if (!split) back() }, [!split]) // eslint-disable-line
  const change = (fn: (s: Split) => Split, text = 'u_split', vars?: Record<string, string | number>, opt?: { group?: string; quiet?: boolean }) => {
    const now = useStore.getState(), s = id === 'active' ? now.split : now.mine.find((q) => q.id === id); if (!s) return
    act(text, vars, opt)
    if (s.id) save(fn(s)); else save(fn(own(t('myOf', { x: nameOf(s) }), s)), true)
  }
  return { split, change, inUse: !!split && (id === 'active' || active.id === split.id) }
}
const swapDay = (i: number, fn: (d: SplitDay) => SplitDay) => (s: Split): Split => ({ ...s, days: s.days.map((d, j) => (j === i ? fn(d) : d)) })

function useDayTitle(s?: Split) { const t = useT(), f = useFmt(), week = monday(key()); return (i: number, long = false) => (s?.start ? (long ? t('dayN', { n: i + 1 }) : String(i + 1)) : long ? f.day(add(week, i), 'weekday') : f.weekday(add(week, i))) }

export function BuildPage({ id }: { id: string }) {
  const t = useT(), { split, change, inUse } = useSplit(id), custom = useStore((s) => s.custom), look = useStore((s) => s.look), follow = useStore((s) => s.follow), drop = useStore((s) => s.dropSplit), shape = useShape(), [side, setSide] = useState(0), nameOf = useSplitName(), about = useDaySummary(), dayName = useDayName(), title = useDayTitle(split), ref = useScrollMemory(`build${id}`)
  const sort = useReorder(split?.days.length ?? 0, (a, b) => change((s) => ({ ...s, days: move(s.days, a, b) }), 'u_moved'))
  const cov = useMemo(() => (split ? coverage(split, custom) : null), [split, custom])
  if (!split || !cov) return null
  const glow = Object.fromEntries(PARTS.filter((p) => cov.times[p]).map((p) => [p, Math.min(1, 0.42 + cov.times[p] * 0.29)])) as Partial<Record<Part, number>>, loop = !!split.start, at = dayIndex(split, key())
  const times = (v: number) => (Number.isInteger(+v.toFixed(1)) ? v.toFixed(0) : v.toFixed(1))
  return (
    <div className="screen" ref={ref}>
      <div className="stage-area build-stage">
        <Figure shape={shape} look={look} glow={glow} turn={side} fit={{ top: 0.15, bottom: 0.1, shift: 0.2 }} label={t('coverage')} />
        <TopBar dark title={nameOf(split)} right={<UndoButtons />} />
        <div className="cover-note"><b>{PARTS.length - cov.missing.length}<small>/{PARTS.length}</small></b><span>{t('musclesTrained')}</span></div>
        <button className="icon-btn on-dark flip" onClick={() => { tap(); setSide(side ? 0 : 180) }} aria-label={side ? t('front') : t('backSide')}><Icon n="flip" size={22} /></button>
      </div>
      <div className="panel">
        <label className="field"><span>{t('splitName')}</span><input value={split.id ? split.name : nameOf(split)} maxLength={28} placeholder={t('split_custom')} enterKeyHint="done" onChange={(e) => { const v = e.target.value; change((s) => ({ ...s, name: v }), 'u_name', undefined, { group: 'name', quiet: true }) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
        <Seg label={t('repeats')} value={loop ? 'loop' : 'week'} onChange={(v) => { if ((v === 'loop') !== loop) change((s) => setLoop(s, v === 'loop' ? key() : null, v === 'loop' ? Math.max(2, s.days.findLastIndex((d) => d.parts.length) + 2) : 7)) }} options={[['week', t('byWeek')], ['loop', t('byLoop')]]} />
        {loop && <div className="pair loop"><Stepper label={t('loopDays')} value={split.days.length} min={2} max={MAX_DAYS} step={1} dp={0} onChange={(n) => change((s) => setLoop(s, s.start!, n), 'u_split', undefined, { group: 'len' })} /><Stepper label={t('todayIs')} value={at + 1} min={1} max={split.days.length} step={1} dp={0} onChange={(n) => change((s) => ({ ...s, start: add(key(), 1 - n) }), 'u_split', undefined, { group: 'start', quiet: true })} /></div>}
        <section>
          <h3>{t('days')}</h3>
          <ol className="week-list build" ref={sort.box}>
            {split.days.map((d, i) => (
              <li key={i} style={sort.row(i)} className={`${inUse && i === at ? 'now' : ''}${d.parts.length ? '' : ' off'}${sort.held === i ? ' held' : ''}`}>
                <button onClick={() => go({ p: 'buildday', id, i })}><span className="wd">{title(i)}</span><div><b>{dayName(d)}</b><span>{about(d)}</span></div><DayPics day={d} /></button>
                <button {...sort.grip(i)} aria-label={t('moveDay', { x: title(i, true) })}><Icon n="grip" size={22} /></button>
              </li>
            ))}
          </ol>
          {loop && split.days.length < MAX_DAYS && <button className="add-row" onClick={() => { tap(); change((s) => ({ ...s, days: [...s.days, rest()] }), 'u_dayAdded') }}><Icon n="plus" size={20} />{t('addDay')}</button>}
        </section>
        <section>
          <h3>{t('howOften')}</h3>
          <ul className="often">{PARTS.map((p) => <li key={p} className={cov.times[p] ? '' : 'none'}><PartPic part={p} /><span>{t(partKey(p))}</span><b>{cov.times[p] ? `${times(cov.times[p])}×` : '–'}</b>{cov.sets[p] > 0 && <em>{t('nSets', { n: Math.round(cov.sets[p]) })}</em>}</li>)}</ul>
          <p className="hint small">{cov.missing.length ? t('notTrained', { x: cov.missing.map((p) => t(partKey(p))).join(', ') }) : t('allTrained')}</p>
        </section>
        {split.id && <button className="link wide" onClick={() => { act('u_dropped', { x: nameOf(split) }); drop(split.id!); if (id === 'active') back() }}>{t('deleteSplit')}</button>}
      </div>
      <div className="cta-bar">{inUse ? <button className="cta" onClick={back}>{t('done')}</button> : <button className="cta" disabled={cov.missing.length === PARTS.length} onClick={() => { act('u_follow', { x: nameOf(split) }); follow(split); thud(); back() }}>{t('useSplit')}</button>}</div>
    </div>
  )
}

export function BuildDay({ id, i }: { id: string; i: number }) {
  const t = useT(), { split, change } = useSplit(id), custom = useStore((s) => s.custom), dayName = useDayName(), title = useDayTitle(split), ref = useScrollMemory(`buildday${id}${i}`), [edit, setEdit] = useState<number | null>(null), [copy, setCopy] = useState(false)
  const d = split?.days[i], list = d?.ex ?? []
  const day = (fn: (d: SplitDay) => SplitDay, ...note: [string?, Record<string, string | number>?, { group?: string; quiet?: boolean }?]) => change(swapDay(i, fn), ...note)
  const sort = useReorder(list.length, (a, b) => day((q) => ({ ...q, ex: move(q.ex!, a, b) }), 'u_moved'))
  useEffect(() => { if (split && !d) back() }, [!d]) // eslint-disable-line
  if (!split || !d) return null
  const toggle = (p: Part) => { tap(); day((q) => { const n = withParts(q, q.parts.includes(p) ? q.parts.filter((x) => x !== p) : [...q.parts, p], custom); return KNOWN.has(n.label) ? { ...n, label: '' } : n }, 'u_split', undefined, { group: 'parts', quiet: true }) }
  const quick = (q: SplitDay) => { tap(); day((o) => ({ ...withParts(o, q.parts, custom), label: q.label }), 'u_filled', { x: dayName(q) }) }
  const unit = (e: Planned) => { const x = findExercise(e.id, custom); return x.kind === 'cardio' ? `${e.reps} ${t('min')}` : `${e.sets} × ${e.reps}${x.kind === 'time' ? ` ${t('sec')}` : ''}` }
  const cur = edit === null ? undefined : list[edit], curX = cur && findExercise(cur.id, custom), put = (p: Partial<Planned>) => day((q) => ({ ...q, ex: q.ex!.map((e, k) => (k === edit ? { ...e, ...p } : e)) }), 'u_target', undefined, { group: 'target', quiet: true })
  return (
    <div className="screen plain">
      <TopBar title={title(i, true)} right={<UndoButtons />} />
      <div className="scroll pad-x" ref={ref}>
        <label className="field"><span>{t('dayName')}</span><input value={KNOWN.has(d.label) ? '' : d.label} maxLength={22} placeholder={dayName(d)} enterKeyHint="done" onChange={(e) => { const v = e.target.value; day((q) => ({ ...q, label: v }), 'u_name', undefined, { group: 'dayname', quiet: true }) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
        <div className="chips edge" role="group" aria-label={t('fillWith')}>{QUICK.map((q) => <button key={q.label} aria-pressed={d.label === q.label} onClick={() => quick(q)}>{dayName(q)}</button>)}</div>
        <section><h3>{t('muscles')}</h3><div className="part-grid small">{PARTS.map((p) => <button key={p} aria-pressed={d.parts.includes(p)} onClick={() => toggle(p)}><PartPic part={p} /><span>{t(partKey(p))}</span></button>)}</div></section>
        <section>
          <div className="plan-head"><h3>{t('exercises')}</h3>{d.parts.length > 0 && <button className="link" onClick={() => { const ex = suggest(split, i, custom); if (ex.length > list.length) { thud(); day((q) => ({ ...q, ex }), 'u_added', { n: ex.length - list.length }) } }}><Icon n="spark" size={17} />{t('suggest')}</button>}</div>
          {list.length ? <ol className="rows plan-rows" ref={sort.box}>{list.map((e, k) => { const x = findExercise(e.id, custom); return <li key={e.id} style={sort.row(k)} className={sort.held === k ? 'held' : ''}><button onClick={() => setEdit(k)}><Thumb x={x} size={58} /><div><b>{x.name}</b><span>{unit(e)}, {t(partKey(x.part))}</span></div></button><button {...sort.grip(k)} aria-label={t('moveDay', { x: x.name })}><Icon n="grip" size={22} /></button></li> })}</ol> : <p className="hint">{t('noExercises')}</p>}
          <button className="add-row" onClick={() => go({ p: 'pick', id, i })}><Icon n="plus" size={20} />{t('addExercises')}</button>
        </section>
        <button className="link wide" onClick={() => setCopy(true)}>{t('copyDay')}</button>
      </div>
      <div className="cta-bar"><button className="cta" onClick={back}>{t('done')}</button></div>

      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={curX?.name ?? ''}>
        {cur && curX && <><div className="stack-steps">{curX.kind !== 'cardio' && <Stepper label={t('sets')} value={cur.sets} min={1} max={20} step={1} dp={0} onChange={(sets) => put({ sets })} />}<Stepper label={curX.kind === 'cardio' ? t('minutes') : curX.kind === 'time' ? t('seconds') : t('reps')} value={cur.reps} min={1} max={600} step={curX.kind === 'time' ? 5 : 1} dp={0} onChange={(reps) => put({ reps })} /></div>
          <div className="sheet-foot"><button className="cta ghost" onClick={() => { day((q) => ({ ...q, ex: q.ex!.filter((_, k) => k !== edit) }), 'u_removed', { x: curX.name }); setEdit(null) }}>{t('remove')}</button><button className="cta" onClick={() => setEdit(null)}>{t('done')}</button></div></>}
      </Sheet>
      <Sheet open={copy} onClose={() => setCopy(false)} title={t('copyDay')}>
        {split.days.map((q, k) => k !== i && <button key={k} className="choice" onClick={() => { thud(); change((s) => ({ ...s, days: s.days.map((o, j) => (j === k ? { ...s.days[i] } : o)) }), 'u_copied', { x: title(k, true) }); setCopy(false) }}><div><b>{title(k, true)}</b><span>{dayName(q)}</span></div><Icon n="copy" size={18} /></button>)}
      </Sheet>
    </div>
  )
}

/** The exercise library with tick boxes. */
export function PickPage({ id, i }: { id: string; i: number }) {
  const t = useT(), { split, change } = useSplit(id), d = split?.days[i]
  if (!d) return null
  const has = new Set(d.ex?.map((e) => e.id))
  return <ExerciseList part={null} date={key()} pick={{ has, first: d.parts, toggle: (x) => { tap(); change(swapDay(i, (q) => withExercise(q, x)), has.has(x.id) ? 'u_removed' : 'u_picked', { x: x.name }, { quiet: true }) }, foot: <button className="cta" onClick={back}>{has.size ? t('doneN', { n: has.size }) : t('done')}</button> }} />
}
