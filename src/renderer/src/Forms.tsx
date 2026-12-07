import { useMemo, useState } from 'react'
import type { AppState, ChecklistItem, Game, ResetPeriod, Task, TaskType } from '@shared/types'
import { themeFromColor } from '@shared/presets'
import { DAY, dayName, formatClock, formatDuration, periodLabel } from '@shared/time'
import { dispatch } from './api'
import { BUILTIN_ICON_KEYS, GameIcon, Icon, TypeIcon } from './icons'
import { Modal, useConfirm } from './ui'
import { PlayExeField } from './Playtime'

const uid = () => crypto.randomUUID()

function toLocalInput(t: number): string {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

const TYPE_INFO: Record<TaskType, { name: string; desc: string }> = {
  reset: { name: 'Daily / Reset', desc: 'Reset di jam tetap (harian, mingguan, bulanan). Contoh: commission harian.' },
  event: { name: 'Event', desc: 'Punya deadline & checklist. Selesai → masuk riwayat.' },
  harvest: { name: 'Harvest', desc: 'Timer mulai saat kamu klik done. Contoh: farm tiap 7 hari.' }
}

// ======================= FORM TUGAS =======================
export function TaskForm({
  state,
  gameId: initialGame,
  editing,
  presetType,
  onClose
}: {
  state: AppState
  gameId?: string
  editing?: Task
  presetType?: TaskType
  onClose: () => void
}) {
  const games = state.games.filter((g) => !g.hidden).sort((a, b) => a.order - b.order)
  const [type, setType] = useState<TaskType | null>(editing?.type ?? presetType ?? null)
  const [gameId, setGameId] = useState(editing?.gameId ?? initialGame ?? games[0]?.id ?? '')
  const [title, setTitle] = useState(editing?.title ?? '')
  const [note, setNote] = useState(editing?.note ?? '')
  const [period, setPeriod] = useState<ResetPeriod>(editing?.type === 'reset' ? editing.period : 'daily')
  const editReset = editing?.type === 'reset' ? editing.resetAt : undefined
  const [ownReset, setOwnReset] = useState(!!editReset)
  const [resetTime, setResetTime] = useState(() => {
    if (editReset) return formatClock(editReset.hour, editReset.minute)
    const g = state.games.find((x) => x.id === (editing?.gameId ?? initialGame))
    return g ? formatClock(g.resetHour, g.resetMinute) : '04:00'
  })
  const [deadline, setDeadline] = useState(() => {
    if (editing?.type === 'event') return toLocalInput(editing.deadline)
    const d = new Date(Date.now() + 7 * DAY)
    d.setMinutes(0, 0, 0)
    return toLocalInput(d.getTime())
  })
  const [checklist, setChecklist] = useState<ChecklistItem[]>(editing?.type === 'event' ? editing.checklist : [])
  const [newItem, setNewItem] = useState('')
  const dur = editing?.type === 'harvest' ? editing.durationMinutes : 24 * 60
  const [dDays, setDDays] = useState(Math.floor(dur / 1440))
  const [dHours, setDHours] = useState(Math.floor((dur % 1440) / 60))
  const [dMins, setDMins] = useState(dur % 60)
  const [agoDays, setAgoDays] = useState(0)
  const [agoHours, setAgoHours] = useState(0)
  const [error, setError] = useState('')

  const game = state.games.find((g) => g.id === gameId)
  const deadlineMs = new Date(deadline).getTime()
  const daysLeft = Math.max(1, Math.min(60, Math.ceil((deadlineMs - Date.now()) / DAY)))
  const [autoDays, setAutoDays] = useState(daysLeft)
  const durationMinutes = dDays * 1440 + dHours * 60 + dMins

  const addItem = () => {
    if (!newItem.trim()) return
    setChecklist([...checklist, { id: uid(), text: newItem.trim(), done: false }])
    setNewItem('')
  }
  const autoFill = () => {
    const n = Math.max(1, Math.min(60, autoDays))
    const existing = new Set(checklist.map((c) => c.text))
    const items = Array.from({ length: n }, (_, i) => `Day ${i + 1}`)
      .filter((t) => !existing.has(t))
      .map((text) => ({ id: uid(), text, done: false }))
    setChecklist([...checklist, ...items])
  }

  const save = async () => {
    if (!type) return
    if (!gameId) return setError('Pilih game dulu.')
    if (!title.trim()) return setError('Nama kegiatan belum diisi.')
    if (type === 'event' && (isNaN(deadlineMs) || (!editing && deadlineMs <= Date.now())))
      return setError('Deadline event harus di masa depan.')
    if (type === 'harvest' && durationMinutes < 1) return setError('Lama waktu tunggu harvest minimal 1 menit.')
    const [rh, rm] = resetTime.split(':').map(Number)
    const resetAt = type === 'reset' && ownReset && !isNaN(rh) ? { hour: rh, minute: rm || 0 } : undefined
    const pendingItem = newItem.trim() ? [{ id: uid(), text: newItem.trim(), done: false }] : []
    const fullChecklist = [...checklist, ...pendingItem]

    if (editing) {
      const patch: Partial<Task> =
        type === 'reset'
          ? { title: title.trim(), note: note.trim() || undefined, gameId, period, resetAt }
          : type === 'event'
            ? { title: title.trim(), note: note.trim() || undefined, gameId, deadline: deadlineMs, checklist: fullChecklist }
            : { title: title.trim(), note: note.trim() || undefined, gameId, durationMinutes }
      await dispatch({ type: 'task/update', id: editing.id, patch })
    } else if (type === 'reset') {
      await dispatch({ type: 'task/add', task: { type, gameId, title, note, period, resetAt } })
    } else if (type === 'event') {
      await dispatch({ type: 'task/add', task: { type, gameId, title, note, deadline: deadlineMs, checklist: fullChecklist } })
    } else {
      await dispatch({
        type: 'task/add',
        task: { type, gameId, title, note, durationMinutes, startedMinutesAgo: Math.min(agoDays * 1440 + agoHours * 60, durationMinutes) }
      })
    }
    onClose()
  }

  // Langkah 1: pilih jenis
  if (!type) {
    return (
      <Modal title="Kegiatan baru" onClose={onClose} width={640} theme={game?.theme}>
        <p className="muted">Mau bikin jadwal jenis apa?</p>
        <div className="type-picker">
          {(Object.keys(TYPE_INFO) as TaskType[]).map((t) => (
            <button key={t} className={`type-tile t-${t}`} onClick={() => setType(t)}>
              <TypeIcon type={t} size={54} />
              <b>{TYPE_INFO[t].name}</b>
              <small>{TYPE_INFO[t].desc}</small>
            </button>
          ))}
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      title={
        <span className="title-with-icon">
          <TypeIcon type={type} size={28} /> {editing ? 'Edit' : 'Tambah'} {TYPE_INFO[type].name}
        </span>
      }
      onClose={onClose}
      width={600}
      theme={game?.theme}
      footer={
        <>
          {!editing && !presetType && (
            <button className="btn ghost" onClick={() => setType(null)}>
              Ganti jenis
            </button>
          )}
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>
            Batal
          </button>
          <button className="btn primary" onClick={save}>
            Simpan
          </button>
        </>
      }
    >
      <div className="form">
        <label className="field">
          <span>Game</span>
          <div className="game-select">
            {games.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`game-pill ${g.id === gameId ? 'on' : ''}`}
                onClick={() => setGameId(g.id)}
                title={g.name}
                style={{ '--pill': g.theme.main } as React.CSSProperties}
              >
                <GameIcon icon={g.icon} name={g.name} color={g.theme.main} size={26} />
              </button>
            ))}
          </div>
          <small className="muted">{game?.name}</small>
        </label>

        <label className="field">
          <span>Nama kegiatan</span>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={type === 'reset' ? 'Contoh: Daily commission' : type === 'event' ? 'Contoh: Event serangan' : 'Contoh: Farm chand'}
          />
        </label>

        <label className="field">
          <span>Catatan / penjelasan (opsional)</span>
          <textarea
            rows={type === 'event' ? 3 : 2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={type === 'event' ? 'Penjelasan event versi kamu: syarat, hadiah incaran, tim yang dipakai…' : 'Detail kecil, misal lokasi world'}
          />
        </label>

        {type === 'reset' && (
          <div className="field">
            <span>Periode reset</span>
            <div className="seg">
              {(['daily', 'weekly', 'monthly'] as ResetPeriod[]).map((p) => (
                <button key={p} type="button" className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>
                  {periodLabel[p]}
                </button>
              ))}
            </div>
            {game && (
              <small className="muted">
                {ownReset ? 'Reset di jam sendiri' : `Ikut jam reset ${game.name}: ${formatClock(game.resetHour, game.resetMinute)}`}
                {period === 'weekly' && ` tiap ${dayName(game.weeklyResetDay)}`}
                {period === 'monthly' && ' tiap tanggal 1'}. Hanya daily harian yang dihitung untuk streak.
              </small>
            )}
            <label className="check-row">
              <input type="checkbox" checked={ownReset} onChange={(e) => setOwnReset(e.target.checked)} />
              Jam reset berbeda dari jam reset game
            </label>
            {ownReset && (
              <div className="inline-time">
                <input type="time" value={resetTime} onChange={(e) => setResetTime(e.target.value)} />
                <small className="muted">Contoh: toko harian yang reset jam 00:00 padahal daily game reset jam 03:00.</small>
              </div>
            )}
          </div>
        )}

        {type === 'event' && (
          <>
            <label className="field">
              <span>Deadline event</span>
              <input
                type="datetime-local"
                value={deadline}
                onChange={(e) => {
                  setDeadline(e.target.value)
                  const t = new Date(e.target.value).getTime()
                  if (!isNaN(t)) setAutoDays(Math.max(1, Math.min(60, Math.ceil((t - Date.now()) / DAY))))
                }}
              />
            </label>
            <div className="field">
              <span>Checklist</span>
              {checklist.length > 0 && (
                <ul className="edit-list">
                  {checklist.map((c) => (
                    <li key={c.id}>
                      <input
                        value={c.text}
                        onChange={(e) => setChecklist(checklist.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)))}
                      />
                      <button className="icon-btn sm" onClick={() => setChecklist(checklist.filter((x) => x.id !== c.id))} title="Hapus">
                        <Icon name="x" size={12} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="row">
                <input
                  value={newItem}
                  onChange={(e) => setNewItem(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addItem())}
                  placeholder="Tambah item, tekan Enter"
                />
                <button className="btn small" onClick={addItem}>
                  <Icon name="plus" size={14} />
                </button>
              </div>
              <div className="row auto-fill">
                <small>Isi otomatis</small>
                <button className="btn small ghost" onClick={autoFill}>
                  Day 1 – Day
                </button>
                <input type="number" min={1} max={60} value={autoDays} onChange={(e) => setAutoDays(Number(e.target.value))} className="num" />
              </div>
            </div>
          </>
        )}

        {type === 'harvest' && (
          <>
            <div className="field">
              <span>Waktu tunggu tiap siklus</span>
              <div className="row duration">
                <NumBox value={dDays} onChange={setDDays} label="hari" />
                <NumBox value={dHours} onChange={setDHours} label="jam" max={23} />
                <NumBox value={dMins} onChange={setDMins} label="menit" max={59} />
              </div>
              <div className="chips">
                {[
                  ['1 hari', 1440],
                  ['3 hari', 4320],
                  ['7 hari', 10080],
                  ['12 jam', 720]
                ].map(([l, m]) => (
                  <button
                    key={l}
                    className="chip"
                    onClick={() => {
                      const v = m as number
                      setDDays(Math.floor(v / 1440))
                      setDHours(Math.floor((v % 1440) / 60))
                      setDMins(v % 60)
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            {!editing && (
              <div className="field">
                <span>Sudah berjalan berapa lama? (opsional)</span>
                <div className="row duration">
                  <NumBox value={agoDays} onChange={setAgoDays} label="hari" />
                  <NumBox value={agoHours} onChange={setAgoHours} label="jam" max={23} />
                </div>
                <small className="muted">
                  Kalau baru tanam sekarang biarkan 0. Siap dalam{' '}
                  {formatDuration(Math.max(0, durationMinutes - agoDays * 1440 - agoHours * 60))}.
                </small>
              </div>
            )}
            <small className="muted">Timer hanya mulai ulang saat kamu tekan Done, tidak otomatis.</small>
          </>
        )}

        {error && <p className="error">{error}</p>}
      </div>
    </Modal>
  )
}

function NumBox({ value, onChange, label, max }: { value: number; onChange: (v: number) => void; label: string; max?: number }) {
  return (
    <label className="numbox">
      <input
        type="number"
        min={0}
        max={max}
        value={value}
        onChange={(e) => onChange(Math.max(0, Math.min(max ?? 9999, Number(e.target.value) || 0)))}
      />
      <span>{label}</span>
    </label>
  )
}

// ======================= FORM GAME =======================
const SWATCHES = ['#e2703a', '#d39b2c', '#5e9d43', '#3e7c74', '#4f8aa8', '#3a4278', '#7a5aa6', '#cf7fa4', '#cf4040', '#8b5a2b', '#3f6b4a', '#2a2a2a']

async function fileToIcon(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = url
    })
    const size = 128
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')!
    const s = Math.max(size / img.width, size / img.height)
    const w = img.width * s
    const h = img.height * s
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
    return c.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function GameForm({ game, onClose, onSaved }: { game?: Game; onClose: () => void; onSaved?: (id?: string) => void }) {
  const confirm = useConfirm()
  const [name, setName] = useState(game?.name ?? '')
  const [color, setColor] = useState(game?.theme.main ?? SWATCHES[0])
  const [icon, setIcon] = useState(game?.icon ?? '')
  const [reset, setReset] = useState(game ? formatClock(game.resetHour, game.resetMinute) : '04:00')
  const [weekDay, setWeekDay] = useState(game?.weeklyResetDay ?? 1)
  const [playExe, setPlayExe] = useState<string[]>(game?.playExe ?? [])
  const [error, setError] = useState('')

  const theme = useMemo(
    () => (game && color === game.theme.main ? game.theme : themeFromColor(color)),
    [color, game]
  )

  const save = async () => {
    if (!name.trim()) return setError('Nama game belum diisi.')
    const [h, m] = reset.split(':').map(Number)
    const data = { name: name.trim(), theme, icon: icon || 'letter', resetHour: h || 0, resetMinute: m || 0, weeklyResetDay: weekDay, playExe }
    if (game) await dispatch({ type: 'game/update', id: game.id, patch: data })
    else await dispatch({ type: 'game/add', game: data })
    onSaved?.(game?.id)
    onClose()
  }

  const hide = async () => {
    if (!game) return
    const ok = await confirm({
      title: 'Sembunyikan game?',
      message: (
        <>
          <b>{game.name}</b> dan semua jadwalnya tidak akan tampil & tidak diingatkan. Data & riwayat tetap aman, bisa dimunculkan lagi dari
          Riwayat → Disembunyikan.
        </>
      ),
      okLabel: 'Sembunyikan',
      tone: 'danger'
    })
    if (ok) {
      await dispatch({ type: 'game/hide', id: game.id, hidden: true })
      onSaved?.(undefined)
      onClose()
    }
  }

  const remove = async () => {
    if (!game) return
    const ok = await confirm({
      title: 'Hapus game permanen?',
      message: (
        <>
          <b>{game.name}</b> beserta semua jadwal, riwayat, dan streak-nya akan dihapus permanen. Ini tidak bisa dibatalkan.
        </>
      ),
      okLabel: 'Hapus permanen',
      tone: 'danger'
    })
    if (ok) {
      await dispatch({ type: 'game/delete', id: game.id })
      onSaved?.(undefined)
      onClose()
    }
  }

  return (
    <Modal
      title={game ? `Edit ${game.name}` : 'Tambah game'}
      onClose={onClose}
      width={600}
      theme={theme}
      footer={
        <>
          {game && (
            <button className="btn ghost" onClick={hide}>
              <Icon name="eye-off" size={14} /> Sembunyikan
            </button>
          )}
          {game && !game.builtin && (
            <button className="btn ghost danger-text" onClick={remove}>
              <Icon name="trash" size={14} /> Hapus
            </button>
          )}
          <span className="spacer" />
          <button className="btn ghost" onClick={onClose}>
            Batal
          </button>
          <button className="btn primary" onClick={save}>
            Simpan
          </button>
        </>
      }
    >
      <div className="form">
        <div className="game-preview">
          <GameIcon icon={icon || 'letter'} name={name || '?'} color={theme.main} size={64} />
          <label className="field grow">
            <span>Nama game</span>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Wuthering Waves" />
          </label>
        </div>

        <div className="field">
          <span>Warna tema</span>
          <div className="swatches">
            {SWATCHES.map((c) => (
              <button key={c} className={`swatch ${c === color ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
            <label className="swatch custom" title="Warna lain">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
              <Icon name="plus" size={14} />
            </label>
          </div>
        </div>

        <div className="field">
          <span>Ikon</span>
          <div className="icon-grid">
            <button className={`icon-opt ${!icon || icon === 'letter' ? 'on' : ''}`} onClick={() => setIcon('letter')} title="Huruf awal">
              <GameIcon icon="letter" name={name || '?'} color={theme.main} size={36} />
            </button>
            {BUILTIN_ICON_KEYS.map((k) => (
              <button key={k} className={`icon-opt ${icon === `builtin:${k}` ? 'on' : ''}`} onClick={() => setIcon(`builtin:${k}`)}>
                <GameIcon icon={`builtin:${k}`} name="" color={theme.main} size={36} />
              </button>
            ))}
            {icon.startsWith('data:') && (
              <button className="icon-opt on">
                <GameIcon icon={icon} name="" color={theme.main} size={36} />
              </button>
            )}
            <label className="icon-opt upload" title="Upload gambar sendiri">
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (f) setIcon(await fileToIcon(f))
                }}
              />
              <Icon name="plus" size={18} />
              <small>Upload</small>
            </label>
          </div>
        </div>

        <div className="row two">
          <label className="field">
            <span>Jam reset harian (waktu PC)</span>
            <input type="time" value={reset} onChange={(e) => setReset(e.target.value)} />
          </label>
          <label className="field">
            <span>Reset mingguan tiap</span>
            <select value={weekDay} onChange={(e) => setWeekDay(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <option key={d} value={d}>
                  {dayName(d)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <PlayExeField value={playExe} onChange={setPlayExe} />
        {error && <p className="error">{error}</p>}
      </div>
    </Modal>
  )
}
