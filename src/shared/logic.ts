import type {
  Action,
  AppState,
  ChecklistItem,
  EventTask,
  Game,
  HarvestTask,
  HistoryEntry,
  PlayStats,
  ResetTask,
  StreakInfo,
  Task
} from './types'
import { HOUR, MIN, formatShortDate, gameDayKey, nextReset, periodStart, previousDayKey } from './time'

const uid = () => globalThis.crypto.randomUUID()
const HISTORY_LIMIT = 8000

/**
 * Checklist otomatis mengikuti hari game (jam reset harian) selama periode event:
 * ≤ 16 hari → "Day 1 · 23 Nov", lebih panjang → per minggu "Minggu 1 · 23 Nov".
 * Event < 2 hari tidak diberi checklist.
 */
export function autoChecklist(game: Game, start: number, end: number): ChecklistItem[] {
  const days: number[] = []
  for (let d = periodStart(game, 'daily', start); d < end && days.length < 120; d = nextReset(game, 'daily', d)) days.push(d)
  if (days.length < 2) return []
  // label tanggal = tengah hari game (reset 22:00 → tanggal besoknya, reset 03:00 → tanggal itu)
  const label = (d: number) => formatShortDate(d + 12 * HOUR)
  if (days.length <= 16) return days.map((d, i) => ({ id: uid(), text: `Day ${i + 1} · ${label(d)}`, done: false }))
  const weeks: number[] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days[i])
  return weeks.map((d, i) => ({ id: uid(), text: `Minggu ${i + 1} · ${label(d)}`, done: false }))
}

// ---------- Status tugas ----------

/** Jam reset yang berlaku untuk tugas ini (jam sendiri kalau di-set, selain itu jam reset game). */
export function taskClock(task: ResetTask, game: Game): Game {
  return task.resetAt ? { ...game, resetHour: task.resetAt.hour, resetMinute: task.resetAt.minute } : game
}

export function isResetDone(task: ResetTask, game: Game, now: number): boolean {
  return task.lastDoneAt !== undefined && task.lastDoneAt >= periodStart(taskClock(task, game), task.period, now)
}

export function taskNextReset(task: ResetTask, game: Game, now: number): number {
  return nextReset(taskClock(task, game), task.period, now)
}

export function harvestReadyAt(task: HarvestTask): number {
  return task.cycleStart + task.durationMinutes * MIN
}

export function isEventActive(task: EventTask): boolean {
  return !task.endedAt
}

export function gameById(state: AppState, id: string): Game | undefined {
  return state.games.find((g) => g.id === id)
}

/** Tugas yang tampil di menu (tidak disembunyikan, game-nya aktif, event belum berakhir). */
export function visibleTasks(state: AppState): Task[] {
  const activeGames = new Set(state.games.filter((g) => !g.hidden).map((g) => g.id))
  return state.tasks.filter(
    (t) => !t.hidden && activeGames.has(t.gameId) && !(t.type === 'event' && t.endedAt)
  )
}

/** Apakah tugas ini masih "belum dikerjakan" sekarang. */
export function isPending(task: Task, state: AppState, now: number): boolean {
  const game = gameById(state, task.gameId)
  if (!game) return false
  if (task.type === 'reset') return !isResetDone(task, game, now)
  // event dihitung "belum selesai" hanya kalau deadline sudah dekat (jendela pengingat event),
  // supaya puluhan event panjang tidak membanjiri angka di amplop
  if (task.type === 'event') return isEventActive(task) && task.deadline - now <= state.settings.beforeEventHours * HOUR
  return now >= harvestReadyAt(task)
}

export function pendingTasks(state: AppState, now: number): Task[] {
  return visibleTasks(state).filter((t) => isPending(t, state, now))
}

// ---------- Streak (per game) ----------

/** Streak yang ditampilkan: putus (0) kalau kemarin tidak beres. */
export function displayStreak(state: AppState, game: Game, now: number): number {
  const s = state.streaks[game.id]
  if (!s || !s.lastCompleteDay) return 0
  const today = gameDayKey(game, now)
  if (s.lastCompleteDay === today || s.lastCompleteDay === previousDayKey(today)) return s.current
  return 0
}

export function streakDoneToday(state: AppState, game: Game, now: number): boolean {
  return state.streaks[game.id]?.lastCompleteDay === gameDayKey(game, now)
}

function dailyTasksOf(state: AppState, gameId: string): ResetTask[] {
  return state.tasks.filter(
    (t): t is ResetTask => t.type === 'reset' && t.period === 'daily' && t.gameId === gameId && !t.hidden
  )
}

