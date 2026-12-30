import { useEffect, useState } from 'react'
import { useT } from '../i18n'
import { thud } from '../lib/device'
import { weightOn } from '../lib/growth'
import { fromUnit, toUnit } from '../lib/plates'
import { useStore } from '../lib/store'
import { act } from '../lib/undo'
import { Sheet } from '../ui/bits'
import { Stepper } from '../ui/inputs'

export function WeighSheet({ open, onClose, date }: { open: boolean; onClose: () => void; date: string }) {
  const t = useT(), unit = useStore((s) => s.unit), weights = useStore((s) => s.weights), weigh = useStore((s) => s.weigh), [v, setV] = useState(0)
  useEffect(() => { if (open) setV(+toUnit(weightOn(weights, date), unit).toFixed(1)) }, [open]) // eslint-disable-line
  return (
    <Sheet open={open} onClose={onClose} title={t('bodyWeight')}>
      <Stepper big value={v} onChange={setV} step={unit === 'kg' ? 0.1 : 0.2} min={30} max={600} dp={1} label={t('weight')} unit={unit} />
      <p className="hint center">{t('weighHint')}</p>
      <button className="cta" onClick={() => { act('u_weight'); weigh(date, +fromUnit(v, unit).toFixed(2)); thud(); onClose() }}>{t('save')}</button>
    </Sheet>
  )
}
