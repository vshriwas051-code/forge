import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { partKey, useFmt, useT } from '../i18n'
import { key } from '../lib/date'
import { buzz, tap, thud } from '../lib/device'
import { EQUIPMENT, findExercise, isStaple, LIBRARY, loadHow } from '../lib/exercises'
import { back, go, swap } from '../lib/nav'
import { fromUnit, toUnit } from '../lib/plates'
import { nextUp, planOn } from '../lib/split'
import { lastTime, mostTrained, records, score } from '../lib/stats'
import { useAwake } from '../lib/look'
import { useStore } from '../lib/store'
import { PARTS, type Exercise, type Part, type SetEntry } from '../lib/types'
import { act } from '../lib/undo'
import { Icon, MenuButton, PartPic, Seg, Sheet, Thumb, TopBar, UndoButtons, useScrollMemory } from '../ui/bits'
import { Guide } from '../ui/figure'
import { Load, Stepper } from '../ui/inputs'
import { Pins } from '../ui/pins'
import { useSetText } from './setText'

export function PartsPage({ date }: { date: string }) {
  const t = useT(), f = useFmt(), split = useStore((s) => s.split), old = useStore((s) => s.old), day = useStore((s) => s.days[date]), custom = useStore((s) => s.custom)
  const plan = planOn({ split, old }, date).parts, count = (p: Part) => (day?.ex ?? []).reduce((n, e) => n + (findExercise(e.id, custom).part === p ? e.sets.length : 0), 0)
  const Grid = ({ list }: { list: readonly Part[] }) => <div className="part-grid">{list.map((p, i) => { const n = count(p); return <button key={p} onClick={() => go({ p: 'list', date, part: p })} style={{ animationDelay: `${i * 28}ms` }}><PartPic part={p} /><span>{t(partKey(p))}</span>{n > 0 && <em>{t('nSets', { n })}</em>}</button> })}</div>
  const rest = PARTS.filter((p) => !plan.includes(p))
  return (
    <div className="screen plain">
      <TopBar title={t('pickPart')} right={date !== key() ? <span className="date-tag">{f.day(date, 'short')}</span> : null} />
      <div className="scroll">
        {plan.length > 0 && <><h3 className="pad">{t('onPlan')}</h3><Grid list={plan} /></>}
        <h3 className="pad">{plan.length ? t('otherParts') : t('allParts')}</h3><Grid list={rest} />
        <button className="cta ghost inset" onClick={() => go({ p: 'list', date, part: null })}>{t('searchAll')}</button>
      </div>
    </div>
  )
}

