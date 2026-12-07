import { useMemo, useState } from 'react'
import type { AppState, EventTask, Game, HistoryEntry, SyncRegion, Task, TaskType } from '@shared/types'
import { BANNER_LABEL, NO_SYNC_REASON, REGIONAL_PROVIDERS, SYNC_SOURCE } from '@shared/presets'
import { ACHIEVEMENTS, displayStreak, gameStats, hasDailies, harvestReadyAt, isPending, isResetDone, taskNextReset, visibleTasks } from '@shared/logic'
import { formatDate, formatDateTime, formatLeft, gameDayKey, periodStart } from '@shared/time'
import { dispatch, api, useNow } from './api'
import { Badge, Envelope, Flame, GameIcon, Icon, TypeIcon } from './icons'
import { TaskCard } from './TaskCard'
import { EventDetailModal } from './EventDetail'
import { DataSettings, PlaySettings, WidgetHotkeySettings } from './SettingsExtra'
import { TaskForm } from './Forms'
import { PlayChip, PlaySection, ResetQuickEdit } from './Playtime'
import { Empty, GameChip, Toggle, themeVars, useConfirm } from './ui'

// ======================= DAFTAR TUGAS =======================
function sortTasks(tasks: Task[], state: AppState, now: number): Task[] {
  const g = (t: Task) => state.games.find((x) => x.id === t.gameId)!
  const key = (t: Task): [number, number] => {
    if (t.type === 'reset') return [isResetDone(t, g(t), now) ? 1 : 0, taskNextReset(t, g(t), now)]
    if (t.type === 'event') return [0, t.deadline]
    return [now >= harvestReadyAt(t) ? 0 : 1, harvestReadyAt(t)]
  }
  return [...tasks].sort((a, b) => {
    const [a1, a2] = key(a)
    const [b1, b2] = key(b)
    return a1 - b1 || a2 - b2
  })
}

const SECTION: Record<TaskType, { title: string; empty: string }> = {
  reset: { title: 'Daily & Reset', empty: 'Belum ada daily. Tambah satu biar streak jalan!' },
  event: { title: 'Event', empty: 'Tidak ada event aktif.' },
  harvest: { title: 'Harvest', empty: 'Belum ada yang ditanam.' }
}

export function TaskBoard({ state, now, game }: { state: AppState; now: number; game?: Game }) {
  const [form, setForm] = useState<{ type?: TaskType; editing?: Task } | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)
  const tasks = visibleTasks(state).filter((t) => !game || t.gameId === game.id)
  const detail = tasks.find((t) => t.id === detailId && t.type === 'event') as EventTask | undefined

  return (
    <>
      {(['reset', 'event', 'harvest'] as TaskType[]).map((type) => {
        const list = sortTasks(
          tasks.filter((t) => t.type === type),
          state,
          now
        )
        const pending = list.filter((t) => isPending(t, state, now)).length
        return (
          <section key={type} className="board-section">
            <div className="section-head">
              <h2>
                <TypeIcon type={type} size={28} /> {SECTION[type].title}
                {list.length > 0 && <span className="count">{type === 'reset' ? `${list.length - pending}/${list.length}` : list.length}</span>}
              </h2>
              <button className="btn small" onClick={() => setForm({ type })}>
                <Icon name="plus" size={14} /> Tambah
              </button>
            </div>
            {list.length === 0 ? (
              <Empty>{SECTION[type].empty}</Empty>
            ) : (
              <div className="grid">
                {list.map((t) => (
                  <TaskCard
                    key={t.id}
                    task={t}
                    game={state.games.find((g) => g.id === t.gameId)!}
                    state={state}
                    now={now}
                    showGame={!game}
                    onEdit={(editing) => setForm({ editing })}
                    onOpen={(t) => setDetailId(t.id)}
                  />
                ))}
              </div>
            )}
          </section>
        )
      })}
      {detail && (
        <EventDetailModal
          task={detail}
          game={state.games.find((g) => g.id === detail.gameId)!}
          state={state}
          now={now}
          onClose={() => setDetailId(null)}
          onEdit={() => {
            setDetailId(null)
            setForm({ editing: detail })
          }}
        />
      )}
      {form && (
        <TaskForm state={state} gameId={game?.id} presetType={form.type} editing={form.editing} onClose={() => setForm(null)} />
      )}
    </>
  )
}

