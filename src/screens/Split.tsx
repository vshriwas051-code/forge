import { useState } from 'react'
import { partKey, useFmt, useT } from '../i18n'
import { add, key, monday } from '../lib/date'
import { tap, thud } from '../lib/device'
import { go } from '../lib/nav'
import { dayIndex, own, preset, PRESETS, trainingDays } from '../lib/split'
import { useStore } from '../lib/store'
import { PARTS, type Part, type Split, type SplitDay } from '../lib/types'
import { act } from '../lib/undo'
import { SplitArt } from '../ui/art'
import { Icon, MenuButton, PartPic, Sheet, UndoButtons } from '../ui/bits'

export const KNOWN = new Set(['push', 'pull', 'legs', 'rest', 'upper', 'lower', 'full', 'arms', 'chestback', 'shoulderarms', 'gymday', ...PARTS])
export function useDayName() {
  const t = useT()
  return (day: Pick<SplitDay, 'label' | 'parts'>) => !day.parts.length ? t('day_rest') : !day.label ? day.parts.slice(0, 2).map((p) => t(partKey(p))).join(' + ') : !KNOWN.has(day.label) ? day.label : PARTS.includes(day.label as Part) ? t(partKey(day.label)) : t(`day_${day.label}`)
}
export function DayLabel({ day }: { day: Pick<SplitDay, 'label' | 'parts'> }) { return <>{useDayName()(day)}</> }
export function PartList({ parts, done }: { parts: Part[]; done?: Set<Part> }) {
  const t = useT()
  return <ul className="part-list">{parts.map((p) => <li key={p} className={done?.has(p) ? 'done' : ''}>{done?.has(p) && <Icon n="check" size={15} />}{t(partKey(p))}</li>)}</ul>
}
export function useSplitName() { const t = useT(); return (s: Split) => (s.id ? s.name || t('split_custom') : t(`split_${s.preset}`)) }
export function useSplitPace() { const t = useT(); return (s: Split) => (s.start ? t('daysLoop', { n: trainingDays(s), m: s.days.length }) : t('daysWeek', { n: trainingDays(s) })) }

/** The day's muscles as overlapping pictures. */
export const DayPics = ({ day }: { day: SplitDay }) => <span className="day-pics" aria-hidden>{day.parts.slice(0, 3).map((p) => <i key={p}><PartPic part={p} /></i>)}</span>
/** What happens on a day, in one line. */
export function useDaySummary() {
  const t = useT()
  return (d: SplitDay) => !d.parts.length ? t('recover') : <>{d.parts.map((p) => t(partKey(p))).join(', ')}{d.ex?.length ? <small>{t('nExercises', { n: d.ex.length })}</small> : null}</>
}

export function SplitScreen() {
  const t = useT(), f = useFmt(), split = useStore((s) => s.split), mine = useStore((s) => s.mine), follow = useStore((s) => s.follow), nameOf = useSplitName(), pace = useSplitPace(), about = useDaySummary()
  const [making, setMaking] = useState(false), today = dayIndex(split, key()), week = monday(key())
  const pick = (s: Split) => { tap(); if (s.id ? s.id !== split.id : split.id || s.preset !== split.preset) { act('u_follow', { x: nameOf(s) }); follow(s) } }
  const card = (s: Split) => { const on = s.id ? s.id === split.id : !split.id && s.preset === split.preset; return <button key={s.id ?? s.preset} role="radio" aria-checked={on} className="split-card" onClick={() => pick(s)}><SplitArt id={s.id ? 'custom' : s.preset} /><b>{nameOf(s)}</b><span>{pace(s)}</span>{on && <i><Icon n="check" size={16} /></i>}</button> }
  return (
    <div className="screen plain">
      <header className="page-head with-tools"><MenuButton /><div><h1>{t('split')}</h1><p>{t('splitHint')}</p></div><UndoButtons /></header>
      <div className="scroll">
        <div className="split-cards" role="radiogroup" aria-label={t('split')}>
          <button className="split-card make" onClick={() => setMaking(true)}><i className="plus"><Icon n="plus" size={30} /></i><b>{t('makeOwn')}</b><span>{t('makeOwnHint')}</span></button>
          {mine.map(card)}{PRESETS.map((p) => card(preset(p)))}
        </div>
        <div className="plan-head pad"><h2 className="title">{nameOf(split)}</h2><button className="link" onClick={() => go({ p: 'build', id: 'active' })}>{t('edit')}</button></div>
        <ol className="week-list">
          {split.days.map((d, i) => (
            <li key={i} className={`${i === today ? 'now' : ''}${d.parts.length ? '' : ' off'}`}>
              <button onClick={() => go({ p: 'buildday', id: 'active', i })}>
                <span className="wd">{split.start ? i + 1 : f.weekday(add(week, i))}</span>
                <div><b key={nameOf(split) + d.label}><DayLabel day={d} /></b><span>{about(d)}</span></div>
                {d.parts.length ? <DayPics day={d} /> : <Icon n="next" size={18} />}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <MakeSheet open={making} onClose={() => setMaking(false)} />
    </div>
  )
}

/** Name it, then choose what to start from. */
export function MakeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT(), mine = useStore((s) => s.mine), split = useStore((s) => s.split), save = useStore((s) => s.saveSplit), nameOf = useSplitName(), pace = useSplitPace(), [name, setName] = useState('')
  const make = (from?: Split, loop?: boolean) => { const s = own(name.trim() || (from ? t(from.id ? 'copyOf' : 'myOf', { x: nameOf(from) }).slice(0, 28) : t('mySplitN', { n: mine.length + 1 })), from, loop ? key() : undefined); act('u_made', { x: s.name! }); save(s); thud(); setName(''); onClose(); setTimeout(() => go({ p: 'build', id: s.id! }), 0) }
  return (
    <Sheet open={open} onClose={onClose} title={t('makeOwn')}>
      <label className="field slim"><span>{t('splitName')}</span><input value={name} maxLength={28} placeholder={t('mySplitN', { n: mine.length + 1 })} enterKeyHint="done" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
      <h3 className="gap">{t('startFrom')}</h3>
      <button className="choice" onClick={() => make()}><div><b>{t('fromWeek')}</b><span>{t('fromWeekHint')}</span></div><Icon n="next" size={18} /></button>
      <button className="choice" onClick={() => make(undefined, true)}><div><b>{t('fromLoop')}</b><span>{t('fromLoopHint')}</span></div><Icon n="next" size={18} /></button>
      {[split, ...PRESETS.map(preset).filter((p) => split.id || p.preset !== split.preset)].map((s) => <button key={s.id ?? s.preset} className="choice" onClick={() => make(s)}><div><b>{t('copyOf', { x: nameOf(s) })}</b><span>{pace(s)}</span></div><Icon n="copy" size={18} /></button>)}
    </Sheet>
  )
}
