import { useMemo, useState } from 'react'
import type { AppState, HistoryEntry } from '@shared/types'
import { displayStreak, formatPlay, playOnDay } from '@shared/logic'
import { DAY, HOUR, formatShortDate } from '@shared/time'
import { Flame, GameIcon, Icon, TypeIcon } from './icons'
import { Empty, themeVars } from './ui'

type Kind = 'daily' | 'event' | 'harvest' | 'missed'
const KIND_OF: Partial<Record<HistoryEntry['kind'], Kind>> = {
  done: 'daily',
  'event-done': 'event',
  harvest: 'harvest',
  'event-expired': 'missed'
}
const HARI_PENDEK = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

/** Senin 00:00 (waktu lokal) dari minggu yang memuat t. */
function weekStart(t: number): number {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}
const addDays = (t: number, n: number) => {
  const d = new Date(t)
  d.setDate(d.getDate() + n)
  return d.getTime()
}

interface WeekStats {
  daily: number
  event: number
  harvest: number
  missed: number
  perDay: { daily: number; event: number; harvest: number }[]
  perGame: Map<string, { daily: number; event: number; harvest: number; missed: number }>
}

function weekStats(history: HistoryEntry[], from: number): WeekStats {
  const to = addDays(from, 7)
  const st: WeekStats = {
    daily: 0,
    event: 0,
    harvest: 0,
    missed: 0,
    perDay: Array.from({ length: 7 }, () => ({ daily: 0, event: 0, harvest: 0 })),
    perGame: new Map()
  }
  for (const h of history) {
    if (h.at < from || h.at >= to) continue
    const k = KIND_OF[h.kind]
    if (!k) continue
    st[k]++
    const g = st.perGame.get(h.gameId) ?? { daily: 0, event: 0, harvest: 0, missed: 0 }
    g[k]++
    st.perGame.set(h.gameId, g)
    if (k !== 'missed') {
      const day = Math.min(6, Math.max(0, Math.floor((h.at - from) / DAY)))
      // geser bila ada pergantian jam (tidak ada DST di WIB, tapi tetap aman)
      st.perDay[day][k]++
    }
  }
  return st
}

function Delta({ now, before }: { now: number; before: number }) {
  if (now === before) return <span className="delta same">sama</span>
  const up = now > before
  return (
    <span className={`delta ${up ? 'up' : 'down'}`}>
      {up ? '▲' : '▼'} {Math.abs(now - before)}
    </span>
  )
}

