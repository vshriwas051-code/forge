import { useRef, useState } from 'react'
import { LANGS, useT } from '../i18n'
import { exportBackup } from '../lib/device'
import { openTab } from '../lib/nav'
import { readBackup, useStore, wipe } from '../lib/store'
import type { Lang } from '../lib/types'
import { act } from '../lib/undo'
import { Seg, Sheet, TopBar, UndoButtons } from '../ui/bits'
import { Figure, useShape } from '../ui/figure'
import { Ruler, Stepper } from '../ui/inputs'
import { LookEditor } from './LookEditor'

export function EditPage() {
  const t = useT(), s = useStore(), p = s.profile!, shape = useShape(), [close, setClose] = useState(false), age = new Date().getFullYear() - p.born
  return (
    <div className="screen">
      <div className="stage-area" style={{ height: '46%' }}><Figure shape={shape} look={s.look} fit={{ focus: close ? 'head' : 'body', top: 0.12, bottom: 0.04 }} label={t('figure')} /><TopBar dark title={t('editFigure')} right={<UndoButtons />} /></div>
      <div className="panel grow">
        <LookEditor look={s.look} sex={p.sex} age={age} onChange={(look) => s.set({ look })} onTab={(k) => setClose(k !== 'outfit' && k !== 'skin')} />
        <label className="field slim"><span>{t('figureName')}</span><input value={s.figureName} maxLength={24} enterKeyHint="done" onChange={(e) => s.set({ figureName: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
        <label className="field slim"><span>{t('yourName')}</span><input value={p.name} maxLength={24} enterKeyHint="done" onChange={(e) => s.set({ profile: { ...p, name: e.target.value } })} onBlur={(e) => { if (!e.target.value.trim()) s.set({ profile: { ...p, name: s.figureName || '–' } }) }} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
        <Seg label={t('gender')} value={p.sex} onChange={(sex) => s.set({ profile: { ...p, sex } })} options={[['male', t('male')], ['female', t('female')]]} />
        <Ruler label={t('age')} value={age} min={14} max={80} onChange={(v) => s.set({ profile: { ...p, born: new Date().getFullYear() - v } })} />
        <Ruler label={`${t('height')} (cm)`} value={p.height} min={130} max={215} onChange={(height) => s.set({ profile: { ...p, height } })} />
      </div>
    </div>
  )
}

export function SettingsPage() {
  const t = useT(), s = useStore(), file = useRef<HTMLInputElement>(null), [msg, setMsg] = useState(''), [sure, setSure] = useState(false)
  const load = async (f?: File) => {
    if (!f) return
    try { const d = readBackup(JSON.parse(await f.text())); if (!d) throw 0; act('u_restored'); s.replace(d); setMsg(t('restored')) } catch { setMsg(t('badFile')) }
    if (file.current) file.current.value = ''
  }
  return (
    <div className="screen plain">
      <TopBar title={t('settings')} right={<UndoButtons />} />
      <div className="scroll pad-x">
        <section><h3>{t('language')}</h3><div className="pills" role="radiogroup" aria-label={t('language')}>{LANGS.map(([l, own]) => <button key={l} role="radio" aria-checked={l === s.lang} lang={l} onClick={() => s.set({ lang: l as Lang })}>{own}</button>)}</div></section>
        <section><h3>{t('units')}</h3><Seg label={t('units')} value={s.unit} onChange={(unit) => s.set({ unit })} options={[['kg', 'kg'], ['lb', 'lb']]} /></section>
        <section><h3>{t('restTimer')}</h3><Stepper label={t('seconds')} value={s.rest} onChange={(rest) => s.set({ rest })} step={15} min={15} max={600} dp={0} /></section>
        <section><h3>{t('yourData')}</h3><p className="hint">{t('dataHint')}</p>
          <div className="stack"><button className="cta ghost" onClick={() => void exportBackup().catch(() => setMsg(t('exportFail')))}>{t('export')}</button><button className="cta ghost" onClick={() => file.current?.click()}>{t('import')}</button><button className="cta ghost danger" onClick={() => setSure(true)}>{t('erase')}</button></div>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void load(e.target.files?.[0])} />{msg && <p className="hint" role="status">{msg}</p>}</section>
        <p className="hint small">Forge {__VERSION__}. {t('credits')}</p>
      </div>
      <Sheet open={sure} onClose={() => setSure(false)} title={t('eraseTitle')}><p className="lead">{t('eraseText')}</p><div className="sheet-foot"><button className="cta ghost" onClick={() => setSure(false)}>{t('keep')}</button><button className="cta" onClick={() => { setSure(false); openTab('today'); void wipe() }}>{t('erase')}</button></div></Sheet>
    </div>
  )
}