const PAGE = 40
interface Pick { has: Set<string>; first: Part[]; toggle: (x: Exercise) => void; foot: ReactNode }
/** Searchable list; also the library tab, and with `pick` a list to tick exercises for a plan. */
export function ExerciseList({ part, date, tab, pick }: { part: Part | null; date: string; tab?: boolean; pick?: Pick }) {
  const t = useT(), custom = useStore((s) => s.custom), days = useStore((s) => s.days), [q, setQ] = useState(''), [eq, setEq] = useState(''), [pt, setPt] = useState<Part | null>(part), [n, setN] = useState(PAGE), [adding, setAdding] = useState(false)
  const dq = useDeferredValue(q), ref = useScrollMemory(`list${part}${tab}${!!pick}`), order = useMemo(() => (pick ? [...pick.first, ...PARTS.filter((p) => !pick.first.includes(p))] : [...PARTS]), []) // eslint-disable-line
  const wanted = useMemo(() => new Set(pick?.first ?? []), []) // eslint-disable-line
  const today = days[date]
  const used = useMemo(() => new Map(mostTrained(days).map((id, i) => [id, i])), [days])
  const pool = useMemo(() => [...custom, ...LIBRARY].filter((e) => !pt || e.part === pt), [custom, pt])
  const eqs = useMemo(() => EQUIPMENT.filter((k) => pool.some((e) => e.eq === k)), [pool])
  const list = useMemo(() => {
    const words = dq.toLowerCase().split(/\s+/).filter(Boolean)
    const rank = (e: Exercise) => (wanted.size && !pt && !wanted.has(e.part) ? 9000 : 0) + (used.has(e.id) ? used.get(e.id)! : isStaple(e.id) || e.custom ? 1000 : e.cat === 's' ? 5000 : e.cat === 'l' ? 2000 : 3000)
    return pool.filter((e) => (!eq || e.eq === eq) && words.every((w) => e.name.toLowerCase().includes(w) || t(partKey(e.part)).toLowerCase().includes(w) || e.eq.includes(w))).map((e) => [rank(e), e] as const).sort((a, b) => a[0] - b[0]).map((e) => e[1])
  }, [pool, dq, eq, used]) // eslint-disable-line
  useEffect(() => setN(PAGE), [dq, eq, pt])
  return (
    <div className="screen plain">
      {tab ? <header className="page-head"><MenuButton /><h1>{t('exercises')}</h1></header> : <TopBar title={pick ? t('addExercises') : part ? t(partKey(part)) : t('exercises')} />}
      <div className="filters">
        <label className="search"><Icon n="search" size={20} /><input type="search" value={q} placeholder={t('searchN', { n: pool.length })} onChange={(e) => setQ(e.target.value)} aria-label={t('search')} enterKeyHint="search" onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
        {(tab || !part) && <div className="chips">{order.map((p) => <button key={p} aria-pressed={p === pt} onClick={() => { tap(); setPt(p === pt ? null : p); setEq('') }}>{t(partKey(p))}</button>)}</div>}
        <div className="chips">{eqs.map((k) => <button key={k} aria-pressed={k === eq} onClick={() => { tap(); setEq(k === eq ? '' : k) }}>{t(`eq_${k}`)}</button>)}</div>
      </div>
      <div className="scroll" ref={ref} onScroll={(e) => { const el = e.currentTarget; if (n < list.length && el.scrollTop + el.clientHeight > el.scrollHeight - 700) setN(n + PAGE) }}>
        <ul className="rows ex-rows">{list.slice(0, n).map((e) => { const done = today?.ex.find((d) => d.id === e.id)?.sets.length; return <li key={e.id}><button aria-pressed={pick ? pick.has.has(e.id) : undefined} onClick={() => (pick ? pick.toggle(e) : go({ p: 'exercise', id: e.id, date }))}><Thumb x={e} size={68} /><div><b>{e.name}</b><span>{t(`eq_${e.eq}`)}{!pt && `, ${t(partKey(e.part))}`}</span></div>{pick ? <i className="tick">{pick.has.has(e.id) && <Icon n="check" size={16} />}</i> : done ? <em className="count">{done}</em> : <Icon n="next" size={18} />}</button></li> })}</ul>
        {!list.length && <div className="empty"><p>{t('noMatch')}</p></div>}
        <button className="cta ghost inset" onClick={() => setAdding(true)}>{t('addOwn')}</button>
      </div>
      {pick && <div className="cta-bar">{pick.foot}</div>}
      <AddOwn open={adding} onClose={() => setAdding(false)} part={pt ?? pick?.first[0] ?? null} name={q} onMade={(x) => (pick ? pick.toggle(x) : go({ p: 'exercise', id: x.id, date }))} />
    </div>
  )
}

