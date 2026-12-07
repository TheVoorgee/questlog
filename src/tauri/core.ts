// "Mesin" Questlog versi Tauri. Berjalan di jendela tersembunyi "core" dan memegang data aplikasi.
// Jendela utama & widget meminta/ mengubah data lewat event (lihat client.ts).
import '@fontsource/fredoka/700.css' // angka di ikon tray
import { invoke } from '@tauri-apps/api/core'
import { emit, emitTo, listen } from '@tauri-apps/api/event'
import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import type { Action, AppState } from '@shared/types'
import { dueAlerts, housekeeping, markAlerts, pendingTasks, reduce } from '@shared/logic'
import { initialState } from '@shared/presets'
import { backupFileName, backupPayload, importSummary, normalizeState, parseBackup, ymd } from '@shared/normalize'
import { fetchDetail, fetchEvents } from '../main/sync'
import { setHttpFetch } from '../main/net'
import { pushBadge } from '../renderer/src/badge'
import type { RpcRequest, RpcReply } from './rpc'

// Scraper di Tauri mengambil data lewat Rust (plugin-http) supaya tidak kena CORS.
// Jangan timpa window.fetch: IPC Tauri sendiri memakainya.
setHttpFetch(tauriFetch as typeof fetch)
// badge.ts mengirim gambar lewat window.questlog.updateBadge
;(window as unknown as { questlog: unknown }).questlog = {
  updateBadge: (p: { count: number; tray: string; envelope: string; overlay: string | null }) => void invoke('set_badge', p)
}

let state: AppState
let widgetOpen = false
let hotkeyStatus: { main?: boolean; widget?: boolean } = {}

// ---------- Simpan ----------
let saveTimer: ReturnType<typeof setTimeout> | null = null
function saveSoon() {
  if (saveTimer) return
  saveTimer = setTimeout(() => void saveNow(), 300)
}
async function saveNow() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  try {
    await invoke('store_save', { json: JSON.stringify(state) })
  } catch (err) {
    console.error('Gagal menyimpan data', err)
  }
}

function commit(next: AppState) {
  state = next
  saveSoon()
  void emit('state:changed', state)
  void refreshBadge()
}

const refreshBadge = (force = false) => pushBadge(pendingTasks(state, Date.now()).length, force)

// ---------- Notifikasi ----------
async function notifyPending(force = false): Promise<boolean> {
  const count = pendingTasks(state, Date.now()).length
  if (count === 0 && !force) return false
  await refreshBadge() // pastikan ikon amplop terbaru sudah tersimpan
  const title = count > 0 ? `✉ ${count} tugas belum selesai` : '✉ Tes notifikasi Questlog'
  const body = count > 0 ? 'Ada tugas yang belum selesai' : 'Notifikasi sudah jalan. Semua tugas beres!'
  return invoke<boolean>('notify', { title, body })
}

// ---------- Sinkron event ----------
let syncing = false
let lastSync = 0
async function runSync(onlyGameId?: string) {
  if (syncing) return
  syncing = true
  if (!onlyGameId) lastSync = Date.now()
  try {
    const games = state.games.filter((g) => g.sync?.enabled && !g.hidden && (!onlyGameId || g.id === onlyGameId))
    for (const g of games) {
      try {
        const events = await fetchEvents(g.sync!)
        commit(reduce(state, { type: 'sync/apply', gameId: g.id, events }, Date.now()))
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        commit(reduce(state, { type: 'sync/apply', gameId: g.id, events: [], error: msg }, Date.now()))
      }
    }
  } finally {
    syncing = false
  }
}

// ---------- Backup ----------
let lastBackupDay = ''
async function maybeAutoBackup() {
  if (!state.settings.autoBackup) return
  const day = new Date().toDateString()
  if (day === lastBackupDay) return
  lastBackupDay = day
  try {
    await invoke('backup_write', { name: `questlog-auto-${ymd(Date.now())}.json`, json: backupPayload(state), overwrite: false })
    await invoke('backup_prune', { keep: 7 })
  } catch (err) {
    console.error('Backup otomatis gagal', err)
  }
}

// ---------- Waktu bermain ----------
let playBusy = false
async function playTick() {
  if (playBusy) return
  playBusy = true
  try {
    const watching = state.settings.playTracking && state.games.some((g) => !g.hidden && g.playExe?.length)
    let running: Set<string> | null = null
    if (watching) {
      const list = await invoke<string[]>('list_processes').catch(() => [] as string[])
      if (list.length) running = new Set(list)
    }
    const now = Date.now()
    let next = state
    if (running) {
      for (const g of state.games) {
        const on = !g.hidden && (g.playExe ?? []).some((e) => running!.has(e))
        const live = next.playLive[g.id]
        if (on && !live) next = reduce(next, { type: 'play/start', gameId: g.id, source: 'auto' }, now)
        else if (!on && live?.source === 'auto') next = reduce(next, { type: 'play/stop', gameId: g.id }, now)
      }
    } else if (!state.settings.playTracking) {
      for (const [id, live] of Object.entries(next.playLive)) if (live.source === 'auto') next = reduce(next, { type: 'play/stop', gameId: id }, now)
    }
    if (Object.keys(next.playLive).length > 0) next = reduce(next, { type: 'play/flush' }, now)
    if (next !== state) commit(next)
  } finally {
    playBusy = false
  }
}