export function ReportPage({ state, now }: { state: AppState; now: number }) {
  const [offset, setOffset] = useState(0) // 0 = minggu ini, -1 = minggu lalu, …
  const from = addDays(weekStart(now), offset * 7)
  const cur = useMemo(() => weekStats(state.history, from), [state.history, from])
  const prev = useMemo(() => weekStats(state.history, addDays(from, -7)), [state.history, from])
  const total = cur.daily + cur.event + cur.harvest
  const prevTotal = prev.daily + prev.event + prev.harvest
  const maxDay = Math.max(1, ...cur.perDay.map((d) => d.daily + d.event + d.harvest))
  const todayIdx = offset === 0 ? Math.floor((now - from) / DAY) : -1

  const playWeek = (id: string, start: number) => {
    let ms = 0
    for (let i = 0; i < 7; i++) ms += playOnDay(state, id, addDays(start, i) + 12 * HOUR, now)
    return ms
  }
  const playIds = new Set([...Object.keys(state.playtime), ...Object.keys(state.playLive)])
  const play = new Map([...playIds].map((id) => [id, playWeek(id, from)]))
  const playTotalWeek = [...play.values()].reduce((a, b) => a + b, 0)
  const playPrev = [...playIds].reduce((a, id) => a + playWeek(id, addDays(from, -7)), 0)
  const ids = new Set([...cur.perGame.keys(), ...[...play.entries()].filter(([, ms]) => ms > 0).map(([id]) => id)])
  const games = [...ids]
    .map((id) => {
      const v = cur.perGame.get(id) ?? { daily: 0, event: 0, harvest: 0, missed: 0 }
      return { game: state.games.find((g) => g.id === id), ...v, total: v.daily + v.event + v.harvest, play: play.get(id) ?? 0 }
    })
    .filter((r) => r.game)
    .sort((a, b) => b.total - a.total || b.play - a.play)
  const mostPlayed = [...games].sort((a, b) => b.play - a.play)[0]
  const best = games[0]
  const busiest = cur.perDay.reduce((bi, d, i, arr) => {
    const t = d.daily + d.event + d.harvest
    const bt = arr[bi].daily + arr[bi].event + arr[bi].harvest
    return t > bt ? i : bi
  }, 0)
  const busiestTotal = cur.perDay[busiest].daily + cur.perDay[busiest].event + cur.perDay[busiest].harvest

  const label = offset === 0 ? 'Minggu ini' : offset === -1 ? 'Minggu lalu' : `${-offset} minggu lalu`
  const tiles: { k: Kind | 'total'; label: string; v: number; p: number }[] = [
    { k: 'total', label: 'Total beres', v: total, p: prevTotal },
    { k: 'daily', label: 'Daily selesai', v: cur.daily, p: prev.daily },
    { k: 'event', label: 'Event tuntas', v: cur.event, p: prev.event },
    { k: 'harvest', label: 'Kali panen', v: cur.harvest, p: prev.harvest }
  ]

  return (
    <div className="page">
      <div className="hero plain">
        <h1>
          <Icon name="chart" size={32} /> Laporan mingguan
        </h1>
      </div>

      <div className="week-nav">
        <button className="icon-btn" title="Minggu sebelumnya" onClick={() => setOffset((o) => o - 1)}>
          <span className="flip">
            <Icon name="next" size={16} />
          </span>
        </button>
        <div>
          <b>{label}</b>
          <small className="muted">
            {formatShortDate(from)} – {formatShortDate(addDays(from, 6))}
          </small>
        </div>
        <button className="icon-btn" title="Minggu berikutnya" disabled={offset === 0} onClick={() => setOffset((o) => Math.min(0, o + 1))}>
          <Icon name="next" size={16} />
        </button>
      </div>

      <div className="stat-grid">
        {tiles.map((t) => (
          <div key={t.k} className={`card stat report-tile ${t.k}`}>
            <span className="tile-icon">{t.k === 'total' ? <Icon name="check" size={20} /> : <TypeIcon type={t.k === 'daily' ? 'reset' : (t.k as 'event' | 'harvest')} size={24} />}</span>
            <b>{t.v}</b>
            <small>
              {t.label} <Delta now={t.v} before={t.p} />
            </small>
          </div>
        ))}
        <div className="card stat report-tile play">
          <span className="tile-icon">
            <Icon name="clock" size={22} />
          </span>
          <b>{formatPlay(playTotalWeek)}</b>
          <small>
            Waktu main{' '}
            {playTotalWeek === playPrev ? (
              <span className="delta same">sama</span>
            ) : (
              <span className={`delta ${playTotalWeek > playPrev ? 'up' : 'down'}`}>
                {playTotalWeek > playPrev ? '▲' : '▼'} {formatPlay(Math.abs(playTotalWeek - playPrev))}
              </span>
            )}
          </small>
        </div>
      </div>

      {total === 0 && cur.missed === 0 && playTotalWeek === 0 ? (
        <Empty>Belum ada yang diselesaikan di {label.toLowerCase()}.</Empty>
      ) : (
        <>
          <div className="card week-chart">
            <div className="chart-legend">
              <span className="lg daily">Daily</span>
              <span className="lg event">Event</span>
              <span className="lg harvest">Harvest</span>
            </div>
            <div className="bars">
              {cur.perDay.map((d, i) => {
                const t = d.daily + d.event + d.harvest
                return (
                  <div key={i} className={`bar-col ${i === todayIdx ? 'today' : ''} ${todayIdx >= 0 && i > todayIdx ? 'future' : ''}`}>
                    <span className="bar-num">{t || ''}</span>
                    <div className="bar" title={`${d.daily} daily · ${d.event} event · ${d.harvest} harvest`}>
                      {(['harvest', 'event', 'daily'] as const).map((k) =>
                        d[k] > 0 ? <i key={k} className={k} style={{ height: `${(d[k] / maxDay) * 100}%` }} /> : null
                      )}
                    </div>
                    <span className="bar-day">{HARI_PENDEK[i]}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="report-notes">
            {best && best.total > 0 && (
              <p>
                Paling rajin: <b>{best.game!.name}</b> dengan {best.total} tugas beres.
              </p>
            )}
            {mostPlayed && mostPlayed.play >= 60_000 && (
              <p>
                Paling lama dimainkan: <b>{mostPlayed.game!.name}</b> selama {formatPlay(mostPlayed.play)}.
              </p>
            )}
            {busiestTotal > 0 && (
              <p>
                Hari tersibuk: <b>{['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'][busiest]}</b> ({busiestTotal} tugas).
              </p>
            )}
            {cur.missed > 0 && (
              <p className="warn-text">
                {cur.missed} event terlewat sebelum selesai{cur.missed > prev.missed ? ', lebih banyak dari minggu sebelumnya' : ''}.
              </p>
            )}
          </div>

          <div className="card report-table">
            <table>
              <thead>
                <tr>
                  <th>Game</th>
                  <th>Daily</th>
                  <th>Event</th>
                  <th>Harvest</th>
                  <th>Terlewat</th>
                  <th>Waktu main</th>
                  <th>Streak</th>
                </tr>
              </thead>
              <tbody>
                {games.map((r) => (
                  <tr key={r.game!.id} style={themeVars(r.game!.theme)}>
                    <td>
                      <span className="rt-game">
                        <GameIcon icon={r.game!.icon} name={r.game!.name} color={r.game!.theme.main} size={26} />
                        {r.game!.name}
                      </span>
                    </td>
                    <td>{r.daily || '–'}</td>
                    <td>{r.event || '–'}</td>
                    <td>{r.harvest || '–'}</td>
                    <td>{r.missed || '–'}</td>
                    <td>{r.play >= 60_000 ? formatPlay(r.play) : '–'}</td>
                    <td>
                      <span className="rt-streak">
                        <Flame size={14} /> {displayStreak(state, r.game!, now)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
