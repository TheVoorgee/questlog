import type { AppState, Game, GameSync, GameTheme, Settings, SyncProvider } from './types'

/** Game bawaan yang punya sumber pengumuman resmi untuk sinkron event. */
export const SYNC_PROVIDERS: Record<string, SyncProvider> = {
  genshin: 'genshin',
  hsr: 'hsr',
  zzz: 'zzz',
  uma: 'uma',
  ba: 'ba',
  petit: 'petit',
  '7ds': '7ds',
  wuwa: 'wuwa',
  hi3: 'hi3',
  ptcgp: 'ptcgp',
  pogo: 'pogo',
  fgo: 'fgo'
}
/** Provider yang punya pilihan server (lainnya cuma server Global). */
export const REGIONAL_PROVIDERS: SyncProvider[] = ['genshin', 'hsr', 'zzz', 'petit', 'wuwa']
/** Sumber data, ditampilkan di Pengaturan. */
export const SYNC_SOURCE: Record<SyncProvider, string> = {
  genshin: 'papan pengumuman resmi in-game',
  hsr: 'papan pengumuman resmi in-game',
  zzz: 'papan pengumuman resmi in-game',
  uma: 'berita resmi umamusume.com (server Global)',
  ba: 'SchaleDB, database komunitas Blue Archive (server Global)',
  petit: 'papan pengumuman resmi in-game',
  '7ds': 'forum resmi Netmarble, papan [EN] News (server Global)',
  wuwa: 'berita resmi wutheringwaves.kurogames.com (hanya postingan yang mencantumkan durasi)',
  hi3: 'daftar event resmi HoYoLAB (event web/komunitas, bukan pengumuman in-game)',
  ptcgp: 'Serebii, situs fan Pokémon (tanggal saja, jam perkiraan)',
  pogo: 'ScrapedDuck, data event dari LeekDuck (situs fan); jam lokal, event yang mulai dalam 24 jam ikut dimasukkan',
  fgo: 'Atlas Academy, database komunitas Fate/Grand Order (server NA)'
}
/** Label pilihan "sertakan banner" kalau artinya beda untuk game itu. */
export const BANNER_LABEL: Partial<Record<SyncProvider, string>> = {
  pogo: 'Sertakan rotasi raid boss & GO Battle League mingguan',
  fgo: '',
  hi3: '',
  ptcgp: ''
}
/** Nama file game di PC untuk deteksi waktu bermain (huruf kecil). */
export const PLAY_EXE: Record<string, string[]> = {
  genshin: ['genshinimpact.exe'],
  hsr: ['starrail.exe'],
  zzz: ['zenlesszonezero.exe'],
  hi3: ['bh3.exe'],
  wuwa: ['client-win64-shipping.exe'],
  growtopia: ['growtopia.exe'],
  uma: ['umamusumeprettyderby.exe'],
  ba: ['bluearchive.exe']
}
/** Game bawaan yang belum punya sumber event otomatis, beserta alasannya. */
export const NO_SYNC_REASON: Record<string, string> = {
  growtopia: 'event diumumkan di dalam game, Discord, dan X; situs resmi tidak punya halaman berita, dan wiki Fandom menolak akses otomatis',
  naruto: 'game sudah tutup sejak Februari 2021',
  arknights: 'situs resmi memuat berita lewat skrip, dan data komunitas server EN sudah lama tidak diperbarui'
}

export const STATE_VERSION = 2

export function defaultSync(gameId: string): GameSync | undefined {
  const provider = SYNC_PROVIDERS[gameId]
  return provider ? { provider, enabled: true, region: 'asia', includeBanners: false } : undefined
}

/**
 * Game bawaan. Jam reset dalam waktu lokal PC (diasumsikan WIB / UTC+7).
 * Semua bisa diubah di menu edit game.
 */
interface Preset {
  id: string
  name: string
  icon: string
  resetHour: number
  resetMinute: number
  weeklyResetDay: number
  theme: GameTheme
}