// ======================= BERANDA =======================
export function HomePage({ state, now, onOpenGame }: { state: AppState; now: number; onOpenGame: (id: string) => void }) {
  const [adding, setAdding] = useState(false)
  const pending = visibleTasks(state).filter((t) => isPending(t, state, now)).length
  const games = state.games.filter((g) => !g.hidden).sort((a, b) => a.order - b.order)
  const hour = new Date(now).getHours()
  const greet = hour < 4 ? 'Begadang nih?' : hour < 11 ? 'Pagi!' : hour < 15 ? 'Siang!' : hour < 19 ? 'Sore!' : 'Malam!'

  return (
    <div className="page">
      <div className="hero home-hero">
        <div>
          <h1>{greet}</h1>
          <p>
            {pending > 0 ? (
              <>
                Ada <b>{pending}</b> tugas yang belum selesai.
              </>
            ) : (
              <>Semua beres. Santai dulu!</>
            )}
          </p>
        </div>
        <div className="hero-env wiggle">
          <Envelope size={84} count={pending} />
        </div>
        <button className="btn primary big" onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} /> Kegiatan baru
        </button>
      </div>

      <div className="streak-strip">
        {games
          .filter((g) => hasDailies(state, g.id))
          .map((g) => {
            const s = displayStreak(state, g, now)
            const doneToday = state.streaks[g.id]?.lastCompleteDay === gameDayKey(g, now)
            return (
              <button key={g.id} className={`streak-pill ${doneToday ? 'lit' : ''}`} style={themeVars(g.theme)} onClick={() => onOpenGame(g.id)}>
                <GameIcon icon={g.icon} name={g.name} color={g.theme.main} size={28} />
                <Flame size={22} lit={doneToday} />
                <b>{s}</b>
              </button>
            )
          })}
      </div>

      <TaskBoard state={state} now={now} />
      {adding && <TaskForm state={state} onClose={() => setAdding(false)} />}
    </div>
  )
}

// ======================= HALAMAN GAME =======================
export function GamePage({ state, now, game, onEdit }: { state: AppState; now: number; game: Game; onEdit: () => void }) {
  const [tab, setTab] = useState<'tasks' | 'stats' | 'history'>('tasks')
  const stats = gameStats(state, game, now)
  const dailies = visibleTasks(state).filter((t) => t.gameId === game.id && t.type === 'reset' && t.period === 'daily')
  const dailyDone = dailies.filter((t) => t.type === 'reset' && t.lastDoneAt !== undefined && t.lastDoneAt >= periodStart(game, 'daily', now)).length
  const lit = state.streaks[game.id]?.lastCompleteDay === gameDayKey(game, now)
  const deco = game.builtin ? game.id : 'custom'

  return (
    <div className="page">
      <div className="hero game-hero" data-deco={deco}>
        <div className="mascot bob">
          <GameIcon icon={game.icon} name={game.name} color={game.theme.main} size={96} />
        </div>
        <div className="hero-text">
          <h1>{game.name}</h1>
          <p className="muted">
            <ResetQuickEdit game={game} />
          </p>
          <SyncStatusLine state={state} game={game} now={now} />
          <div className="hero-stats">
            <span className={`big-streak ${lit ? 'lit' : ''}`}>
              <Flame size={40} lit={lit || stats.streak > 0} />
              <span>
                <b>{stats.streak}</b> hari streak
                <small>Rekor {stats.bestStreak} hari</small>
              </span>
            </span>
            {dailies.length > 0 && (
              <span className="mini-stat">
                <b>
                  {dailyDone}/{dailies.length}
                </b>
                <small>daily hari ini</small>
              </span>
            )}
            <PlayChip state={state} game={game} now={now} />
          </div>
        </div>
        <button className="btn ghost" onClick={onEdit}>
          <Icon name="edit" size={14} /> Edit game
        </button>
      </div>

      <div className="tabs">
        <button className={tab === 'tasks' ? 'on' : ''} onClick={() => setTab('tasks')}>
          Jadwal
        </button>
        <button className={tab === 'stats' ? 'on' : ''} onClick={() => setTab('stats')}>
          Statistik & Achievement
        </button>
        <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
          Riwayat
        </button>
      </div>

      {tab === 'tasks' && <TaskBoard state={state} now={now} game={game} />}
      {tab === 'stats' && <GameStatsView state={state} now={now} game={game} />}
      {tab === 'history' && <HistoryList state={state} entries={state.history.filter((h) => h.gameId === game.id)} />}
    </div>
  )
}

