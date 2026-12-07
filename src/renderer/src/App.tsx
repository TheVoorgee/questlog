import { useEffect, useState } from 'react'
import type { AppState } from '@shared/types'
import { HOME_THEME } from '@shared/presets'
import { displayStreak, pendingTasks, streakDoneToday } from '@shared/logic'
import { api, dispatch, useAppState, useNow } from './api'
import { pushBadge } from './badge'
import { Flame, GameIcon, Icon, Logo } from './icons'
import { GameForm } from './Forms'
import { AchievementsPage, GamePage, HistoryPage, HomePage, SettingsPage } from './Pages'
import { MusicPlayer } from './MusicPlayer'
import { ReportPage } from './Report'
import { ConfirmProvider, ToastProvider, applyRootTheme, resolveTheme, themeVars, useDarkMode } from './ui'

type View = { kind: 'home' } | { kind: 'game'; id: string } | { kind: 'history' } | { kind: 'report' } | { kind: 'achievements' } | { kind: 'settings' }

export default function App() {
  const state = useAppState()
  if (!state) return <div className="loading">Memuat…</div>
  return (
    <ConfirmProvider>
      <ToastProvider>
        <Shell state={state} />
      </ToastProvider>
    </ConfirmProvider>
  )
}

function Shell({ state }: { state: AppState }) {
  const now = useNow(5000)
  const [view, setView] = useState<View>({ kind: 'home' })
  const [gameForm, setGameForm] = useState<{ id?: string } | null>(null)

  const games = state.games.filter((g) => !g.hidden).sort((a, b) => a.order - b.order)
  const current = view.kind === 'game' ? state.games.find((g) => g.id === view.id && !g.hidden) : undefined
  const theme = current?.theme ?? HOME_THEME
  const pending = pendingTasks(state, now)

  // mode gelap: ikuti pilihan user, atau ikuti Windows
  const dark = useDarkMode(state) // harus sebelum themeVars dipanggil di render ini

  // kalau game yang dibuka dihapus/disembunyikan, balik ke beranda
  useEffect(() => {
    if (view.kind === 'game' && !current) setView({ kind: 'home' })
  }, [view, current])

  // tray + notifikasi badge
  useEffect(() => {
    pushBadge(pending.length)
  }, [pending.length])

  // tema seluruh dokumen + warna tombol jendela
  useEffect(() => {
    applyRootTheme(theme)
    api.setTitlebar(resolveTheme(theme).bg, dark ? '#f3e8d6' : '#2b2118')
  }, [theme, dark])

  return (
    <div className="app" style={themeVars(theme)} data-game={current?.id ?? 'home'}>
      <div className={`titlebar ${api.win ? 'has-wc' : ''}`} data-tauri-drag-region>
        <Logo size={26} />
        <b data-tauri-drag-region>Questlog</b>
        {current && <span className="tb-sub" data-tauri-drag-region>· {current.name}</span>}
        <span className="spacer" data-tauri-drag-region />
        <button
          className="mode-btn"
          title={state.settings.widgetOpen ? 'Tutup widget mini' : 'Munculkan widget mini (selalu di atas)'}
          onClick={() => api.setWidget(!state.settings.widgetOpen)}
          aria-pressed={state.settings.widgetOpen}
        >
          <Icon name="widget" size={18} />
        </button>
        <button
          className="mode-btn"
          title={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
          onClick={() => dispatch({ type: 'settings/update', patch: { appearance: dark ? 'light' : 'dark' } })}
        >
          <Icon name={dark ? 'sun' : 'moon'} size={18} />
        </button>
        {api.win && <WindowButtons />}
      </div>

      <aside className="sidebar">
        <button className={`nav-item ${view.kind === 'home' ? 'on' : ''}`} onClick={() => setView({ kind: 'home' })}>
          <span className="nav-icon home-icon">
            <Icon name="home" size={22} />
          </span>
          <span className="nav-name">Semua Game</span>
          {pending.length > 0 && <span className="bubble">{pending.length}</span>}
        </button>

        <div className="nav-label">Game</div>
        <div className="game-nav">
          {games.map((g) => {
            const p = pending.filter((t) => t.gameId === g.id).length
            const s = displayStreak(state, g, now)
            const lit = streakDoneToday(state, g, now)
            return (
              <button
                key={g.id}
                className={`nav-item game ${view.kind === 'game' && view.id === g.id ? 'on' : ''}`}
                style={themeVars(g.theme)}
                onClick={() => setView({ kind: 'game', id: g.id })}
              >
                <span className="nav-icon">
                  <GameIcon icon={g.icon} name={g.name} color={g.theme.main} size={32} />
                </span>
                <span className="nav-name">{g.name}</span>
                {state.playLive[g.id] && <span className="nav-live" title="Sedang main, waktu sedang dihitung" />}
                {s > 0 && (
                  <span className={`nav-streak ${lit ? 'lit' : ''}`} title={`Streak ${s} hari`}>
                    <Flame size={14} lit={lit} />
                    {s}
                  </span>
                )}
                {p > 0 && <span className="bubble">{p}</span>}
              </button>
            )
          })}
          <button className="nav-item add" onClick={() => setGameForm({})}>
            <span className="nav-icon">
              <Icon name="plus" size={18} />
            </span>
            <span className="nav-name">Tambah game</span>
          </button>
        </div>

        <div className="nav-bottom">
          <MusicPlayer volume={state.settings.musicVolume ?? 0.5} />
          <button className={`nav-item ${view.kind === 'history' ? 'on' : ''}`} onClick={() => setView({ kind: 'history' })}>
            <span className="nav-icon">
              <Icon name="history" size={20} />
            </span>
            <span className="nav-name">Riwayat</span>
          </button>
          <button className={`nav-item ${view.kind === 'report' ? 'on' : ''}`} onClick={() => setView({ kind: 'report' })}>
            <span className="nav-icon">
              <Icon name="chart" size={20} />
            </span>
            <span className="nav-name">Laporan</span>
          </button>
          <button className={`nav-item ${view.kind === 'achievements' ? 'on' : ''}`} onClick={() => setView({ kind: 'achievements' })}>
            <span className="nav-icon">
              <Icon name="trophy" size={20} />
            </span>
            <span className="nav-name">Achievement</span>
          </button>
          <button className={`nav-item ${view.kind === 'settings' ? 'on' : ''}`} onClick={() => setView({ kind: 'settings' })}>
            <span className="nav-icon">
              <Icon name="gear" size={20} />
            </span>
            <span className="nav-name">Pengaturan</span>
          </button>
        </div>
      </aside>

      <main className="content" key={view.kind === 'game' ? view.id : view.kind}>
        {view.kind === 'home' && <HomePage state={state} now={now} onOpenGame={(id) => setView({ kind: 'game', id })} />}
        {view.kind === 'game' && current && (
          <GamePage state={state} now={now} game={current} onEdit={() => setGameForm({ id: current.id })} />
        )}
        {view.kind === 'history' && <HistoryPage state={state} />}
        {view.kind === 'report' && <ReportPage state={state} now={now} />}
        {view.kind === 'achievements' && <AchievementsPage state={state} now={now} />}
        {view.kind === 'settings' && <SettingsPage state={state} />}
      </main>

      {gameForm && (
        <GameForm
          game={gameForm.id ? state.games.find((g) => g.id === gameForm.id) : undefined}
          onClose={() => setGameForm(null)}
        />
      )}
    </div>
  )
}

/** Tombol minimize / maximize / tutup untuk versi Tauri (jendela tanpa bingkai bawaan). */
function WindowButtons() {
  const w = api.win!
  return (
    <div className="win-btns">
      <button className="win-btn" title="Kecilkan" onClick={w.minimize}>
        <svg viewBox="0 0 12 12" width="12" height="12"><path d="M1 6h10" /></svg>
      </button>
      <button className="win-btn" title="Perbesar / kembalikan" onClick={w.toggleMaximize}>
        <svg viewBox="0 0 12 12" width="12" height="12"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5" /></svg>
      </button>
      <button className="win-btn close" title="Tutup" onClick={w.close}>
        <svg viewBox="0 0 12 12" width="12" height="12"><path d="M2 2l8 8M10 2l-8 8" /></svg>
      </button>
    </div>
  )
}
