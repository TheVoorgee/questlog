// window.questlog versi Tauri: setiap permintaan diteruskan ke jendela core lewat event.
import { emitTo, listen } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import type { AppState } from '@shared/types'
import type { QuestlogApi } from '../preload'
import type { WindowControls } from '../renderer/src/api'
import type { RpcReply, RpcRequest } from './rpc'

const me = getCurrentWebviewWindow()
const label = me.label
let seq = 0
const waiting = new Map<string, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()

const replyReady = listen<RpcReply>('rpc:reply', (e) => {
  const r = e.payload
  if (r.to !== label) return
  const w = waiting.get(r.id)
  if (!w) return
  waiting.delete(r.id)
  if (r.ok) w.resolve(r.result)
  else w.reject(new Error(r.error))
})

async function call<T>(method: string, ...args: unknown[]): Promise<T> {
  await replyReady
  const id = `${label}-${Date.now().toString(36)}-${++seq}`
  const req: RpcRequest = { id, from: label, method, args }
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve: resolve as (v: unknown) => void, reject })
    void emitTo('core', 'rpc', req)
  })
}

const win: WindowControls = {
  minimize: () => void me.minimize(),
  toggleMaximize: () => void me.toggleMaximize(),
  close: () => void me.close()
}

const api: QuestlogApi & { win: WindowControls; openExternal: (url: string) => Promise<void> } = {
  getState: () => call('getState'),
  dispatch: (action) => call('dispatch', action),
  onState: (cb) => {
    const off = listen<AppState>('state:changed', (e) => cb(e.payload))
    return () => void off.then((f) => f())
  },
  updateBadge: () => {}, // ikon tray dihitung oleh core
  setTitlebar: () => {}, // tombol jendela digambar sendiri (lihat WindowControls)
  testNotify: () => call('testNotify'),
  openNotifSettings: () => void call('openNotifSettings'),
  syncNow: (gameId) => call('syncNow', gameId),
  getEventDetail: (taskId) => call('getEventDetail', taskId),
  exportData: () => call('exportData'),
  pickImport: () => call('pickImport'),
  applyImport: () => call('applyImport'),
  openBackups: () => void call('openBackups'),
  setWidget: (open) => void call('setWidget', open),
  showMain: () => void call('showMain'),
  hotkeyStatus: () => call('hotkeyStatus'),
  pauseHotkeys: (paused) => call('pauseHotkeys', paused),
  playProcesses: () => call('playProcesses'),
  openExternal: (url) => call('openExternal', url),
  win
}

window.questlog = api

// Tautan https dibuka di browser, bukan di jendela aplikasi.
window.open = ((url?: string | URL) => {
  const u = String(url ?? '')
  if (/^https:\/\//i.test(u)) void api.openExternal(u)
  return null
}) as typeof window.open
document.addEventListener(
  'click',
  (e) => {
    const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null
    if (!a) return
    const href = a.getAttribute('href') ?? ''
    if (/^https:\/\//i.test(href)) {
      e.preventDefault()
      void api.openExternal(href)
    }
  },
  true
)
