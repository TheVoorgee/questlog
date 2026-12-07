// Sinkron event otomatis:
// - Genshin / HSR / ZZZ: papan pengumuman in-game resmi HoYoverse
// - Umamusume: berita resmi umamusume.com (server Global)
// - Blue Archive: SchaleDB (database komunitas, data terbuka)
// - Petit Planet: papan pengumuman in-game resmi HoYoverse
// - 7DS, Wuthering Waves, HI3, PTCGP: lihat sync-extra.ts
import type { EventDetail, GameSync, RemoteEvent, SyncProvider, SyncRegion } from '@shared/types'
import { extraDetail, fetchExtra, isExtraProvider } from './sync-extra'
import { httpFetch } from './net'

const DAY = 86_400_000
const UA = 'Mozilla/5.0 Questlog'
const ENDPOINT_PROVIDERS = ['genshin', 'hsr', 'zzz', 'petit'] as const
type HoyoProvider = (typeof ENDPOINT_PROVIDERS)[number]

interface Endpoint {
  url: string
  regions: Record<SyncRegion, string>
}

const ENDPOINTS: Record<HoyoProvider, Endpoint> = {
  genshin: {
    url: 'https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/getAnnList?game=hk4e&game_biz=hk4e_global&lang=id&bundle_id=hk4e_global&platform=pc&level=60&uid=100000000&region=',
    regions: { asia: 'os_asia', america: 'os_usa', europe: 'os_euro', tw: 'os_cht' }
  },
  hsr: {
    url: 'https://sg-hkrpg-api.hoyoverse.com/common/hkrpg_global/announcement/api/getAnnList?game=hkrpg&game_biz=hkrpg_global&lang=id&bundle_id=hkrpg_global&platform=pc&level=70&uid=100000000&channel_id=1&region=',
    regions: { asia: 'prod_official_asia', america: 'prod_official_usa', europe: 'prod_official_eur', tw: 'prod_official_cht' }
  },
  zzz: {
    url: 'https://sg-announcement-static.hoyoverse.com/common/nap_global/announcement/api/getAnnList?game=nap&game_biz=nap_global&lang=id&bundle_id=nap_global&platform=pc&level=60&uid=1000000000&channel_id=1&region=',
    regions: { asia: 'prod_gf_sg', america: 'prod_gf_us', europe: 'prod_gf_eu', tw: 'prod_gf_jp' }
  },
  petit: {
    url: 'https://sg-hyg-api.hoyoverse.com/common/hyg_global/announcement/api/getAnnList?game=hyg&game_biz=hyg_global&lang=id&bundle_id=hyg_global&platform=pc&level=60&uid=100000000&channel_id=1&region=',
    regions: { asia: 'prod_official_asia', america: 'prod_official_usa', europe: 'prod_official_eur', tw: 'prod_official_cht' }
  }
}

interface Ann {
  ann_id: number
  title?: string
  subtitle?: string
  start_time: string
  end_time: string
  tag_label?: string | number
}
interface AnnGroup {
  type_id?: number
  list?: Ann[]
  type_list?: { list?: Ann[] }[]
}

/** Pengumuman non-event (info update, survei, kebijakan, dll). */
const SKIP =
  /update versi|penjelasan update|detail update versi|optimalisasi|masalah|survei|pernyataan|media sosial|penggunaan wajar|phishing|top ?up|komunitas|absen harian|preview konten|baru di toko|toko v|stage baru|penjelasan misi|faq|perubahan nama|solusi|pemeliharaan|maintenance|kompensasi/i
const BANNER = /warp|permohonan|wish|banner|pencarian sinyal|signal search|kostum|outfit|partner terbaik|starsea call/i
/** Petit Planet: ajakan komunitas/HoYoLAB, bukan event dalam game */
const PETIT_SKIP = /hoyolab|bagikan|kreasi|check-?in|media sosial/i

