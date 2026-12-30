import { useMemo, useRef, useState, type ReactNode } from 'react'
import logo from '../assets/logo.svg'
import { LANGS, useFmt, useT } from '../i18n'
import { key } from '../lib/date'
import { exportBackup, tap } from '../lib/device'
import { weightOn } from '../lib/growth'
import { go, openTab, type Section } from '../lib/nav'
import { attended, streak } from '../lib/stats'
import { readBackup, useStore, wipe } from '../lib/store'
import type { Lang } from '../lib/types'
import { act } from '../lib/undo'
import { Icon, Seg, Sheet, TopBar, UndoButtons } from '../ui/bits'
import { Face } from '../ui/drawer'
import { Figure, useShape } from '../ui/figure'
import { Ruler, Stepper } from '../ui/inputs'
import { LookEditor } from './LookEditor'
import { WeighSheet } from './WeighSheet'

const age = (born: number) => new Date().getFullYear() - born
const blurOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') e.currentTarget.blur() }

/** How the figure looks. Facts about the person are on the profile page. */
export function EditPage() {
  const t = useT(), s = useStore(), p = s.profile!, shape = useShape(), [close, setClose] = useState(false)
  return (
    <div className="screen">
      <div className="stage-area" style={{ height: '50%' }}><Figure shape={shape} look={s.look} fit={{ focus: close ? 'head' : 'body', top: 0.12, bottom: 0.04 }} label={t('figure')} /><TopBar dark title={t('editFigure')} right={<UndoButtons />} /></div>
      <div className="panel grow">
        <LookEditor look={s.look} sex={p.sex} age={age(p.born)} onChange={(look) => s.set({ look })} onTab={(k) => setClose(k !== 'outfit' && k !== 'skin')} />
        <label className="field slim"><span>{t('figureName')}</span><input value={s.figureName} maxLength={24} enterKeyHint="done" onChange={(e) => s.set({ figureName: e.target.value })} onKeyDown={blurOnEnter} /></label>
      </div>
    </div>
  )
}

export function ProfilePage() {
  const t = useT(), f = useFmt(), s = useStore(), p = s.profile!, [weigh, setWeigh] = useState(false), set = (q: Partial<typeof p>) => s.set({ profile: { ...p, ...q } })
  const days = useMemo(() => Object.values(s.days).filter(attended).length, [s.days]), run = streak(s)
  return (
    <div className="screen plain">
      <TopBar title={t('myProfile')} right={<UndoButtons />} />
      <div className="scroll pad-x">
        <div className="me-head"><Face name={p.name} big /><div><h2>{p.name}</h2><p>{t('since', { d: f.day(p.started, 'medium') })}</p></div></div>
        <div className="numbers"><div><b>{f.num(days)}</b><span>{t('gymDays')}</span></div><div><b>{f.num(run)}</b><span>{t('streak')}</span></div></div>
        <div className="set-group">
          <label className="field slim"><span>{t('yourName')}</span><input value={p.name} maxLength={24} enterKeyHint="done" onChange={(e) => set({ name: e.target.value })} onBlur={(e) => { if (!e.target.value.trim()) set({ name: s.figureName || '–' }) }} onKeyDown={blurOnEnter} /></label>
          <button className="fact" onClick={() => setWeigh(true)}><span>{t('bodyWeight')}</span><em>{f.weight(weightOn(s.weights, key()))}</em><Icon n="next" size={18} /></button>
          <button className="fact" onClick={() => go({ p: 'edit' })}><span>{t('editFigure')}</span><Icon n="next" size={18} /></button>
        </div>
        <div className="set-group">
          <div className="opt"><b>{t('gender')}</b><Seg label={t('gender')} value={p.sex} onChange={(sex) => set({ sex })} options={[['male', t('male')], ['female', t('female')]]} /></div>
          <Ruler label={t('age')} value={age(p.born)} min={14} max={80} onChange={(v) => set({ born: new Date().getFullYear() - v })} />
          <Ruler label={`${t('height')} (cm)`} value={p.height} min={130} max={215} onChange={(height) => set({ height })} />
        </div>
      </div>
      <WeighSheet open={weigh} onClose={() => setWeigh(false)} date={key()} />
    </div>
  )
}

