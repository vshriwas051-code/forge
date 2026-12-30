import { useEffect, useState } from 'react'
import { useT } from './i18n'
import { key } from './lib/date'
import { tap } from './lib/device'
import { openTab, useNav, type Page, type Tab } from './lib/nav'
import { useStore } from './lib/store'
import { redo, undo } from './lib/undo'
import { BuildDay, BuildPage, PickPage } from './screens/Build'
import { DayPage } from './screens/Day'
import { FigureScreen } from './screens/FigureScreen'
import { Finish } from './screens/Finish'
import { Mark, Onboarding } from './screens/Onboarding'
import { Progress } from './screens/Progress'
import { EditPage, ProfilePage, SettingsPage } from './screens/Settings'
import { Drawer } from './ui/drawer'
import { useLook } from './lib/look'
import { SplitScreen } from './screens/Split'
import { Today } from './screens/Today'
import { ExerciseList, ExercisePage, PartsPage } from './screens/Workout'
import { Icon, UndoBar } from './ui/bits'

const TABS: [Tab, string][] = [['today', 'today'], ['split', 'split'], ['figure', 'figure'], ['progress', 'progress'], ['library', 'library']]

/** Pages that begin with the 3D stage, where the clock and battery have to be white. */
const DARK_TOP = new Set<Page['p']>(['exercise', 'edit', 'finish', 'build'])

function PageView({ page }: { page: Page }) {
  switch (page.p) {
    case 'parts': return <PartsPage date={page.date} />
    case 'list': return <ExerciseList part={page.part} date={page.date} />
    case 'exercise': return <ExercisePage key={page.id} id={page.id} date={page.date} />
    case 'finish': return <Finish date={page.date} />
    case 'day': return <DayPage date={page.date} />
    case 'edit': return <EditPage />
    case 'settings': return <SettingsPage of={page.of} />
    case 'profile': return <ProfilePage />
    case 'build': return <BuildPage id={page.id} />
    case 'buildday': return <BuildDay id={page.id} i={page.i} />
    case 'pick': return <PickPage id={page.id} i={page.i} />
  }
}

/** Re-renders at midnight so "today" never goes stale while the app stays open. */
function useDate() {
  const [d, set] = useState(key())
  useEffect(() => { const f = () => set(key()); const id = setInterval(f, 30000); document.addEventListener('visibilitychange', f); return () => { clearInterval(id); document.removeEventListener('visibilitychange', f) } }, [])
  return d
}

export function App() {
  const loaded = useStore((s) => s.loaded), profile = useStore((s) => s.profile), lang = useStore((s) => s.lang), bad = useStore((s) => s.saveError), { tab, stack, dir } = useNav(), t = useT(), date = useDate()
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  useLook(!loaded || !profile || (stack.length ? DARK_TOP.has(stack[stack.length - 1].p) : tab === 'today' || tab === 'figure'))
  useEffect(() => {
    // on a keyboard: Ctrl or Cmd + Z, with Shift to redo
    const f = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement).tagName === 'INPUT') return; e.preventDefault(); if (e.shiftKey) redo(); else undo() }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [])
  if (!loaded) return <div className="splash"><Mark /></div>
  if (!profile) return <Onboarding />
  const page = stack[stack.length - 1]
  return (
    <div className="app">
      {bad && <p className="save-error" role="alert">{t('saveError')}</p>}
      <main key={page ? `${stack.length}${page.p}${'id' in page ? page.id : ''}` : tab} className={page ? (dir > 0 ? 'enter' : 'return') : 'swap'}>
        {page ? <PageView page={page} /> : tab === 'today' ? <Today key={date} /> : tab === 'split' ? <SplitScreen /> : tab === 'figure' ? <FigureScreen /> : tab === 'progress' ? <Progress /> : <ExerciseList tab part={null} date={date} />}
      </main>
      <UndoBar place={!page ? 'tabs' : page.p === 'exercise' ? 'top' : 'foot'} />
      {!page && <nav className="tabs">{TABS.map(([k, icon]) => <button key={k} aria-current={k === tab ? 'page' : undefined} onClick={() => { tap(); if (k !== tab) openTab(k) }}><Icon n={icon} size={26} /><span>{t(`tab_${k}`)}</span></button>)}</nav>}
      <Drawer />
    </div>
  )
}
