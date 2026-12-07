// Tipe data utama Questlog

export type TaskType = 'reset' | 'event' | 'harvest'
export type ResetPeriod = 'daily' | 'weekly' | 'monthly'

export interface GameTheme {
  main: string // warna utama (tombol, aksen kuat)
  soft: string // warna lembut (kartu, highlight)
  bg: string // latar halaman
  accent: string // warna pendamping
}

export interface Game {
  id: string
  name: string
  theme: GameTheme
  /** 'builtin:<key>' untuk maskot bawaan, atau data URL gambar upload */
  icon: string
  resetHour: number // jam reset harian (waktu lokal PC)
  resetMinute: number
  weeklyResetDay: number // 0 = Minggu ... 1 = Senin
  hidden: boolean
  builtin: boolean
  order: number
  createdAt: number
  /** sinkron event otomatis dari pengumuman resmi (hanya game yang didukung) */
  sync?: GameSync
  /** nama file proses game (huruf kecil, mis. "genshinimpact.exe") untuk deteksi waktu bermain */
  playExe?: string[]
}

/** Total waktu bermain satu game */
export interface PlayStats {
  /** milidetik */
  total: number
  /** "YYYY-MM-DD" (tanggal lokal) → milidetik */
  days: Record<string, number>
  /** sesi terpanjang (ms) */
  longest: number
  sessions: number
  first?: number
  last?: number
}

/** Sesi main yang sedang berjalan */
export interface PlaySession {
  startedAt: number
  /** sudah dihitung sampai waktu ini */
  countedTo: number
  /** panjang sesi yang sudah dihitung (ms) */
  ms: number
  source: 'auto' | 'manual'
}

export type SyncProvider = 'genshin' | 'hsr' | 'zzz' | 'uma' | 'ba' | 'petit' | '7ds' | 'wuwa' | 'hi3' | 'ptcgp' | 'pogo' | 'fgo'
export type SyncRegion = 'asia' | 'america' | 'europe' | 'tw'

export interface GameSync {
  provider: SyncProvider
  enabled: boolean
  region: SyncRegion
  includeBanners: boolean
}

export interface SyncStatus {
  lastSync?: number
  lastError?: string
  /** id event resmi yang sudah pernah diimpor (supaya yang di-done/dihapus tidak muncul lagi) */
  seen: string[]
}

export interface RemoteEvent {
  externalId: string
  title: string
  start: number
  end: number
  banner: boolean
  /** catatan singkat di kartu, mis. "Jam perkiraan" */
  note?: string
}

/** Isi detail pengumuman resmi (HTML mentah, disanitasi di tampilan). */
export interface EventDetail {
  title: string
  banner?: string
  html: string
  /** halaman sumber untuk dibuka di browser */
  link?: string
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

interface TaskBase {
  id: string
  gameId: string
  title: string
  note?: string
  createdAt: number
  hidden: boolean
  hiddenAt?: number
}

export interface ResetTask extends TaskBase {
  type: 'reset'
  period: ResetPeriod
  lastDoneAt?: number
  /** jam reset sendiri, kalau berbeda dari jam reset game */
  resetAt?: { hour: number; minute: number }
}

export interface EventTask extends TaskBase {
  type: 'event'
  deadline: number
  checklist: ChecklistItem[]
  /** terisi kalau sudah di-done atau kedaluwarsa → pindah ke riwayat */
  endedAt?: number
  endReason?: 'done' | 'expired'
  /** terisi kalau event diimpor otomatis */
  source?: { provider: SyncProvider; externalId: string; banner?: boolean; start?: number; autoChecklist?: boolean }
}

export interface HarvestTask extends TaskBase {
  type: 'harvest'
  durationMinutes: number
  /** awal siklus sekarang (waktu tanam / terakhir done) */
  cycleStart: number
  harvestCount: number
}

export type Task = ResetTask | EventTask | HarvestTask

export type HistoryKind = 'done' | 'event-done' | 'event-expired' | 'harvest' | 'hidden'

export interface HistoryEntry {
  id: string
  at: number
  gameId: string
  taskId: string
  taskType: TaskType
  title: string
  kind: HistoryKind
  detail?: string
  /** untuk event: berapa checklist yang dicentang dari total */
  checked?: number
  total?: number
}

export interface StreakInfo {
  current: number
  best: number
  /** kunci "hari game" terakhir yang semua daily-nya beres, format YYYY-MM-DD */
  lastCompleteDay?: string
  perfectDays: number
}

export interface Settings {
  launchAtLogin: boolean
  notifyOnStartup: boolean
  notifyOnWake: boolean
  notifyBeforeReset: boolean
  beforeResetHours: number
  notifyBeforeEvent: boolean
  beforeEventHours: number
  notifyHarvestReady: boolean
  closeToTray: boolean
  appearance: 'light' | 'dark' | 'system'
  musicVolume: number
  /** salinan otomatis harian ke folder backups */
  autoBackup: boolean
  /** event otomatis langsung dapat checklist Day 1…N */
  autoChecklist: boolean
  widgetOpen: boolean
  widgetBounds?: { x: number; y: number; width: number; height: number }
  hotkeyEnabled: boolean
  hotkeyMain: string
  hotkeyWidget: string
  /** deteksi otomatis game yang sedang jalan */
  playTracking: boolean
}

export interface AppState {
  /** 1 = awal, 2 = jam reset 7DS & Petit Planet diperbaiki */
  version: number
  games: Game[]
  tasks: Task[]
  history: HistoryEntry[]
  streaks: Record<string, StreakInfo>
  settings: Settings
  /** kunci notifikasi yang sudah dikirim, supaya tidak spam */
  sentAlerts: Record<string, number>
  syncStatus: Record<string, SyncStatus>
  playtime: Record<string, PlayStats>
  playLive: Record<string, PlaySession>
}

// ---- Aksi yang dikirim dari tampilan ke proses utama ----
export type Action =
  | { type: 'game/add'; game: Omit<Game, 'id' | 'createdAt' | 'order' | 'hidden' | 'builtin'> }
  | { type: 'game/update'; id: string; patch: Partial<Game> }
  | { type: 'game/hide'; id: string; hidden: boolean }
  | { type: 'game/delete'; id: string }
  | { type: 'task/add'; task: NewTask }
  | { type: 'task/update'; id: string; patch: Partial<Task> }
  | { type: 'task/done'; id: string }
  | { type: 'task/hide'; id: string; hidden: boolean }
  | { type: 'task/delete'; id: string }
  | { type: 'event/check'; id: string; itemId: string; done: boolean }
  | { type: 'settings/update'; patch: Partial<Settings> }
  | { type: 'sync/apply'; gameId: string; events: RemoteEvent[]; error?: string }
  | { type: 'play/start'; gameId: string; source: PlaySession['source'] }
  | { type: 'play/stop'; gameId: string }
  /** hitung waktu sesi berjalan sampai sekarang (dipanggil berkala oleh proses utama) */
  | { type: 'play/flush' }
  /** tambah/kurangi waktu manual, mis. main di HP */
  | { type: 'play/adjust'; gameId: string; minutes: number; at?: number }

export type NewTask =
  | { type: 'reset'; gameId: string; title: string; note?: string; period: ResetPeriod; resetAt?: { hour: number; minute: number } }
  | { type: 'event'; gameId: string; title: string; note?: string; deadline: number; checklist: ChecklistItem[] }
  | { type: 'harvest'; gameId: string; title: string; note?: string; durationMinutes: number; startedMinutesAgo?: number }
