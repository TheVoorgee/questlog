import { useMemo, useState } from 'react'
import type { AppState, Game } from '@shared/types'
import { formatPlay, localDayKey, playOnDay, playTotal } from '@shared/logic'
import { DAY, HOUR, MIN, dayName, formatClock, formatDateTime, formatShortDate } from '@shared/time'
import { api, dispatch } from './api'
import { Icon } from './icons'
import { Modal, useConfirm, useToast } from './ui'

const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']

/** "01:23:45" untuk sesi berjalan */
function clockOf(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}

// ---------- Chip di header halaman game ----------
export function PlayChip({ state, game, now }: { state: AppState; game: Game; now: number }) {
  const live = state.playLive[game.id]
  const total = playTotal(state, game.id, now)
  const today = playOnDay(state, game.id, now, now)
  const sessionMs = live ? live.ms + Math.max(0, now - live.countedTo) : 0
  const toggle = () => dispatch(live ? { type: 'play/stop', gameId: game.id } : { type: 'play/start', gameId: game.id, source: 'manual' })
  return (
    <span className={`play-chip ${live ? 'live' : ''}`}>
      <Icon name="clock" size={18} />
      <span className="play-text">
        {live ? (
          <>
            <b className="tabular">{clockOf(sessionMs)}</b>
            <small>{live.source === 'auto' ? 'Terdeteksi sedang main' : 'Timer manual berjalan'}</small>
          </>
        ) : (
          <>
            <b>{formatPlay(total)}</b>
            <small>total main · hari ini {formatPlay(today)}</small>
          </>
        )}
      </span>
      {(!live || live.source === 'manual') && (
        <button className={`btn small ${live ? '' : 'primary'}`} onClick={toggle} title={live ? 'Hentikan timer' : 'Mulai hitung waktu main secara manual'}>
          <Icon name={live ? 'pause' : 'play'} size={12} /> {live ? 'Berhenti' : 'Mulai main'}
        </button>
      )}
    </span>
  )
}

// ---------- Bagian statistik ----------
export function PlaySection({ state, game, now }: { state: AppState; game: Game; now: number }) {
  const toast = useToast()
  const confirm = useConfirm()
  const p = state.playtime[game.id]
  const live = state.playLive[game.id]
  const total = playTotal(state, game.id, now)
  const days = useMemo(() => {
    const out: { key: string; t: number; ms: number }[] = []
    const d = new Date(now)
    d.setHours(12, 0, 0, 0)
    for (let i = 13; i >= 0; i--) {
      const t = d.getTime() - i * DAY
      out.push({ key: localDayKey(t), t, ms: playOnDay(state, game.id, t, now) })
    }
    return out
  }, [state, game.id, now])
  const week = days.slice(-7).reduce((a, d) => a + d.ms, 0)
  const playedDays = Object.keys(p?.days ?? {}).length
  const max = Math.max(HOUR, ...days.map((d) => d.ms))
  const [h, setH] = useState(0)
  const [m, setM] = useState(30)

  const adjust = async (sign: 1 | -1) => {
    const minutes = sign * (h * 60 + m)
    if (!minutes) return
    if (sign < 0) {
      const ok = await confirm({
        title: 'Kurangi waktu main?',
        message: (
          <>
            Total waktu main <b>{game.name}</b> dikurangi {formatPlay(-minutes * MIN)} dari hari ini.
          </>
        ),
        okLabel: 'Kurangi'
      })
      if (!ok) return
    }
    await dispatch({ type: 'play/adjust', gameId: game.id, minutes })
    toast(<>{sign > 0 ? 'Ditambahkan' : 'Dikurangi'} {formatPlay(Math.abs(minutes) * MIN)} untuk hari ini.</>, <Icon name="clock" size={24} />)
  }

  const tiles: [string, string][] = [
    ['Total waktu main', formatPlay(total)],
    ['7 hari terakhir', formatPlay(week)],
    ['Sesi terpanjang', formatPlay(Math.max(p?.longest ?? 0, live?.ms ?? 0))],
    ['Hari bermain', String(playedDays)],
    ['Rata-rata per hari main', formatPlay(playedDays ? (p?.total ?? 0) / playedDays : 0)],
    ['Jumlah sesi', String(p?.sessions ?? 0)]
  ]

  return (
    <div className="card play-card">
      <h2 className="sub-title">
        <Icon name="clock" size={22} /> Waktu bermain
      </h2>
      <p className="muted small-note">
        {game.playExe?.length ? (
          <>
            Dihitung otomatis saat <b>{game.playExe.join(', ')}</b> berjalan
            {!state.settings.playTracking && ' (deteksi otomatis sedang dimatikan di Pengaturan)'}. Bisa juga pakai tombol Mulai main.
          </>
        ) : (
          <>Belum ada file game untuk deteksi otomatis. Atur di Edit game, atau pakai tombol Mulai main di atas.</>
        )}
        {p?.first && <> Tercatat sejak {formatDateTime(p.first)}.</>}
      </p>
      <div className="stat-grid">
        {tiles.map(([l, v]) => (
          <div key={l} className="card stat">
            <b>{v}</b>
            <small>{l}</small>
          </div>
        ))}
      </div>
      <div className="play-bars" aria-label="Waktu main 14 hari terakhir">
        {days.map((d) => (
          <div key={d.key} className={`bar-col ${d.key === localDayKey(now) ? 'today' : ''}`} title={`${formatShortDate(d.t)}: ${formatPlay(d.ms)}`}>
            <span className="bar-num">{d.ms >= MIN ? formatPlay(d.ms).replace(/ \d+m$/, '') : ''}</span>
            <div className="bar">{d.ms > 0 && <i className="play" style={{ height: `${Math.max(3, (d.ms / max) * 100)}%` }} />}</div>
            <span className="bar-day">{HARI_PENDEK[new Date(d.t).getDay()]}</span>
          </div>
        ))}
      </div>
      <div className="play-adjust">
        <span>Main di HP atau lupa menyalakan timer?</span>
        <label>
          <input type="number" min={0} max={23} value={h} onChange={(e) => setH(Math.max(0, Math.min(23, Number(e.target.value) || 0)))} /> jam
        </label>
        <label>
          <input type="number" min={0} max={59} value={m} onChange={(e) => setM(Math.max(0, Math.min(59, Number(e.target.value) || 0)))} /> menit
        </label>
        <button className="btn small primary" onClick={() => adjust(1)}>
          <Icon name="plus" size={12} /> Tambah
        </button>
        <button className="btn small ghost" onClick={() => adjust(-1)}>
          Kurangi
        </button>
      </div>
    </div>
  )
}

