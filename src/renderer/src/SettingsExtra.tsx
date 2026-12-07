import { useEffect, useState } from 'react'
import type { AppState, Settings } from '@shared/types'
import { formatDateTime } from '@shared/time'
import { api, dispatch } from './api'
import { Icon } from './icons'
import { Toggle, useConfirm, useToast } from './ui'

const set = (patch: Partial<Settings>) => dispatch({ type: 'settings/update', patch })

// ---------- Data & backup ----------
export function DataSettings({ state }: { state: AppState }) {
  const s = state.settings
  const confirm = useConfirm()
  const toast = useToast()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const doExport = async () => {
    const path = await api.exportData()
    if (path) setMsg({ ok: true, text: `Tersimpan di ${path}` })
  }

  const doImport = async () => {
    const r = await api.pickImport()
    if (!r) return
    if (!r.ok) {
      setMsg({ ok: false, text: r.error })
      return
    }
    const { summary } = r
    const ok = await confirm({
      title: 'Pulihkan dari backup?',
      message: (
        <>
          Isi Questlog sekarang akan <b>diganti</b> dengan isi file ini:
          <ul className="import-sum">
            {summary.exportedAt && <li>Dibuat {formatDateTime(summary.exportedAt)}</li>}
            <li>
              {summary.games} game, {summary.tasks} tugas aktif, {summary.history} catatan riwayat
            </li>
          </ul>
          <p className="warn">Data yang sekarang disalin dulu ke folder backup, jadi masih bisa dikembalikan.</p>
        </>
      ),
      okLabel: 'Ya, pulihkan',
      tone: 'danger'
    })
    if (!ok) return
    if (await api.applyImport()) {
      setMsg(null)
      toast(<>Data berhasil dipulihkan dari backup.</>, <Icon name="archive" size={26} />)
    }
  }

  return (
    <div className="card settings">
      <h2>
        <Icon name="archive" size={26} /> Data & backup
      </h2>
      <p className="muted">
        Ekspor semua game, tugas, streak, riwayat, dan pengaturan ke satu file. Pindahkan file itu ke laptop baru, lalu pilih{' '}
        <b>Impor</b>.
      </p>
      <div className="row test-row">
        <button className="btn small primary" onClick={doExport}>
          <Icon name="archive" size={14} /> Ekspor ke file
        </button>
        <button className="btn small" onClick={doImport}>
          <Icon name="history" size={14} /> Impor dari file
        </button>
        <button className="btn small ghost" onClick={() => api.openBackups()}>
          <Icon name="link" size={14} /> Buka folder backup
        </button>
      </div>
      {msg && <div className={`data-msg ${msg.ok ? 'ok' : 'bad'} pop-in`}>{msg.text}</div>}
      <Toggle
        label="Backup otomatis tiap hari"
        hint="Disimpan di folder backup aplikasi, 7 hari terakhir"
        checked={s.autoBackup}
        onChange={(v) => set({ autoBackup: v })}
      />
    </div>
  )
}

// ---------- Widget mini & hotkey ----------
const KEY_NAME: Record<string, string> = {
  Space: 'Space',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Insert: 'Insert',
  Backquote: '`'
}

/** KeyboardEvent → akselerator Electron, mis. "CommandOrControl+Shift+Q". */
function toAccelerator(e: KeyboardEvent): string | null {
  let key: string | undefined
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3)
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5)
  else if (/^F([1-9]|1[0-2])$/.test(e.code)) key = e.code
  else key = KEY_NAME[e.code]
  if (!key) return null
  const mods: string[] = []
  if (e.ctrlKey) mods.push('CommandOrControl')
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')
  // wajib Ctrl atau Alt (kecuali tombol F) supaya tidak mengganggu ketikan biasa
  if (!e.ctrlKey && !e.altKey && !/^F\d+$/.test(key)) return null
  return [...mods, key].join('+')
}

export const prettyHotkey = (a: string) => (a ? a.replace('CommandOrControl', 'Ctrl').split('+').join(' + ') : 'Tidak ada')