function clean(s: string): string {
  return s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Rapikan judul pengumuman supaya enak dibaca di kartu. */
function tidy(title: string): string {
  return title
    .replace(/\s*\|\s*(penjelasan event|detail update|penjelasan)\s*$/i, '')
    .replace(/^(penjelasan|detail) event\s+/i, '')
    .replace(/^hadir terbatas di\s+/i, '')
    .replace(/^(starsea call:.*?)\s+tersedia\b.*$/i, '$1')
    .replace(/^"([^"]+)"$/, '$1')
    .trim()
}

/** "2026-12-14 03:59:59" pada zona waktu server (UTC+tz) → epoch ms */
function parseServerTime(s: string, tz: number): number {
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/)
  if (!m) return NaN
  const [, y, mo, d, h, mi, se] = m.map(Number)
  return Date.UTC(y, mo - 1, d, h, mi, se || 0) - tz * 3_600_000
}

export async function fetchEvents(sync: GameSync, now = Date.now()): Promise<RemoteEvent[]> {
  if (sync.provider === 'uma') return fetchUma(sync, now)
  if (sync.provider === 'ba') return fetchBa(sync, now)
  if (isExtraProvider(sync.provider)) return fetchExtra(sync, now)
  return fetchHoyo(sync as GameSync & { provider: HoyoProvider }, now)
}

async function fetchHoyo(sync: GameSync & { provider: HoyoProvider }, now: number): Promise<RemoteEvent[]> {
  const ep = ENDPOINTS[sync.provider]
  const res = await httpFetch(ep.url + ep.regions[sync.region], {
    headers: { 'User-Agent': 'Mozilla/5.0 Questlog' },
    signal: AbortSignal.timeout(20_000)
  })
  if (!res.ok) throw new Error(`Server membalas ${res.status}`)
  const json = (await res.json()) as { retcode: number; message: string; data?: { timezone?: number; list?: AnnGroup[]; pic_list?: AnnGroup[] } }
  if (json.retcode !== 0 || !json.data) throw new Error(json.message || 'Respons tidak valid')
  const tz = Number(json.data.timezone ?? 8)

  // kumpulkan kandidat: [pengumuman, wajib-kata-"event"?, banner-by-tag?]
  const cands: { a: Ann; needsEventWord: boolean; tagBanner: boolean }[] = []
  for (const g of json.data.list ?? []) {
    for (const a of g.list ?? []) {
      const tag = String(a.tag_label ?? '')
      if (sync.provider === 'genshin') {
        if (g.type_id !== 1) continue // hanya grup "Event"
        cands.push({ a, needsEventWord: false, tagBanner: tag === '2' })
      } else if (sync.provider === 'petit') {
        if (g.type_id !== 6) continue // hanya grup "Event"
        if (PETIT_SKIP.test(clean(a.title || ''))) continue
        cands.push({ a, needsEventWord: false, tagBanner: false })
      } else if (sync.provider === 'zzz') {
        if (tag === '活动公告') cands.push({ a, needsEventWord: false, tagBanner: false })
        else if (tag === '卡池公告') cands.push({ a, needsEventWord: false, tagBanner: true })
      } else {
        cands.push({ a, needsEventWord: true, tagBanner: false })
      }
    }
  }
  for (const g of json.data.pic_list ?? [])
    for (const tl of g.type_list ?? []) for (const a of tl.list ?? []) cands.push({ a, needsEventWord: false, tagBanner: false })

  const out = new Map<string, RemoteEvent>()
  for (const { a, needsEventWord, tagBanner } of cands) {
    const raw = clean(a.title || a.subtitle || '')
    if (!raw || SKIP.test(raw)) continue
    const title = tidy(raw)
    if (!title) continue
    if (needsEventWord && !/event/i.test(raw)) continue
    const start = parseServerTime(a.start_time, tz)
    const end = parseServerTime(a.end_time, tz)
    if (isNaN(start) || isNaN(end)) continue
    if (end <= now || start > now) continue // sudah selesai / belum mulai
    if (end - start > 100 * DAY) continue // pengumuman permanen, bukan event
    const banner = tagBanner || BANNER.test(raw)
    if (banner && !sync.includeBanners) continue
    const key = title.toLowerCase()
    if (out.has(key)) continue
    out.set(key, { externalId: `${sync.provider}:${a.ann_id}`, title, start, end, banner })
  }
  return [...out.values()].sort((x, y) => x.end - y.end)
}