// ---------- Field file game di form ----------
export function PlayExeField({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('')
  const [procs, setProcs] = useState<{ exe: string; title: string }[] | null>(null)
  const [loading, setLoading] = useState(false)
  const add = (exe: string) => {
    let e = exe.trim().toLowerCase().replace(/^.*[\\/]/, '')
    if (!e) return
    if (!e.endsWith('.exe')) e += '.exe'
    if (!value.includes(e)) onChange([...value, e])
    setText('')
  }
  const pick = async () => {
    setLoading(true)
    try {
      setProcs(await api.playProcesses())
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="field">
      <span>Deteksi waktu bermain</span>
      <small className="muted">
        Nama file game (.exe). Saat file ini berjalan, Questlog menghitung waktu main otomatis. Untuk game HP, pakai tombol Mulai main atau tambah waktu manual.
      </small>
      <div className="exe-chips">
        {value.map((e) => (
          <span key={e} className="exe-chip">
            {e}
            <button title="Hapus" onClick={() => onChange(value.filter((x) => x !== e))}>
              <Icon name="x" size={10} />
            </button>
          </span>
        ))}
        <input
          value={text}
          placeholder="mis. GenshinImpact.exe"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add(text)
            }
          }}
          onBlur={() => text && add(text)}
        />
      </div>
      <button className="btn small ghost" type="button" onClick={pick} disabled={loading}>
        <Icon name="search" size={12} /> {loading ? 'Membaca daftar…' : 'Pilih dari aplikasi yang sedang terbuka'}
      </button>
      {procs && (
        <div className="proc-list pop-in">
          {procs.length === 0 && <p className="muted">Tidak ada jendela aplikasi yang terbaca. Buka game-nya dulu, lalu coba lagi.</p>}
          {procs.map((p) => (
            <button key={p.exe} type="button" className={value.includes(p.exe) ? 'on' : ''} onClick={() => add(p.exe)}>
              <b>{p.title}</b>
              <small>{p.exe}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- Ubah jam reset langsung dari halaman game ----------
export function ResetQuickEdit({ game }: { game: Game }) {
  const [open, setOpen] = useState(false)
  const [time, setTime] = useState(formatClock(game.resetHour, game.resetMinute))
  const [day, setDay] = useState(game.weeklyResetDay)
  const save = async () => {
    const [h, m] = time.split(':').map(Number)
    await dispatch({ type: 'game/update', id: game.id, patch: { resetHour: h || 0, resetMinute: m || 0, weeklyResetDay: day } })
    setOpen(false)
  }
  return (
    <>
      <button
        className="reset-link"
        title="Ubah jam reset"
        onClick={() => {
          setTime(formatClock(game.resetHour, game.resetMinute))
          setDay(game.weeklyResetDay)
          setOpen(true)
        }}
      >
        Reset harian {formatClock(game.resetHour, game.resetMinute)} · mingguan tiap {dayName(game.weeklyResetDay)} <Icon name="edit" size={12} />
      </button>
      {open && (
        <Modal
          title={`Jam reset ${game.name}`}
          onClose={() => setOpen(false)}
          width={440}
          theme={game.theme}
          footer={
            <>
              <span className="spacer" />
              <button className="btn ghost" onClick={() => setOpen(false)}>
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
              <span>Reset harian (waktu di PC ini)</span>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} autoFocus />
            </label>
            <label className="field">
              <span>Reset mingguan tiap</span>
              <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                  <option key={d} value={d}>
                    {dayName(d)}
                  </option>
                ))}
              </select>
            </label>
            <small className="muted">
              Semua daily & weekly game ini ikut jam ini, kecuali tugas yang diberi jam reset sendiri. Checklist event otomatis yang baru juga mengikuti jam ini.
            </small>
          </div>
        </Modal>
      )}
    </>
  )
}