function GameStatsView({ state, now, game }: { state: AppState; now: number; game: Game }) {
  const s = gameStats(state, game, now)
  const cells: [string, number][] = [
    ['Tugas selesai', s.dones],
    ['Daily dikerjakan', s.dailyDones],
    ['Hari sempurna', s.perfectDays],
    ['Event tuntas', s.eventsDone],
    ['Event terlewat', s.eventsExpired],
    ['Kali harvest', s.harvests]
  ]
  return (
    <>
      <div className="stat-grid">
        {cells.map(([l, v]) => (
          <div key={l} className="card stat">
            <b>{v}</b>
            <small>{l}</small>
          </div>
        ))}
      </div>
      <StreakCalendar state={state} game={game} now={now} />
      <PlaySection state={state} game={game} now={now} />
      <h2 className="sub-title">
        <Icon name="trophy" size={22} /> Achievement
      </h2>
      <AchievementGrid state={state} now={now} game={game} />
    </>
  )
}

/** Kalender 5 minggu terakhir: hari yang semua daily-nya beres. */
function StreakCalendar({ state, game, now }: { state: AppState; game: Game; now: number }) {
  const doneDays = useMemo(() => {
    // hari sempurna dihitung dari riwayat: ada daily selesai & tidak ada daily tertinggal sulit dilacak mundur,
    // jadi kalender menampilkan hari di mana ada daily yang dikerjakan.
    const set = new Map<string, number>()
    for (const h of state.history) {
      if (h.gameId !== game.id || h.kind !== 'done') continue
      const k = gameDayKey(game, h.at)
      set.set(k, (set.get(k) ?? 0) + 1)
    }
    return set
  }, [state.history, game])
  const days: { key: string; date: Date }[] = []
  const end = new Date(periodStart(game, 'daily', now))
  for (let i = 34; i >= 0; i--) {
    const d = new Date(end)
    d.setDate(d.getDate() - i)
    days.push({ key: gameDayKey(game, d.getTime() + 60_000), date: d })
  }
  const today = gameDayKey(game, now)
  return (
    <div className="card calendar">
      <div className="cal-head">
        <b>35 hari terakhir</b>
        <small className="muted">Kotak terisi = ada daily yang dikerjakan hari itu</small>
      </div>
      <div className="cal-grid">
        {days.map(({ key, date }) => {
          const n = doneDays.get(key) ?? 0
          return (
            <span key={key} className={`cal-day ${n > 0 ? 'on' : ''} ${key === today ? 'today' : ''}`} title={`${formatDate(date.getTime())}: ${n} daily`}>
              {date.getDate()}
            </span>
          )
        })}
      </div>
    </div>
  )
}

export function AchievementGrid({ state, now, game }: { state: AppState; now: number; game: Game }) {
  const s = gameStats(state, game, now)
  const group = (play: boolean) => ACHIEVEMENTS.filter((a) => (a.group === 'play') === play)
  return (
    <>
      <AchievementList list={group(false)} s={s} />
      <h3 className="ach-group">
        <Icon name="clock" size={18} /> Waktu bermain
      </h3>
      <AchievementList list={group(true)} s={s} />
    </>
  )
}