// ---------- Detail pengumuman (isi lengkap event) ----------
interface AnnContent {
  ann_id: number
  title?: string
  subtitle?: string
  banner?: string
  content?: string
}
const contentCache = new Map<string, { at: number; items: Map<number, AnnContent> }>()
const CONTENT_TTL = 30 * 60_000

export async function fetchDetail(provider: SyncProvider, region: SyncRegion, externalId: string): Promise<EventDetail | null> {
  if (provider === 'uma') return umaDetail(externalId)
  if (provider === 'ba') return baDetail(externalId)
  if (isExtraProvider(provider)) return extraDetail(provider, region, externalId)
  const annId = Number(externalId.split(':')[1])
  if (!annId) return null
  const key = `${provider}:${region}`
  let cached = contentCache.get(key)
  if (!cached || Date.now() - cached.at > CONTENT_TTL || !cached.items.has(annId)) {
    const ep = ENDPOINTS[provider as HoyoProvider]
    const url = ep.url.replace('/getAnnList?', '/getAnnContent?') + ep.regions[region]
    const res = await httpFetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 Questlog' }, signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`Server membalas ${res.status}`)
    const json = (await res.json()) as { retcode: number; message: string; data?: { list?: AnnContent[]; pic_list?: AnnContent[] } }
    if (json.retcode !== 0 || !json.data) throw new Error(json.message || 'Respons tidak valid')
    const items = new Map<number, AnnContent>()
    for (const a of [...(json.data.list ?? []), ...(json.data.pic_list ?? [])]) items.set(a.ann_id, a)
    cached = { at: Date.now(), items }
    contentCache.set(key, cached)
  }
  const a = cached.items.get(annId)
  if (!a) return null
  return {
    title: clean(a.title || a.subtitle || ''),
    banner: a.banner || undefined,
    html: (a.content ?? '').replace(/&lt;\/?t(?:\s[^&]*)?&gt;/g, '') // tag waktu lokal milik game
  }
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await httpFetch(url, { ...init, headers: { 'User-Agent': UA, ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(25_000) })
  if (!res.ok) throw new Error(`Server membalas ${res.status}`)
  return (await res.json()) as T
}

// ---------- Umamusume: Pretty Derby (umamusume.com, server Global) ----------
interface UmaNews {
  announce_id: number
  title: string
  message: string
  post_at: string
  announce_label: number
  image?: string
}
const UMA_API = 'https://umamusume.com/api/ajax/'
let umaCache: { at: number; items: UmaNews[] } | null = null

async function umaList(): Promise<UmaNews[]> {
  if (umaCache && Date.now() - umaCache.at < 10 * 60_000) return umaCache.items
  const json = await getJson<{ response_code: number; information_list?: UmaNews[] }>(UMA_API + 'pr_info_index?format=json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ announce_label: 0, limit: 40, offset: 0 })
  })
  if (!json.information_list) throw new Error('Respons tidak valid')
  umaCache = { at: Date.now(), items: json.information_list }
  return umaCache.items
}

const MONTH: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }
// "10:00 p.m., Dec 1" / "Dec 1, 2026" / "2:59 p.m., Jan 7, 2027"
const POINT = String.raw`(?:(\d{1,2}):(\d{2})\s*([ap])\.?m\.?,?\s*)?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})(?:,\s*(\d{4}))?`
const UMA_RANGE = new RegExp(POINT + String.raw`\s*[–—-]\s*` + POINT + String.raw`\s*\(UTC\)`, 'gi')

