import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { useEffect, useState } from 'react'
import { stage } from '../three/stage'
import { useStore } from './store'

const night = matchMedia('(prefers-color-scheme: dark)'), ZOOM = { s: 0.92, m: 1, l: 1.12 }

/** Applies the display settings to the page. `darkTop` says that the top of the screen is dark whatever the theme. */
export function useLook(darkTop: boolean) {
  const { theme, text, calm, saver } = useStore((s) => s.prefs), [phone, setPhone] = useState(night.matches), dark = theme === 'dark' || (theme === 'auto' && phone)
  useEffect(() => { const f = () => setPhone(night.matches); night.addEventListener('change', f); return () => night.removeEventListener('change', f) }, [])
  useEffect(() => {
    const el = document.documentElement; el.classList.toggle('dark', dark); el.classList.toggle('calm', calm); el.style.setProperty('--zoom', String(ZOOM[text]))
    stage().prefer(calm, saver)
  }, [dark, calm, saver, text])
  useEffect(() => { if (Capacitor.isNativePlatform()) void StatusBar.setStyle({ style: dark || darkTop ? Style.Dark : Style.Light }).catch(() => {}) }, [dark, darkTop])
}

/** Keeps the screen lit while this page is open. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null, live = true
    const ask = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { if (live) lock = l; else void l.release() }, () => {}) }
    ask(); document.addEventListener('visibilitychange', ask)
    return () => { live = false; document.removeEventListener('visibilitychange', ask); void lock?.release() }
  }, [on])
}
