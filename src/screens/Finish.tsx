import { useEffect, useMemo, useState } from 'react'
import { partKey, useFmt, useT } from '../i18n'
import { add } from '../lib/date'
import { thud } from '../lib/device'
import { findExercise } from '../lib/exercises'
import { devOn, shapeOn } from '../lib/growth'
import { openTab } from '../lib/nav'
import { planOn } from '../lib/split'
import { setCount, streak, volume } from '../lib/stats'
import { useStore } from '../lib/store'
import { act } from '../lib/undo'
import { PARTS, type Part } from '../lib/types'
import { Count, Icon, TopBar } from '../ui/bits'
import { Figure, useTimeline } from '../ui/figure'
import { DayLabel } from './Split'

/** End of the session: what you did, the gym check, and the figure taking on today's work. */
export function Finish({ date }: { date: string }) {
  const t = useT(), f = useFmt(), s = useStore(), tl = useTimeline(), day = s.days[date], [after, setAfter] = useState(false)
  const before = devOn(tl, add(date, -1)), now = devOn(tl, date)
  const gains = useMemo(() => PARTS.map((p, i) => ({ p, d: (now[i] - before[i]) * 100, v: now[i] * 100 })).filter((g) => g.d > 0.02).sort((a, b) => b.d - a.d), [now, before])
  const trained = new Set((day?.ex ?? []).map((e) => findExercise(e.id, s.custom).part)), plan = planOn(s, date), open = plan.parts.filter((p) => !trained.has(p))
  useEffect(() => { const id = setTimeout(() => { setAfter(true); thud() }, 700); return () => clearTimeout(id) }, [])
  const mins = day?.start && day.end ? Math.round((day.end - day.start) / 60000) : 0, went = day?.gym ?? false
  return (
    <div className="screen">
      <div className="stage-area finish-stage">
        <Figure shape={shapeOn(s, tl, after ? date : add(date, -1))} look={s.look} move={after ? 'biceps' : 'idle'} morph={1600} glow={after ? Object.fromEntries(gains.map((g) => [g.p, Math.min(1, 0.35 + g.d / 1.2)])) as Partial<Record<Part, number>> : null} fit={{ top: 0.13, bottom: 0.03 }} label={t('figure')} />
        <TopBar dark title={t('sessionDone')} />
      </div>
      <div className="panel grow">
        <h2 className="title"><DayLabel day={plan} /></h2>
        <div className="numbers"><div><b><Count to={setCount(day)} format={(v) => f.num(Math.round(v))} /></b><span>{t('sets')}</span></div><div><b><Count to={volume(day, s.custom)} format={(v) => f.volume(v)} /></b><span>{t('lifted')}</span></div><div><b><Count to={mins || day?.ex.length || 0} format={(v) => f.num(Math.round(v))} /></b><span>{mins ? t('minutes') : t('exercises')}</span></div></div>
        <section>
          <h3>{t('todayCheck')}</h3>
          <div className={`check-row big${went ? ' on' : ''}`}><span>{t('wentGym')}</span><div className="yesno"><button aria-pressed={went} onClick={() => { thud(); act('u_gymYes'); s.day(date, (d) => ({ ...d, gym: true })) }}>{t('yes')}</button><button aria-pressed={!went} disabled={setCount(day) > 0} onClick={() => { act('u_gymNo'); s.day(date, (d) => ({ ...d, gym: false })) }}>{t('no')}</button></div></div>
          {plan.parts.map((p) => <div key={p} className={`check-row${trained.has(p) ? ' on' : ''}`}><i className="tick">{trained.has(p) && <Icon n="check" size={16} />}</i><span>{t(partKey(p))}</span></div>)}
          {open.length > 0 && <p className="hint">{t('openParts', { n: open.length })}</p>}
        </section>
        {gains.length > 0 && <section><h3>{t('grewToday')}</h3><ul className="gains">{gains.slice(0, 8).map((g) => <li key={g.p}><span>{t(partKey(g.p))}</span><i style={{ '--v': `${g.v}%` } as React.CSSProperties} /><b>+{f.num(g.d, 2)}</b></li>)}</ul><p className="hint small">{t('growthNote')}</p></section>}
        <p className="streak-line"><b>{streak(s)}</b> {t('streak')}</p>
      </div>
      <div className="cta-bar"><button className="cta" onClick={() => openTab('figure')}>{t('seeFigure')}</button></div>
    </div>
  )
}
