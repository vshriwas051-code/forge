import { useState } from 'react'
import { useT } from '../i18n'
import { tap } from '../lib/device'
import { HAIR, HAIR_COLORS, SKINS, type Beard, type Look, type Outfit } from '../three/look'
import { dress } from '../ui/figure'

type Tab = 'skin' | 'hair' | 'beard' | 'outfit'
export function LookEditor({ look, sex, age, onChange, onTab }: { look: Look; sex: 'male' | 'female'; age: number; onChange: (l: Look) => void; onTab: (t: Tab) => void }) {
  const t = useT(), [tab, setTab] = useState<Tab>('skin'), on = dress(look, sex, age)
  const tabs: Tab[] = sex === 'male' && age >= 16 ? ['skin', 'hair', 'beard', 'outfit'] : ['skin', 'hair', 'outfit']
  const outfits: Outfit[] = age < 18 ? ['tee', 'tank'] : sex === 'male' ? ['shorts', 'tank', 'tee'] : ['sport', 'tank', 'tee']
  const set = (p: Partial<Look>) => { tap(); onChange({ ...look, ...p }) }
  const Swatches = ({ list, value, k }: { list: string[]; value: string; k: 'skin' | 'hairColor' }) => <div className="swatches" role="radiogroup" aria-label={t(k)}>{list.map((c, i) => <button key={c} role="radio" aria-checked={c === value} aria-label={`${t(k)} ${i + 1}`} style={{ '--c': c } as React.CSSProperties} onClick={() => set({ [k]: c })} />)}</div>
  const Pills = <T extends string>({ list, value, on: f, name }: { list: readonly T[]; value: T; on: (v: T) => void; name: string }) => <div className="pills" role="radiogroup">{list.map((v) => <button key={v} role="radio" aria-checked={v === value} onClick={() => f(v)}>{t(`${name}_${v}`)}</button>)}</div>
  return (
    <div className="look-editor">
      <div className="tabs-text" role="tablist">{tabs.map((k) => <button key={k} role="tab" aria-selected={k === tab} onClick={() => { setTab(k); onTab(k) }}>{t(k)}</button>)}</div>
      {tab === 'skin' && <Swatches list={SKINS} value={look.skin} k="skin" />}
      {tab === 'hair' && <><Pills list={HAIR} value={look.hair} on={(hair) => set({ hair })} name="hair" /><Swatches list={HAIR_COLORS} value={look.hairColor} k="hairColor" /></>}
      {tab === 'beard' && <Pills list={['none', 'stubble', 'full'] as Beard[]} value={on.beard} on={(beard) => set({ beard })} name="beard" />}
      {tab === 'outfit' && <Pills list={outfits} value={on.outfit} on={(outfit) => set({ outfit })} name="outfit" />}
    </div>
  )
}
