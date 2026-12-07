import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { AppState, Game, GameTheme } from '@shared/types'
import { mix, readableOn } from '@shared/presets'
import { GameIcon, Icon } from './icons'

// mode gelap aktif? (diatur oleh Shell; semua tema game menyesuaikan)
let darkMode = false
export const setDarkMode = (v: boolean) => {
  darkMode = v
  document.documentElement.classList.toggle('dark', v)
}
export const isDarkMode = () => darkMode

/** Versi tema untuk mode yang sedang aktif (gelap → latar & warna lembut digelapkan). */
export function resolveTheme(t: GameTheme): GameTheme {
  if (!darkMode) return t
  return { ...t, bg: mix(t.main, '#171310', 0.86), soft: mix(t.main, '#2b2420', 0.62) }
}

export function themeVars(theme: GameTheme): CSSProperties {
  const t = resolveTheme(theme)
  return {
    '--main': t.main,
    '--soft': t.soft,
    '--bg': t.bg,
    '--accent': t.accent,
    '--on-main': readableOn(t.main),
    '--on-accent': readableOn(t.accent)
  } as CSSProperties
}

/** Terapkan tema ke seluruh dokumen (supaya modal & toast di luar .app ikut). */
export function applyRootTheme(theme: GameTheme) {
  const vars = themeVars(theme) as Record<string, string>
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v)
}

// ---------- Modal ----------
export function Modal({
  title,
  onClose,
  children,
  footer,
  width = 520,
  theme
}: {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
  theme?: GameTheme
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Esc hanya menutup dialog paling atas (mis. konfirmasi di atas detail event)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const all = document.querySelectorAll('.overlay')
      if (all[all.length - 1] === ref.current) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div ref={ref} className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal pop-in" style={{ width, ...(theme ? themeVars(theme) : {}) }}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Tutup">
            <Icon name="x" size={16} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

// ---------- Konfirmasi ----------
interface ConfirmOpts {
  title: string
  message: ReactNode
  okLabel?: string
  tone?: 'main' | 'danger'
  theme?: GameTheme
}
type ConfirmFn = (o: ConfirmOpts) => Promise<boolean>
const ConfirmCtx = createContext<ConfirmFn>(async () => false)
export const useConfirm = () => useContext(ConfirmCtx)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOpts | null>(null)
  const resolver = useRef<(v: boolean) => void>(() => {})
  const confirm = useCallback<ConfirmFn>((o) => {
    setOpts(o)
    return new Promise<boolean>((res) => (resolver.current = res))
  }, [])
  const close = (v: boolean) => {
    resolver.current(v)
    setOpts(null)
  }
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      {opts && (
        <Modal
          title={opts.title}
          onClose={() => close(false)}
          width={420}
          theme={opts.theme}
          footer={
            <>
              <button className="btn ghost" onClick={() => close(false)}>
                Batal
              </button>
              <button className={`btn ${opts.tone === 'danger' ? 'danger' : 'primary'}`} autoFocus onClick={() => close(true)}>
                {opts.okLabel ?? 'Ya'}
              </button>
            </>
          }
        >
          <div className="confirm-msg">{opts.message}</div>
        </Modal>
      )}
    </ConfirmCtx.Provider>
  )
}

// ---------- Toast perayaan ----------
interface ToastItem {
  id: number
  text: ReactNode
  icon?: ReactNode
}
const ToastCtx = createContext<(text: ReactNode, icon?: ReactNode) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((text: ReactNode, icon?: ReactNode) => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, text, icon }])
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts">
        {items.map((t) => (
          <div key={t.id} className="toast pop-in">
            {t.icon}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

// ---------- Kontrol kecil ----------
export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="toggle-row">
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <button type="button" className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)} aria-pressed={checked}>
        <i />
      </button>
    </label>
  )
}

export function GameChip({ game }: { game: Game }) {
  return (
    <span className="game-chip" style={themeVars(game.theme)}>
      <GameIcon icon={game.icon} name={game.name} color={game.theme.main} size={18} />
      {game.name}
    </span>
  )
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <p>{children}</p>
      {action}
    </div>
  )
}

// ---------- Mode gelap ----------
function useSystemDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = (e: MediaQueryListEvent) => setDark(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return dark
}

/** Mode gelap sesuai pilihan user (atau ikut Windows). Dipanggil di awal render. */
export function useDarkMode(state: AppState): boolean {
  const systemDark = useSystemDark()
  const appearance = state.settings.appearance ?? 'system'
  const dark = appearance === 'dark' || (appearance === 'system' && systemDark)
  setDarkMode(dark)
  return dark
}
