import { useEffect } from 'react'
import type { AppState, Game, Task } from '@shared/types'
import { HOME_THEME } from '@shared/presets'
import { harvestReadyAt, isPending, isResetDone, pendingTasks, taskNextReset, visibleTasks } from '@shared/logic'
import { DAY, formatLeft, periodLabel } from '@shared/time'
import { api, useAppState, useNow } from './api'
import { Envelope, GameIcon, Icon, Logo } from './icons'
import { eventDoneMessage, useTaskDone } from './TaskCard'
import { ConfirmProvider, ToastProvider, applyRootTheme, themeVars, useDarkMode } from './ui'

const MAX_ROWS = 14

interface Row {
  task: Task
  game: Game
  due: number
  label: string
  hot: boolean
}

/** Daftar ringkas: yang paling mendesak di atas (harvest siap → yang belum selesai → yang mendekat). */
function widgetRows(state: AppState, now: number): Row[] {
  const rows: Row[] = []
  for (const t of visibleTasks(state)) {
    const game = state.games.find((g) => g.id === t.gameId)
    if (!game || game.hidden) continue
    const pending = isPending(t, state, now)
    if (t.type === 'reset') {
      if (isResetDone(t, game, now)) continue
      const due = taskNextReset(t, game, now)
      rows.push({ task: t, game, due, label: `${periodLabel[t.period]} · reset ${formatLeft(due - now)}`, hot: pending })
    } else if (t.type === 'event') {
      if (t.deadline - now > 3 * DAY && !pending) continue
      const left = t.checklist.filter((c) => !c.done).length
      rows.push({
        task: t,
        game,
        due: t.deadline,
        label: `Event · sisa ${formatLeft(t.deadline - now)}${left ? ` · ${left} checklist` : ''}`,
        hot: pending
      })
    } else {
      const ready = harvestReadyAt(t)
      rows.push({ task: t, game, due: ready, label: ready <= now ? 'Siap dipanen!' : `Harvest · siap ${formatLeft(ready - now)}`, hot: ready <= now })
    }
  }
  return rows.sort((a, b) => Number(b.hot) - Number(a.hot) || a.due - b.due)
}

export default function WidgetApp() {
  const state = useAppState()
  useEffect(() => document.body.classList.add('widget-mode'), [])
  if (!state) return null
  return (
    <ConfirmProvider>
      <ToastProvider>
        <WidgetView state={state} />
      </ToastProvider>
    </ConfirmProvider>
  )
}

function WidgetView({ state }: { state: AppState }) {
  const now = useNow(15_000)
  const dark = useDarkMode(state)
  useEffect(() => applyRootTheme(HOME_THEME), [dark])

  const count = pendingTasks(state, now).length
  const rows = widgetRows(state, now)
  const shown = rows.slice(0, MAX_ROWS)

  return (
    <div className="widget" style={themeVars(HOME_THEME)}>
      <header className="widget-head" data-tauri-drag-region>
        <Logo size={20} />
        <b data-tauri-drag-region>Questlog</b>
        <span className="widget-count" title={`${count} tugas belum selesai`}>
          <Envelope size={22} count={count} />
        </span>
        <span className="spacer" />
        <button className="icon-btn sm" title="Buka Questlog" onClick={() => api.showMain()}>
          <Icon name="home" size={14} />
        </button>
        <button className="icon-btn sm" title="Tutup widget" onClick={() => api.setWidget(false)}>
          <Icon name="x" size={13} />
        </button>
      </header>
      <div className="widget-list">
        {shown.length === 0 ? (
          <div className="widget-empty">
            <Icon name="check" size={28} />
            Semua beres! Selamat main.
          </div>
        ) : (
          shown.map((r) => <WidgetRow key={r.task.id} row={r} state={state} now={now} />)
        )}
        {rows.length > shown.length && (
          <button className="widget-more" onClick={() => api.showMain()}>
            +{rows.length - shown.length} lagi di Questlog
          </button>
        )}
      </div>
    </div>
  )
}

function WidgetRow({ row, state, now }: { row: Row; state: AppState; now: number }) {
  const { task, game } = row
  const done = useTaskDone(task, game, state)
  const onDone = () => {
    if (task.type === 'event') return done(eventDoneMessage(task), 'Ya, selesai')
    if (task.type === 'harvest') {
      const ready = harvestReadyAt(task) <= now
      return done(
        <>
          {ready ? 'Panen' : 'Tandai done'} <b>{task.title}</b>? Timer mulai lagi dari sekarang.
        </>,
        ready ? 'Panen!' : 'Tetap done'
      )
    }
    return done(<>Tandai <b>{task.title}</b> sudah dikerjakan?</>, 'Ya, sudah')
  }
  return (
    <div className={`widget-row ${row.hot ? 'hot' : ''}`} style={themeVars(game.theme)}>
      <span className="widget-icon" title={game.name}>
        <GameIcon icon={game.icon} name={game.name} color={game.theme.main} size={26} />
      </span>
      <span className="widget-text">
        <b title={task.title}>{task.title}</b>
        <small>{row.label}</small>
      </span>
      <button className="widget-done" title="Done" onClick={onDone}>
        <Icon name="check" size={13} />
      </button>
    </div>
  )
}