function umaPoint(h: string, mi: string, ap: string, mon: string, d: string, y: number, endOfDay: boolean): number {
  let hour = h ? Number(h) % 12 : endOfDay ? 23 : 0
  if (h && ap.toLowerCase() === 'p') hour += 12
  const minute = h ? Number(mi) : endOfDay ? 59 : 0
  return Date.UTC(y, MONTH[mon.slice(0, 3).toLowerCase()], Number(d), hour, minute, endOfDay && !h ? 59 : 0)
}

/** Ambil periode dari teks berita. Periode "Reward Collection" (klaim hadiah) diabaikan. */
export function parseUmaPeriod(text: string): { start: number; end: number } | null {
  let start = Infinity
  let end = -Infinity
  for (const m of text.matchAll(UMA_RANGE)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 60), m.index)
    if (/reward collection|exchange period|maintenance/i.test(before)) continue
    const [, h1, mi1, ap1, mo1, d1, y1, h2, mi2, ap2, mo2, d2, y2] = m
    const yEnd = Number(y2 || y1)
    if (!yEnd) continue
    let yStart = Number(y1) || yEnd
    if (!y1 && MONTH[mo1.slice(0, 3).toLowerCase()] > MONTH[mo2.slice(0, 3).toLowerCase()]) yStart -= 1
    const s = umaPoint(h1, mi1, ap1, mo1, d1, yStart, false)
    const e = umaPoint(h2, mi2, ap2, mo2, d2, yEnd, true)
    if (e > s) {
      start = Math.min(start, s)
      end = Math.max(end, e)
    }
  }
  return isFinite(start) && isFinite(end) ? { start, end } : null
}

const UMA_SKIP = /coming soon|has ended|issue|regarding|maintenance|update announcement|known issues|misconduct|compensation|reimbursement|introducing|wallpaper|notice|survey|campaign|giveaway|webstore|web store/i

async function fetchUma(sync: GameSync, now: number): Promise<RemoteEvent[]> {
  const out = new Map<string, RemoteEvent>()
  for (const a of await umaList()) {
    if (a.announce_label !== 1 || UMA_SKIP.test(a.title)) continue
    const period = parseUmaPeriod(clean(a.message))
    if (!period || period.end <= now || period.start > now) continue
    if (period.end - period.start > 100 * DAY) continue
    const banner = /scout/i.test(a.title)
    if (banner && !sync.includeBanners) continue
    const title = a.title.replace(/\s*(now available|is here|has begun|out now|begins?)!?\s*$/i, '').replace(/^The\s+/i, '').trim()
    if (!title) continue
    const key = title.toLowerCase()
    if (!out.has(key)) out.set(key, { externalId: `uma:${a.announce_id}`, title: title[0].toUpperCase() + title.slice(1), start: period.start, end: period.end, banner })
  }
  return [...out.values()].sort((x, y) => x.end - y.end)
}

async function umaDetail(externalId: string): Promise<EventDetail | null> {
  const id = Number(externalId.split(':')[1])
  let a = (await umaList()).find((x) => x.announce_id === id)
  if (!a) {
    const json = await getJson<{ detail?: UmaNews }>(UMA_API + 'pr_info_detail?format=json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ announce_id: id })
    })
    a = json.detail
  }
  if (!a) return null
  return { title: clean(a.title), banner: a.image || undefined, html: a.message, link: `https://umamusume.com/news/${a.announce_id}` }
}

// ---------- Blue Archive (SchaleDB, server Global) ----------
const SCHALE = 'https://schaledb.com/data/'
interface SchaleWindow {
  start: number
  end: number
}
interface SchaleRegion {
  Name: string
  CurrentEvents?: (SchaleWindow & { event: number })[]
  CurrentRaid?: (SchaleWindow & { type: string; raid: number })[]
  CurrentGacha?: (SchaleWindow & { characters: number[] })[]
}
let baNames: { at: number; names: Record<string, string> } | null = null

