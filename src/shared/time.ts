import type { Game, ResetPeriod } from './types'

export const MIN = 60_000
export const HOUR = 60 * MIN
export const DAY = 24 * HOUR

type ResetClock = Pick<Game, 'resetHour' | 'resetMinute' | 'weeklyResetDay'>

/** Awal periode reset yang sedang berjalan (selalu <= now). */
export function periodStart(game: ResetClock, period: ResetPeriod, now: number): number {
  const d = new Date(now)
  if (period === 'monthly') {
    const m = new Date(d.getFullYear(), d.getMonth(), 1, game.resetHour, game.resetMinute, 0, 0)
    if (m.getTime() > now) m.setMonth(m.getMonth() - 1)
    return m.getTime()
  }
  d.setHours(game.resetHour, game.resetMinute, 0, 0)
  if (d.getTime() > now) d.setDate(d.getDate() - 1)
  if (period === 'weekly') {
    while (d.getDay() !== game.weeklyResetDay) d.setDate(d.getDate() - 1)
  }
  return d.getTime()
}

/** Waktu reset berikutnya. */
export function nextReset(game: ResetClock, period: ResetPeriod, now: number): number {
  const d = new Date(periodStart(game, period, now))
  if (period === 'daily') d.setDate(d.getDate() + 1)
  else if (period === 'weekly') d.setDate(d.getDate() + 7)
  else d.setMonth(d.getMonth() + 1)
  return d.getTime()
}

function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** "Hari game": tanggal dihitung dari jam reset, bukan dari tengah malam. */
export function gameDayKey(game: ResetClock, now: number): string {
  return ymd(new Date(periodStart(game, 'daily', now)))
}

export function previousDayKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return ymd(new Date(y, m - 1, d - 1))
}

/** Format sisa waktu: "2 hari 5 jam", "5 jam 12 mnt", "12 mnt", "< 1 mnt". */
export function formatLeft(ms: number): string {
  if (ms <= 0) return 'sekarang'
  const days = Math.floor(ms / DAY)
  const hours = Math.floor((ms % DAY) / HOUR)
  const mins = Math.floor((ms % HOUR) / MIN)
  if (days > 0) return hours > 0 ? `${days} hari ${hours} jam` : `${days} hari`
  if (hours > 0) return mins > 0 ? `${hours} jam ${mins} mnt` : `${hours} jam`
  if (mins > 0) return `${mins} mnt`
  return '< 1 mnt'
}

export function formatDuration(minutes: number): string {
  return formatLeft(minutes * MIN)
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export const dayName = (i: number) => HARI[i]

export function formatClock(h: number, m: number): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatDateTime(t: number): string {
  const d = new Date(t)
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()} · ${formatClock(d.getHours(), d.getMinutes())}`
}

/** "7 Des" */
export function formatShortDate(t: number): string {
  const d = new Date(t)
  return `${d.getDate()} ${BULAN[d.getMonth()]}`
}

export function formatDate(t: number): string {
  const d = new Date(t)
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`
}

export const periodLabel: Record<ResetPeriod, string> = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan'
}
