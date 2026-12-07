import { useEffect, useMemo, useState } from 'react'
import type { AppState, EventDetail, EventTask, Game, SyncProvider } from '@shared/types'
import { DAY, HOUR, formatDateTime, formatLeft } from '@shared/time'
import { autoChecklist } from '@shared/logic'
import { dispatch } from './api'
import { Icon, TypeIcon } from './icons'
import { eventDoneMessage, useTaskDone } from './TaskCard'
import { GameChip, Modal } from './ui'

// ---------- Sanitasi HTML pengumuman ----------
const ALLOWED = new Set([
  'P', 'DIV', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'U', 'S',
  'SPAN', 'IMG', 'A', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'BLOCKQUOTE', 'SMALL', 'SUP', 'SUB'
])
/** dibuang beserta isinya */
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'VIDEO', 'AUDIO', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'SVG', 'MATH', 'LINK', 'META', 'TEMPLATE'])
const IMG_HOST =
  /^https:\/\/(([a-z0-9-]+\.)*(hoyoverse|mihoyo)\.com|assets-webview-umamusume-en\.akamaized\.net|upload-os-bbs\.hoyolab\.com|hw-media-cdn-mingchao\.kurogame\.com|cdn\.leekduck\.com)\//i
/** Label asal data per sumber */
const SOURCE_LABEL: Partial<Record<SyncProvider, string>> = {
  ba: 'Dari SchaleDB',
  '7ds': 'Dari forum resmi Netmarble',
  wuwa: 'Dari berita resmi',
  hi3: 'Dari HoYoLAB',
  ptcgp: 'Dari Serebii',
  pogo: 'Dari LeekDuck',
  fgo: 'Dari Atlas Academy'
}
const COMMUNITY = new Set<SyncProvider>(['ba', 'ptcgp', 'pogo', 'fgo'])

