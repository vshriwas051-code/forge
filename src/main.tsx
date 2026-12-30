import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/noto-sans-devanagari/wght.css'
import '@fontsource-variable/noto-sans-kannada/wght.css'
import '@fontsource-variable/noto-sans-tamil/wght.css'
import '@fontsource-variable/noto-sans-telugu/wght.css'
import { StatusBar, Style } from '@capacitor/status-bar'
import { Capacitor } from '@capacitor/core'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { boot } from './lib/store'
import { watch } from './lib/undo'
import { stage } from './three/stage'
import './styles.css'

history.replaceState({ n: 0 }, '')
void boot()
watch()
stage() // start loading the figure right away, screens pick it up when it is ready
if (Capacitor.isNativePlatform()) void StatusBar.setStyle({ style: Style.Dark }).catch(() => {})
else if (import.meta.env.PROD) void import('virtual:pwa-register').then((m) => m.registerSW({ immediate: true })).catch(() => {}) // works offline once installed from the browser
createRoot(document.getElementById('root')!).render(<App />)