function HotkeyField({ label, value, ok, onChange }: { label: string; value: string; ok?: boolean; onChange: (v: string) => void }) {
  const [rec, setRec] = useState(false)
  useEffect(() => {
    if (!rec) return
    void api.pauseHotkeys(true)
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.code === 'Escape') {
        setRec(false)
        void api.pauseHotkeys(false)
        return
      }
      if (e.code === 'Backspace' || e.code === 'Delete') {
        setRec(false)
        onChange('')
        return
      }
      const acc = toAccelerator(e)
      if (acc) {
        setRec(false)
        onChange(acc)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [rec, onChange])
  return (
    <div className="hotkey-row">
      <span>{label}</span>
      <button className={`hotkey-btn ${rec ? 'rec' : ''}`} onClick={() => setRec(true)} title="Klik lalu tekan kombinasi tombol baru">
        {rec ? 'Tekan kombinasi…' : prettyHotkey(value)}
      </button>
      {rec && <small className="muted">Esc = batal · Backspace = kosongkan</small>}
      {!rec && value && ok === false && (
        <div className="hotkey-warn">Kombinasi ini sudah dipakai aplikasi lain. Pilih kombinasi lain.</div>
      )}
    </div>
  )
}

export function WidgetHotkeySettings({ state }: { state: AppState }) {
  const s = state.settings
  const [status, setStatus] = useState<{ main?: boolean; widget?: boolean }>({})
  useEffect(() => {
    const t = setTimeout(() => void api.hotkeyStatus().then(setStatus), 150) // tunggu main selesai mendaftarkan ulang
    return () => clearTimeout(t)
  }, [s.hotkeyEnabled, s.hotkeyMain, s.hotkeyWidget])
  return (
    <div className="card settings">
      <h2>
        <Icon name="widget" size={26} /> Widget mini & hotkey
      </h2>
      <Toggle
        label="Widget mini selalu di atas"
        hint="Daftar tugas ringkas di pojok layar, tetap tampil saat main game mode windowed/borderless. Bisa digeser & diubah ukurannya."
        checked={s.widgetOpen}
        onChange={(v) => api.setWidget(v)}
      />
      <p className="muted small-note">Game mode fullscreen eksklusif biasanya menutupi semua jendela. Pakai mode borderless kalau ingin widget terlihat.</p>
      <Toggle
        label="Hotkey global"
        hint="Berfungsi walaupun Questlog sedang di belakang, termasuk dari dalam game"
        checked={s.hotkeyEnabled}
        onChange={(v) => set({ hotkeyEnabled: v })}
      />
      {s.hotkeyEnabled && (
        <>
          <HotkeyField label="Buka / sembunyikan Questlog" value={s.hotkeyMain} ok={status.main} onChange={(v) => set({ hotkeyMain: v })} />
          <HotkeyField label="Munculkan / tutup widget mini" value={s.hotkeyWidget} ok={status.widget} onChange={(v) => set({ hotkeyWidget: v })} />
        </>
      )}
    </div>
  )
}

// ---------- Waktu bermain ----------
export function PlaySettings({ state }: { state: AppState }) {
  const s = state.settings
  const watched = state.games.filter((g) => !g.hidden && g.playExe?.length)
  return (
    <div className="card settings">
      <h2>
        <Icon name="clock" size={26} /> Waktu bermain
      </h2>
      <Toggle
        label="Deteksi otomatis game yang sedang jalan"
        hint="Tiap 30 detik Questlog melihat daftar aplikasi yang berjalan di PC ini. Tidak ada data yang dikirim ke mana pun."
        checked={s.playTracking}
        onChange={(v) => set({ playTracking: v })}
      />
      <p className="muted small-note">
        {watched.length > 0 ? (
          <>Dipantau: {watched.map((g) => `${g.name} (${g.playExe!.join(', ')})`).join(' · ')}.</>
        ) : (
          <>Belum ada game dengan file .exe. Atur lewat Edit game.</>
        )}{' '}
        Game HP bisa dihitung dengan tombol Mulai main di halaman game.
      </p>
    </div>
  )
}
