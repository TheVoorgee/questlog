import type { AppState, EventTask, Game, HarvestTask, ResetTask, Task } from '@shared/types'
import { displayStreak, harvestReadyAt, isResetDone, streakDoneToday, taskNextReset } from '@shared/logic'
import { HOUR, MIN, formatClock, formatDateTime, formatDuration, formatLeft, periodLabel } from '@shared/time'
import { dispatch } from './api'
import { Flame, Icon, TypeIcon } from './icons'
import { GameChip, themeVars, useConfirm, useToast } from './ui'

interface Props {
  task: Task
  game: Game
  state: AppState
  now: number
  showGame: boolean
  onEdit: (t: Task) => void
  onOpen?: (t: Task) => void
}

/** Alur Done (konfirmasi → dispatch → toast), dipakai kartu & modal detail. */
export function useTaskDone(task: Task, game: Game, state: AppState) {
  const confirm = useConfirm()
  const toast = useToast()
  return async (message: React.ReactNode, okLabel: string) => {
    const ok = await confirm({ title: 'Tandai selesai?', message, okLabel, theme: game.theme })
    if (!ok) return false
    const beforeDay = streakDoneToday(state, game, Date.now())
    const next = await dispatch({ type: 'task/done', id: task.id })
    const after = displayStreak(next, game, Date.now())
    if (!beforeDay && streakDoneToday(next, game, Date.now())) {
      toast(
        <>
          Semua daily {game.name} beres! Streak jadi <b>{after} hari</b>
        </>,
        <Flame size={30} />
      )
    } else if (task.type === 'event') {
      toast(<><b>{task.title}</b> tuntas & masuk riwayat. Mantap!</>, <TypeIcon type="event" size={28} />)
    } else if (task.type === 'harvest') {
      toast(<>Dipanen! Timer <b>{task.title}</b> mulai lagi.</>, <TypeIcon type="harvest" size={28} />)
    }
    return true
  }
}

export function eventDoneMessage(task: EventTask) {
  const total = task.checklist.length
  const checked = task.checklist.filter((c) => c.done).length
  return (
    <>
      Selesaikan event <b>{task.title}</b>? Event akan pindah ke riwayat dan hilang dari menu.
      {total > 0 && checked < total && <p className="warn">Masih ada {total - checked} checklist yang belum dicentang.</p>}
    </>
  )
}

export function TaskCard(props: Props) {
  const { task, game, showGame, onEdit, onOpen } = props
  const confirm = useConfirm()
  const done = useTaskDone(task, game, props.state)

  const hide = async () => {
    const ok = await confirm({
      title: 'Hilangkan tugas?',
      message: (
        <>
          <b>{task.title}</b> akan dihilangkan dari menu dan tidak diingatkan lagi. Kamu bisa mengembalikannya dari
          <i> Riwayat → Disembunyikan</i>.
        </>
      ),
      okLabel: 'Hilangkan',
      tone: 'danger',
      theme: game.theme
    })
    if (ok) dispatch({ type: 'task/hide', id: task.id, hidden: true })
  }

  // klik di area kosong kartu event → buka detail (tombol/checkbox tetap berfungsi normal)
  const clickable = task.type === 'event' && !!onOpen
  const onCardClick = (e: React.MouseEvent) => {
    if (!clickable) return
    if ((e.target as HTMLElement).closest('button, input, label, a')) return
    onOpen!(task)
  }

  let body: React.ReactNode
  let cls = ''
  if (task.type === 'reset') {
    const r = renderReset(task, props, done)
    body = r.body
    cls = r.cls
  } else if (task.type === 'event') {
    const r = renderEvent(task, props, done)
    body = r.body
    cls = r.cls
  } else {
    const r = renderHarvest(task, props, done)
    body = r.body
    cls = r.cls
  }

  return (
    <article
      className={`card task ${cls} ${clickable ? 'clickable' : ''}`}
      style={themeVars(game.theme)}
      onClick={onCardClick}
      title={clickable ? 'Klik untuk lihat detail event' : undefined}
    >
      <header>
        <div className="task-meta">
          {showGame && <GameChip game={game} />}
          <span className="type-tag">
            <TypeIcon type={task.type} size={16} />
            {task.type === 'reset' ? periodLabel[task.period] : task.type === 'event' ? (task.source?.banner ? 'Banner' : 'Event') : 'Harvest'}
          </span>
          {task.type === 'event' && task.source && (
            <span className="type-tag auto" title="Diambil otomatis dari pengumuman resmi game">
              <Icon name="sync" size={11} /> Auto
            </span>
          )}
        </div>
        <div className="task-tools">
          {clickable && (
            <button className="icon-btn sm" title="Detail event" onClick={() => onOpen!(task)}>
              <Icon name="info" size={14} />
            </button>
          )}
          <button className="icon-btn sm" title="Edit" onClick={() => onEdit(task)}>
            <Icon name="edit" size={14} />
          </button>
          <button className="icon-btn sm" title="Hilangkan" onClick={hide}>
            <Icon name="eye-off" size={14} />
          </button>
        </div>
      </header>
      <h3 title={clickable ? undefined : task.title}>{task.title}</h3>
      {task.note && <p className="note">{task.note}</p>}
      {body}
    </article>
  )
}