export const PRESETS: Preset[] = [
  {
    id: 'genshin',
    name: 'Genshin Impact',
    icon: 'builtin:genshin',
    resetHour: 3, // 04:00 server Asia (UTC+8)
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#d39b2c', soft: '#f3e3b5', bg: '#f7f1e1', accent: '#4f8aa8' }
  },
  {
    id: 'hsr',
    name: 'Honkai: Star Rail',
    icon: 'builtin:hsr',
    resetHour: 3,
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#3a4278', soft: '#d6d2ee', bg: '#eeecf5', accent: '#d9a93e' }
  },
  {
    id: 'zzz',
    name: 'Zenless Zone Zero',
    icon: 'builtin:zzz',
    resetHour: 3,
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#e9b818', soft: '#f1e7b8', bg: '#f2eedc', accent: '#2a2a2a' }
  },
  {
    id: 'growtopia',
    name: 'Growtopia',
    icon: 'builtin:growtopia',
    resetHour: 7, // 00:00 UTC
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#5e9d43', soft: '#cde5ae', bg: '#e9f1db', accent: '#8b5a2b' }
  },
  {
    id: 'petit',
    name: 'Petit Planet',
    icon: 'builtin:petit',
    resetHour: 5, // banner berakhir 05:59:59 server (UTC+8) → reset 06:00 server
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#cf7fa4', soft: '#f3d6e4', bg: '#f7eef3', accent: '#6e9fc6' }
  },
  {
    id: 'naruto',
    name: 'Naruto Blazing',
    icon: 'builtin:naruto',
    resetHour: 7,
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#e07a20', soft: '#f8d6ad', bg: '#fbf0e1', accent: '#3f7d3a' }
  },
  {
    id: 'ptcgp',
    name: 'Pokémon TCG Pocket',
    icon: 'builtin:ptcgp',
    resetHour: 4, // 06:00 JST
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#cf4040', soft: '#f4d3d0', bg: '#f8f1ef', accent: '#3b5ba5' }
  },
  {
    id: '7ds',
    name: '7DS Grand Cross',
    icon: 'builtin:7ds',
    resetHour: 14, // 11:00 PM PST (forum resmi) = 07:00 UTC
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#3f6b4a', soft: '#cfdcc0', bg: '#edeadd', accent: '#a9743b' }
  },
  {
    id: 'uma',
    name: 'Umamusume: Pretty Derby',
    icon: 'builtin:uma',
    resetHour: 22, // 15:00 UTC (= 00:00 JST)
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#e2627e', soft: '#f7d3da', bg: '#fbeff1', accent: '#3d9a5f' }
  },
  {
    id: 'ba',
    name: 'Blue Archive',
    icon: 'builtin:ba',
    resetHour: 2, // 19:00 UTC (= 04:00 JST)
    resetMinute: 0,
    weeklyResetDay: 1, // Minggu 19:00 UTC = Senin 02:00 WIB
    theme: { main: '#3a95d8', soft: '#d2e6f6', bg: '#edf4fa', accent: '#f08bb0' }
  },
  {
    id: 'wuwa',
    name: 'Wuthering Waves',
    icon: 'builtin:wuwa',
    resetHour: 3, // 04:00 server Asia (UTC+8)
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#2c8783', soft: '#c8e3df', bg: '#eaf2f0', accent: '#c9a646' }
  },
  {
    id: 'arknights',
    name: 'Arknights',
    icon: 'builtin:arknights',
    resetHour: 18, // 04:00 server EN (UTC-7) = 11:00 UTC
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#4d5964', soft: '#d6dce1', bg: '#eef0f2', accent: '#e9922f' }
  },
  {
    id: 'hi3',
    name: 'Honkai Impact 3rd',
    icon: 'builtin:hi3',
    resetHour: 3, // 04:00 server SEA (UTC+8)
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#a2479a', soft: '#ecd1e8', bg: '#f6eef5', accent: '#4f6fc4' }
  },
  {
    id: 'pogo',
    name: 'Pokémon GO',
    icon: 'builtin:pogo',
    resetHour: 0, // tengah malam waktu lokal
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#3e9e6e', soft: '#cfe8d8', bg: '#eef6f0', accent: '#3b7fd1' }
  },
  {
    id: 'fgo',
    name: 'Fate/Grand Order',
    icon: 'builtin:fgo',
    resetHour: 11, // 04:00 UTC (server NA)
    resetMinute: 0,
    weeklyResetDay: 1,
    theme: { main: '#2f4a8a', soft: '#d3dbef', bg: '#eef1f8', accent: '#d4a63a' }
  }
]

/** Tema untuk tampilan "Semua Game". */
export const HOME_THEME: GameTheme = { main: '#e2703a', soft: '#f7dcc0', bg: '#fbf3e4', accent: '#3e7c74' }

export const DEFAULT_SETTINGS: Settings = {
  launchAtLogin: true,
  notifyOnStartup: true,
  notifyOnWake: true,
  notifyBeforeReset: true,
  beforeResetHours: 2,
  notifyBeforeEvent: true,
  beforeEventHours: 24,
  notifyHarvestReady: true,
  closeToTray: true,
  appearance: 'system',
  musicVolume: 0.5,
  autoBackup: true,
  autoChecklist: true,
  widgetOpen: false,
  hotkeyEnabled: true,
  hotkeyMain: 'CommandOrControl+Shift+Q',
  hotkeyWidget: 'CommandOrControl+Alt+W',
  playTracking: true
}

export function initialState(now: number): AppState {
  const games: Game[] = PRESETS.map((p, i) => ({
    id: p.id,
    name: p.name,
    icon: p.icon,
    theme: p.theme,
    resetHour: p.resetHour,
    resetMinute: p.resetMinute,
    weeklyResetDay: p.weeklyResetDay,
    hidden: false,
    builtin: true,
    order: i,
    createdAt: now,
    sync: defaultSync(p.id),
    playExe: PLAY_EXE[p.id] ?? []
  }))
  return {
    version: STATE_VERSION,
    games,
    tasks: [],
    history: [],
    streaks: {},
    settings: { ...DEFAULT_SETTINGS },
    sentAlerts: {},
    syncStatus: {},
    playtime: {},
    playLive: {}
  }
}

// ---- Bantuan warna untuk game custom ----
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
}
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a)
  const [r2, g2, b2] = hexToRgb(b)
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t)
}
export function themeFromColor(main: string, accent?: string): GameTheme {
  return {
    main,
    soft: mix(main, '#fffaf0', 0.72),
    bg: mix(main, '#fbf6ea', 0.88),
    accent: accent ?? mix(main, '#2b2118', 0.45)
  }
}
/** Warna teks (gelap/terang) yang terbaca di atas warna tertentu. */
export function readableOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.6 ? '#2b2118' : '#fffaf0'
}
