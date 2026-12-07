import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, nativeImage, Notification, powerMonitor, screen, Tray, shell } from 'electron'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Action, AppState } from '@shared/types'
import { dueAlerts, housekeeping, markAlerts, pendingTasks, reduce } from '@shared/logic'
import { autoBackup, backupDir, backupFileName, flushState, loadState, normalizeState, readBackupFile, saveState, writeBackupFile } from './store'
import { fetchDetail, fetchEvents } from './sync'
import { execFile } from 'node:child_process'

app.setName('Questlog')
// folder data alternatif (untuk uji coba tanpa menyentuh data asli)
if (process.env.QUESTLOG_USERDATA) app.setPath('userData', process.env.QUESTLOG_USERDATA)
if (process.platform === 'win32') app.setAppUserModelId(app.isPackaged ? 'com.questlog.app' : process.execPath)

const startHidden = process.argv.includes('--hidden')
let state: AppState
let win: BrowserWindow | null = null
let widget: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
let lastCount = 0
let startupNotified = false
let lastWakeNotify = 0

function resource(name: string) {
  return app.isPackaged ? join(process.resourcesPath, 'resources', name) : join(__dirname, '../../resources', name)
}

// ---------- Jendela ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#fbf3e4',
    icon: resource('icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#fbf3e4', symbolColor: '#2b2118', height: 44 },
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      backgroundThrottling: false
    }
  })

  win.on('ready-to-show', () => {
    if (!startHidden) win?.show()
  })
  win.on('close', (e) => {
    if (!quitting && state.settings.closeToTray) {
      e.preventDefault()
      win?.hide()
    }
  })
  guardLinks(win)
  loadRenderer(win)
}

/** Tautan https dibuka di browser; halaman aplikasi tidak boleh diganti. */
function guardLinks(w: BrowserWindow) {
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
  w.webContents.on('will-navigate', (e, url) => {
    if (url === w.webContents.getURL()) return
    e.preventDefault()
    if (url.startsWith('https://')) shell.openExternal(url)
  })
}

function loadRenderer(w: BrowserWindow, hash?: string) {
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) w.loadURL(process.env['ELECTRON_RENDERER_URL'] + (hash ? `#${hash}` : ''))
  else w.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
}

// ---------- Widget mini (selalu di atas) ----------
const WIDGET_W = 300
const WIDGET_H = 420
let boundsTimer: NodeJS.Timeout | null = null

function widgetStartBounds() {
  const b = state.settings.widgetBounds
  if (b) {
    const d = screen.getDisplayMatching(b).workArea
    const visible = b.x < d.x + d.width - 60 && b.x + b.width > d.x + 60 && b.y > d.y - 20 && b.y < d.y + d.height - 60
    if (visible) return b
  }
  const wa = screen.getPrimaryDisplay().workArea
  return { x: wa.x + wa.width - WIDGET_W - 16, y: wa.y + 64, width: WIDGET_W, height: WIDGET_H }
}

function openWidget() {
  if (widget) {
    widget.showInactive()
    return
  }
  widget = new BrowserWindow({
    ...widgetStartBounds(),
    minWidth: 240,
    minHeight: 160,
    maxWidth: 560,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: 'Questlog Mini',
    backgroundColor: '#fbf3e4',
    icon: resource('icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true
    }
  })
  // level "screen-saver" supaya tetap di atas game mode borderless/windowed
  widget.setAlwaysOnTop(true, 'screen-saver')
  guardLinks(widget)
  widget.once('ready-to-show', () => widget?.showInactive()) // jangan curi fokus dari game
  const saveBounds = () => {
    if (boundsTimer) clearTimeout(boundsTimer)
    boundsTimer = setTimeout(() => {
      if (widget && !widget.isDestroyed())
        commit(reduce(state, { type: 'settings/update', patch: { widgetBounds: widget.getBounds() } }, Date.now()))
    }, 600)
  }
  widget.on('moved', saveBounds)
  widget.on('resized', saveBounds)
  widget.on('closed', () => {
    widget = null
    refreshTrayMenu()
  })
  loadRenderer(widget, 'widget')
}

function setWidgetOpen(open: boolean) {
  if (open) openWidget()
  else widget?.close()
  if (state.settings.widgetOpen !== open) commit(reduce(state, { type: 'settings/update', patch: { widgetOpen: open } }, Date.now()))
  refreshTrayMenu()
}

// ---------- Hotkey global ----------
const hotkeyStatus: { main?: boolean; widget?: boolean } = {}

function toggleMain() {
  if (win && win.isVisible() && win.isFocused()) win.hide()
  else showWindow()
}

