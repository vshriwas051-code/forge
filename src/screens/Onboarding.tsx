import { useState } from 'react'
import { LANGS, useT } from '../i18n'
import { key } from '../lib/date'
import { thud } from '../lib/device'
import { mean, softness, START } from '../lib/growth'
import { tidy, toUnit, fromUnit } from '../lib/plates'
import { go } from '../lib/nav'
import { own, preset, PRESETS } from '../lib/split'
import { useStore } from '../lib/store'
import hero from '../assets/hero.webp'
import type { Lang, Profile } from '../lib/types'
import type { Look } from '../three/look'
import { Icon, Seg } from '../ui/bits'
import { Figure } from '../ui/figure'
import { Ruler } from '../ui/inputs'
import { LookEditor } from './LookEditor'
import { DayLabel, PartList } from './Split'

const STEPS = 5
export function Onboarding() {
  const t = useT(), set = useStore((s) => s.set), lang = useStore((s) => s.lang), unit = useStore((s) => s.unit)
  const [step, setStep] = useState(0), [name, setName] = useState(''), [sex, setSex] = useState<'male' | 'female'>('male'), [age, setAge] = useState(21)
  const [height, setHeight] = useState(172), [weight, setWeight] = useState(68), [level, setLevel] = useState<0 | 1 | 2>(0), [look, setLook] = useState<Look>(useStore.getState().look), [split, setSplit] = useState('ppl'), [figureName, setFigureName] = useState('')
  const [bustHair, setBust] = useState(false)

  if (step === 0) return (
    <div className="lang-page">
      <img className="hero" src={hero} alt="" />
      <Mark />
      <div className="lang-list" role="radiogroup" aria-label="Language">
        {LANGS.map(([l, own, en], i) => <button key={l} role="radio" aria-checked={l === lang} lang={l} style={{ animationDelay: `${120 + i * 60}ms` }} onClick={() => { set({ lang: l as Lang }); thud(); setStep(1) }}><b>{own}</b><span>{en}</span><Icon n="next" /></button>)}
      </div>
    </div>
  )

  const dev = Array(13).fill(START[level]) as number[]
  const shape = { sex, age, fat: softness(weight, height, mean(dev), sex), muscles: dev }
  const finish = () => {
    const profile: Profile = { name: name.trim(), sex, born: new Date().getFullYear() - age, height, level, started: key() }
    const mine = split === 'own' ? own(t('mySplitN', { n: 1 })) : null
    thud(); set({ profile, look, figureName: figureName.trim() || name.trim(), split: mine ?? preset(split), mine: mine ? [mine] : [], old: [], weights: { [key()]: weight } })
    if (mine) go({ p: 'build', id: 'active' })
  }
  const ok = step !== 1 || name.trim().length > 0
  const move = step === 5 ? 'biceps' : 'idle'
  return (
    <div className="screen onboard">
      <div className="stage-area" style={{ height: step === 3 ? '46%' : step === 5 ? '58%' : '40%' }}>
        <Figure shape={shape} look={look} move={move} morph={450} fit={{ focus: step === 3 && bustHair ? 'head' : 'body', top: 0.09, bottom: 0.04 }} label={t('figure')} />
        <div className="onboard-top"><button className="icon-btn on-dark" onClick={() => setStep(step - 1)} aria-label={t('back')}><Icon n="back" /></button><div className="steps" aria-label={`${step} / ${STEPS}`}>{Array.from({ length: STEPS }, (_, i) => <i key={i} className={i < step ? 'on' : ''} />)}</div></div>
      </div>
      <div className="panel grow" key={step}>
        {step === 1 && <>
          <h1 className="title">{t('aboutYou')}</h1>
          <label className="field"><span>{t('yourName')}</span><input value={name} maxLength={24} autoComplete="given-name" enterKeyHint="done" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
          <Seg label={t('gender')} value={sex} onChange={(v) => { setSex(v); if (v === 'female') setLook({ ...look, outfit: 'sport', hair: look.hair === 'fade' ? 'ponytail' : look.hair, beard: 'none' }); else setLook({ ...look, outfit: 'shorts', hair: look.hair === 'ponytail' ? 'fade' : look.hair }); setHeight(v === 'female' ? 160 : 172); setWeight(v === 'female' ? 56 : 68) }} options={[['male', t('male')], ['female', t('female')]]} />
          <Ruler key={'a'} label={t('age')} value={age} onChange={setAge} min={14} max={80} />
        </>}
        {step === 2 && <>
          <h1 className="title">{t('yourBody')}</h1>
          <Seg label={t('units')} value={unit} onChange={(u) => set({ unit: u })} options={[['kg', 'kg'], ['lb', 'lb']]} />
          <Ruler key={'h' + sex} label={`${t('height')} (cm)`} value={height} onChange={setHeight} min={130} max={215} />
          <Ruler key={'w' + sex + unit} label={`${t('weight')} (${unit})`} value={+toUnit(weight, unit).toFixed(1)} onChange={(v) => setWeight(fromUnit(v, unit))} min={unit === 'kg' ? 35 : 77} max={unit === 'kg' ? 180 : 397} step={0.5} dp={1} format={(v) => tidy(v, 1)} />
          <p className="hint">{t('bodyHint')}</p>
        </>}
        {step === 3 && <><h1 className="title">{t('makeFigure')}</h1><LookEditor look={look} sex={sex} age={age} onChange={setLook} onTab={(k) => setBust(k !== 'outfit' && k !== 'skin')} />
          <label className="field slim"><span>{t('figureName')}</span><input value={figureName} placeholder={name} maxLength={24} enterKeyHint="done" onChange={(e) => setFigureName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label></>}
        {step === 4 && <>
          <h1 className="title">{t('yourTraining')}</h1>
          <Seg label={t('experience')} value={String(level)} onChange={(v) => setLevel(+v as 0)} options={[['0', t('lvl0')], ['1', t('lvl1')], ['2', t('lvl2')]]} />
          <div className="choices" role="radiogroup" aria-label={t('split')}>{PRESETS.map((p) => <button key={p} role="radio" aria-checked={p === split} className="choice" onClick={() => setSplit(p)}><b>{t(`split_${p}`)}</b><span>{t('daysWeek', { n: preset(p).days.filter((d) => d.parts.length).length })}</span><i><Icon n="check" size={18} /></i></button>)}<button role="radio" aria-checked={split === 'own'} className="choice" onClick={() => setSplit('own')}><b>{t('makeOwn')}</b><span>{t('buildLater')}</span><i><Icon n="check" size={18} /></i></button></div>
        </>}
        {step === 5 && <>
          <h1 className="title huge">{t('meet', { name: figureName.trim() || name.trim() })}</h1>
          <p className="lead">{t('meetText')}</p>
          {split !== 'own' && <div className="meet-row"><span>{t(`split_${split}`)}</span><DayLabel day={preset(split).days[(new Date().getDay() + 6) % 7]} /><PartList parts={preset(split).days[(new Date().getDay() + 6) % 7].parts} /></div>}
        </>}
      </div>
      <div className="cta-bar"><button className="cta" disabled={!ok} onClick={() => (step < STEPS ? setStep(step + 1) : finish())}>{step === STEPS ? t('start') : t('next')}</button></div>
    </div>
  )
}

/** The name between two plates. */
export const Mark = () => (
  <div className="mark"><svg viewBox="0 0 60 60" aria-hidden><rect x="0" y="27" width="60" height="6" className="m-bar" /><rect x="9" y="6" width="9" height="48" rx="2.5" className="m-red" /><rect x="21" y="14" width="6" height="32" rx="2" className="m-white" /><rect x="42" y="6" width="9" height="48" rx="2.5" className="m-red" /><rect x="33" y="14" width="6" height="32" rx="2" className="m-white" /></svg><b>Forge</b></div>
)
