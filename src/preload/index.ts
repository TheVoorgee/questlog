import { contextBridge, ipcRenderer } from 'electron'
import type { Action, AppState, EventDetail } from '../shared/types'

const api = {
  getState: (): Promise<AppState> => ipcRenderer.invoke('state:get'),
  dispatch: (action: Action): Promise<AppState> => ipcRenderer.invoke('state:dispatch', action),
  onState: (cb: (s: AppState) => void): (() => void) => {
    const listener = (_e: unknown, s: AppState) => cb(s)
    ipcRenderer.on('state:changed', listener)
    return () => {
      ipcRenderer.removeListener('state:changed', listener)
    }
  },
  updateBadge: (payload: { count: number; tray: string; envelope: string; overlay: string | null }) =>
    ipcRenderer.send('badge:update', payload),
  setTitlebar: (color: string, symbol: string) => ipcRenderer.send('titlebar:color', { color, symbol }),
  testNotify: (): Promise<boolean> => ipcRenderer.invoke('notify:test'),
  openNotifSettings: () => ipcRenderer.send('open:notif-settings'),
  syncNow: (gameId?: string): Promise<AppState> => ipcRenderer.invoke('sync:now', gameId),
  getEventDetail: (taskId: string): Promise<{ ok: true; detail: EventDetail } | { ok: false; error: string }> =>
    ipcRenderer.invoke('event:detail', taskId),
  exportData: (): Promise<string | null> => ipcRenderer.invoke('data:export'),
  pickImport: (): Promise<
    | null
    | { ok: true; summary: { file: string; exportedAt?: number; games: number; tasks: number; history: number } }
    | { ok: false; error: string }
  > => ipcRenderer.invoke('data:import-pick'),
  applyImport: (): Promise<boolean> => ipcRenderer.invoke('data:import-apply'),
  openBackups: () => ipcRenderer.send('data:open-backups'),
  setWidget: (open: boolean) => ipcRenderer.send('widget:set', open),
  showMain: () => ipcRenderer.send('window:show-main'),
  hotkeyStatus: (): Promise<{ main?: boolean; widget?: boolean }> => ipcRenderer.invoke('hotkey:status'),
  pauseHotkeys: (paused: boolean): Promise<void> => ipcRenderer.invoke('hotkey:pause', paused),
  playProcesses: (): Promise<{ exe: string; title: string }[]> => ipcRenderer.invoke('play:processes')
}

contextBridge.exposeInMainWorld('questlog', api)

export type QuestlogApi = typeof api
