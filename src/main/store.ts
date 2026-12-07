import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppState } from '@shared/types'
import { initialState } from '@shared/presets'
import { backupFileName, backupPayload, normalizeState, parseBackup, ymd } from '@shared/normalize'

export { backupFileName, normalizeState }

const dir = () => app.getPath('userData')
const file = () => join(dir(), 'questlog-data.json')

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

export function writeBackupFile(path: string, state: AppState) {
  writeFileSync(path, backupPayload(state), 'utf8')
}

/** Baca file backup (format bungkus Questlog atau isi questlog-data.json langsung). */
export function readBackupFile(path: string): { state: AppState; exportedAt?: number } {
  return parseBackup(readFileSync(path, 'utf8'))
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