export function hasDailies(state: AppState, gameId: string): boolean {
  return dailyTasksOf(state, gameId).length > 0
}

/** Cek apakah semua daily game sudah beres hari ini, kalau iya streak naik. */
function checkStreak(state: AppState, gameId: string, now: number) {
  const game = gameById(state, gameId)
  if (!game) return
  const dailies = dailyTasksOf(state, gameId)
  if (dailies.length === 0) return
  if (!dailies.every((t) => isResetDone(t, game, now))) return
  const today = gameDayKey(game, now)
  const s: StreakInfo = state.streaks[gameId] ?? { current: 0, best: 0, perfectDays: 0 }
  if (s.lastCompleteDay === today) return
  s.current = s.lastCompleteDay === previousDayKey(today) ? s.current + 1 : 1
  s.best = Math.max(s.best, s.current)
  s.perfectDays += 1
  s.lastCompleteDay = today
  state.streaks[gameId] = s
}

// ---------- Riwayat ----------

function log(state: AppState, task: Task, kind: HistoryEntry['kind'], now: number, extra: Partial<HistoryEntry> = {}) {
  state.history.unshift({
    id: uid(),
    at: now,
    gameId: task.gameId,
    taskId: task.id,
    taskType: task.type,
    title: task.title,
    kind,
    ...extra
  })
  if (state.history.length > HISTORY_LIMIT) state.history.length = HISTORY_LIMIT
}

// ---------- Reducer ----------