function registerHotkeys() {
  globalShortcut.unregisterAll()
  delete hotkeyStatus.main
  delete hotkeyStatus.widget
  const s = state.settings
  if (!s.hotkeyEnabled) return
  const reg = (accel: string, fn: () => void): boolean => {
    if (!accel) return false
    try {
      return globalShortcut.register(accel, fn)
    } catch {
      return false
    }
  }
  hotkeyStatus.main = reg(s.hotkeyMain, toggleMain)
  hotkeyStatus.widget = reg(s.hotkeyWidget, () => setWidgetOpen(!widget))
}

function showWindow() {
  if (!win) createWindow()
  if (win?.isMinimized()) win.restore()
  win?.show()
  win?.focus()
}

// ---------- Tray ----------
function createTray() {
  const img = nativeImage.createFromPath(resource('tray.png'))
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img)
  tray.setToolTip('Questlog')
  tray.on('click', showWindow)
  refreshTrayMenu()
}

function refreshTrayMenu() {
  if (!tray) return
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Buka Questlog', click: showWindow },
      { label: 'Widget mini', type: 'checkbox', checked: !!widget, click: () => setWidgetOpen(!widget) },
      { type: 'separator' },
      {
        label: 'Keluar',
        click: () => {
          quitting = true
          app.quit()
        }
      }
    ])
  )
}

// ---------- Notifikasi ----------
function notifyPending(force = false) {
  const count = pendingTasks(state, Date.now()).length
  if (count === 0 && !force) return false
  if (!Notification.isSupported()) return false
  const title = count > 0 ? `✉ ${count} tugas belum selesai` : '✉ Tes notifikasi Questlog'
  const body = count > 0 ? 'Ada tugas yang belum selesai' : 'Notifikasi sudah jalan. Semua tugas beres!'
  const icon = existsSync(envelopePath()) ? envelopePath() : resource('icon.png')
  const opts: Electron.NotificationConstructorOptions = { title, body, icon }
  if (process.platform === 'win32') {
    // scenario "reminder": tetap tampil & bisa tembus mode Jangan Ganggu (kalau pengingat diizinkan)
    opts.toastXml = `<toast scenario="reminder" activationType="foreground" launch="open">
  <visual><binding template="ToastGeneric">
    <text>${xmlEscape(title)}</text>
    <text>${xmlEscape(body)}</text>
    <image placement="appLogoOverride" src="${xmlEscape(pathToFileURL(icon).href)}"/>
  </binding></visual>
  <actions>
    <action content="Buka Questlog" arguments="open" activationType="foreground"/>
    <action content="Nanti" arguments="dismiss" activationType="system"/>
  </actions>
  <audio src="ms-winsoundevent:Notification.Reminder"/>
</toast>`
  }
  const n = new Notification(opts)
  liveNotifications.add(n) // simpan referensi supaya tidak hilang dibersihkan GC
  const drop = () => liveNotifications.delete(n)
  n.on('click', () => (showWindow(), drop()))
  n.on('action', () => (showWindow(), drop()))
  n.on('close', drop)
  n.on('failed', (_e, err) => (console.error('Notifikasi gagal:', err), drop()))
  n.show()
  return true
}

const liveNotifications = new Set<Notification>()
const envelopePath = () => join(app.getPath('userData'), 'notif-envelope.png')
const xmlEscape = (s: string) =>
  s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!)

