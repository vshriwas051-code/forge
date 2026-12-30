import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { Share } from '@capacitor/share'
import { key } from './date'
import { snapshot, useStore } from './store'

const native = Capacitor.isNativePlatform()
export const tap = () => { if (!useStore.getState().prefs.haptics) return; if (native) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); else navigator.vibrate?.(6) }
export const thud = () => { if (!useStore.getState().prefs.haptics) return; if (native) void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}); else navigator.vibrate?.(22) }
export const buzz = () => { if (native) void Haptics.notification({ type: NotificationType.Success }).catch(() => {}); else navigator.vibrate?.([180, 80, 180]) }

/** Saves a JSON backup: share sheet on a phone, download in a browser. */
export async function exportBackup() {
  const name = `forge-backup-${key()}.json`, body = JSON.stringify(snapshot())
  if (native) {
    const f = await Filesystem.writeFile({ path: name, data: body, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: name, files: [f.uri] })
    return
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