/** href biasa, atau URL di dalam javascript:miHoYoGameJSSDK.openInBrowser('...') milik game */
function linkTarget(href: string): string | null {
  const h = href.trim()
  if (/^https:\/\//i.test(h)) return h
  const m = h.match(/https:\/\/[^'"()\s]+/)
  return m ? m[0] : null
}

export function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html') // dokumen inert: skrip tidak jalan, gambar tidak dimuat
  const walk = (parent: Element) => {
    for (const el of Array.from(parent.children)) {
      const tag = el.tagName
      if (DROP.has(tag)) {
        el.remove()
        continue
      }
      walk(el)
      if (!ALLOWED.has(tag)) {
        el.replaceWith(...Array.from(el.childNodes)) // buka bungkusnya, simpan isinya
        continue
      }
      const keep: Record<string, string> = {}
      if (tag === 'IMG') {
        const src = el.getAttribute('src') ?? ''
        if (!IMG_HOST.test(src)) {
          el.remove()
          continue
        }
        Object.assign(keep, { src, alt: '', loading: 'lazy' })
      } else if (tag === 'A') {
        const url = linkTarget(el.getAttribute('href') ?? '')
        if (url) Object.assign(keep, { href: url, target: '_blank', rel: 'noopener noreferrer' })
      } else if (tag === 'TD' || tag === 'TH') {
        for (const a of ['colspan', 'rowspan']) {
          const v = el.getAttribute(a)
          if (v && /^\d{1,2}$/.test(v)) keep[a] = v
        }
      }
      // gaya bawaan (warna teks untuk latar gelap game, ukuran font) dibuang supaya terbaca di tema apa pun
      for (const a of Array.from(el.attributes)) el.removeAttribute(a.name)
      for (const [k, v] of Object.entries(keep)) el.setAttribute(k, v)
    }
  }
  walk(doc.body)
  // paragraf kosong beruntun dari editor pengumuman
  return doc.body.innerHTML.replace(/(<p>(\s|&nbsp;|<br>)*<\/p>\s*){2,}/g, '<p></p>')
}

// ---------- Modal ----------
type Load = { state: 'loading' } | { state: 'ok'; detail: EventDetail } | { state: 'error'; error: string }

/** Wiki Fandom tidak di-scrape (ketentuannya melarang); cukup buka pencariannya di browser. */
export function fandomSearch(game: Game, title: string) {
  const q = `site:fandom.com ${game.name} ${title}`
  window.open('https://www.google.com/search?q=' + encodeURIComponent(q), '_blank')
}

export function game8Search(game: Game, title: string) {
  const q = `site:game8.co ${game.name} ${title}`
  window.open('https://www.google.com/search?q=' + encodeURIComponent(q), '_blank')
}

export function EventDetailModal({
  task,
  game,
  state,
  now,
  onClose,
  onEdit
}: {
  task: EventTask
  game: Game
  state: AppState
  now: number
  onClose: () => void
  onEdit: () => void
}) {
  const done = useTaskDone(task, game, state)
  const [load, setLoad] = useState<Load | null>(task.source ? { state: 'loading' } : null)
  const [retry, setRetry] = useState(0)
  const [editList, setEditList] = useState(false)

  useEffect(() => {
    if (!task.source) return
    let alive = true
    setLoad({ state: 'loading' })
    window.questlog
      .getEventDetail(task.id)
      .then((r) => alive && setLoad(r.ok ? { state: 'ok', detail: r.detail } : { state: 'error', error: r.error }))
      .catch((err) => alive && setLoad({ state: 'error', error: String(err) }))
    return () => {
      alive = false
    }
  }, [task.id, task.source, retry])

  const html = useMemo(() => (load?.state === 'ok' ? sanitizeHtml(load.detail.html) : ''), [load])
  const banner = load?.state === 'ok' && load.detail.banner && IMG_HOST.test(load.detail.banner) ? load.detail.banner : null

  const left = task.deadline - now
  const start = task.source?.start ?? task.createdAt
  const span = Math.max(1, task.deadline - start)
  const pct = Math.min(100, Math.max(0, ((now - start) / span) * 100))
  const total = task.checklist.length
  const checked = task.checklist.filter((c) => c.done).length
  const urgent = left <= state.settings.beforeEventHours * HOUR

  // tautan di isi pengumuman → browser luar
  const onContentClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a')
    if (!a) return
    e.preventDefault()
    const href = a.getAttribute('href')
    if (href && /^https:\/\//i.test(href)) window.open(href, '_blank')
  }

  return (
    <Modal
      title={
        <span className="ev-title">
          <TypeIcon type="event" size={26} /> Detail {task.source?.banner ? 'banner' : 'event'}
        </span>
      }
      onClose={onClose}
      width={680}
      theme={game.theme}
      footer={
        <>
          <button className="btn ghost" onClick={() => game8Search(game, task.title)} title="Membuka hasil pencarian Google untuk situs game8.co di browser">
            <Icon name="search" size={14} /> Game8
          </button>
          <button className="btn ghost" onClick={() => fandomSearch(game, task.title)} title="Membuka hasil pencarian Google untuk wiki Fandom di browser">
            <Icon name="search" size={14} /> Wiki Fandom
          </button>
          <span className="spacer" />
          <button className="btn ghost" onClick={onEdit}>
            <Icon name="edit" size={14} /> Edit
          </button>
          <button
            className="btn primary"
            onClick={async () => {
              if (await done(eventDoneMessage(task), 'Ya, selesai')) onClose()
            }}
          >
            <Icon name="check" size={16} /> Done event
          </button>
        </>
      }
    >
      <div className="ev-detail">
        <div className="task-meta">
          <GameChip game={game} />
          {task.source && (
            <span className="type-tag auto">
              <Icon name="sync" size={11} /> {SOURCE_LABEL[task.source.provider] ?? 'Dari pengumuman resmi'}
            </span>
          )}
        </div>
        <h3 className="ev-name">{task.title}</h3>
        {banner && <img className="ev-banner" src={banner} alt="" />}

        <div className={`ev-time ${urgent ? 'is-urgent' : ''}`}>
          <div>
            <small>{task.source ? "Mulai tayang" : "Mulai"}</small>
            <b>{task.source?.start ? formatDateTime(task.source.start) : `Dicatat ${formatDateTime(task.createdAt)}`}</b>
          </div>
          <div className="ev-left">
            <Icon name="clock" size={16} /> {left > 0 ? <>sisa <b>{formatLeft(left)}</b></> : <b>sudah berakhir</b>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <small>Berakhir</small>
            <b>{formatDateTime(task.deadline)}</b>
          </div>
          <div className="progress thin" title={`${Math.round(pct)}% durasi event sudah lewat`}>
            <i style={{ width: `${pct}%` }} />
          </div>
          {span >= DAY && (
            <div className="sub">
              Total durasi {Math.round(span / DAY)} hari · {Math.round(pct)}% sudah lewat
            </div>
          )}
        </div>

        <NoteEditor task={task} />

        <section>
          <h4>
            Checklist {total > 0 && <span className="count">{checked}/{total}</span>}
            <button className="btn small ghost" onClick={() => setEditList((v) => !v)}>
              <Icon name={editList ? 'check' : 'edit'} size={12} /> {editList ? 'Selesai mengatur' : 'Atur checklist'}
            </button>
          </h4>
          {editList ? (
            <ChecklistEditor task={task} game={game} />
          ) : total === 0 ? (
            <p className="muted">
              Belum ada checklist. Tekan <b>Atur checklist</b> untuk menambah, misalnya Day 1, Day 2, dst.
            </p>
          ) : (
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
          )}
        </section>

        {task.source && (
          <section>
            <h4>
              {COMMUNITY.has(task.source.provider) ? 'Info event' : 'Penjelasan resmi'}
              {load?.state === 'ok' && load.detail.link && (
                <button className="btn small ghost" onClick={() => window.open(load.detail.link, '_blank')}>
                  <Icon name="link" size={12} /> Buka sumber
                </button>
              )}
            </h4>
            {load?.state === 'loading' && <p className="muted">Mengambil pengumuman dari server game…</p>}
            {load?.state === 'error' && (
              <div className="ev-error">
                Gagal memuat: {load.error}
                <button className="btn small" onClick={() => setRetry((n) => n + 1)}>
                  <Icon name="sync" size={12} /> Coba lagi
                </button>
              </div>
            )}
            {load?.state === 'ok' &&
              (html.trim() ? (
                <div className="ann-content" onClick={onContentClick} dangerouslySetInnerHTML={{ __html: html }} />
              ) : (
                <p className="muted">Pengumuman ini tidak punya teks penjelasan.</p>
              ))}
          </section>
        )}
      </div>
    </Modal>
  )
}

// ---------- Edit langsung: penjelasan & checklist ----------
function NoteEditor({ task }: { task: EventTask }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(task.note ?? '')
  const save = async () => {
    await dispatch({ type: 'task/update', id: task.id, patch: { note: text.trim() || undefined } })
    setEditing(false)
  }
  return (
    <section>
      <h4>
        Penjelasan & catatan kamu
        {!editing && (
          <button
            className="btn small ghost"
            onClick={() => {
              setText(task.note ?? '')
              setEditing(true)
            }}
          >
            <Icon name="edit" size={12} /> {task.note ? 'Ubah' : 'Tulis'}
          </button>
        )}
      </h4>
      {editing ? (
        <div className="note-edit">
          <textarea
            autoFocus
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Misal: syarat event, hadiah incaran, tim yang dipakai, stage yang belum beres…"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void save()
              if (e.key === 'Escape') {
                e.stopPropagation()
                setEditing(false)
              }
            }}
          />
          <div className="row">
            <small className="muted">Ctrl+Enter untuk simpan</small>
            <span className="spacer" />
            <button className="btn small ghost" onClick={() => setEditing(false)}>
              Batal
            </button>
            <button className="btn small primary" onClick={save}>
              Simpan
            </button>
          </div>
        </div>
      ) : task.note ? (
        <p className="note pre">{task.note}</p>
      ) : (
        <p className="muted">Belum ada. Tulis penjelasan versimu sendiri di sini, terpisah dari pengumuman resmi.</p>
      )}
    </section>
  )
}

function ChecklistEditor({ task, game }: { task: EventTask; game: Game }) {
  const [draft, setDraft] = useState('')
  const save = (checklist: EventTask['checklist']) => dispatch({ type: 'task/update', id: task.id, patch: { checklist } })
  const add = () => {
    const lines = draft
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    if (lines.length === 0) return
    void save([...task.checklist, ...lines.map((text) => ({ id: crypto.randomUUID(), text, done: false }))])
    setDraft('')
  }
  const move = (i: number, d: -1 | 1) => {
    const list = [...task.checklist]
    const j = i + d
    if (j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    void save(list)
  }
  const fillDays = () => {
    const start = task.source?.start ?? Date.now()
    const items = autoChecklist(game, Math.max(start, Date.now() - 60 * DAY), task.deadline)
    const have = new Set(task.checklist.map((c) => c.text))
    const fresh = items.filter((c) => !have.has(c.text))
    if (fresh.length) void save([...task.checklist, ...fresh])
  }
  return (
    <div className="cl-edit">
      {task.checklist.map((c, i) => (
        <div key={c.id} className="cl-edit-row">
          <input
            defaultValue={c.text}
            onBlur={(e) => {
              const v = e.target.value.trim()
              if (v && v !== c.text) void save(task.checklist.map((x) => (x.id === c.id ? { ...x, text: v } : x)))
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
          <button className="icon-btn sm" title="Naik" disabled={i === 0} onClick={() => move(i, -1)}>
            <span className="arrow-glyph" aria-hidden>↑</span>
          </button>
          <button className="icon-btn sm" title="Turun" disabled={i === task.checklist.length - 1} onClick={() => move(i, 1)}>
            <span className="arrow-glyph" aria-hidden>↓</span>
          </button>
          <button className="icon-btn sm" title="Hapus" onClick={() => void save(task.checklist.filter((x) => x.id !== c.id))}>
            <Icon name="trash" size={12} />
          </button>
        </div>
      ))}
      <div className="cl-edit-row add">
        <input
          value={draft}
          placeholder="Tambah item, Enter untuk simpan"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          onPaste={(e) => {
            // tempel beberapa baris sekaligus → jadi beberapa item
            const t = e.clipboardData.getData('text')
            if (t.includes('\n')) {
              e.preventDefault()
              setDraft(t)
              setTimeout(add, 0)
            }
          }}
        />
        <button className="btn small primary" onClick={add}>
          <Icon name="plus" size={12} /> Tambah
        </button>
      </div>
      <div className="row cl-edit-tools">
        <button className="btn small ghost" onClick={fillDays} title="Ikut jam reset harian game">
          Isi Day 1…N sampai event berakhir
        </button>
        {task.checklist.some((c) => c.done) && (
          <button className="btn small ghost" onClick={() => void save(task.checklist.map((c) => ({ ...c, done: false })))}>
            Hapus semua centang
          </button>
        )}
        {task.checklist.length > 0 && (
          <button className="btn small ghost danger-text" onClick={() => void save([])}>
            Kosongkan
          </button>
        )}
      </div>
    </div>
  )
}