type DoneFn = (message: React.ReactNode, okLabel: string) => Promise<boolean>

function renderReset(task: ResetTask, { game, now, state }: Props, done: DoneFn) {
  const isDone = isResetDone(task, game, now)
  const resetAt = taskNextReset(task, game, now)
  const left = resetAt - now
  const urgent = !isDone && left <= state.settings.beforeResetHours * HOUR
  return {
    cls: isDone ? 'is-done' : urgent ? 'is-urgent' : '',
    body: (
      <>
        <div className="status-line">
          <Icon name="clock" size={16} />
          {isDone ? (
            <span>
              Beres! Reset lagi dalam <b>{formatLeft(left)}</b>
            </span>
          ) : (
            <span>
              Reset dalam <b>{formatLeft(left)}</b>
            </span>
          )}
        </div>
        {task.resetAt && <div className="sub">Reset sendiri jam {formatClock(task.resetAt.hour, task.resetAt.minute)}</div>}
        <button
          className={`btn done-btn ${isDone ? 'done' : 'primary'}`}
          disabled={isDone}
          onClick={() => done(<>Tandai <b>{task.title}</b> sudah dikerjakan untuk periode ini?</>, 'Ya, sudah')}
        >
          <Icon name="check" size={16} /> {isDone ? 'Sudah selesai' : 'Done'}
        </button>
      </>
    )
  }
}

function renderEvent(task: EventTask, { now, state }: Props, done: DoneFn) {
  const left = task.deadline - now
  const total = task.checklist.length
  const checked = task.checklist.filter((c) => c.done).length
  const urgent = left <= state.settings.beforeEventHours * HOUR
  return {
    cls: urgent ? 'is-urgent' : '',
    body: (
      <>
        <div className="status-line">
          <Icon name="clock" size={16} />
          <span>
            Berakhir dalam <b>{formatLeft(left)}</b>
          </span>
        </div>
        <div className="sub">{formatDateTime(task.deadline)}</div>
        {total > 0 && (
          <>
            <div className="progress" title={`${checked}/${total}`}>
              <i style={{ width: `${(checked / total) * 100}%` }} />
              <span>
                {checked}/{total}
              </span>
            </div>
            <ul className="checklist">
              {task.checklist.map((c) => (
                <li key={c.id}>
                  <label className={c.done ? 'checked' : ''}>
                    <input
                      type="checkbox"
                      checked={c.done}
                      onChange={(e) => dispatch({ type: 'event/check', id: task.id, itemId: c.id, done: e.target.checked })}
                    />
                    <span className="box">{c.done && <Icon name="check" size={12} />}</span>
                    {c.text}
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
        <button
          className="btn done-btn primary"
          onClick={() => done(eventDoneMessage(task), 'Ya, selesai')}
        >
          <Icon name="check" size={16} /> Done event
        </button>
      </>
    )
  }
}

function renderHarvest(task: HarvestTask, { now }: Props, done: DoneFn) {
  const readyAt = harvestReadyAt(task)
  const ready = now >= readyAt
  const pct = Math.min(100, ((now - task.cycleStart) / (task.durationMinutes * MIN)) * 100)
  return {
    cls: ready ? 'is-ready' : '',
    body: (
      <>
        <div className="status-line">
          <Icon name="clock" size={16} />
          {ready ? (
            <span className="ready-text">Siap dipanen!</span>
          ) : (
            <span>
              Siap dalam <b>{formatLeft(readyAt - now)}</b>
            </span>
          )}
        </div>
        <div className="progress grow">
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="sub">
          Siklus {formatDuration(task.durationMinutes)} · sudah dipanen {task.harvestCount}x
        </div>
        <button
          className={`btn done-btn ${ready ? 'primary' : 'ghost'}`}
          onClick={() =>
            done(
              ready ? (
                <>
                  Panen <b>{task.title}</b>? Timer {formatDuration(task.durationMinutes)} akan mulai lagi dari sekarang.
                </>
              ) : (
                <>
                  <b>{task.title}</b> belum siap (masih {formatLeft(readyAt - now)}). Tetap tandai done dan mulai ulang timer dari
                  sekarang?
                </>
              ),
              ready ? 'Panen!' : 'Tetap done'
            )
          }
        >
          <Icon name="check" size={16} /> Done
        </button>
      </>
    )
  }
}
