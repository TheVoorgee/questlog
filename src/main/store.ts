import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppState } from '@shared/types'
import { DEFAULT_SETTINGS, PLAY_EXE, PRESETS, STATE_VERSION, defaultSync, initialState } from '@shared/presets'

const dir = () => app.getPath('userData')
const file = () => join(dir(), 'questlog-data.json')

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

export function loadState(): AppState {
  const now = Date.now()
  try {
    if (existsSync(file())) return normalizeState(JSON.parse(readFileSync(file(), 'utf8')) as AppState, now)
  } catch (err) {
    console.error('Gagal membaca data, memakai cadangan', err)
    try {
      const bak = file() + '.bak'
      if (existsSync(bak)) return normalizeState(JSON.parse(readFileSync(bak, 'utf8')), now)
    } catch {
      /* abaikan */
    }
  }
  return initialState(now)
}

// ---------- Backup & ekspor ----------
export const backupDir = () => join(dir(), 'backups')
const KEEP_AUTO = 7
const ymd = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const backupFileName = (now = Date.now()) => `questlog-backup-${ymd(now)}.json`

export function writeBackupFile(path: string, state: AppState) {
  const payload = { app: 'questlog', format: 1, exportedAt: Date.now(), state }
  writeFileSync(path, JSON.stringify(payload), 'utf8')
}

/** Baca file backup (format bungkus Questlog atau isi questlog-data.json langsung). */
export function readBackupFile(path: string): { state: AppState; exportedAt?: number } {
  const json = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  const st = (json?.app === 'questlog' ? json.state : json) as AppState
  if (!st || typeof st !== 'object' || !Array.isArray(st.games) || !Array.isArray(st.tasks))
    throw new Error('File ini bukan backup Questlog.')
  if (st.games.some((g) => typeof g?.id !== 'string' || typeof g?.name !== 'string')) throw new Error('Data game di file rusak.')
  if (st.tasks.some((t) => typeof t?.id !== 'string' || !['reset', 'event', 'harvest'].includes(t?.type))) throw new Error('Data tugas di file rusak.')
  return { state: st, exportedAt: json?.app === 'questlog' ? json.exportedAt : undefined }
}

/** Salinan otomatis, maksimal satu per hari; simpan 7 terakhir. */
export function autoBackup(state: AppState, label?: string): string | null {
  const now = Date.now()
  mkdirSync(backupDir(), { recursive: true })
  const name = label ? `questlog-${label}-${ymd(now)}-${now}.json` : `questlog-auto-${ymd(now)}.json`
  const path = join(backupDir(), name)
  if (!label && existsSync(path)) return null
  writeBackupFile(path, state)
  const autos = readdirSync(backupDir())
    .filter((f) => /^questlog-auto-\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
  for (const f of autos.slice(0, Math.max(0, autos.length - KEEP_AUTO))) unlinkSync(join(backupDir(), f))
  return path
}

let saveTimer: NodeJS.Timeout | null = null
let pending: AppState | null = null

function writeNow(state: AppState) {
  if (!existsSync(dir())) mkdirSync(dir(), { recursive: true })
  const tmp = file() + '.tmp'
  writeFileSync(tmp, JSON.stringify(state), 'utf8')
  if (existsSync(file())) copyFileSync(file(), file() + '.bak')
  renameSync(tmp, file())
}

/** Simpan dengan jeda singkat supaya tidak menulis disk terlalu sering. */
export function saveState(state: AppState) {
  pending = state
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    if (pending) writeNow(pending)
    pending = null
  }, 300)
}

export function flushState() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  if (pending) writeNow(pending)
  pending = null
}