export function reduce(prev: AppState, action: Action, now: number): AppState {
  const state: AppState = structuredClone(prev)
  const findTask = (id: string) => state.tasks.find((t) => t.id === id)

  switch (action.type) {
    case 'game/add': {
      const order = Math.max(-1, ...state.games.map((g) => g.order)) + 1
      state.games.push({ ...action.game, id: uid(), createdAt: now, order, hidden: false, builtin: false })
      break
    }
    case 'game/update': {
      const g = gameById(state, action.id)
      if (g) Object.assign(g, action.patch, { id: g.id })
      break
    }
    case 'game/hide': {
      const g = gameById(state, action.id)
      if (g) g.hidden = action.hidden
      break
    }
    case 'game/delete': {
      state.games = state.games.filter((g) => g.id !== action.id)
      state.tasks = state.tasks.filter((t) => t.gameId !== action.id)
      state.history = state.history.filter((h) => h.gameId !== action.id)
      delete state.streaks[action.id]
      delete state.syncStatus[action.id]
      delete state.playtime[action.id]
      delete state.playLive[action.id]
      break
    }
    case 'task/add': {
      const t = action.task
      const base = { id: uid(), gameId: t.gameId, title: t.title.trim(), note: t.note?.trim() || undefined, createdAt: now, hidden: false }
      if (t.type === 'reset') state.tasks.push({ ...base, type: 'reset', period: t.period, resetAt: t.resetAt })
      else if (t.type === 'event') state.tasks.push({ ...base, type: 'event', deadline: t.deadline, checklist: t.checklist })
      else
        state.tasks.push({
          ...base,
          type: 'harvest',
          durationMinutes: t.durationMinutes,
          cycleStart: now - (t.startedMinutesAgo ?? 0) * MIN,
          harvestCount: 0
        })
      break
    }
    case 'task/update': {
      const t = findTask(action.id)
      if (t) Object.assign(t, action.patch, { id: t.id, type: t.type })
      break
    }
    case 'task/done': {
      const t = findTask(action.id)
      if (!t) break
      if (t.type === 'reset') {
        const game = gameById(state, t.gameId)
        if (game && isResetDone(t, game, now)) break
        t.lastDoneAt = now
        log(state, t, 'done', now)
        checkStreak(state, t.gameId, now)
      } else if (t.type === 'event') {
        if (t.endedAt) break
        t.endedAt = now
        t.endReason = 'done'
        log(state, t, 'event-done', now, {
          checked: t.checklist.filter((c) => c.done).length,
          total: t.checklist.length
        })
      } else {
        t.cycleStart = now
        t.harvestCount += 1
        log(state, t, 'harvest', now)
      }
      break
    }
    case 'task/hide': {
      const t = findTask(action.id)
      if (!t) break
      t.hidden = action.hidden
      t.hiddenAt = action.hidden ? now : undefined
      if (action.hidden) {
        log(state, t, 'hidden', now)
        checkStreak(state, t.gameId, now)
      }
      break
    }
    case 'task/delete': {
      state.tasks = state.tasks.filter((t) => t.id !== action.id)
      break
    }
    case 'event/check': {
      const t = findTask(action.id)
      if (t?.type === 'event') {
        const item = t.checklist.find((c) => c.id === action.itemId)
        if (item) item.done = action.done
      }
      break
    }
    case 'settings/update': {
      state.settings = { ...state.settings, ...action.patch }
      break
    }
    case 'play/start': {
      if (state.playLive[action.gameId] || !gameById(state, action.gameId)) break
      state.playLive[action.gameId] = { startedAt: now, countedTo: now, ms: 0, source: action.source }
      const p = playStatsOf(state, action.gameId)
      p.sessions += 1
      p.first ??= now
      break
    }
    case 'play/stop': {
      const live = state.playLive[action.gameId]
      if (!live) break
      creditPlay(state, action.gameId, now)
      delete state.playLive[action.gameId]
      break
    }
    case 'play/flush': {
      for (const id of Object.keys(state.playLive)) creditPlay(state, id, now)
      break
    }
    case 'play/adjust': {
      if (!gameById(state, action.gameId) || !action.minutes) break
      const p = playStatsOf(state, action.gameId)
      const at = action.at ?? now
      const k = localDayKey(at)
      const ms = action.minutes * MIN
      const delta = Math.max(-p.total, ms)
      p.total += delta
      p.days[k] = Math.max(0, (p.days[k] ?? 0) + delta)
      if (!p.days[k]) delete p.days[k]
      if (delta > 0) {
        p.first = Math.min(p.first ?? at, at)
        p.last = Math.max(p.last ?? at, at)
      }
      break
    }
    case 'sync/apply': {
      const game = gameById(state, action.gameId)
      if (!game?.sync) break
      const status = state.syncStatus[action.gameId] ?? { seen: [] }
      if (action.error) {
        status.lastError = action.error
      } else {
        status.lastError = undefined
        status.lastSync = now
        const seen = new Set(status.seen)
        for (const ev of action.events) {
          const existing = state.tasks.find((t) => t.type === 'event' && t.source?.externalId === ev.externalId) as EventTask | undefined
          if (existing) {
            // event diperpanjang/diubah jadwalnya oleh developer
            if (!existing.endedAt && existing.deadline !== ev.end && ev.end > now) existing.deadline = ev.end
            if (existing.source && existing.source.start === undefined) existing.source.start = ev.start
            // isi checklist otomatis sekali saja (kalau user menghapusnya, tidak dibuat ulang)
            if (state.settings.autoChecklist && existing.source && !existing.source.autoChecklist && !existing.endedAt && !ev.banner) {
              existing.source.autoChecklist = true
              if (existing.checklist.length === 0) existing.checklist = autoChecklist(game, ev.start, ev.end)
            }
            continue
          }
          if (seen.has(ev.externalId)) continue
          seen.add(ev.externalId)
          const auto = state.settings.autoChecklist && !ev.banner
          state.tasks.push({
            id: uid(),
            gameId: game.id,
            type: 'event',
            title: ev.title,
            note: ev.note ?? (ev.banner ? 'Banner · dari pengumuman resmi' : undefined),
            deadline: ev.end,
            checklist: auto ? autoChecklist(game, ev.start, ev.end) : [],
            createdAt: now,
            hidden: false,
            source: { provider: game.sync.provider, externalId: ev.externalId, banner: ev.banner, start: ev.start, autoChecklist: auto || undefined }
          })
        }
        status.seen = [...seen].slice(-3000)
      }
      state.syncStatus[action.gameId] = status
      break
    }
  }
  return state
}

// ---------- Waktu bermain ----------

/** Jeda tanpa laporan lebih dari ini dianggap laptop tidur / aplikasi mati: tidak dihitung. */
const PLAY_GAP = 3 * MIN