function AddOwn({ open, onClose, part, name, onMade }: { open: boolean; onClose: () => void; part: Part | null; name: string; onMade: (x: Exercise) => void }) {
  const t = useT(), add = useStore((s) => s.addCustom), [n, setN] = useState(''), [p, setP] = useState<Part>('chest'), [eq, setEq] = useState('machine')
  useEffect(() => { if (open) { setN(name); setP(part ?? 'chest') } }, [open]) // eslint-disable-line
  const save = () => {
    const id = `own-${Date.now().toString(36)}`, twin = LIBRARY.find((e) => e.part === p && e.eq === eq && isStaple(e.id)) ?? LIBRARY.find((e) => e.part === p && e.eq === eq && e.cat === 'l') ?? LIBRARY.find((e) => e.part === p && isStaple(e.id))!
    const x: Exercise = { id, name: n.trim(), part: p, helpers: [], eq, move: twin.move, kind: eq === 'body only' ? 'reps' : 'weight', level: 1, cat: 'l', custom: true }
    act('u_custom', { x: x.name }); add(x); onClose(); onMade(x)
  }
  return (
    <Sheet open={open} onClose={onClose} title={t('addOwn')}>
      <label className="field slim"><span>{t('name')}</span><input value={n} maxLength={48} enterKeyHint="done" onChange={(e) => setN(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
      <div className="chips wrap">{PARTS.map((k) => <button key={k} aria-pressed={k === p} onClick={() => setP(k)}>{t(partKey(k))}</button>)}</div>
      <div className="chips wrap">{EQUIPMENT.slice(0, 7).map((k) => <button key={k} aria-pressed={k === eq} onClick={() => setEq(k)}>{t(`eq_${k}`)}</button>)}</div>
      <button className="cta" disabled={!n.trim()} onClick={save}>{t('save')}</button>
    </Sheet>
  )
}

const DEFAULTS: Record<Exercise['kind'], SetEntry> = { weight: [20, 10], reps: [0, 12], time: [0, 30], cardio: [20, 0] }
const startWeight = (x: Exercise) => (x.eq === 'barbell' ? 20 : x.eq === 'dumbbell' ? 8 : x.eq === 'kettlebells' ? 12 : x.eq === 'bands' ? 5 : x.eq === 'machine' ? 25 : x.eq === 'cable' ? 15 : 10)

/** For these muscles the camera comes closer. */
const UPPER = new Set<Part>(['chest', 'back', 'shoulders', 'traps', 'biceps', 'triceps', 'forearms', 'abs'])
export function ExercisePage({ id, date }: { id: string; date: string }) {
  const t = useT(), f = useFmt(), s = useStore(), x = useMemo(() => findExercise(id, s.custom), [id, s.custom]), setText = useSetText()
  const last = useMemo(() => lastTime(s.days, id, date), [s.days, id, date]), mine = s.days[date]?.ex.find((e) => e.id === id)?.sets ?? []
  const plan = planOn(s, date), goal = plan.ex?.find((e) => e.id === id), met = !!goal && mine.length >= goal.sets, next = plan.ex ? nextUp(plan, s.days[date], id) : undefined
  const free: SetEntry = last?.sets[0] ?? (x.kind === 'weight' ? [startWeight(x), 10] : DEFAULTS[x.kind]), seed: SetEntry = mine[mine.length - 1] ?? (goal ? (x.kind === 'cardio' ? [goal.reps, free[1]] : [free[0], goal.reps]) : free)
  const [a, setA] = useState(seed[0]), [b, setB] = useState(seed[1]), [n, setN] = useState(1), [tab, setTab] = useState<'log' | 'how'>('log'), [edit, setEdit] = useState<number | null>(null), [rest, setRest] = useState<number | null>(null), [pr, setPr] = useState(0)
  useAwake(s.prefs.awake)
  const setsRef = useRef<HTMLOListElement>(null)
  useEffect(() => { setsRef.current?.scrollTo({ left: 9999, behavior: 'smooth' }) }, [mine.length])
  const [how, setHow] = useState<string[] | null>(null)
  useEffect(() => { if (tab === 'how') loadHow().then((h) => setHow(h[id] ?? []), () => setHow([])) }, [tab, id])
  const u = s.unit, wstep = x.eq === 'barbell' || x.eq === 'cable' || x.eq === 'machine' ? (u === 'kg' ? 2.5 : 5) : u === 'kg' ? 1 : 2.5
  const glow = Object.fromEntries([...x.helpers.map((p) => [p, 0.32]), [x.part, 1]]) as Partial<Record<Part, number>>
  const log = () => {
    const best = records(s.days, x, date), before = Math.max(best, ...mine.map((q) => score(x, q)))
    act(x.kind === 'cardio' ? 'u_cardio' : n > 1 ? 'u_sets' : 'u_set', { n: n > 1 ? n : mine.length + 1 }); s.addSets(date, id, [a, b], n); thud(); setN(1)
    if (best > 0 && score(x, [a, b]) > before + 0.01 && x.cat !== 's') { setPr(Date.now()); buzz() }
    if (s.prefs.autoRest && date === key() && x.kind !== 'cardio' && x.cat !== 's') setRest(Date.now() + s.rest * 1000)
  }
  const w = (v: number) => +toUnit(v, u).toFixed(2), setW = (v: number) => setA(+fromUnit(v, u).toFixed(3))
  const fields = (va: number, vb: number, onA: (v: number) => void, onB: (v: number) => void, big = true) => x.kind === 'cardio'
    ? <><Stepper big={big} label={t('minutes')} value={va} onChange={onA} step={1} min={0} max={600} dp={1} /><div className="pair"><Stepper label={t('distance')} unit="km" value={vb} onChange={onB} step={0.5} max={300} /></div></>
    : <><Stepper big={big} label={x.kind === 'weight' ? t('weight') : t('addedWeight')} unit={u} value={w(va)} onChange={(v) => onA(+fromUnit(v, u).toFixed(3))} step={wstep} max={1000} /></>
  return (
    <div className="screen exercise">
      <div className="stage-area ex-stage">
        <Guide sex={s.profile?.sex ?? 'male'} move={x.move} eq={x.eq} glow={glow} fit={{ top: 0.17, bottom: 0.08, focus: UPPER.has(x.part) ? 'upper' : 'body' }} label={x.name} />
        <Pins parts={rest ? [x.part] : [x.part, ...x.helpers.slice(0, 3)]} move={`${x.move}|${x.eq}`} bottom={rest ? 96 : 34} />
        <TopBar dark title={<>{x.name}</>} right={<UndoButtons />} />
        {rest && <Rest until={rest} total={s.rest} onChange={setRest} />}
        {pr > 0 && <div className="pr" key={pr} onAnimationEnd={(e) => e.animationName === 'pr-out' && setPr(0)}><b>{t('newRecord')}</b></div>}
      </div>
      <div className="panel ex-panel">
        <Seg label={x.name} value={tab} onChange={setTab} options={[['log', t('log')], ['how', t('howTo')]]} />
        {tab === 'log' ? <>
          {last ? <div className="last"><span>{t('lastTime')}, {f.ago(last.date)}</span><b>{setText(x, last.sets)}</b></div> : <div className="last"><span>{t('noLast')}</span></div>}
          {goal && <div className="goal"><span>{t('planGoal', { x: setText.one({ ...x, kind: x.kind === 'weight' ? 'reps' : x.kind }, x.kind === 'cardio' ? [goal.reps, 0] : [0, goal.reps]), n: goal.sets })}</span><i aria-label={`${mine.length} / ${goal.sets}`}>{Array.from({ length: Math.max(goal.sets, 1) }, (_, k) => <b key={k} className={k < mine.length ? 'on' : ''} />)}</i></div>}
          {mine.length > 0 && <ol className="set-list" ref={setsRef}>{mine.map((q, i) => <li key={i}><button onClick={() => setEdit(i)}><i>{i + 1}</i><b>{setText.one(x, q)}</b><Icon n="edit" size={16} /></button></li>)}</ol>}
          {x.kind === 'weight' && <Load eq={x.eq} value={w(a)} unit={u} />}
          {x.kind === 'cardio' ? fields(a, b, setA, setB) : <>
            {x.kind === 'weight' ? <Stepper big label={t('weight')} unit={u} value={w(a)} onChange={setW} step={wstep} max={1000} /> : <Stepper big label={x.kind === 'time' ? t('seconds') : t('reps')} value={b} onChange={setB} step={x.kind === 'time' ? 5 : 1} min={1} max={3600} dp={0} />}
            <div className="pair">
              {x.kind === 'weight' ? <Stepper label={t('reps')} value={b} onChange={setB} step={1} min={1} max={200} dp={0} /> : <Stepper label={t('addedWeight')} unit={u} value={w(a)} onChange={setW} step={wstep} max={500} />}
              <Stepper label={t('sets')} value={n} onChange={setN} step={1} min={1} max={20} dp={0} />
            </div></>}
        </> : <div className="how">
          <dl><div><dt>{t('equipment')}</dt><dd>{t(`eq_${x.eq}`)}</dd></div><div><dt>{t('level')}</dt><dd>{t(`level${x.level}`)}</dd></div></dl>
          {how === null ? <p className="hint">…</p> : how.length ? <ol>{how.map((l, i) => <li key={i} lang="en">{l}</li>)}</ol> : <p className="hint">{t('noHow')}</p>}
          <p className="hint small">{t('animNote')}</p>
        </div>}
      </div>
      <div className="cta-bar">{(() => {
        const text = x.kind === 'cardio' ? t('logCardio') : n > 1 ? t('logSets', { n }) : t('logSet', { n: mine.length + 1 }), off = x.kind === 'cardio' ? a <= 0 : b <= 0
        if (met) return <><button className="cta next" onClick={() => { tap(); setRest(null); if (next) swap({ p: 'exercise', id: next.id, date }); else swap({ p: 'finish', date }) }}>{next ? <><small>{t('nextUp')}</small>{findExercise(next.id, s.custom).name}</> : t('finishWorkout')}</button><button className="cta side" onClick={log} disabled={off}>{text}</button></>
        return <><button className="cta" onClick={log} disabled={off}>{text}</button>{mine.length > 0 && <button className="cta side" onClick={back}>{t('done')}</button>}</>
      })()}</div>
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title={t('setN', { n: (edit ?? 0) + 1 })}>
        {edit !== null && mine[edit] && <EditSet x={x} value={mine[edit]} onSave={(v) => { act(v ? 'u_setEdited' : 'u_setDeleted', { n: edit + 1 }); s.editSet(date, id, edit, v); setEdit(null) }} step={wstep} />}
      </Sheet>
    </div>
  )
}

function EditSet({ x, value, onSave, step }: { x: Exercise; value: SetEntry; onSave: (v: SetEntry | null) => void; step: number }) {
  const t = useT(), u = useStore((s) => s.unit), [a, setA] = useState(value[0]), [b, setB] = useState(value[1])
  return <>
    {x.kind === 'cardio' ? <><Stepper big label={t('minutes')} value={a} onChange={setA} step={1} max={600} dp={1} /><Stepper label={t('distance')} unit="km" value={b} onChange={setB} step={0.5} max={300} /></>
      : <><Stepper big label={x.kind === 'weight' ? t('weight') : t('addedWeight')} unit={u} value={+toUnit(a, u).toFixed(2)} onChange={(v) => setA(+fromUnit(v, u).toFixed(3))} step={step} max={1000} /><Stepper label={x.kind === 'time' ? t('seconds') : t('reps')} value={b} onChange={setB} step={x.kind === 'time' ? 5 : 1} min={1} max={3600} dp={0} /></>}
    <div className="sheet-foot"><button className="cta ghost" onClick={() => onSave(null)}>{t('delete')}</button><button className="cta" onClick={() => onSave([a, b])}>{t('save')}</button></div>
  </>
}

function Rest({ until, total, onChange }: { until: number; total: number; onChange: (v: number | null) => void }) {
  const t = useT(), [now, setNow] = useState(Date.now()), rang = useRef(0)
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(id) }, [])
  const left = Math.max(0, Math.ceil((until - now) / 1000))
  useEffect(() => { if (left === 0 && rang.current !== until) { rang.current = until; buzz(); const id = setTimeout(() => onChange(null), 2600); return () => clearTimeout(id) } }, [left, until]) // eslint-disable-line
  return (
    <div className={`rest-timer${left ? '' : ' over'}`} role="timer" style={{ '--p': Math.min(1, (until - now) / 1000 / total) } as React.CSSProperties}>
      <button onClick={() => onChange(until - 15000)} aria-label="-15">−15</button>
      <div><b>{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : t('goAgain')}</b>{left > 0 && <span>{t('rest')}</span>}</div>
      <button onClick={() => onChange(until + 15000)} aria-label="+15">+15</button>
      <button className="skip" onClick={() => onChange(null)}>{t('skip')}</button>
    </div>
  )
}