function AchievementList({ list, s }: { list: typeof ACHIEVEMENTS; s: ReturnType<typeof gameStats> }) {
  return (
    <div className="ach-grid">
      {list.map((a) => {
        const v = Math.min(a.value(s), a.target)
        const on = v >= a.target
        return (
          <div key={a.id} className={`card ach ${on ? 'on' : ''}`}>
            <Badge kind={a.badge} unlocked={on} size={60} />
            <div>
              <b>{a.name}</b>
              <small>{a.desc}</small>
              {!on && (
                <div className="progress thin">
                  <i style={{ width: `${(v / a.target) * 100}%` }} />
                  <span>
                    {v}/{a.target}
                  </span>
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ======================= RIWAYAT =======================
const KIND_LABEL: Record<HistoryEntry['kind'], string> = {
  done: 'Selesai',
  'event-done': 'Event tuntas',
  'event-expired': 'Event terlewat',
  harvest: 'Dipanen',
  hidden: 'Dihilangkan'
}

function HistoryList({ state, entries }: { state: AppState; entries: HistoryEntry[] }) {
  const [limit, setLimit] = useState(150)
  if (entries.length === 0) return <Empty>Belum ada riwayat.</Empty>
  const shown = entries.slice(0, limit)
  const groups: { day: string; items: HistoryEntry[] }[] = []
  for (const e of shown) {
    const day = formatDate(e.at)
    const last = groups[groups.length - 1]
    if (last?.day === day) last.items.push(e)
    else groups.push({ day, items: [e] })
  }
  return (
    <div className="history">
      {groups.map((g) => (
        <div key={g.day} className="hist-group">
          <h3>{g.day}</h3>
          {g.items.map((e) => {
            const game = state.games.find((x) => x.id === e.gameId)
            return (
              <div key={e.id} className={`hist-row k-${e.kind}`}>
                {game ? <GameIcon icon={game.icon} name={game.name} color={game.theme.main} size={30} /> : <span />}
                <TypeIcon type={e.taskType} size={20} />
                <span className="hist-title">
                  {e.title}
                  {e.total ? (
                    <small>
                      {' '}
                      · checklist {e.checked}/{e.total}
                    </small>
                  ) : null}
                </span>
                <span className={`kind kind-${e.kind}`}>{KIND_LABEL[e.kind]}</span>
                <time>{formatDateTime(e.at).split('· ')[1]}</time>
              </div>
            )
          })}
        </div>
      ))}
      {entries.length > limit && (
        <button className="btn ghost" onClick={() => setLimit(limit + 200)}>
          Muat lebih banyak
        </button>
      )}
    </div>
  )
}

export function HistoryPage({ state }: { state: AppState }) {
  const [tab, setTab] = useState<'history' | 'hidden'>('history')
  const [gameFilter, setGameFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState<'all' | TaskType>('all')
  const confirm = useConfirm()
  const entries = state.history.filter(
    (h) => (gameFilter === 'all' || h.gameId === gameFilter) && (typeFilter === 'all' || h.taskType === typeFilter)
  )
  const hiddenTasks = state.tasks.filter((t) => t.hidden && !(t.type === 'event' && t.endReason))
  const hiddenGames = state.games.filter((g) => g.hidden)

  return (
    <div className="page">
      <div className="hero plain">
        <h1>
          <Icon name="history" size={34} /> Riwayat
        </h1>
      </div>
      <div className="tabs">
        <button className={tab === 'history' ? 'on' : ''} onClick={() => setTab('history')}>
          Riwayat
        </button>
        <button className={tab === 'hidden' ? 'on' : ''} onClick={() => setTab('hidden')}>
          Disembunyikan {hiddenTasks.length + hiddenGames.length > 0 && <span className="count">{hiddenTasks.length + hiddenGames.length}</span>}
        </button>
      </div>

      {tab === 'history' && (
        <>
          <div className="filters">
            <select value={gameFilter} onChange={(e) => setGameFilter(e.target.value)}>
              <option value="all">Semua game</option>
              {state.games.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <div className="seg">
              {(['all', 'reset', 'event', 'harvest'] as const).map((t) => (
                <button key={t} className={typeFilter === t ? 'on' : ''} onClick={() => setTypeFilter(t)}>
                  {t === 'all' ? 'Semua' : t === 'reset' ? 'Daily' : t === 'event' ? 'Event' : 'Harvest'}
                </button>
              ))}
            </div>
          </div>
          <HistoryList state={state} entries={entries} />
        </>
      )}

      {tab === 'hidden' && (
        <div className="hidden-list">
          <h2 className="sub-title">Game</h2>
          {hiddenGames.length === 0 && <Empty>Tidak ada game yang disembunyikan.</Empty>}
          {hiddenGames.map((g) => (
            <div key={g.id} className="card hidden-row" style={themeVars(g.theme)}>
              <GameIcon icon={g.icon} name={g.name} color={g.theme.main} size={36} />
              <b>{g.name}</b>
              <span className="spacer" />
              <button className="btn small" onClick={() => dispatch({ type: 'game/hide', id: g.id, hidden: false })}>
                <Icon name="eye" size={14} /> Munculkan
              </button>
            </div>
          ))}

          <h2 className="sub-title">Jadwal</h2>
          {hiddenTasks.length === 0 && <Empty>Tidak ada jadwal yang dihilangkan.</Empty>}
          {hiddenTasks.map((t) => {
            const g = state.games.find((x) => x.id === t.gameId)
            return (
              <div key={t.id} className="card hidden-row">
                <TypeIcon type={t.type} size={26} />
                <b>{t.title}</b>
                {g && <GameChip game={g} />}
                <span className="spacer" />
                <button className="btn small" onClick={() => dispatch({ type: 'task/hide', id: t.id, hidden: false })}>
                  <Icon name="eye" size={14} /> Kembalikan
                </button>
                <button
                  className="btn small ghost danger-text"
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Hapus permanen?',
                      message: (
                        <>
                          <b>{t.title}</b> akan dihapus selamanya. Riwayat yang sudah tercatat tetap ada.
                        </>
                      ),
                      okLabel: 'Hapus',
                      tone: 'danger'
                    })
                    if (ok) dispatch({ type: 'task/delete', id: t.id })
                  }}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ======================= ACHIEVEMENT =======================
export function AchievementsPage({ state, now }: { state: AppState; now: number }) {
  const games = state.games.filter((g) => !g.hidden).sort((a, b) => a.order - b.order)
  return (
    <div className="page">
      <div className="hero plain">
        <h1>
          <Icon name="trophy" size={34} /> Achievement
        </h1>
        <p className="muted">Tiap game punya koleksi lencananya sendiri.</p>
      </div>
      {games.map((g) => {
        const s = gameStats(state, g, now)
        const unlocked = ACHIEVEMENTS.filter((a) => a.value(s) >= a.target).length
        return (
          <section key={g.id} className="ach-section" style={themeVars(g.theme)}>
            <h2>
              <GameIcon icon={g.icon} name={g.name} color={g.theme.main} size={34} /> {g.name}
              <span className="count">
                {unlocked}/{ACHIEVEMENTS.length}
              </span>
            </h2>
            <AchievementGrid state={state} now={now} game={g} />
          </section>
        )
      })}
    </div>
  )
}

// ======================= PENGATURAN =======================
export function SettingsPage({ state }: { state: AppState }) {
  const s = state.settings
  const set = (patch: Partial<typeof s>) => dispatch({ type: 'settings/update', patch })
  const [testSent, setTestSent] = useState<null | boolean>(null)
  const appearance = s.appearance ?? 'system'
  return (
    <div className="page">
      <div className="hero plain">
        <h1>
          <Icon name="gear" size={34} /> Pengaturan
        </h1>
      </div>

      <div className="card settings">
        <h2>
          <Icon name="moon" size={24} /> Tampilan
        </h2>
        <div className="toggle-row">
          <span>
            <b>Mode warna</b>
            <small>Bisa juga diganti cepat lewat tombol bulan/matahari di pojok atas</small>
          </span>
          <div className="seg">
            {(
              [
                ['light', 'Terang'],
                ['dark', 'Gelap'],
                ['system', 'Ikuti Windows']
              ] as const
            ).map(([v, l]) => (
              <button key={v} className={appearance === v ? 'on' : ''} onClick={() => set({ appearance: v })}>
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>

      <SyncSettings state={state} />

      <div className="card settings">
        <h2>
          <Envelope size={30} count={3} /> Notifikasi
        </h2>
        <p className="muted">Notifikasi cuma bilang "Ada tugas yang belum selesai" plus jumlahnya, tanpa rincian.</p>
        <Toggle label="Saat PC baru dinyalakan" hint="Muncul begitu Questlog jalan setelah login" checked={s.notifyOnStartup} onChange={(v) => set({ notifyOnStartup: v })} />
        <Toggle label="Saat laptop dibuka lagi" hint="Setelah sleep atau kunci layar" checked={s.notifyOnWake} onChange={(v) => set({ notifyOnWake: v })} />
        <Toggle label="Sebelum daily reset" checked={s.notifyBeforeReset} onChange={(v) => set({ notifyBeforeReset: v })} />
        {s.notifyBeforeReset && (
          <HoursField label="Ingatkan berapa jam sebelum reset" value={s.beforeResetHours} onChange={(v) => set({ beforeResetHours: v })} />
        )}
        <Toggle label="Sebelum event berakhir" checked={s.notifyBeforeEvent} onChange={(v) => set({ notifyBeforeEvent: v })} />
        <HoursField
          label="Event masuk hitungan amplop & diingatkan berapa jam sebelum berakhir"
          value={s.beforeEventHours}
          onChange={(v) => set({ beforeEventHours: v })}
        />
        <Toggle label="Saat harvest siap dipanen" checked={s.notifyHarvestReady} onChange={(v) => set({ notifyHarvestReady: v })} />
        <div className="row test-row">
          <button className="btn small" onClick={async () => setTestSent(await api.testNotify())}>
            <Icon name="bell" size={14} /> Tes notifikasi
          </button>
          <button className="btn small ghost" onClick={() => api.openNotifSettings()}>
            Buka pengaturan notifikasi Windows
          </button>
        </div>
        {testSent !== null && (
          <div className="notif-help pop-in">
            {testSent ? (
              <>
                <b>Notifikasi sudah dikirim ke Windows.</b> Kalau tidak muncul di pojok kanan bawah, biasanya karena:
                <ul>
                  <li>
                    <b>Mode Jangan Ganggu (Do not disturb)</b> sedang aktif. Windows 11 bisa menyalakannya otomatis saat main game atau
                    layar penuh. Matikan lewat ikon jam di taskbar.
                  </li>
                  <li>
                    Di Pengaturan Windows → Notifikasi → <b>Questlog</b>, pastikan "Tampilkan banner notifikasi" aktif.
                  </li>
                </ul>
                Notifikasi yang tidak sempat muncul tetap tersimpan di pusat notifikasi (klik jam di taskbar).
              </>
            ) : (
              <>Windows menolak notifikasi. Cek Pengaturan Windows → Notifikasi.</>
            )}
          </div>
        )}
      </div>

      <PlaySettings state={state} />

      <WidgetHotkeySettings state={state} />

      <DataSettings state={state} />

      <div className="card settings">
        <h2>
          <Icon name="home" size={26} /> Aplikasi
        </h2>
        <Toggle label="Jalan otomatis saat login Windows" hint="Berlaku di versi yang sudah di-install" checked={s.launchAtLogin} onChange={(v) => set({ launchAtLogin: v })} />
        <Toggle label="Tutup jendela = sembunyi ke tray" hint="Biar pengingat tetap jalan" checked={s.closeToTray} onChange={(v) => set({ closeToTray: v })} />
      </div>
    </div>
  )
}

const REGION_LABEL: Record<SyncRegion, string> = { asia: 'Asia', america: 'Amerika', europe: 'Eropa', tw: 'TW/HK/MO' }

/** Status & tombol sinkron untuk satu game. */
export function SyncStatusLine({ state, game, now, compact }: { state: AppState; game: Game; now: number; compact?: boolean }) {
  const [busy, setBusy] = useState(false)
  if (!game.sync) return null
  const st = state.syncStatus?.[game.id]
  const auto = state.tasks.filter((t) => t.gameId === game.id && t.type === 'event' && t.source && !t.endedAt && !t.hidden).length
  const run = async () => {
    setBusy(true)
    try {
      await api.syncNow(game.id)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={`sync-line ${compact ? 'compact' : ''}`}>
      <span className={`sync-dot ${!game.sync.enabled ? 'off' : st?.lastError ? 'err' : 'ok'}`} />
      <span className="sync-text">
        {!game.sync.enabled ? (
          'Event otomatis mati'
        ) : st?.lastError ? (
          <>Gagal sinkron: {st.lastError}</>
        ) : st?.lastSync ? (
          <>
            Event otomatis · {auto} aktif · sinkron {formatLeft(Math.max(1000, now - st.lastSync))} lalu
          </>
        ) : (
          'Event otomatis · menunggu sinkron pertama'
        )}
      </span>
      {game.sync.enabled && (
        <button className="btn small ghost" onClick={run} disabled={busy} title="Ambil event terbaru dari pengumuman resmi">
          <span className={busy ? 'spin' : ''} style={{ display: 'inline-flex' }}>
            <Icon name="sync" size={14} />
          </span>
          {busy ? 'Menyinkron…' : 'Sinkron'}
        </button>
      )}
    </div>
  )
}

function SyncSettings({ state }: { state: AppState }) {
  const now = useNow(30_000)
  const supported = state.games.filter((g) => g.sync)
  const others = state.games.filter((g) => !g.sync && !g.hidden)
  const update = (g: Game, patch: Partial<NonNullable<Game['sync']>>) =>
    dispatch({ type: 'game/update', id: g.id, patch: { sync: { ...g.sync!, ...patch } } })
  return (
    <div className="card settings">
      <h2>
        <Icon name="sync" size={24} /> Event otomatis
      </h2>
      <p className="muted">
        Event diambil dari pengumuman resmi game, atau dari situs komunitas kalau game-nya tidak punya (sumber tiap game tertulis di bawah). Dicek tiap 3 jam
        dan setiap aplikasi dibuka. Event yang sudah kamu Done atau hilangkan tidak akan muncul lagi. Kamu tetap bisa menambah event manual.
        Wiki Fandom tidak dipakai karena menolak akses otomatis.
      </p>
      <Toggle
        label="Checklist otomatis untuk event"
        hint="Day 1, Day 2, … mengikuti jam reset game. Event lebih dari 16 hari dibagi per minggu. Banner tidak diberi checklist."
        checked={state.settings.autoChecklist}
        onChange={(v) => dispatch({ type: 'settings/update', patch: { autoChecklist: v } })}
      />
      {supported.map((g) => (
        <div key={g.id} className="sync-game" style={themeVars(g.theme)}>
          <div className="sync-game-head">
            <GameIcon icon={g.icon} name={g.name} color={g.theme.main} size={34} />
            <b>{g.name}</b>
            <span className="spacer" />
            {REGIONAL_PROVIDERS.includes(g.sync!.provider) ? (
              <select value={g.sync!.region} onChange={(e) => update(g, { region: e.target.value as SyncRegion })} title="Server">
                {(Object.keys(REGION_LABEL) as SyncRegion[]).map((r) => (
                  <option key={r} value={r}>
                    Server {REGION_LABEL[r]}
                  </option>
                ))}
              </select>
            ) : (
              <span className="muted small-note">Server Global</span>
            )}
            <button className={`toggle ${g.sync!.enabled ? 'on' : ''}`} onClick={() => update(g, { enabled: !g.sync!.enabled })} aria-pressed={g.sync!.enabled}>
              <i />
            </button>
          </div>
          {g.sync!.enabled && (
            <>
              {BANNER_LABEL[g.sync!.provider] !== '' && (
                <label className="check-row">
                  <input type="checkbox" checked={g.sync!.includeBanners} onChange={(e) => update(g, { includeBanners: e.target.checked })} />
                  {BANNER_LABEL[g.sync!.provider] ?? 'Sertakan banner gacha (warp/wish/signal search/scout/rekrutmen/draw/convene)'}
                </label>
              )}
              <p className="muted small-note">Sumber: {SYNC_SOURCE[g.sync!.provider]}</p>
              <SyncStatusLine state={state} game={g} now={now} compact />
            </>
          )}
        </div>
      ))}
      {others.length > 0 && (
        <div className="muted small-note no-sync">
          <p>Belum ada event otomatis untuk game di bawah ini. Event-nya ditambah manual.</p>
          <ul>
            {others.map((g) => (
              <li key={g.id}>
                <b>{g.name}</b>: {NO_SYNC_REASON[g.id] ?? 'game tambahanmu sendiri, belum ada sumber yang bisa dibaca otomatis'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function HoursField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="hours-field">
      <span>{label}</span>
      <input type="number" min={1} max={168} value={value} onChange={(e) => onChange(Math.max(1, Math.min(168, Number(e.target.value) || 1)))} />
      <small>jam</small>
    </label>
  )
}