const RAID_NAME: Record<string, string> = {
  Raid: 'Total Assault',
  EliminateRaid: 'Grand Assault',
  TimeAttack: 'Joint Firing Drill',
  MultiFloorRaid: 'Final Restriction Release',
  WorldRaid: 'World Raid'
}
const RAID_INFO: Record<string, string> = {
  Raid: 'Raid boss mingguan. Skor menentukan peringkat dan hadiah Raid Coin.',
  EliminateRaid: 'Raid dengan tiga tipe armor boss. Skor terbaik tiap armor dijumlahkan untuk peringkat.',
  TimeAttack: 'Latihan tembak bersama dengan aturan khusus. Kumpulkan poin untuk hadiah.',
  MultiFloorRaid: 'Raid bertingkat. Naiki lantai sejauh mungkin sebelum periode berakhir.',
  WorldRaid: 'Raid bersama semua pemain di server.'
}

async function baRegion(): Promise<SchaleRegion> {
  const cfg = await getJson<{ Regions: SchaleRegion[] }>(SCHALE + 'config.min.json')
  const g = cfg.Regions.find((r) => r.Name === 'Global')
  if (!g) throw new Error('Data server Global tidak ditemukan')
  return g
}

async function baEventNames(): Promise<Record<string, string>> {
  if (baNames && Date.now() - baNames.at < 24 * 3_600_000) return baNames.names
  const loc = await getJson<{ EventName?: Record<string, string> }>(SCHALE + 'en/localization.min.json')
  baNames = { at: Date.now(), names: loc.EventName ?? {} }
  return baNames.names
}

function baEventTitle(names: Record<string, string>, id: number): string {
  const base = id % 10000
  const name = names[String(id)] ?? names[String(base)] ?? `Event #${base}`
  return id >= 10000 ? `${name} (Rerun)` : name
}

async function fetchBa(sync: GameSync, now: number): Promise<RemoteEvent[]> {
  const [g, names] = await Promise.all([baRegion(), baEventNames()])
  const out: RemoteEvent[] = []
  const active = (w: SchaleWindow) => w.start * 1000 <= now && w.end * 1000 > now
  for (const e of g.CurrentEvents ?? [])
    if (active(e)) out.push({ externalId: `ba:event-${e.event}-${e.start}`, title: baEventTitle(names, e.event), start: e.start * 1000, end: e.end * 1000, banner: false })
  for (const r of g.CurrentRaid ?? [])
    if (active(r))
      out.push({ externalId: `ba:raid-${r.type}-${r.raid}-${r.start}`, title: RAID_NAME[r.type] ?? r.type, start: r.start * 1000, end: r.end * 1000, banner: false })
  if (sync.includeBanners)
    for (const c of g.CurrentGacha ?? [])
      if (active(c))
        out.push({ externalId: `ba:gacha-${c.start}`, title: `Banner rekrutmen (${c.characters.length} murid pickup)`, start: c.start * 1000, end: c.end * 1000, banner: true })
  return out.sort((x, y) => x.end - y.end)
}

async function baDetail(externalId: string): Promise<EventDetail | null> {
  const key = externalId.split(':')[1] ?? ''
  const [kind, a, b] = key.split('-')
  let html = ''
  let title = ''
  if (kind === 'event') {
    title = baEventTitle(await baEventNames(), Number(a))
    html = `<p>Event cerita terbatas di server Global. Kerjakan stage event untuk mengumpulkan poin dan token, lalu tukar di toko event sebelum event berakhir.</p>`
  } else if (kind === 'raid') {
    title = RAID_NAME[a] ?? a
    html = `<p>${RAID_INFO[a] ?? 'Konten raid terbatas.'}</p>`
  } else if (kind === 'gacha') {
    title = 'Banner rekrutmen'
    html = `<p>Banner rekrutmen dengan murid pickup yang sedang berjalan di server Global.</p>`
  } else return null
  void b
  html += `<p><small>Data jadwal dari SchaleDB (database komunitas Blue Archive). Blue Archive tidak menyediakan teks pengumuman yang bisa dibaca aplikasi.</small></p>`
  return { title, html, link: 'https://schaledb.com/' }
}