// ---------- Sinkron event resmi ----------
let syncing = false
async function runSync(onlyGameId?: string) {
  if (syncing) return
  syncing = true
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

// ---------- State ----------
function broadcast() {
  win?.webContents.send('state:changed', state)
  if (widget && !widget.isDestroyed()) widget.webContents.send('state:changed', state)
}

function commit(next: AppState) {
  state = next
  saveState(state)
  broadcast()
}

function applyLoginItem() {
  // jangan daftarkan electron.exe versi dev atau sesi uji coba
  if (!app.isPackaged || process.env.QUESTLOG_USERDATA) return
  app.setLoginItemSettings({ openAtLogin: state.settings.launchAtLogin, args: ['--hidden'] })
}

let lastBackupDay = ''
function maybeAutoBackup() {
  if (!state.settings.autoBackup) return
  const day = new Date().toDateString()
  if (day === lastBackupDay) return
  lastBackupDay = day
  try {
    autoBackup(state)
  } catch (err) {
    console.error('Backup otomatis gagal', err)
  }
}

function tick() {
  const now = Date.now()
  maybeAutoBackup()
  const cleaned = housekeeping(state, now)
  if (cleaned) commit(cleaned)
  const keys = dueAlerts(state, now)
  if (keys.length > 0) {
    notifyPending()
    commit(markAlerts(state, keys, now))
  }
}

// ---------- Waktu bermain ----------
function tasklist(): Promise<string> {
  return new Promise((resolve) =>
    execFile('tasklist', ['/fo', 'csv', '/nh'], { windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, out) =>
      resolve(err ? '' : out)
    )
  )
}
const csvFields = (line: string) => [...line.matchAll(/"([^"]*)"/g)].map((m) => m[1])

let playBusy = false
/** Cek game yang sedang jalan tiap 30 detik, mulai/akhiri sesi otomatis, dan hitung waktu sesi yang berjalan. */
async function playTick() {
  if (playBusy || !state) return
  playBusy = true
  try {
    const watching = state.settings.playTracking && state.games.some((g) => !g.hidden && g.playExe?.length)
    let running: Set<string> | null = null
    if (watching) {
      const out = await tasklist()
      if (out) running = new Set(out.split(/\r?\n/).map((l) => (csvFields(l)[0] ?? '').toLowerCase()).filter(Boolean))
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

/** Jendela yang sedang terbuka, untuk memilih file game di form. */
const SKIP_EXE = /^(explorer|electron|questlog|applicationframehost|textinputhost|systemsettings|searchhost|startmenuexperiencehost|shellexperiencehost|lockapp|taskmgr|cmd|powershell|windowsterminal|conhost|nvidia.*|steamwebhelper)\.exe$/i
const windowList = () =>
  new Promise<string>((resolve) => {
    // Get-Process jauh lebih cepat (<1 dtk) daripada `tasklist /v` (bisa >1 menit)
    const ps =
      "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { $_.ProcessName + '|' + $_.MainWindowTitle }"
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 15000, maxBuffer: 4 * 1024 * 1024 }, (err, out) =>
      resolve(err && !out ? '' : String(out ?? ''))
    )
  })
ipcMain.handle('play:processes', async () => {
  const out = await windowList()
  const seen = new Map<string, string>()
  for (const line of out.split(/\r?\n/)) {
    const i = line.indexOf('|')
    if (i <= 0) continue
    const exe = line.slice(0, i).trim().toLowerCase() + '.exe'
    const title = line.slice(i + 1).trim()
    if (SKIP_EXE.test(exe) || !title) continue
    if (!seen.has(exe)) seen.set(exe, title)
  }
  return [...seen.entries()].map(([exe, title]) => ({ exe, title })).sort((a, b) => a.title.localeCompare(b.title))
})

// ---------- IPC ----------
ipcMain.handle('state:get', () => state)
ipcMain.handle('state:dispatch', (_e, action: Action) => {
  commit(reduce(state, action, Date.now()))
  if (action.type === 'settings/update' && 'launchAtLogin' in action.patch) applyLoginItem()
  if (action.type === 'game/update' && action.patch.sync) void runSync(action.id)
  if (action.type === 'settings/update') {
    const p = action.patch
    if ('hotkeyEnabled' in p || 'hotkeyMain' in p || 'hotkeyWidget' in p) registerHotkeys()
    if (p.autoChecklist) void runSync()
  }
  return state
})
ipcMain.handle('sync:now', async (_e, gameId?: string) => {
  await runSync(gameId)
  return state
})
ipcMain.on('open:notif-settings', () => shell.openExternal('ms-settings:notifications'))
ipcMain.on('badge:update', (_e, payload: { count: number; tray: string; envelope: string; overlay: string | null }) => {
  lastCount = payload.count
  const trayImg = nativeImage.createFromDataURL(payload.tray)
  try {
    writeFileSync(envelopePath(), nativeImage.createFromDataURL(payload.envelope).toPNG())
  } catch (err) {
    console.error('Gagal menyimpan ikon notifikasi', err)
  }
  tray?.setImage(trayImg)
  tray?.setToolTip(lastCount > 0 ? `Questlog · ${lastCount} tugas belum selesai` : 'Questlog · semua beres!')
  if (win) {
    win.setOverlayIcon(payload.overlay ? nativeImage.createFromDataURL(payload.overlay) : null, `${lastCount} tugas`)
  }
  if (!startupNotified) {
    startupNotified = true
    if (state.settings.notifyOnStartup) notifyPending()
  }
})
ipcMain.on('titlebar:color', (_e, c: { color: string; symbol: string }) => {
  try {
    win?.setTitleBarOverlay({ color: c.color, symbolColor: c.symbol, height: 44 })
  } catch {
    /* tidak didukung di semua platform */
  }
})
ipcMain.handle('notify:test', () => notifyPending(true))
ipcMain.on('widget:set', (_e, open: boolean) => setWidgetOpen(open))
ipcMain.on('window:show-main', () => showWindow())
ipcMain.handle('hotkey:status', () => ({ ...hotkeyStatus }))
ipcMain.handle('hotkey:pause', (_e, paused: boolean) => {
  // saat user merekam kombinasi baru, matikan dulu hotkey lama supaya tidak terpicu
  if (paused) globalShortcut.unregisterAll()
  else registerHotkeys()
})
// ---------- Backup, ekspor, impor ----------
let pendingImport: AppState | null = null
ipcMain.handle('data:export', async () => {
  const opts = {
    title: 'Ekspor data Questlog',
    defaultPath: join(app.getPath('documents'), backupFileName()),
    filters: [{ name: 'Backup Questlog', extensions: ['json'] }]
  }
  const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
  if (r.canceled || !r.filePath) return null
  writeBackupFile(r.filePath, state)
  return r.filePath
})
ipcMain.handle('data:import-pick', async () => {
  const opts = {
    title: 'Pilih file backup Questlog',
    defaultPath: app.getPath('documents'),
    filters: [{ name: 'Backup Questlog', extensions: ['json'] }],
    properties: ['openFile' as const]
  }
  const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
  if (r.canceled || !r.filePaths[0]) return null
  try {
    const { state: imported, exportedAt } = readBackupFile(r.filePaths[0])
    pendingImport = imported
    return {
      ok: true,
      summary: {
        file: r.filePaths[0],
        exportedAt,
        games: imported.games.filter((g) => !g.hidden).length,
        tasks: imported.tasks.filter((t) => !t.hidden && !(t.type === 'event' && t.endedAt)).length,
        history: imported.history?.length ?? 0
      }
    }
  } catch (err) {
    pendingImport = null
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
})
ipcMain.handle('data:import-apply', () => {
  if (!pendingImport) return false
  autoBackup(state, 'sebelum-impor') // jaga-jaga kalau salah pilih file
  const next = normalizeState(structuredClone(pendingImport))
  pendingImport = null
  commit(next)
  applyLoginItem()
  void runSync()
  return true
})
ipcMain.on('data:open-backups', () => {
  mkdirSync(backupDir(), { recursive: true })
  void shell.openPath(backupDir())
})

ipcMain.handle('event:detail', async (_e, taskId: string) => {
  const task = state.tasks.find((t) => t.id === taskId)
  if (!task || task.type !== 'event' || !task.source) return { ok: false, error: 'Event ini bukan dari pengumuman resmi.' }
  const game = state.games.find((g) => g.id === task.gameId)
  const region = game?.sync?.region ?? 'asia'
  try {
    const detail = await fetchDetail(task.source.provider, region, task.source.externalId)
    return detail ? { ok: true, detail } : { ok: false, error: 'Pengumuman ini sudah tidak tersedia di server.' }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
})

// ---------- Siklus aplikasi ----------
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', showWindow)

  app.whenReady().then(() => {
    state = loadState()
    const cleaned = housekeeping(state, Date.now())
    if (cleaned) state = cleaned
    saveState(state)
    Menu.setApplicationMenu(null)
    createTray()
    createWindow()
    applyLoginItem()
    registerHotkeys()
    if (state.settings.widgetOpen) openWidget()
    refreshTrayMenu()
    // sesi main yang tertinggal (aplikasi tertutup paksa) diakhiri
    for (const id of Object.keys(state.playLive)) state = reduce(state, { type: 'play/stop', gameId: id }, Date.now())
    setInterval(() => void playTick(), 30_000)
    setTimeout(() => void playTick(), 5_000)

    setInterval(tick, 30_000)
    setTimeout(tick, 4_000)
    setTimeout(() => void runSync(), 6_000)
    setInterval(() => void runSync(), 3 * 60 * 60_000)

    const onWake = () => {
      setTimeout(() => void runSync(), 15_000) // jaringan biasanya baru nyambung sesudah bangun
      if (!state.settings.notifyOnWake) return
      if (Date.now() - lastWakeNotify < 10 * 60_000) return
      lastWakeNotify = Date.now()
      setTimeout(() => notifyPending(), 3_000)
    }
    powerMonitor.on('suspend', () => {
      if (Object.keys(state.playLive).length > 0) commit(reduce(state, { type: 'play/flush' }, Date.now()))
    })
    powerMonitor.on('resume', onWake)
    powerMonitor.on('unlock-screen', onWake)
  })

  app.on('before-quit', () => {
    quitting = true
    let s = state
    for (const id of Object.keys(s.playLive)) s = reduce(s, { type: 'play/stop', gameId: id }, Date.now())
    if (s !== state) {
      state = s
      saveState(s)
    }
    flushState()
  })
  app.on('will-quit', () => globalShortcut.unregisterAll())
  app.on('window-all-closed', () => {
    // tetap hidup di tray
  })
}
