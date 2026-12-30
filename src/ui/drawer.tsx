import { useEffect, useRef, useState } from 'react'
import logo from '../assets/logo.svg'
import { LANGS, useT } from '../i18n'
import { tap } from '../lib/device'
import { go, onBack, openMenu, useNav, type Page } from '../lib/nav'
import { useStore } from '../lib/store'
import { Icon } from './bits'

export const Face = ({ name, big }: { name: string; big?: boolean }) => <span className={`face${big ? ' big' : ''}`} aria-hidden>{[...name.trim()][0]?.toUpperCase() ?? '–'}</span>

/** The side menu: you at the top, then the settings, each on a page of its own. */
export function Drawer() {
  const open = useNav((s) => s.menu), t = useT(), { profile: p, prefs, lang, unit } = useStore(), [live, setLive] = useState(open), box = useRef<HTMLDivElement>(null), close = () => openMenu(false)
  useEffect(() => { if (open) { setLive(true); return onBack(close) } const id = setTimeout(() => setLive(false), 220); return () => clearTimeout(id) }, [open])
  useEffect(() => { if (open && live) box.current?.focus() }, [open, live])
  if (!live || !p) return null
  const to = (page: Page) => { tap(); close(); go(page) }
  const Row = ({ icon, text, value, page }: { icon: string; text: string; value?: string; page: Page }) => <li><button onClick={() => to(page)}><Icon n={icon} /><span>{text}</span>{value && <em>{value}</em>}</button></li>
  return (
    <div className={`drawer-wrap${open ? '' : ' closing'}`} onClick={close} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="drawer" role="dialog" aria-modal aria-label={t('menu')} tabIndex={-1} ref={box} onClick={(e) => e.stopPropagation()}>
        <button className="who" onClick={() => to({ p: 'profile' })}><Face name={p.name} /><div><b>{p.name}</b><span>{t('myProfile')}</span></div><Icon n="next" size={20} /></button>
        <ul style={{ marginTop: 12 }}><Row icon="figure" text={t('editFigure')} page={{ p: 'edit' }} /></ul>
        <h3>{t('appSettings')}</h3>
        <ul>
          <Row icon="sun" text={t('display')} value={t(`th_${prefs.theme}`)} page={{ p: 'settings', of: 'display' }} />
          <Row icon="today" text={t('workoutPrefs')} page={{ p: 'settings', of: 'workout' }} />
          <Row icon="globe" text={t('langUnits')} value={`${LANGS.find((l) => l[0] === lang)![1]}, ${unit}`} page={{ p: 'settings', of: 'language' }} />
          <Row icon="save" text={t('backup')} page={{ p: 'settings', of: 'data' }} />
          <Row icon="info" text={t('about')} page={{ p: 'settings', of: 'about' }} />
        </ul>
        <footer><img src={logo} alt="" />Forge {__VERSION__}</footer>
      </div>
    </div>
  )
}