const Switch = ({ on, onChange, text, hint }: { on: boolean; onChange: (v: boolean) => void; text: string; hint?: string }) => <button className="switch" role="switch" aria-checked={on} onClick={() => { tap(); onChange(!on) }}><div><b>{text}</b>{hint && <span>{hint}</span>}</div><i /></button>
const TITLE: Record<Section, string> = { display: 'display', workout: 'workoutPrefs', language: 'langUnits', data: 'backup', about: 'about' }

export function SettingsPage({ of }: { of: Section }) {
  const t = useT(), s = useStore(), { prefs, pref } = s
  const body: Record<Section, () => ReactNode> = {
    display: () => <>
      <div className="set-group">
        <div className="opt"><b>{t('theme')}</b><Seg label={t('theme')} value={prefs.theme} onChange={(theme) => pref({ theme })} options={(['light', 'dark', 'auto'] as const).map((k) => [k, t(`th_${k}`)])} /></div>
        <div className="opt"><b>{t('textSize')}</b><Seg label={t('textSize')} value={prefs.text} onChange={(text) => pref({ text })} options={(['s', 'm', 'l'] as const).map((k) => [k, t(`tx_${k}`)])} /></div>
      </div>
      <div className="set-group"><Switch on={prefs.calm} onChange={(calm) => pref({ calm })} text={t('calm')} hint={t('calmHint')} /><Switch on={prefs.saver} onChange={(saver) => pref({ saver })} text={t('saver')} hint={t('saverHint')} /></div>
    </>,
    workout: () => <>
      <div className="set-group"><div className="opt"><b>{t('restTimer')}</b><Stepper label={t('seconds')} value={s.rest} onChange={(rest) => s.set({ rest })} step={15} min={15} max={600} dp={0} /></div><Switch on={prefs.autoRest} onChange={(autoRest) => pref({ autoRest })} text={t('autoRest')} /></div>
      <div className="set-group"><Switch on={prefs.awake} onChange={(awake) => pref({ awake })} text={t('awake')} /><Switch on={prefs.haptics} onChange={(haptics) => pref({ haptics })} text={t('haptics')} /></div>
    </>,
    language: () => <div className="set-group">
      <div className="opt"><b>{t('language')}</b><div className="pills" role="radiogroup" aria-label={t('language')}>{LANGS.map(([l, own]) => <button key={l} role="radio" aria-checked={l === s.lang} lang={l} onClick={() => s.set({ lang: l as Lang })}>{own}</button>)}</div></div>
      <div className="opt"><b>{t('units')}</b><Seg label={t('units')} value={s.unit} onChange={(unit) => s.set({ unit })} options={[['kg', 'kg'], ['lb', 'lb']]} /></div>
    </div>,
    data: () => <DataSection />,
    about: () => <div className="about"><img src={logo} alt="" /><b>Forge</b><p className="hint">{t('version', { n: __VERSION__ })}</p><p className="hint small">{t('credits')}</p></div>,
  }
  return <div className="screen plain"><TopBar title={t(TITLE[of])} /><div className="scroll pad-x">{body[of]()}</div></div>
}

function DataSection() {
  const t = useT(), s = useStore(), file = useRef<HTMLInputElement>(null), [msg, setMsg] = useState(''), [sure, setSure] = useState(false)
  const load = async (f?: File) => {
    if (!f) return
    try { const d = readBackup(JSON.parse(await f.text())); if (!d) throw 0; act('u_restored'); s.replace(d); setMsg(t('restored')) } catch { setMsg(t('badFile')) }
    if (file.current) file.current.value = ''
  }
  return <>
    <p className="hint" style={{ marginTop: 8 }}>{t('dataHint')}</p>
    <div className="stack"><button className="cta" onClick={() => void exportBackup().catch(() => setMsg(t('exportFail')))}>{t('export')}</button><button className="cta ghost" onClick={() => file.current?.click()}>{t('import')}</button></div>
    <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void load(e.target.files?.[0])} />{msg && <p className="hint" role="status" style={{ marginTop: 14 }}>{msg}</p>}
    <div className="stack" style={{ marginTop: 44 }}><button className="cta ghost danger" onClick={() => setSure(true)}>{t('erase')}</button></div>
    <Sheet open={sure} onClose={() => setSure(false)} title={t('eraseTitle')}><p className="lead">{t('eraseText')}</p><div className="sheet-foot"><button className="cta ghost" onClick={() => setSure(false)}>{t('keep')}</button><button className="cta" onClick={() => { setSure(false); openTab('today'); void wipe() }}>{t('erase')}</button></div></Sheet>
  </>
}