/** Tanggal lokal "YYYY-MM-DD" */
export function localDayKey(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function playStatsOf(state: AppState, gameId: string): PlayStats {
  state.playtime[gameId] ??= { total: 0, days: {}, longest: 0, sessions: 0 }
  return state.playtime[gameId]
}

/** Tambahkan waktu sesi yang sedang berjalan sampai `now`, dipecah per tanggal lokal. */
function creditPlay(state: AppState, gameId: string, now: number) {
  const live = state.playLive[gameId]
  if (!live) return
  // kalau lama tidak dilaporkan (sleep), hanya hitung sampai jeda normal
  const to = now - live.countedTo > PLAY_GAP ? live.countedTo + 30_000 : now
  const p = playStatsOf(state, gameId)
  let from = live.countedTo
  while (from < to) {
    const d = new Date(from)
    d.setHours(24, 0, 0, 0)
    const end = Math.min(to, d.getTime())
    const k = localDayKey(from)
    p.days[k] = (p.days[k] ?? 0) + (end - from)
    p.total += end - from
    live.ms += end - from
    from = end
  }
  live.countedTo = Math.max(live.countedTo, now)
  p.longest = Math.max(p.longest, live.ms)
  p.last = now
}

/** Total main (ms) termasuk sesi berjalan yang belum dihitung. */
export function playTotal(state: AppState, gameId: string, now: number): number {
  const live = state.playLive[gameId]
  const pending = live ? Math.max(0, Math.min(now - live.countedTo, PLAY_GAP)) : 0
  return (state.playtime[gameId]?.total ?? 0) + pending
}

export function playOnDay(state: AppState, gameId: string, t: number, now: number): number {
  const k = localDayKey(t)
  const live = state.playLive[gameId]
  const pending = live && localDayKey(now) === k ? Math.max(0, Math.min(now - live.countedTo, PLAY_GAP)) : 0
  return (state.playtime[gameId]?.days[k] ?? 0) + pending
}

/** "12j 5m" / "45m" / "<1m" */
export function formatPlay(ms: number): string {
  const m = Math.floor(ms / MIN)
  if (m < 1) return ms > 0 ? '<1m' : '0m'
  const h = Math.floor(m / 60)
  return h > 0 ? `${h}j ${m % 60}m` : `${m}m`
}

/** Perawatan berkala: event lewat deadline masuk riwayat sebagai "terlewat". */
export function housekeeping(prev: AppState, now: number): AppState | null {
  const expired = prev.tasks.filter((t) => t.type === 'event' && !t.endedAt && t.deadline <= now)
  if (expired.length === 0) return null
  const state = structuredClone(prev)
  for (const t of state.tasks) {
    if (t.type === 'event' && !t.endedAt && t.deadline <= now) {
      t.endedAt = t.deadline
      t.endReason = 'expired'
      if (!t.hidden)
        log(state, t, 'event-expired', t.deadline, {
          checked: t.checklist.filter((c) => c.done).length,
          total: t.checklist.length
        })
    }
  }
  return state
}

// ---------- Notifikasi ----------

/** Kunci peringatan baru yang perlu dikirim (belum pernah dikirim sebelumnya). */
export function dueAlerts(state: AppState, now: number): string[] {
  const s = state.settings
  const keys: string[] = []
  for (const t of visibleTasks(state)) {
    const game = gameById(state, t.gameId)!
    if (t.type === 'reset' && s.notifyBeforeReset) {
      if (isResetDone(t, game, now)) continue
      const clock = taskClock(t, game)
      if (nextReset(clock, t.period, now) - now <= s.beforeResetHours * HOUR)
        keys.push(`reset:${t.id}:${periodStart(clock, t.period, now)}`)
    } else if (t.type === 'event' && s.notifyBeforeEvent) {
      if (t.deadline - now <= s.beforeEventHours * HOUR) keys.push(`event:${t.id}`)
    } else if (t.type === 'harvest' && s.notifyHarvestReady) {
      if (now >= harvestReadyAt(t)) keys.push(`harvest:${t.id}:${t.cycleStart}`)
    }
  }
  return keys.filter((k) => !(k in state.sentAlerts))
}

export function markAlerts(prev: AppState, keys: string[], now: number): AppState {
  const state = structuredClone(prev)
  for (const k of keys) state.sentAlerts[k] = now
  for (const [k, at] of Object.entries(state.sentAlerts)) if (now - at > 45 * 24 * HOUR) delete state.sentAlerts[k]
  return state
}

// ---------- Statistik & achievement ----------

export interface GameStats {
  dones: number
  dailyDones: number
  eventsDone: number
  eventsExpired: number
  perfectEvents: number
  harvests: number
  streak: number
  bestStreak: number
  perfectDays: number
  playHours: number
  longestHours: number
  playDays: number
}

export function gameStats(state: AppState, game: Game, now: number): GameStats {
  const h = state.history.filter((e) => e.gameId === game.id)
  const s = state.streaks[game.id]
  return {
    dones: h.filter((e) => e.kind === 'done' || e.kind === 'event-done' || e.kind === 'harvest').length,
    dailyDones: h.filter((e) => e.kind === 'done').length,
    eventsDone: h.filter((e) => e.kind === 'event-done').length,
    eventsExpired: h.filter((e) => e.kind === 'event-expired').length,
    perfectEvents: h.filter((e) => e.kind === 'event-done' && (e.total ?? 0) > 0 && e.checked === e.total).length,
    harvests: h.filter((e) => e.kind === 'harvest').length,
    streak: displayStreak(state, game, now),
    bestStreak: s?.best ?? 0,
    perfectDays: s?.perfectDays ?? 0,
    playHours: Math.floor(playTotal(state, game.id, now) / HOUR),
    longestHours: Math.floor(Math.max(state.playtime[game.id]?.longest ?? 0, state.playLive[game.id]?.ms ?? 0) / HOUR),
    playDays: Object.keys(state.playtime[game.id]?.days ?? {}).length
  }
}

export interface AchievementDef {
  id: string
  name: string
  desc: string
  badge: 'star' | 'flame' | 'crown' | 'check' | 'flag' | 'scroll' | 'sprout' | 'barn' | 'sun' | 'gem' | 'clock' | 'hourglass' | 'calendar'
  /** kelompok tampilan */
  group?: 'play'
  value: (s: GameStats) => number
  target: number
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first', name: 'Langkah Pertama', desc: 'Selesaikan 1 tugas apa saja', badge: 'star', value: (s) => s.dones, target: 1 },
  { id: 'streak7', name: 'Seminggu Nonstop', desc: 'Streak daily 7 hari tanpa bolos', badge: 'flame', value: (s) => s.bestStreak, target: 7 },
  { id: 'streak30', name: 'Sebulan Setia', desc: 'Streak daily 30 hari', badge: 'flame', value: (s) => s.bestStreak, target: 30 },
  { id: 'streak100', name: 'Legenda Rajin', desc: 'Streak daily 100 hari', badge: 'crown', value: (s) => s.bestStreak, target: 100 },
  { id: 'days50', name: 'Hari Sempurna', desc: 'Total 50 hari semua daily beres', badge: 'sun', value: (s) => s.perfectDays, target: 50 },
  { id: 'done100', name: 'Seratus Centang', desc: 'Selesaikan 100 tugas', badge: 'check', value: (s) => s.dones, target: 100 },
  { id: 'event1', name: 'Pemburu Event', desc: 'Tuntaskan 1 event', badge: 'flag', value: (s) => s.eventsDone, target: 1 },
  { id: 'event10', name: 'Veteran Event', desc: 'Tuntaskan 10 event', badge: 'gem', value: (s) => s.eventsDone, target: 10 },
  { id: 'perfect', name: 'Checklist Sempurna', desc: 'Done event dengan semua checklist tercentang', badge: 'scroll', value: (s) => s.perfectEvents, target: 1 },
  { id: 'harvest10', name: 'Petani Sabar', desc: 'Harvest 10 kali', badge: 'sprout', value: (s) => s.harvests, target: 10 },
  { id: 'harvest50', name: 'Juragan Panen', desc: 'Harvest 50 kali', badge: 'barn', value: (s) => s.harvests, target: 50 },
  // waktu bermain, ala Steam
  { id: 'play1', group: 'play', name: 'Pemanasan', desc: 'Main total 1 jam', badge: 'clock', value: (s) => s.playHours, target: 1 },
  { id: 'play10', group: 'play', name: 'Mulai Betah', desc: 'Main total 10 jam', badge: 'clock', value: (s) => s.playHours, target: 10 },
  { id: 'play50', group: 'play', name: 'Penghuni Tetap', desc: 'Main total 50 jam', badge: 'hourglass', value: (s) => s.playHours, target: 50 },
  { id: 'play100', group: 'play', name: 'Seratus Jam', desc: 'Main total 100 jam', badge: 'hourglass', value: (s) => s.playHours, target: 100 },
  { id: 'play500', group: 'play', name: 'Separuh Hidup', desc: 'Main total 500 jam', badge: 'crown', value: (s) => s.playHours, target: 500 },
  { id: 'play1000', group: 'play', name: 'Seribu Jam', desc: 'Main total 1000 jam', badge: 'gem', value: (s) => s.playHours, target: 1000 },
  { id: 'marathon', group: 'play', name: 'Maraton', desc: 'Satu sesi main 3 jam tanpa berhenti', badge: 'flame', value: (s) => s.longestHours, target: 3 },
  { id: 'playdays30', group: 'play', name: 'Rutin Mampir', desc: 'Main di 30 hari berbeda', badge: 'calendar', value: (s) => s.playDays, target: 30 }
]
