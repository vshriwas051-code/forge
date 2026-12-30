import { useFmt, useT } from '../i18n'
import { key } from '../lib/date'
import { findExercise } from '../lib/exercises'
import { go } from '../lib/nav'
import { planOn } from '../lib/split'
import { attended, setCount, volume } from '../lib/stats'
import { useStore } from '../lib/store'
import { act } from '../lib/undo'
import { Thumb, TopBar, UndoButtons } from '../ui/bits'
import { dayTitle } from './Progress'
import { useSetText } from './setText'
import { DayLabel, PartList } from './Split'

export function DayPage({ date }: { date: string }) {
  const t = useT(), f = useFmt(), s = useStore(), text = useSetText(), d = s.days[date], plan = planOn(s, date), sets = setCount(d), went = attended(d)
  const mins = d?.start && d.end ? Math.round((d.end - d.start) / 60000) : 0
  return (
    <div className="screen plain">
      <TopBar title={f.day(date, 'long')} right={<UndoButtons />} />
      <div className="scroll pad-x">
        <h2 className="title">{sets ? <DayLabel day={dayTitle(d, s.custom)} /> : went ? t('day_gymday') : plan.parts.length ? t('noSession') : t('day_rest')}</h2>
        <div className={`check-row big${went ? ' on' : ''}`}><span>{t('wentGymDay')}</span><div className="yesno"><button aria-pressed={went} onClick={() => { act('u_gymYes'); s.day(date, (q) => ({ ...q, gym: true })) }}>{t('yes')}</button><button aria-pressed={!went} disabled={sets > 0} onClick={() => { act('u_gymNo'); s.day(date, (q) => ({ ...q, gym: false })) }}>{t('no')}</button></div></div>
        {sets > 0 && <div className="numbers"><div><b>{f.num(sets)}</b><span>{t('sets')}</span></div><div><b>{f.volume(volume(d, s.custom))}</b><span>{t('lifted')}</span></div>{mins > 0 && <div><b>{mins}</b><span>{t('minutes')}</span></div>}</div>}
        {sets > 0 ? <ul className="rows">{d.ex.map((e) => { const x = findExercise(e.id, s.custom); return <li key={e.id}><button onClick={() => go({ p: 'exercise', id: e.id, date })}><Thumb x={x} size={64} /><div><b>{x.name}</b><span>{text(x, e.sets)}</span></div></button></li> })}</ul>
          : plan.parts.length > 0 && <section><h3>{t('wasPlanned')}</h3><PartList parts={plan.parts} /></section>}
      </div>
      {sets > 0 && <button className="link wide pad" onClick={() => { act('u_dayCleared'); s.day(date, (q) => ({ ...q, ex: [] })) }}>{t('clearDay')}</button>}
      <div className="cta-bar"><button className="cta" onClick={() => go({ p: 'parts', date })}>{date === key() ? t('startWorkout') : t('addPast')}</button></div>
    </div>
  )
}
