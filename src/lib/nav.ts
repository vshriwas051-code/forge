import { App as Native } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { create } from 'zustand'
import type { Part } from './types'

export type Tab = 'today' | 'split' | 'figure' | 'progress' | 'library'
export type Page =
  | { p: 'parts'; date: string } | { p: 'list'; date: string; part: Part | null } | { p: 'exercise'; id: string; date: string }
  | { p: 'finish'; date: string } | { p: 'day'; date: string } | { p: 'edit' } | { p: 'profile' } | { p: 'settings'; of: Section }
  | { p: 'build'; id: string } | { p: 'buildday'; id: string; i: number } | { p: 'pick'; id: string; i: number }

export type Section = 'display' | 'workout' | 'language' | 'data' | 'about'
interface Nav { tab: Tab; stack: Page[]; dir: 1 | -1; menu: boolean }
export const useNav = create<Nav>(() => ({ tab: 'today', stack: [], dir: 1, menu: false }))
export const openMenu = (menu: boolean) => useNav.setState({ menu })

// The browser history mirrors the stack, so the Android back gesture and the browser back button just work.
export const go = (page: Page) => { useNav.setState((s) => ({ stack: [...s.stack, page], dir: 1 })); history.pushState({ n: useNav.getState().stack.length }, '') }
export const swap = (page: Page) => useNav.setState((s) => ({ stack: [...s.stack.slice(0, -1), page], dir: 1 }))
export const back = () => (useNav.getState().stack.length ? history.back() : useNav.setState({ tab: 'today' }))
export const openTab = (tab: Tab) => { const n = useNav.getState().stack.length; useNav.setState({ tab, stack: [], dir: 1 }); if (n) history.go(-n) }

const closers: (() => void)[] = []
/** Sheets register here so "back" closes them first. */
export const onBack = (fn: () => void) => { closers.push(fn); return () => { const i = closers.indexOf(fn); if (i >= 0) closers.splice(i, 1) } }

window.addEventListener('popstate', (e) => {
  const want = (e.state?.n as number) ?? 0, s = useNav.getState()
  if (closers.length && want < s.stack.length) { closers[closers.length - 1](); history.pushState({ n: s.stack.length }, ''); return }
  if (want < s.stack.length) useNav.setState({ stack: s.stack.slice(0, want), dir: -1 })
})
if (Capacitor.isNativePlatform()) void Native.addListener('backButton', () => {
  const s = useNav.getState()
  if (closers.length) closers[closers.length - 1](); else if (s.stack.length) history.back(); else if (s.tab !== 'today') openTab('today'); else void Native.exitApp()
})