const SKIP_EXE =
  /^(explorer|questlog|applicationframehost|textinputhost|systemsettings|searchhost|startmenuexperiencehost|shellexperiencehost|lockapp|taskmgr|cmd|powershell|windowsterminal|conhost|nvidia.*|steamwebhelper|msedgewebview2)\.exe$/i
async function playProcesses() {
  const wins = await invoke<{ exe: string; title: string }[]>('list_windows')
  const seen = new Map<string, string>()
  for (const w of wins) {
    if (!w.exe.endsWith('.exe') || SKIP_EXE.test(w.exe) || !w.title.trim()) continue
    if (!seen.has(w.exe)) seen.set(w.exe, w.title.trim())
  }
  return [...seen.entries()].map(([exe, title]) => ({ exe, title })).sort((a, b) => a.title.localeCompare(b.title))
}

// ---------- Jadwal ----------
let lastTick = Date.now()
let lastWakeNotify = 0
function tick() {
  const now = Date.now()
  // detak terlambat jauh = laptop baru bangun dari tidur
  const woke = now - lastTick > 150_000
  lastTick = now
  void maybeAutoBackup()
  const cleaned = housekeeping(state, now)
  if (cleaned) commit(cleaned)
  const keys = dueAlerts(state, now)
  if (keys.length > 0) {
    void notifyPending()
    commit(markAlerts(state, keys, now))
  }
  void refreshBadge()
  void playTick()
  if (woke) onWake()
  else if (now - lastSync > 3 * 60 * 60_000) void runSync()
}

function onWake() {
  setTimeout(() => void runSync(), 15_000) // jaringan biasanya baru nyambung sesudah bangun
  if (!state.settings.notifyOnWake) return
  if (Date.now() - lastWakeNotify < 10 * 60_000) return
  lastWakeNotify = Date.now()
  setTimeout(() => void notifyPending(), 3_000)
}

// ---------- Pengaturan yang menyentuh sistem ----------
async function applyHotkeys() {
  const s = state.settings
  hotkeyStatus = await invoke('hotkeys_set', { enabled: s.hotkeyEnabled, main: s.hotkeyMain, widget: s.hotkeyWidget })
}
const applyFlags = () => invoke('set_flags', { closeToTray: state.settings.closeToTray })
const applyAutostart = () => invoke('set_autostart', { enabled: state.settings.launchAtLogin })

async function setWidget(open: boolean) {
  widgetOpen = open
  await invoke('widget_set', { open, bounds: state.settings.widgetBounds ?? null })
  if (state.settings.widgetOpen !== open) commit(reduce(state, { type: 'settings/update', patch: { widgetOpen: open } }, Date.now()))
}

// ---------- Impor ----------
let pendingImport: AppState | null = null

