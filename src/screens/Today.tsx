import { useState } from 'react'
import { useFmt, useT } from '../i18n'
import { add, key, monday } from '../lib/date'
import { tap, thud } from '../lib/device'
import { findExercise } from '../lib/exercises'
import { weightOn } from '../lib/growth'
import { go, openTab } from '../lib/nav'
import { nextUp, planOn, progress, trainingDays } from '../lib/split'
import { attended, daysAgo, lastWorkout, mark, setCount, streak } from '../lib/stats'
import { useStore } from '../lib/store'
import { act } from '../lib/undo'
import { Scene } from '../ui/art'
import { Icon, MenuButton, Thumb } from '../ui/bits'
import { Figure, useShape } from '../ui/figure'
import { DayLabel, PartList } from './Split'
import { WeighSheet } from './WeighSheet'
import { useSetText } from './setText'

export function Today() {
  const t = useT(), f = useFmt(), s = useStore(), today = key(), shape = useShape(), [weigh, setWeigh] = useState(false), setText = useSetText()
  const day = s.days[today], plan = planOn(s, today), todo = progress(plan, day), next = nextUp(plan, day), sets = setCount(day), start = monday(today), run = streak(s, today)
  const trained = new Set((day?.ex ?? []).map((e) => findExercise(e.id, s.custom).part)), left = plan.parts.filter((p) => !trained.has(p))
  const blank = !trainingDays(s.split) && !sets
  const last = lastWorkout(s.days, today), kg = weightOn(s.weights, today), went = day?.gym ?? (sets > 0 ? true : undefined)
  const setGym = (v: boolean) => { if (v) thud(); act(v ? 'u_gymYes' : 'u_gymNo'); s.day(today, (d) => ({ ...d, gym: v })) }
  const checks: [string, boolean, string?][] = [
    ...(plan.parts.length ? [[t('checkPlan'), left.length === 0, `${plan.parts.length - left.length}/${plan.parts.length}`] as [string, boolean, string]] : []),
    ...(todo.length ? [[t('checkExercises'), todo.every((e) => e.ok), `${todo.filter((e) => e.ok).length}/${todo.length}`] as [string, boolean, string]] : []),
    [t('checkSets'), sets > 0, sets ? t('nSets', { n: sets }) : undefined],
  ]
  return (
    <div className="screen today">
      <div className="stage-area today-stage">
        <Figure shape={shape} look={s.look} move={plan.parts.length || sets ? 'idle' : 'resting'} fit={{ top: 0.12, bottom: 0.17 }} label={t('figure')} glow={sets ? Object.fromEntries([...trained].map((p) => [p, 1])) : null} />
        <div className="today-head"><MenuButton dark /><div><p>{f.day(today, 'long')}</p><h1>{s.profile!.name}</h1></div><div className="streak"><b>{run}</b><span>{t('streak')}</span></div></div>
        <div className="week-strip">{Array.from({ length: 7 }, (_, i) => { const k = add(start, i), m = mark(s, k, today); return <button key={k} className={`wk ${m}${k === today ? ' now' : ''}`} disabled={k > today} onClick={() => go({ p: 'day', date: k })} aria-label={`${f.day(k, 'long')}: ${t(`mark_${m}`)}`}><span>{f.weekday(k)}</span><i>{m === 'done' ? <Icon n="check" size={16} /> : m === 'missed' ? <Icon n="close" size={14} /> : null}</i></button> })}</div>
      </div>
      <div className="panel">
        <section className="plan">
          <div className="plan-head"><h2 className="title">{blank ? t('emptySplit') : <DayLabel day={plan} />}</h2><button className="link" onClick={() => openTab('split')}>{t('change')}</button></div>
          {plan.parts.length ? <PartList parts={plan.parts} done={trained} /> : <p className="hint">{t(blank ? 'emptySplitHint' : 'restHint')}</p>}
          {blank && <button className="cta" onClick={() => go({ p: 'build', id: 'active' })}>{t('buildSplit')}</button>}
          <button className={`cta${blank ? ' ghost' : ''}`} onClick={() => { tap(); go(next ? { p: 'exercise', id: next.id, date: today } : { p: 'parts', date: today }) }}>{sets ? t('continue') : plan.parts.length ? t('startWorkout') : t('trainAnyway')}</button>
          {sets > 0 && <button className="cta ghost" onClick={() => go({ p: 'finish', date: today })}>{t('finishWorkout')}</button>}
          {todo.length > 0 && <><ul className="rows todo">{todo.map((e) => { const x = findExercise(e.id, s.custom); return <li key={e.id} className={e.ok ? 'ok' : ''}><button onClick={() => go({ p: 'exercise', id: e.id, date: today })}><Thumb x={x} size={56} /><div><b>{x.name}</b><span>{x.kind === 'cardio' ? `${e.reps} ${t('min')}` : `${e.sets} × ${e.reps}${x.kind === 'time' ? ` ${t('sec')}` : ''}`}</span></div>{e.ok ? <i className="tick"><Icon n="check" size={16} /></i> : e.n ? <em className="of">{e.n}/{e.sets}</em> : <Icon n="next" size={18} />}</button></li> })}</ul><button className="add-row" onClick={() => go({ p: 'parts', date: today })}><Icon n="plus" size={20} />{t('trainMore')}</button></>}
        </section>

        <section>
          <h3>{t('todayCheck')}</h3>
          <div className={`check-row big${went ? ' on' : ''}`}><span>{t('wentGym')}</span><div className="yesno"><button aria-pressed={went === true} onClick={() => setGym(true)}>{t('yes')}</button><button aria-pressed={went === false} disabled={sets > 0} onClick={() => setGym(false)}>{t('no')}</button></div></div>
          {checks.map(([l, ok, note]) => <div key={l} className={`check-row${ok ? ' on' : ''}`}><i className="tick">{ok && <Icon n="check" size={16} />}</i><span>{l}</span>{note && <em>{note}</em>}</div>)}
          <button className={`check-row${s.weights[today] ? ' on' : ''}`} onClick={() => setWeigh(true)}><i className="tick">{s.weights[today] && <Icon n="check" size={16} />}</i><span>{t('checkWeight')}</span><em>{f.weight(kg)}</em><Icon n="next" size={18} /></button>
        </section>

        {last && <section>
          <div className="plan-head"><h3>{daysAgo(last) === 1 ? t('yesterday') : t('lastWorkout')}</h3><button className="link" onClick={() => go({ p: 'day', date: last })}>{daysAgo(last) === 1 ? t('open') : f.day(last, 'short')}</button></div>
          <ul className="rows">{s.days[last].ex.slice(0, 4).map((e) => { const x = findExercise(e.id, s.custom); return <li key={e.id}><button onClick={() => go({ p: 'exercise', id: e.id, date: today })}><Thumb x={x} size={56} /><div><b>{x.name}</b><span>{setText(x, e.sets)}</span></div></button></li> })}</ul>
          {s.days[last].ex.length > 4 && <button className="link wide" onClick={() => go({ p: 'day', date: last })}>{t('nMore', { n: s.days[last].ex.length - 4 })}</button>}
        </section>}
        {!last && !attended(day) && <div className="blank"><Scene id="start" /><p className="hint">{t('firstHint')}</p></div>}
      </div>
      <WeighSheet open={weigh} onClose={() => setWeigh(false)} date={today} />
    </div>
  )
}
