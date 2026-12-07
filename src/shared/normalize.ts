// Fungsi data murni yang dipakai versi Electron dan Tauri.
import type { AppState } from './types'
import { DEFAULT_SETTINGS, PLAY_EXE, PRESETS, STATE_VERSION, defaultSync, initialState } from './presets'

/** Lengkapi data lama/impor dengan field & game bawaan versi terbaru. */
export function normalizeState(raw: AppState, now = Date.now()): AppState {
  raw.settings = { ...DEFAULT_SETTINGS, ...raw.settings }
  raw.streaks ??= {}
  raw.sentAlerts ??= {}
  raw.history ??= []
  raw.tasks ??= []
  raw.games ??= []
  raw.syncStatus ??= {}
  raw.playtime ??= {}
  raw.playLive ??= {}
  for (const g of raw.games) {
    if (g.builtin && !g.sync) g.sync = defaultSync(g.id)
    // sekali saja: isi file game bawaan (kalau user mengosongkannya, tetap kosong)
    if (g.builtin && g.playExe === undefined) g.playExe = PLAY_EXE[g.id] ?? []
  }
  // v2: jam reset bawaan 7DS (07:00 → 14:00 WIB) dan Petit Planet (03:00 → 05:00 WIB) keliru.
  // Hanya diubah kalau masih nilai bawaan lama, supaya pilihan user sendiri tidak tertimpa.
  if ((raw.version ?? 1) < 2) {
    const fix: Record<string, [number, number]> = { '7ds': [7, 14], petit: [3, 5] }
    for (const g of raw.games) {
      const f = g.builtin ? fix[g.id] : undefined
      if (f && g.resetHour === f[0] && (g.resetMinute ?? 0) === 0) g.resetHour = f[1]
    }
  }
  raw.version = Math.max(raw.version ?? 1, STATE_VERSION)
  // game bawaan yang belum ada (misal baru ditambahkan di versi baru)
  const base = initialState(now)
  for (const p of PRESETS) {
    if (!raw.games.some((g) => g.id === p.id)) {
      const g = base.games.find((x) => x.id === p.id)
      if (g) raw.games.push({ ...g, order: raw.games.length })
    }
  }
  return raw
}

export const ymd = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const backupFileName = (now = Date.now()) => `questlog-backup-${ymd(now)}.json`

/** Isi file backup (format bungkus Questlog). */
export const backupPayload = (state: AppState, now = Date.now()) => JSON.stringify({ app: 'questlog', format: 1, exportedAt: now, state })

/** Baca isi file backup (format bungkus Questlog atau isi questlog-data.json langsung). */
export function parseBackup(text: string): { state: AppState; exportedAt?: number } {
  const json = JSON.parse(text.replace(/^﻿/, ''))
  const st = (json?.app === 'questlog' ? json.state : json) as AppState
  if (!st || typeof st !== 'object' || !Array.isArray(st.games) || !Array.isArray(st.tasks))
    throw new Error('File ini bukan backup Questlog.')
  if (st.games.some((g) => typeof g?.id !== 'string' || typeof g?.name !== 'string')) throw new Error('Data game di file rusak.')
  if (st.tasks.some((t) => typeof t?.id !== 'string' || !['reset', 'event', 'harvest'].includes(t?.type))) throw new Error('Data tugas di file rusak.')
  return { state: st, exportedAt: json?.app === 'questlog' ? json.exportedAt : undefined }
}

/** Ringkasan isi backup untuk ditampilkan sebelum impor. */
export function importSummary(st: AppState) {
  return {
    games: st.games.filter((g) => !g.hidden).length,
    tasks: st.tasks.filter((t) => !t.hidden && !(t.type === 'event' && t.endedAt)).length,
    history: st.history?.length ?? 0
  }
}
