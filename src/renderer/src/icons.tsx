// Ikon & maskot original bergaya kartun (garis tebal, warna datar).
// Tidak memakai karakter/logo resmi game manapun.
import type { ReactNode, SVGProps } from 'react'
import type { AchievementDef } from '@shared/logic'

export const INK = '#2b2118'
const S = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

function star(cx: number, cy: number, outer: number, inner: number, points = 5, rot = -90): string {
  const pts: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = ((rot + (i * 180) / points) * Math.PI) / 180
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`)
  }
  return `M${pts.join('L')}Z`
}

const Svg = ({ children, size = 48, ...rest }: { children: ReactNode; size?: number } & SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 64 64" width={size} height={size} {...rest}>
    {children}
  </svg>
)

// ---------------- Maskot game ----------------

const Genshin = () => (
  <>
    <path d="M5 26 q6 -5 12 -1" fill="none" stroke="#4f8aa8" strokeWidth={3} strokeLinecap="round" />
    <path d="M3 33 q5 -3 9 0" fill="none" stroke="#4f8aa8" strokeWidth={3} strokeLinecap="round" />
    <path d="M17 50 C7 50 7 36 17 35 C16 25 29 21 33 29 C37 21 52 24 49 35 C58 36 58 50 48 50 Z" fill="#fffaf0" {...S} />
    <circle cx="27" cy="41" r="2.4" fill={INK} />
    <circle cx="39" cy="41" r="2.4" fill={INK} />
    <ellipse cx="22.5" cy="45" rx="3" ry="1.8" fill="#f1a7a0" />
    <ellipse cx="43.5" cy="45" rx="3" ry="1.8" fill="#f1a7a0" />
    <path d="M31 45 q2 2 4 0" fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" />
    <path d="M33 3 L36 11 L44 13.5 L36 16 L33 24 L30 16 L22 13.5 L30 11 Z" fill="#e9b949" {...S} />
  </>
)

const Hsr = () => (
  <>
    <path d="M6 60 H58" stroke={INK} strokeWidth={3} strokeLinecap="round" />
    <path d="M18 55 L13 60 M46 55 L51 60" stroke={INK} strokeWidth={3} strokeLinecap="round" />
    <rect x="12" y="18" width="40" height="38" rx="12" fill="#3a4278" {...S} />
    <rect x="18" y="24" width="28" height="13" rx="5" fill="#d6d2ee" {...S} strokeWidth={2.5} />
    <path d="M22 28 l4 0" stroke="#fffaf0" strokeWidth={2} strokeLinecap="round" />
    <circle cx="22" cy="46" r="3.6" fill="#f3d27a" {...S} strokeWidth={2.5} />
    <circle cx="42" cy="46" r="3.6" fill="#f3d27a" {...S} strokeWidth={2.5} />
    <path d="M28 47 h8" stroke="#d6d2ee" strokeWidth={2.5} strokeLinecap="round" />
    <path d={star(32, 10, 8, 3.6)} fill="#e9b949" {...S} strokeWidth={2.5} />
  </>
)

const Zzz = () => (
  <>
    <defs>
      <clipPath id="zzz-label">
        <rect x="14" y="21" width="36" height="13" rx="3" />
      </clipPath>
    </defs>
    <rect x="7" y="15" width="50" height="35" rx="6" fill="#2a2a2a" {...S} />
    <rect x="14" y="21" width="36" height="13" rx="3" fill="#e9b818" />
    <g clipPath="url(#zzz-label)" stroke="#2a2a2a" strokeWidth={3}>
      <path d="M12 38 L20 18 M42 38 L50 18 M48 38 L56 18" />
    </g>
    <rect x="14" y="21" width="36" height="13" rx="3" fill="none" stroke={INK} strokeWidth={2.5} />
    <circle cx="28" cy="27.5" r="2.2" fill={INK} />
    <circle cx="36" cy="27.5" r="2.2" fill={INK} />
    <circle cx="23" cy="42" r="4.5" fill="#f2eedc" {...S} strokeWidth={2.5} />
    <circle cx="41" cy="42" r="4.5" fill="#f2eedc" {...S} strokeWidth={2.5} />
    <circle cx="23" cy="42" r="1.4" fill={INK} />
    <circle cx="41" cy="42" r="1.4" fill={INK} />
    <path d="M29 42 h6" stroke="#777" strokeWidth={2.5} strokeLinecap="round" />
    <path d="M50 8 h7 l-7 6 h7" fill="none" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
  </>
)

const Growtopia = () => (
  <>
    <path d="M32 27 V14" stroke={INK} strokeWidth={3} strokeLinecap="round" />
    <path d="M32 18 C27 10 19 11 17 12 C19 19 27 21 32 18 Z" fill="#7cc35a" {...S} strokeWidth={2.5} />
    <path d="M32 15 C37 7 45 8 47 9 C45 16 37 18 32 15 Z" fill="#7cc35a" {...S} strokeWidth={2.5} />
    <rect x="11" y="27" width="42" height="30" rx="4" fill="#8b5a2b" {...S} />
    <path d="M11 35 V31 a4 4 0 0 1 4 -4 h34 a4 4 0 0 1 4 4 V35 l-5 3 l-5 -3 l-5 3 l-6 -3 l-5 3 l-6 -3 l-5 3 Z" fill="#6cb04a" {...S} strokeWidth={2.5} />
    <rect x="18" y="43" width="4" height="4" fill="#6e4320" />
    <rect x="36" y="47" width="4" height="4" fill="#6e4320" />
    <rect x="43" y="41" width="3" height="3" fill="#6e4320" />
    <rect x="26" y="50" width="3" height="3" fill="#6e4320" />
  </>
)

const Petit = () => (
  <>
    <path d="M22 18 L32 9 L42 18 Z" fill="#6e9fc6" {...S} strokeWidth={2.5} />
    <rect x="25" y="17" width="14" height="10" fill="#fffaf0" {...S} strokeWidth={2.5} />
    <rect x="30" y="21" width="4" height="6" fill="#cf7fa4" />
    <path d="M6 44 C2 36 22 30 32 31" fill="none" stroke="#6e9fc6" strokeWidth={6} strokeLinecap="round" />
    <circle cx="32" cy="41" r="16" fill="#cf7fa4" {...S} />
    <circle cx="25" cy="38" r="3" fill="#b8668d" />
    <circle cx="37" cy="48" r="2.4" fill="#b8668d" />
    <circle cx="40" cy="36" r="1.8" fill="#b8668d" />
    <path d="M58 38 C62 46 42 52 32 51 C24 51 10 50 6 44" fill="none" stroke="#6e9fc6" strokeWidth={6} strokeLinecap="round" />
    <path d={star(54, 14, 4, 1.8, 4, 0)} fill="#e9b949" />
    <circle cx="10" cy="16" r="1.8" fill="#e9b949" />
  </>
)

const Naruto = () => (
  <>
    <rect x="13" y="19" width="38" height="28" fill="#fbf0e1" {...S} />
    <path d="M19 27 h16 M19 33 h12 M19 39 h17" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
    <path d="M44 33 m0 0 a2 2 0 1 1 -2 -2 a4 4 0 1 1 -4 4 a6 6 0 1 1 6 6" fill="none" stroke="#e07a20" strokeWidth={2.4} strokeLinecap="round" />
    <rect x="6" y="15" width="10" height="36" rx="5" fill="#e07a20" {...S} />
    <rect x="48" y="15" width="10" height="36" rx="5" fill="#e07a20" {...S} />
    <path d="M11 15 v-3 M53 15 v-3 M11 51 v3 M53 51 v3" stroke={INK} strokeWidth={3} strokeLinecap="round" />
    <path d={star(50, 9, 7, 2.6, 4, 15)} fill="#9aa3a8" {...S} strokeWidth={2} />
    <circle cx="50" cy="9" r="1.4" fill={INK} />
  </>
)

const Ptcgp = () => (
  <>
    <rect x="17" y="10" width="30" height="42" rx="5" fill="#3b5ba5" {...S} transform="rotate(-13 32 31)" />
    <g transform="rotate(9 34 33)">
      <rect x="19" y="12" width="30" height="42" rx="5" fill="#fffaf0" {...S} />
      <rect x="23" y="16" width="22" height="18" rx="2" fill="#f4d3d0" stroke={INK} strokeWidth={2} />
      <path d="M36 18 L28 27 h6 l-3 6 l9 -10 h-6 z" fill="#e9b949" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      <path d="M24 39 h20 M24 44 h14" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      <circle cx="42" cy="48" r="2.4" fill="#cf4040" stroke={INK} strokeWidth={1.6} />
    </g>
  </>
)

const SevenDs = () => (
  <>
    <path d="M45 30 h5 a6 6 0 0 1 6 6 v5 a6 6 0 0 1 -6 6 h-5" fill="none" stroke={INK} strokeWidth={10} strokeLinejoin="round" />
    <path d="M45 30 h5 a6 6 0 0 1 6 6 v5 a6 6 0 0 1 -6 6 h-5" fill="none" stroke="#a9743b" strokeWidth={4} strokeLinejoin="round" />
    <rect x="13" y="22" width="33" height="35" rx="4" fill="#c9935a" {...S} />
    <rect x="13" y="30" width="33" height="4" fill="#6e4a2a" />
    <rect x="13" y="47" width="33" height="4" fill="#6e4a2a" />
    <path d="M22 37 v6 M30 37 v6 M38 37 v6" stroke="#a9743b" strokeWidth={2.5} strokeLinecap="round" />
    <path d="M11 25 C9 17 17 15 20 17 C22 10 31 10 33 15 C37 10 46 13 45 19 C51 19 51 27 46 26 L46 29 Q42 33 40 27 L11 27 Z" fill="#fffaf0" {...S} strokeWidth={2.6} />
    <circle cx="56" cy="12" r="3" fill="#3f6b4a" stroke={INK} strokeWidth={2} />
  </>
)

const Uma = () => (
  <>
    <path d="M17 12 C8 26 10 50 32 51 C54 50 56 26 47 12" fill="none" stroke={INK} strokeWidth={13} strokeLinecap="round" />
    <path d="M17 12 C8 26 10 50 32 51 C54 50 56 26 47 12" fill="none" stroke="#e9b949" strokeWidth={7} strokeLinecap="round" />
    {[[14, 25], [15, 36], [22, 45.5], [50, 25], [49, 36], [42, 45.5]].map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r={1.4} fill={INK} />
    ))}
    <path d="M29 20 L24 35 L28.5 32.5 L31 36 Z" fill="#3d9a5f" {...S} strokeWidth={2.2} />
    <path d="M35 20 L40 35 L35.5 32.5 L33 36 Z" fill="#3d9a5f" {...S} strokeWidth={2.2} />
    <circle cx="32" cy="17" r="9" fill="#e2627e" {...S} />
    <circle cx="32" cy="17" r="4.6" fill="#fffaf0" stroke={INK} strokeWidth={2} />
    <path d={star(32, 17, 3, 1.3)} fill="#e9b949" />
  </>
)

const Ba = () => (
  <>
    <ellipse cx="32" cy="11" rx="15" ry="5" fill="none" stroke={INK} strokeWidth={7} />
    <ellipse cx="32" cy="11" rx="15" ry="5" fill="none" stroke="#8fd0f5" strokeWidth={3.5} />
    <rect x="11" y="21" width="42" height="35" rx="7" fill="#fffaf0" {...S} />
    <rect x="16" y="26" width="32" height="23" rx="4" fill="#3a95d8" {...S} strokeWidth={2.5} />
    <path d="M22 37 q3 -4 6 0 M36 37 q3 -4 6 0" fill="none" stroke="#fffaf0" strokeWidth={2.5} strokeLinecap="round" />
    <path d="M29.5 41.5 q2.5 2.5 5 0" fill="none" stroke="#fffaf0" strokeWidth={2.2} strokeLinecap="round" />
    <ellipse cx="21.5" cy="41.5" rx="2.4" ry="1.4" fill="#f08bb0" />
    <ellipse cx="42.5" cy="41.5" rx="2.4" ry="1.4" fill="#f08bb0" />
    <circle cx="32" cy="52.5" r="1.5" fill={INK} />
  </>
)

const Wuwa = () => (
  <>
    {['M38 24 q5 8 0 16', 'M45 18 q9 14 0 28', 'M52 12 q12 20 0 40'].map((d) => (
      <g key={d}>
        <path d={d} fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />
        <path d={d} fill="none" stroke="#c9a646" strokeWidth={3} strokeLinecap="round" />
      </g>
    ))}
    <path d="M30 8 A24 24 0 0 0 30 56 A30 30 0 0 1 30 8 Z" fill="#2c8783" {...S} />
    <path d={star(17, 22, 4, 1.6, 4, 0)} fill="#fffaf0" />
    <circle cx="14" cy="40" r="1.6" fill="#c8e3df" />
  </>
)

const Arknights = () => (
  <>
    <path d="M20 24 v-6 h16 v6" fill="none" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
    <rect x="8" y="24" width="40" height="32" rx="5" fill="#4d5964" {...S} />
    <path d="M8 32 H48" stroke={INK} strokeWidth={3} />
    <path d="M28 37 v14 M21 44 h14" stroke="#fffaf0" strokeWidth={5} strokeLinecap="round" />
    <path d="M51 7 L59 21 L53 40 L45 23 Z" fill="#e9922f" {...S} strokeWidth={2.5} />
    <path d="M51 7 L50 24 L53 40 M45 23 L50 24 L59 21" fill="none" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
  </>
)

const Hi3 = () => (
  <>
    <path d="M53 7 L51 14 L26 42 L21 38 L46 9 Z" fill="#e6eef5" {...S} />
    <path d="M50 11 L24 40" stroke="#b9c7d4" strokeWidth={1.8} strokeLinecap="round" />
    <path d="M23 40 L14 51" stroke={INK} strokeWidth={8} strokeLinecap="round" />
    <path d="M23 40 L14 51" stroke="#4f6fc4" strokeWidth={3.5} strokeLinecap="round" />
    <path d="M16 33 L30 46" stroke={INK} strokeWidth={9} strokeLinecap="round" />
    <path d="M16 33 L30 46" stroke="#a2479a" strokeWidth={4.5} strokeLinecap="round" />
    <circle cx="12" cy="53.5" r="3.8" fill="#e9b949" {...S} strokeWidth={2.4} />
    <path d={star(16, 16, 10, 5.5, 5)} fill="#f3b9d8" {...S} strokeWidth={2.4} />
    <circle cx="16" cy="16.5" r="2.2" fill="#a2479a" />
    <path d={star(53, 47, 5.5, 2, 4, 0)} fill="#e9b949" {...S} strokeWidth={1.6} />
  </>
)

/** Pokémon GO: pin peta dengan daun & jejak langkah (orisinal, tanpa logo resmi) */
const Pogo = () => (
  <>
    <ellipse cx="32" cy="55" rx="19" ry="4.5" fill="#cfe8d8" {...S} strokeWidth={2.4} />
    <path d="M8 46 C12 42 15 44 18 41" stroke={INK} strokeWidth={2.4} strokeDasharray="0.1 5" fill="none" strokeLinecap="round" />
    <path d="M32 52 C22 40 17 32 17 24 A15 15 0 0 1 47 24 C47 32 42 40 32 52 Z" fill="#3e9e6e" {...S} />
    <path d="M22 17 A12 12 0 0 1 30 11" stroke="#9fd8b8" strokeWidth={2.6} fill="none" strokeLinecap="round" />
    <circle cx="32" cy="24" r="7.5" fill="#fffaf0" {...S} strokeWidth={2.4} />
    <path d="M28.5 26 C29 21 33 19 36.5 20 C36 24.5 32.5 27 28.5 26 Z" fill="#7cc35a" {...S} strokeWidth={1.6} />
    <path d={star(52, 11, 5.5, 2, 4, 0)} fill="#e9b949" {...S} strokeWidth={1.6} />
    <circle cx="11" cy="20" r="2.6" fill="#3b7fd1" {...S} strokeWidth={1.6} />
  </>
)

/** Fate/Grand Order: kristal di atas lingkaran pemanggilan (orisinal) */
const Fgo = () => (
  <>
    <ellipse cx="32" cy="50" rx="25" ry="8" fill="#d3dbef" {...S} />
    <ellipse cx="32" cy="50" rx="16" ry="4.6" fill="none" stroke="#2f4a8a" strokeWidth={2} />
    <path d={star(32, 50, 9, 3.2, 4, 0)} fill="#d4a63a" stroke="#2f4a8a" strokeWidth={1.2} transform="translate(0 37.5) scale(1 0.25)" />
    <path d="M32 6 L42 21 L32 41 L22 21 Z" fill="#9cc8f2" {...S} />
    <path d="M22 21 H42 M32 6 L28.5 21 L32 41 M32 6 L35.5 21" stroke={INK} strokeWidth={1.8} fill="none" strokeLinejoin="round" />
    <path d="M25 19 L30 10" stroke="#fffaf0" strokeWidth={2.2} strokeLinecap="round" />
    <path d={star(12, 17, 5.5, 2, 4, 0)} fill="#d4a63a" {...S} strokeWidth={1.6} />
    <path d={star(53, 30, 4.5, 1.6, 4, 0)} fill="#d4a63a" {...S} strokeWidth={1.4} />
  </>
)

const MASCOTS: Record<string, () => ReactNode> = {
  genshin: Genshin,
  hsr: Hsr,
  zzz: Zzz,
  growtopia: Growtopia,
  petit: Petit,
  naruto: Naruto,
  ptcgp: Ptcgp,
  '7ds': SevenDs,
  uma: Uma,
  ba: Ba,
  wuwa: Wuwa,
  arknights: Arknights,
  hi3: Hi3,
  pogo: Pogo,
  fgo: Fgo
}

export const BUILTIN_ICON_KEYS = Object.keys(MASCOTS)

export function GameIcon({ icon, name, color, size = 44 }: { icon: string; name: string; color: string; size?: number }) {
  if (icon.startsWith('builtin:')) {
    const M = MASCOTS[icon.slice(8)]
    if (M)
      return (
        <Svg size={size}>
          <M />
        </Svg>
      )
  }
  if (icon.startsWith('data:'))
    return <img src={icon} width={size} height={size} className="game-img" alt="" draggable={false} />
  // fallback: huruf awal dalam gumpalan warna
  return (
    <Svg size={size}>
      <path d="M32 6 C48 5 59 16 58 32 C58 49 47 58 31 58 C15 58 6 47 6 32 C6 17 17 7 32 6 Z" fill={color} {...S} />
      <text x="32" y="42" textAnchor="middle" fontSize="28" fontWeight="700" fill="#fffaf0" stroke={INK} strokeWidth={1.5} fontFamily="Fredoka">
        {(name.trim()[0] ?? '?').toUpperCase()}
      </text>
    </Svg>
  )
}

// ---------------- Logo aplikasi ----------------
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="8" y="6" width="44" height="52" rx="8" fill="#e2703a" {...S} />
      <rect x="15" y="14" width="30" height="36" rx="4" fill="#fffaf0" {...S} strokeWidth={2.5} />
      <path d="M21 32 l6 6 l12 -14" fill="none" stroke="#3e7c74" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
      <path d={star(52, 12, 9, 4)} fill="#e9b949" {...S} strokeWidth={2.5} />
    </Svg>
  )
}

// ---------------- Ikon jenis kegiatan ----------------
export function TypeIcon({ type, size = 26 }: { type: 'reset' | 'event' | 'harvest'; size?: number }) {
  if (type === 'reset')
    return (
      <Svg size={size}>
        <circle cx="32" cy="34" r="22" fill="#fffaf0" {...S} />
        <path d="M32 34 V20 M32 34 l9 6" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        <path d="M10 10 v12 h12" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    )
  if (type === 'event')
    return (
      <Svg size={size}>
        <path d="M16 58 V8" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        <path d="M16 10 C26 4 34 16 50 9 V33 C34 40 26 28 16 34 Z" fill="#cf4040" {...S} />
      </Svg>
    )
  return (
    <Svg size={size}>
      <path d="M32 50 V26" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <path d="M32 32 C24 18 12 20 10 22 C14 32 26 34 32 32 Z" fill="#7cc35a" {...S} />
      <path d="M32 28 C38 14 50 14 54 16 C50 28 38 30 32 28 Z" fill="#7cc35a" {...S} />
      <path d="M12 50 h40 l-4 8 h-32 z" fill="#8b5a2b" {...S} />
    </Svg>
  )
}

// ---------------- Ikon UI kecil ----------------
type IconName =
  | 'plus' | 'check' | 'eye-off' | 'eye' | 'edit' | 'trash' | 'history' | 'trophy' | 'gear' | 'home' | 'clock' | 'x' | 'flame' | 'bell' | 'mail' | 'archive'
  | 'play' | 'pause' | 'next' | 'sync' | 'moon' | 'sun' | 'music' | 'info' | 'search' | 'link' | 'widget' | 'keyboard' | 'chart'

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const body: Record<IconName, ReactNode> = {
    plus: <path d="M32 12 V52 M12 32 H52" {...p} strokeWidth={6} />,
    check: <path d="M12 34 L26 48 L52 18" {...p} strokeWidth={7} />,
    x: <path d="M16 16 L48 48 M48 16 L16 48" {...p} strokeWidth={6} />,
    'eye-off': (
      <>
        <path d="M6 32 C14 18 24 14 32 14 C40 14 50 18 58 32 C50 46 40 50 32 50 C24 50 14 46 6 32 Z" {...p} />
        <path d="M10 54 L54 10" {...p} />
      </>
    ),
    eye: (
      <>
        <path d="M6 32 C14 18 24 14 32 14 C40 14 50 18 58 32 C50 46 40 50 32 50 C24 50 14 46 6 32 Z" {...p} />
        <circle cx="32" cy="32" r="7" fill="currentColor" />
      </>
    ),
    edit: <path d="M42 10 L54 22 L24 52 L10 54 L12 40 Z M36 16 L48 28" {...p} />,
    trash: <path d="M12 16 H52 M24 16 V10 H40 V16 M16 16 L20 56 H44 L48 16 M28 26 V46 M36 26 V46" {...p} />,
    history: (
      <>
        <path d="M10 32 A22 22 0 1 0 17 16" {...p} />
        <path d="M8 8 V18 H18 M32 20 V33 L41 39" {...p} />
      </>
    ),
    trophy: (
      <>
        <path d="M18 10 H46 V24 C46 34 40 40 32 40 C24 40 18 34 18 24 Z" {...p} />
        <path d="M18 16 H8 C8 26 12 30 18 30 M46 16 H56 C56 26 52 30 46 30 M32 40 V48 M20 56 H44 V50 H20 Z" {...p} />
      </>
    ),
    gear: (
      <>
        <circle cx="32" cy="32" r="9" {...p} />
        <path d="M32 6 V14 M32 50 V58 M6 32 H14 M50 32 H58 M13 13 L19 19 M45 45 L51 51 M51 13 L45 19 M19 45 L13 51" {...p} />
      </>
    ),
    home: <path d="M8 30 L32 10 L56 30 M16 24 V54 H48 V24 M26 54 V38 H38 V54" {...p} />,
    clock: (
      <>
        <circle cx="32" cy="32" r="24" {...p} />
        <path d="M32 18 V32 L42 38" {...p} />
      </>
    ),
    flame: (
      <path d="M32 58 C18 58 12 48 14 38 C16 28 24 26 24 14 C34 18 40 28 38 36 C42 34 44 30 44 26 C50 32 52 40 50 46 C48 54 40 58 32 58 Z" fill="currentColor" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
    ),
    bell: <path d="M16 46 V30 C16 20 22 12 32 12 C42 12 48 20 48 30 V46 L54 50 H10 Z M26 54 C28 58 36 58 38 54" {...p} />,
    mail: <path d="M8 16 H56 V48 H8 Z M8 16 L32 36 L56 16" {...p} />,
    play: <path d="M20 12 L52 32 L20 52 Z" fill="currentColor" stroke="currentColor" strokeWidth={4} strokeLinejoin="round" />,
    pause: <path d="M20 12 V52 M44 12 V52" {...p} strokeWidth={9} />,
    next: (
      <>
        <path d="M12 14 L38 32 L12 50 Z" fill="currentColor" stroke="currentColor" strokeWidth={4} strokeLinejoin="round" />
        <path d="M50 14 V50" {...p} strokeWidth={7} />
      </>
    ),
    sync: (
      <>
        <path d="M52 26 A21 21 0 0 0 14 22 M12 38 A21 21 0 0 0 50 42" {...p} />
        <path d="M52 10 V26 H36 M12 54 V38 H28" {...p} />
      </>
    ),
    moon: <path d="M44 40 A22 22 0 0 1 24 10 A24 24 0 1 0 54 42 A22 22 0 0 1 44 40 Z" fill="currentColor" stroke="currentColor" strokeWidth={3} strokeLinejoin="round" />,
    sun: (
      <>
        <circle cx="32" cy="32" r="11" fill="currentColor" />
        <path d="M32 6 V13 M32 51 V58 M6 32 H13 M51 32 H58 M14 14 L19 19 M45 45 L50 50 M50 14 L45 19 M19 45 L14 50" {...p} />
      </>
    ),
    music: <path d="M24 46 V14 L52 8 V40 M24 22 L52 16" {...p} />,
    info: (
      <>
        <circle cx="32" cy="32" r="24" {...p} />
        <path d="M32 29 V46" {...p} strokeWidth={6} />
        <circle cx="32" cy="19" r="4" fill="currentColor" />
      </>
    ),
    search: <path d="M28 10 A18 18 0 1 0 28.01 10 Z M41 41 L54 54" {...p} strokeWidth={6} />,
    link: <path d="M36 10 H54 V28 M54 10 L30 34 M46 38 V54 H10 V18 H26" {...p} />,
    widget: (
      <>
        <rect x="8" y="12" width="48" height="40" rx="6" {...p} />
        <path d="M8 24 H56 M17 34 H38 M17 43 H31" {...p} />
      </>
    ),
    keyboard: (
      <>
        <rect x="6" y="16" width="52" height="32" rx="6" {...p} />
        <path d="M15 26 h2 M25 26 h2 M35 26 h2 M45 26 h2 M20 38 H44" {...p} />
      </>
    ),
    chart: <path d="M10 54 H56 M16 54 V36 M28 54 V22 M40 54 V30 M52 54 V12" {...p} strokeWidth={7} />,
    archive: <path d="M8 12 H56 V22 H8 Z M12 22 V52 H52 V22 M26 32 H38" {...p} />
  }
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      {body[name]}
    </svg>
  )
}

/** Api streak kartun — membesar sesuai streak. */
export function Flame({ size = 28, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <path
        d="M32 60 C16 60 9 49 11 37 C13 26 23 23 22 9 C34 14 41 25 39 35 C44 33 46 28 46 23 C53 30 56 39 53 47 C50 55 42 60 32 60 Z"
        fill={lit ? '#f08a3c' : '#cfc6b8'}
        {...S}
      />
      <path d="M32 56 C25 56 21 51 22 45 C23 39 28 38 28 31 C35 34 38 40 37 45 C40 44 41 42 41 40 C44 44 44 48 42 51 C40 55 36 56 32 56 Z" fill={lit ? '#f6c544' : '#e6dfd3'} />
    </svg>
  )
}

/** Piringan hitam untuk radio lo-fi. */
export function Vinyl({ size = 44, spinning }: { size?: number; spinning: boolean }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={spinning ? 'vinyl spin' : 'vinyl'} aria-hidden>
      <circle cx="32" cy="32" r="28" fill="#1f1a17" {...S} />
      <circle cx="32" cy="32" r="21" fill="none" stroke="#3a322c" strokeWidth={2} />
      <circle cx="32" cy="32" r="15" fill="none" stroke="#3a322c" strokeWidth={2} />
      <circle cx="32" cy="32" r="10" fill="var(--main)" stroke={INK} strokeWidth={2.5} />
      <path d="M27 27 a7 7 0 0 1 6 -3" fill="none" stroke="#fffaf0" strokeWidth={2} strokeLinecap="round" opacity={0.7} />
      <circle cx="32" cy="32" r="2.4" fill="#fffaf0" stroke={INK} strokeWidth={1.5} />
      <path d="M14 18 a24 24 0 0 1 10 -8" fill="none" stroke="#ffffff" strokeOpacity={0.18} strokeWidth={3} strokeLinecap="round" />
    </svg>
  )
}

/** Envelope kartun untuk notifikasi. */
export function Envelope({ size = 26, count }: { size?: number; count?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <rect x="6" y="16" width="46" height="34" rx="5" fill="#fffaf0" {...S} />
      <path d="M8 19 L29 36 L50 19" fill="none" {...S} />
      {count !== undefined && count > 0 && (
        <>
          <circle cx="48" cy="18" r="13" fill="#d8452f" {...S} />
          <text x="48" y="24" textAnchor="middle" fontSize={count > 9 ? 13 : 17} fontWeight="700" fill="#fffaf0" fontFamily="Fredoka, sans-serif">
            {count > 99 ? '99+' : count}
          </text>
        </>
      )}
    </svg>
  )
}

// ---------------- Lencana achievement ----------------
const BADGE_COLORS: Record<AchievementDef['badge'], string> = {
  star: '#e9b949',
  flame: '#f08a3c',
  crown: '#d39b2c',
  check: '#5e9d43',
  flag: '#cf4040',
  scroll: '#c9935a',
  sprout: '#7cc35a',
  barn: '#b85a3c',
  sun: '#f3c13a',
  gem: '#6e9fc6',
  clock: '#5aa6a0',
  hourglass: '#8d6fc0',
  calendar: '#d9677d'
}

export function Badge({ kind, unlocked, size = 64 }: { kind: AchievementDef['badge']; unlocked: boolean; size?: number }) {
  const c = unlocked ? BADGE_COLORS[kind] : '#d8d0c3'
  const inner: Record<AchievementDef['badge'], ReactNode> = {
    star: <path d={star(32, 33, 13, 6)} fill="#fffaf0" {...S} strokeWidth={2.5} />,
    flame: <path d="M32 47 C24 47 20 41 21 35 C22 29 27 28 27 21 C33 24 36 29 35 34 C38 33 39 31 39 28 C43 32 44 37 42 41 C41 45 37 47 32 47 Z" fill="#fffaf0" {...S} strokeWidth={2.5} />,
    crown: <path d="M19 43 L17 25 L25 32 L32 21 L39 32 L47 25 L45 43 Z" fill="#fffaf0" {...S} strokeWidth={2.5} />,
    check: <path d="M21 33 L29 41 L44 25" fill="none" stroke="#fffaf0" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />,
    flag: (
      <>
        <path d="M24 47 V20" stroke="#fffaf0" strokeWidth={4} strokeLinecap="round" />
        <path d="M24 21 C30 17 34 25 43 21 V34 C34 38 30 30 24 34 Z" fill="#fffaf0" {...S} strokeWidth={2.2} />
      </>
    ),
    scroll: (
      <>
        <rect x="22" y="22" width="20" height="22" fill="#fffaf0" {...S} strokeWidth={2.2} />
        <path d="M26 29 l3 3 l6 -6 M26 38 h10" stroke={INK} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      </>
    ),
    sprout: (
      <>
        <path d="M32 46 V30" stroke="#fffaf0" strokeWidth={4} strokeLinecap="round" />
        <path d="M32 34 C27 25 20 26 19 27 C21 33 28 35 32 34 Z M32 31 C36 22 43 22 45 23 C43 30 36 32 32 31 Z" fill="#fffaf0" {...S} strokeWidth={2.2} />
      </>
    ),
    barn: <path d="M20 46 V30 L32 21 L44 30 V46 Z M28 46 V36 H36 V46" fill="#fffaf0" {...S} strokeWidth={2.4} />,
    sun: (
      <>
        <circle cx="32" cy="33" r="7" fill="#fffaf0" {...S} strokeWidth={2.4} />
        <path d="M32 19 V22 M32 44 V47 M18 33 H21 M43 33 H46 M22 23 L24 25 M40 41 L42 43 M42 23 L40 25 M24 41 L22 43" stroke="#fffaf0" strokeWidth={3} strokeLinecap="round" />
      </>
    ),
    gem: <path d="M22 28 L27 21 H37 L42 28 L32 45 Z M22 28 H42" fill="#fffaf0" {...S} strokeWidth={2.4} />,
    clock: (
      <>
        <circle cx="32" cy="33" r="12" fill="#fffaf0" {...S} strokeWidth={2.5} />
        <path d="M32 26 V33 L37 36" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    hourglass: (
      <>
        <path d="M23 21 H41 M23 45 H41" stroke="#fffaf0" strokeWidth={4} strokeLinecap="round" />
        <path d="M25 22 C25 30 31 31 31 33 C31 35 25 36 25 44 H39 C39 36 33 35 33 33 C33 31 39 30 39 22 Z" fill="#fffaf0" {...S} strokeWidth={2.2} />
        <path d="M28 42 C29 38 35 38 36 42 Z" fill="#e9b949" />
      </>
    ),
    calendar: (
      <>
        <rect x="21" y="23" width="22" height="21" rx="3" fill="#fffaf0" {...S} strokeWidth={2.4} />
        <path d="M21 29 H43 M27 20 V25 M37 20 V25" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
        <path d="M26 35 l3 3 l7 -7" stroke="#d9677d" strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </>
    )
  }
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={unlocked ? 'badge on' : 'badge off'}>
      <path d="M22 50 L16 62 L24 59 L28 64 L32 52 Z M42 50 L48 62 L40 59 L36 64 L32 52 Z" fill={unlocked ? '#cf4040' : '#c6bdb0'} {...S} strokeWidth={2} />
      <path d={star(32, 33, 27, 23, 12, -90)} fill={c} {...S} />
      <circle cx="32" cy="33" r="17" fill={unlocked ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.35)'} />
      {inner[kind]}
    </svg>
  )
}
