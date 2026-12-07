import { useEffect, useState } from 'react'
import type { Action, AppState } from '@shared/types'
import type { QuestlogApi } from '../../preload'

/** Tombol jendela buatan sendiri (versi Tauri; Electron memakai tombol bawaan Windows). */
export interface WindowControls {
  minimize: () => void
  toggleMaximize: () => void
  close: () => void
}

declare global {
  interface Window {
    questlog: QuestlogApi & { win?: WindowControls }
  }
}

export const api = window.questlog

export function useAppState(): AppState | null {
  const [state, setState] = useState<AppState | null>(null)
  useEffect(() => {
    let alive = true
    api.getState().then((s) => alive && setState(s))
    const off = api.onState((s) => setState(s))
    return () => {
      alive = false
      off()
    }
  }, [])
  return state
}

export const dispatch = (a: Action) => api.dispatch(a)

/** Jam yang berdetak supaya hitung mundur ikut jalan. */
export function useNow(intervalMs = 5000): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