// ---------- Permintaan dari jendela lain ----------
type Handler = (...args: never[]) => unknown
const methods: Record<string, Handler> = {
  getState: () => state,
  dispatch: (action: Action) => {
    commit(reduce(state, action, Date.now()))
    if (action.type === 'settings/update') {
      const p = action.patch
      if ('launchAtLogin' in p) void applyAutostart()
      if ('closeToTray' in p) void applyFlags()
      if ('hotkeyEnabled' in p || 'hotkeyMain' in p || 'hotkeyWidget' in p) void applyHotkeys()
      if (p.autoChecklist) void runSync()
    }
    if (action.type === 'game/update' && action.patch.sync) void runSync(action.id)
    return state
  },
  syncNow: async (gameId?: string) => {
    await runSync(gameId)
    return state
  },
  getEventDetail: async (taskId: string) => {
    const task = state.tasks.find((t) => t.id === taskId)
    if (!task || task.type !== 'event' || !task.source) return { ok: false, error: 'Event ini bukan dari pengumuman resmi.' }
    const game = state.games.find((g) => g.id === task.gameId)
    try {
      const detail = await fetchDetail(task.source.provider, game?.sync?.region ?? 'asia', task.source.externalId)
      return detail ? { ok: true, detail } : { ok: false, error: 'Pengumuman ini sudah tidak tersedia di server.' }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  },
  testNotify: () => notifyPending(true),
  openNotifSettings: () => invoke('open_external', { url: 'ms-settings:notifications' }),
  openExternal: (url: string) => invoke('open_external', { url }),
  exportData: () => invoke<string | null>('export_data', { json: backupPayload(state), defaultName: backupFileName() }),
  pickImport: async () => {
    const picked = await invoke<{ path: string; content: string } | null>('import_pick').catch((e) => {
      throw new Error(String(e))
    })
    if (!picked) return null
    try {
      const { state: imported, exportedAt } = parseBackup(picked.content)
      pendingImport = imported
      return { ok: true, summary: { file: picked.path, exportedAt, ...importSummary(imported) } }
    } catch (err) {
      pendingImport = null
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  },
  applyImport: async () => {
    if (!pendingImport) return false
    const now = Date.now()
    // jaga-jaga kalau salah pilih file
    await invoke('backup_write', { name: `questlog-sebelum-impor-${ymd(now)}-${now}.json`, json: backupPayload(state), overwrite: true })
    const next = normalizeState(structuredClone(pendingImport))
    pendingImport = null
    commit(next)
    void applyAutostart()
    void applyFlags()
    void applyHotkeys()
    void runSync()
    return true
  },
  openBackups: () => invoke('open_backups'),
  setWidget: (open: boolean) => setWidget(open),
  showMain: () => invoke('show_main_cmd'),
  hotkeyStatus: () => ({ ...hotkeyStatus }),
  pauseHotkeys: async (paused: boolean) => {
    if (paused) await invoke('hotkeys_pause', { paused: true })
    else await applyHotkeys()
  },
  playProcesses: () => playProcesses()
}

async function onRpc(req: RpcRequest) {
  let reply: RpcReply
  try {
    const fn = methods[req.method]
    if (!fn) throw new Error(`Perintah tidak dikenal: ${req.method}`)
    reply = { id: req.id, to: req.from, ok: true, result: await (fn as (...a: unknown[]) => unknown)(...req.args) }
  } catch (err) {
    reply = { id: req.id, to: req.from, ok: false, error: err instanceof Error ? err.message : String(err) }
  }
  await emitTo(req.from, 'rpc:reply', reply)
}

// ---------- Keluar ----------
async function quit() {
  let s = state
  for (const id of Object.keys(s.playLive)) s = reduce(s, { type: 'play/stop', gameId: id }, Date.now())
  state = s
  await saveNow()
  await invoke('app_exit')
}

// ---------- Mulai ----------
async function loadState(): Promise<AppState> {
  const now = Date.now()
  const { main, bak } = await invoke<{ main: string | null; bak: string | null }>('store_load')
  for (const text of [main, bak]) {
    if (!text) continue
    try {
      return normalizeState(JSON.parse(text) as AppState, now)
    } catch (err) {
      console.error('Gagal membaca data, mencoba cadangan', err)
    }
  }
  return initialState(now)
}

async function start() {
  state = await loadState()
  const cleaned = housekeeping(state, Date.now())
  if (cleaned) state = cleaned
  // sesi main yang tertinggal (aplikasi tertutup paksa) diakhiri
  for (const id of Object.keys(state.playLive)) state = reduce(state, { type: 'play/stop', gameId: id }, Date.now())
  await saveNow()

  await listen<RpcRequest>('rpc', (e) => void onRpc(e.payload))
  await listen('tick', () => tick())
  await listen('tray:widget', () => void setWidget(!widgetOpen))
  await listen('hotkey:widget', () => void setWidget(!widgetOpen))
  await listen('widget:closed', () => {
    widgetOpen = false
    if (state.settings.widgetOpen) commit(reduce(state, { type: 'settings/update', patch: { widgetOpen: false } }, Date.now()))
  })
  let boundsTimer: ReturnType<typeof setTimeout> | null = null
  await listen<{ x: number; y: number; width: number; height: number }>('widget:bounds', (e) => {
    if (boundsTimer) clearTimeout(boundsTimer)
    boundsTimer = setTimeout(() => {
      const b = e.payload
      const r = { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }
      commit(reduce(state, { type: 'settings/update', patch: { widgetBounds: r } }, Date.now()))
    }, 600)
  })
  await listen('app:quit', () => void quit())

  await applyFlags()
  await applyHotkeys().catch(() => {})
  void applyAutostart()
  await invoke('core_started')
  if (state.settings.widgetOpen) void setWidget(true)

  await document.fonts.load('700 20px Fredoka').catch(() => {})
  await refreshBadge(true)
  if (state.settings.notifyOnStartup) setTimeout(() => void notifyPending(), 2_000)
  setTimeout(() => tick(), 4_000)
  setTimeout(() => void runSync(), 6_000)
}

void start()
