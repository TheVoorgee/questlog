// Sumber event tambahan (selain HoYoverse in-game, Umamusume, Blue Archive):
// - The Seven Deadly Sins: Grand Cross: forum resmi Netmarble, papan [EN] News
// - Wuthering Waves: berita resmi Kuro Games (patch notes, convene, event preview)
// - Honkai Impact 3rd: daftar event resmi HoYoLAB (event web/komunitas)
// - Pokémon TCG Pocket: tabel event Serebii (tanggal saja)
// Wiki Fandom sengaja tidak dipakai: menolak akses otomatis (tantangan bot Cloudflare) dan ketentuannya melarang scraping.
import type { EventDetail, GameSync, RemoteEvent, SyncRegion } from '@shared/types'
import { httpFetch } from './net'

const UA = 'Mozilla/5.0 Questlog'
const DAY = 86_400_000
const HOUR = 3_600_000
const MAX_SPAN = 100 * DAY

export const EXTRA_PROVIDERS = ['7ds', 'wuwa', 'hi3', 'ptcgp', 'pogo', 'fgo'] as const
export type ExtraProvider = (typeof EXTRA_PROVIDERS)[number]
export const isExtraProvider = (p: string): p is ExtraProvider => (EXTRA_PROVIDERS as readonly string[]).includes(p)

/** Isi detail yang terkumpul saat mengambil daftar (sumber ini tidak punya API detail terpisah). */
const details = new Map<string, EventDetail>()

async function get(url: string, init?: RequestInit): Promise<Response> {
  const res = await httpFetch(url, { ...init, headers: { 'User-Agent': UA, ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(25_000) })
  if (!res.ok) throw new Error(`Server membalas ${res.status}`)
  return res
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', eacute: 'é', times: '×', bull: '•'
}
function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m
    }
    return NAMED[e.toLowerCase()] ?? m
  })
}

/** HTML → baris teks bersih. */
function htmlLines(html: string): string[] {
  const text = decode(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h\d|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
  return text
    .split('\n')
    .map((l) => l.replace(/[ \t　 ]+/g, ' ').trim())
    .filter(Boolean)
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Baris teks → HTML sederhana: judul kecil untuk "■ X" / "[X]", daftar untuk baris "- …" / "* …". */
function linesToHtml(lines: string[]): string {
  let html = ''
  let list = false
  for (const raw of lines) {
    const l = raw.trim()
    const bullet = l.match(/^[-–•●※*✦]\s*(.+)$/)
    if (bullet) {
      if (!list) html += '<ul>'
      list = true
      html += `<li>${esc(bullet[1])}</li>`
      continue
    }
    if (list) html += '</ul>'
    list = false
    const head = l.match(/^■\s*(.+)$/) ?? l.match(/^\[([^\]]+)\]$/)
    html += head ? `<h4>${esc(head[1])}</h4>` : `<p>${esc(l)}</p>`
  }
  return list ? html + '</ul>' : html
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '')

function keepActive(list: RemoteEvent[], sync: GameSync, now: number, ahead = 0): RemoteEvent[] {
  const out = new Map<string, RemoteEvent>()
  for (const e of list) {
    if (!(e.start <= now + ahead && e.end > now) || e.end - e.start > MAX_SPAN) continue
    if (e.banner && !sync.includeBanners) continue
    const key = e.title.toLowerCase()
    if (!out.has(key)) out.set(key, e)
  }
  return [...out.values()].sort((a, b) => a.end - b.end)
}

export async function fetchExtra(sync: GameSync, now = Date.now()): Promise<RemoteEvent[]> {
  switch (sync.provider) {
    case '7ds':
      return keepActive(await fetch7ds(), sync, now)
    case 'wuwa':
      return keepActive(await fetchWuwa(sync.region, now), sync, now)
    case 'hi3':
      return keepActive(await fetchHi3(), sync, now)
    case 'ptcgp':
      return keepActive(await fetchPtcgp(), sync, now)
    case 'pogo':
      return keepActive(await fetchPogo(), sync, now, 24 * HOUR)
    case 'fgo':
      return keepActive(await fetchFgo(), sync, now)
    default:
      return []
  }
}

export async function extraDetail(provider: ExtraProvider, region: SyncRegion, externalId: string): Promise<EventDetail | null> {
  if (!details.has(externalId)) await fetchExtra({ provider, region, enabled: true, includeBanners: true })
  return details.get(externalId) ?? null
}

// ---------- The Seven Deadly Sins: Grand Cross (forum Netmarble) ----------
const NM_API = 'https://forum.netmarble.com/api/game/nanagb/official/forum/7ds_en/'
const NM_HEAD = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
interface NmArticle {
  id: number
  title: string
  content: string
  regDate: number
  thumbnailUrl?: string
}
let nmList: { at: number; items: NmArticle[] } | null = null
const nmArticles = new Map<number, { at: number; a: NmArticle }>()
const NM_TTL = 30 * 60_000

/** Minggu ke-n bulan m (UTC) */
function nthSunday(y: number, m: number, n: number) {
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay()
  return Date.UTC(y, m, 1 + ((7 - first) % 7) + (n - 1) * 7)
}
/** Waktu Pasifik (PST/PDT) → epoch ms */
function pacific(y: number, mo: number, d: number, h: number, mi: number, zone?: string): number {
  const day = Date.UTC(y, mo, d)
  const dst = day >= nthSunday(y, 2, 2) && day < nthSunday(y, 10, 1)
  const off = zone?.toUpperCase() === 'PDT' ? 7 : zone?.toUpperCase() === 'PST' ? 8 : dst ? 7 : 8
  return Date.UTC(y, mo, d, h + off, mi)
}
/** Tahun untuk tanggal "bulan/hari" tanpa tahun, dekat tanggal posting. */
function yearNear(month: number, ref: number): number {
  const r = new Date(ref)
  let y = r.getUTCFullYear()
  const diff = month - r.getUTCMonth()
  if (diff < -6) y++
  if (diff > 6) y--
  return y
}

const NM_POINT =
  /(after|before)\s+the\s+(\d{1,2})\/(\d{1,2})(?:\s+update)?\s+maintenance|(\d{1,2})\/(\d{1,2})(?:\s*\([a-z]{2,4}\))?\s+(\d{1,2}):(\d{2})\s*([ap])\.?m\.?\s*(pst|pdt)?/gi

/** "- 12/6 11:00 PM PST - 12/13 10:59 PM PST" / "After the 11/25 Update Maintenance - Before the 12/22 Update Maintenance" */
export function parse7dsPeriod(line: string, ref: number): { start: number; end: number; approx: boolean } | null {
  const pts: { t: number; approx: boolean }[] = []
  for (const m of line.matchAll(NM_POINT)) {
    if (m[1]) {
      const mo = Number(m[2]) - 1
      const d = Number(m[3])
      // perawatan biasanya 22:30–23:30 waktu Pasifik
      const after = m[1].toLowerCase() === 'after'
      pts.push({ t: pacific(yearNear(mo, ref), mo, d, after ? 23 : 22, 30), approx: true })
    } else {
      const mo = Number(m[4]) - 1
      const h = (Number(m[6]) % 12) + (m[8].toLowerCase() === 'p' ? 12 : 0)
      pts.push({ t: pacific(yearNear(mo, ref), mo, Number(m[5]), h, Number(m[7]), m[9]), approx: false })
    }
  }
  if (pts.length < 2) return null
  const start = pts[0].t
  let end = pts[pts.length - 1].t
  if (end <= start) end += 365 * DAY // pergantian tahun yang tidak tertebak
  return { start, end, approx: pts[pts.length - 1].approx }
}

/** Blok promosi toko/bonus pasif yang tidak perlu dikerjakan. */
const NM_SKIP = /boost|discount|resale|lucky bag|perks|bundle|package|\bsale\b|purchase|check-?in|top-?up|diamond/i

const NM_SECTION = /^■\s*(period|details?|rewards?|how to|notes?|event|locations?|conditions?|missions?|exchange|rank|participat|schedule|eligib|caution|bonus)/i

function tidy7ds(title: string): string {
  return title
    .replace(/^Grand Cross\s+([\d.]+\w*)\s+Anniversary\s+(?:Festival\s+)?(?:Celebration\s+)?/i, '$1 Anniv · ')
    .replace(/·\s*[-–]\s*/, '· ')
    // boss mingguan berganti nama tapi event-nya sama
    .replace(/(Boss Extermination Request)\s*-\s*[^/]+\/\s*/i, '$1 · ')
    .replace(/\s+/g, ' ')
    .trim()
}

async function nmArticle(id: number): Promise<NmArticle> {
  const c = nmArticles.get(id)
  if (c && Date.now() - c.at < NM_TTL) return c.a
  const json = (await (await get(`${NM_API}article/${id}?menuSeq=1`, { headers: NM_HEAD })).json()) as { article?: NmArticle }
  if (!json.article) throw new Error('Artikel forum tidak ditemukan')
  nmArticles.set(id, { at: Date.now(), a: json.article })
  return json.article
}

async function fetch7ds(): Promise<RemoteEvent[]> {
  if (!nmList || Date.now() - nmList.at > 10 * 60_000) {
    const json = (await (await get(`${NM_API}article/list?menuSeq=1&viewType=lv&page=1&rows=40&sort=NEW`, { headers: NM_HEAD })).json()) as {
      articleList?: NmArticle[]
    }
    if (!json.articleList) throw new Error('Respons forum tidak valid')
    nmList = { at: Date.now(), items: json.articleList }
  }
  const recent = nmList.items.filter((a) => Date.now() - a.regDate < 60 * DAY)
  const notices = recent.filter((a) => /^\[update\].*event notice/i.test(decode(a.title))).slice(0, 8)
  const draws = recent.filter((a) => /^\[draw\]/i.test(decode(a.title))).slice(0, 6)
  const out: RemoteEvent[] = []
  const link = (id: number) => `https://forum.netmarble.com/7ds_en/view/1/${id}`

  for (const n of notices) {
    const a = await nmArticle(n.id)
    const text = htmlLines(a.content).join('\n')
    for (const chunk of text.split('✨').slice(1)) {
      const all = chunk.split('\n').map((l) => l.trim()).filter(Boolean)
      // blok berhenti di judul "■ …" yang bukan bagian event (bundle baru, perbaikan, dll.)
      const stop = all.findIndex((l, i) => i > 0 && /^■/.test(l) && !NM_SECTION.test(l))
      const lines = stop > 0 ? all.slice(0, stop) : all
      const block = lines.join('\n')
      const title = tidy7ds(lines[0] ?? '')
      // banner draw diambil dari postingan [Draw] tersendiri
      if (!title || title.length > 120 || NM_SKIP.test(title) || /\bdraw\b/i.test(title)) continue
      const pm = block.match(/period\s*:?\s*-?\s*([^\n]+)/i)
      const per = pm ? parse7dsPeriod(pm[1], a.regDate) : null
      if (!per) continue
      const externalId = `7ds:${slug(title)}:${ymd(per.end)}`
      out.push({ externalId, title, start: per.start, end: per.end, banner: false, note: per.approx ? 'Berakhir sebelum maintenance (jam perkiraan)' : undefined })
      details.set(externalId, { title, html: linesToHtml(lines.slice(1)), link: link(a.id) })
    }
  }
  for (const d of draws) {
    const a = await nmArticle(d.id)
    const lines = htmlLines(a.content)
    const text = lines.join('\n')
    const pm = text.match(/period\s*:?\s*-?\s*([^\n]+)/i)
    const per = pm ? parse7dsPeriod(pm[1], a.regDate) : null
    if (!per) continue
    const name = decode(a.title)
      .replace(/^\[draw\]\s*/i, '')
      .replace(/^new hero draw notice\s*-\s*/i, '')
      .trim()
    const title = `Draw · ${name}`
    const externalId = `7ds:draw-${a.id}`
    out.push({ externalId, title, start: per.start, end: per.end, banner: true, note: 'Banner · forum resmi Netmarble' })
    details.set(externalId, { title, html: linesToHtml(lines.slice(0, 60)), link: link(a.id) })
  }
  return out
}

// ---------- Wuthering Waves (berita resmi Kuro Games) ----------
const KURO = 'https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en/'
/** Zona waktu "server time" tiap server */
const WUWA_TZ: Record<SyncRegion, number> = { asia: 8, tw: 8, america: -5, europe: 1 }
interface KuroMenu {
  articleId: number
  articleTitle: string
  startTime: string
}
let kuroMenu: { at: number; items: KuroMenu[] } | null = null
const kuroArticles = new Map<number, { at: number; html: string }>()

const utc8 = (s: string) => toTime(s, 8)
const DT = /(\d{4})-(\d{2})-(\d{2}) (\d{1,2}):(\d{2})/g
/** Judul bagian yang bukan nama event */
const WUWA_HEAD = /^(special events|new events|events|version update|maintenance|event conclusion|new (resonator|weapon|location|stories))|gameplay|features?$/i

async function kuroArticle(id: number): Promise<string> {
  const c = kuroArticles.get(id)
  if (c && Date.now() - c.at < NM_TTL) return c.html
  const json = (await (await get(`${KURO}article/${id}.json`)).json()) as { articleContent?: string }
  const html = String(json.articleContent ?? '')
  kuroArticles.set(id, { at: Date.now(), html })
  return html
}

async function fetchWuwa(region: SyncRegion, now: number): Promise<RemoteEvent[]> {
  if (!kuroMenu || Date.now() - kuroMenu.at > 30 * 60_000) {
    const items = (await (await get(KURO + 'ArticleMenu.json')).json()) as KuroMenu[]
    if (!Array.isArray(items)) throw new Error('Respons berita tidak valid')
    kuroMenu = { at: Date.now(), items }
  }
  const tz = WUWA_TZ[region] ?? 8
  const picks = kuroMenu.items
    .filter((x) => now - utc8(x.startTime) < 70 * DAY && /patch notes|convene|event preview/i.test(x.articleTitle))
    .sort((a, b) => utc8(b.startTime) - utc8(a.startTime))
    .slice(0, 10)
  const out: RemoteEvent[] = []
  for (const art of picks) {
    const html = await kuroArticle(art.articleId)
    const lines = htmlLines(html)
    const posted = utc8(art.startTime)
    const convene = /convene/i.test(art.articleTitle)
    const fromTitle = art.articleTitle.match(/\[([^\]]+)\]/)?.[1]
    const banner = convene ? html.match(/<img[^>]+src="(https:\/\/hw-media-cdn-mingchao\.kurogame\.com\/[^"]+)"/)?.[1] : undefined
    const link = `https://wutheringwaves.kurogames.com/en/main/news/detail/${art.articleId}`


    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      // "✦X ends at: 2026-12-22 03:59 (UTC+8)"
      const ends = l.match(/^✦?\s*(.+?)\s+ends at:?\s*(\d{4}-\d{2}-\d{2} \d{1,2}:\d{2})\s*\((utc\+8|server time)\)/i)
      if (ends) {
        const end = toTime(ends[2], /utc/i.test(ends[3]) ? 8 : tz)
        add(ends[1], Math.min(posted, end - 1), end, i, i + 1)
        continue
      }
      if (!/duration/i.test(l)) continue
      let value = l.replace(/^.*?duration\s*✦?\s*:?\s*/i, '')
      if (!value && i + 1 < lines.length) value = lines[i + 1]
      if (!/server time|utc\+8/i.test(value)) continue
      const zone = /utc\+8/i.test(value) ? 8 : tz
      const dts = [...value.matchAll(DT)].map((m) => toTime(m[0], zone))
      if (dts.length === 0) continue
      const end = dts[dts.length - 1]
      const start = dts.length >= 2 ? dts[0] : Math.min(posted, end - 1)
      let title: string | undefined
      let from = Math.max(0, i - 1)
      if (convene || /event preview/i.test(art.articleTitle)) title = fromTitle ?? art.articleTitle
      else {
        for (let k = i - 1; k >= Math.max(0, i - 8); k--) {
          const b = lines[k].match(/^\[([^\]]{3,90})\]\s*(.*)$/)
          if (b && !WUWA_HEAD.test(b[1].trim())) {
            title = b[1]
            from = k + 1
            break
          }
        }
      }
      if (title) add(title, start, end, from, i)
    }

    function add(title: string, start: number, end: number, from: number, to: number) {
      const t = title.replace(/\s+/g, ' ').trim()
      if (!t || isNaN(start) || isNaN(end)) return
      const externalId = `wuwa:${slug(t)}:${ymd(end)}`
      out.push({ externalId, title: convene ? conveneTitle(t) : t, start, end, banner: convene })
      if (!details.has(externalId))
        details.set(externalId, { title: t, html: linesToHtml(lines.slice(from, Math.max(from + 1, to + (convene ? 12 : 1)))), link, banner })
    }
  }
  return out
}

/** "Version 3.8 Featured Resonator/Weapon Convene: Phase Ⅱ" → "Convene 3.8 · Phase Ⅱ" */
function conveneTitle(t: string): string {
  const v = t.match(/version\s+([\d.]+)/i)?.[1]
  const ph = t.match(/phase\s+(\S+)/i)?.[1]
  return v ? `Convene ${v}${ph ? ` · Phase ${ph}` : ''}` : `Convene · ${t}`
}

/** "2026-12-21 11:59" pada UTC+tz → epoch ms */
function toTime(s: string, tz: number): number {
  const m = s.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/)
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - tz * HOUR : NaN
}

// ---------- Honkai Impact 3rd (daftar event HoYoLAB) ----------
interface HoyolabEvent {
  id: string | number
  name: string
  desc?: string
  start: string | number
  end: string | number
  banner_url?: string
  web_path?: string
}

async function fetchHi3(): Promise<RemoteEvent[]> {
  const json = (await (
    await get('https://bbs-api-os.hoyolab.com/community/community_contribution/wapi/event/list?gids=1&size=20', {
      headers: { 'x-rpc-language': 'id-id' }
    })
  ).json()) as { retcode: number; message?: string; data?: { list?: HoyolabEvent[] } }
  if (json.retcode !== 0 || !json.data) throw new Error(json.message || 'Respons tidak valid')
  const out: RemoteEvent[] = []
  for (const e of json.data.list ?? []) {
    if (/top ?up|diskon|discount/i.test(e.name)) continue
    const start = Number(e.start) * 1000
    const end = Number(e.end) * 1000
    if (!start || !end) continue
    const title = e.name.replace(/\s+/g, ' ').trim()
    const externalId = `hi3:${e.id}`
    out.push({ externalId, title, start, end, banner: false, note: 'Event web HoYoLAB' })
    details.set(externalId, {
      title,
      banner: e.banner_url || undefined,
      html: linesToHtml((e.desc ?? '').split(/\r?\n/).filter((l) => l.trim())),
      link: e.web_path ? `https://www.hoyolab.com${e.web_path}` : 'https://www.hoyolab.com/'
    })
  }
  return out
}

// ---------- Pokémon TCG Pocket (Serebii) ----------
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const SEREBII_ROW =
  /<a href="(events\/[^"]+\.shtml)"><img[^>]*><\/a><\/td>\s*<td class="fooinfo"><a [^>]*><u>([^<]+)<\/u><\/a><\/td>\s*<td class="fooinfo">([^<]+)<\/td>/g
const SEREBII_DATES =
  /([A-Z][a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\s*[-–]\s*([A-Z][a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/

/** "November 20th - December 15th 2026" → mulai 06:00 JST, selesai 05:59 JST (perkiraan) */
export function parseSerebiiDates(s: string, now: number): { start: number; end: number } | null {
  const m = s.match(SEREBII_DATES)
  if (!m) return null
  const m1 = MONTHS.indexOf(m[1].toLowerCase())
  const m2 = MONTHS.indexOf(m[4].toLowerCase())
  if (m1 < 0 || m2 < 0) return null
  let y2 = Number(m[6] || m[3]) || new Date(now).getUTCFullYear()
  const y1 = Number(m[3]) || (m1 > m2 ? y2 - 1 : y2)
  const at = (y: number, mo: number, d: number, h: number, mi: number) => Date.UTC(y, mo, d, h - 9, mi)
  const start = at(y1, m1, Number(m[2]), 6, 0)
  let end = at(y2, m2, Number(m[5]), 5, 59)
  while (end <= start && y2 < y1 + 2) end = at(++y2, m2, Number(m[5]), 5, 59) // salah ketik tahun di sumber
  return end > start ? { start, end } : null
}

async function fetchPtcgp(): Promise<RemoteEvent[]> {
  const res = await get('https://www.serebii.net/tcgpocket/events.shtml')
  const html = latin1(new Uint8Array(await res.arrayBuffer()))
  const now = Date.now()
  const out: RemoteEvent[] = []
  for (const m of html.matchAll(SEREBII_ROW)) {
    const per = parseSerebiiDates(decode(m[3]), now)
    if (!per) continue
    const title = decode(m[2]).replace(/\s+/g, ' ').trim()
    const externalId = `ptcgp:${slug(m[1].replace(/^events\/|\.shtml$/g, ''))}`
    out.push({ externalId, title, start: per.start, end: per.end, banner: false, note: 'Jam perkiraan (sumber hanya mencantumkan tanggal)' })
    details.set(externalId, {
      title,
      html:
        `<p>Jadwal dari Serebii: <b>${esc(decode(m[3]).trim())}</b>.</p>` +
        `<p>Serebii hanya mencantumkan tanggal, jadi jam mulai dan berakhir di Questlog adalah perkiraan (06:00 dan 05:59 waktu Jepang). Cek jam pastinya di menu event dalam game.</p>` +
        `<p><small>Serebii adalah situs fan Pokémon. Rincian misi dan hadiah ada di halaman sumber.</small></p>`,
      link: `https://www.serebii.net/tcgpocket/${m[1]}`
    })
  }
  return out
}

// ---------- Pokémon GO (ScrapedDuck: data event LeekDuck, dataset terbuka di GitHub) ----------
interface LeekEvent {
  eventID: string
  name: string
  eventType: string
  heading: string
  link: string
  image?: string
  start: string | null
  end: string | null
}
let leekCache: { at: number; items: LeekEvent[] } | null = null
/** Rotasi mingguan, diperlakukan seperti "banner" (ikut pilihan sertakan banner) */
const POGO_ROTATION = /^(raid-battles|go-battle-league)$/

/** "2026-12-12T14:00:00.000" = jam lokal pemain; berakhiran Z = UTC */
const leekTime = (s: string) => (/(z|[+-]\d{2}:?\d{2})$/i.test(s) ? Date.parse(s) : new Date(s.replace(/\.\d+$/, '')).getTime())
const p2 = (n: number) => String(n).padStart(2, '0')
const shortLocal = (t: number) => {
  const d = new Date(t)
  return `${d.getDate()}/${d.getMonth() + 1} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}

async function fetchPogo(): Promise<RemoteEvent[]> {
  if (!leekCache || Date.now() - leekCache.at > 30 * 60_000) {
    const items = (await (await get('https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/events.min.json')).json()) as LeekEvent[]
    if (!Array.isArray(items)) throw new Error('Respons tidak valid')
    leekCache = { at: Date.now(), items }
  }
  const now = Date.now()
  const out: RemoteEvent[] = []
  for (const e of leekCache.items) {
    if (!e.start || !e.end || e.eventType === 'season') continue // musim 3 bulanan bukan tugas
    const start = leekTime(e.start)
    const end = leekTime(e.end)
    if (!(end > start)) continue
    let title = decode(e.name).replace(/\s+/g, ' ').trim()
    if (e.eventType === 'go-battle-league') title = `GBL · ${title.split(' | ')[0]}`
    const externalId = `pogo:${e.eventID}`
    const upcoming = start > now
    out.push({
      externalId,
      title,
      start,
      end,
      banner: POGO_ROTATION.test(e.eventType),
      note: upcoming ? `${e.heading} · mulai ${shortLocal(start)}` : e.heading
    })
    details.set(externalId, {
      title,
      banner: e.image || undefined,
      html:
        `<p><b>${esc(e.heading)}</b></p>` +
        `<p>Mulai ${esc(shortLocal(start))}, berakhir ${esc(shortLocal(end))} (jam lokal${/z$/i.test(e.start) ? '' : ', mengikuti zona waktu tempat kamu bermain'}).</p>` +
        `<p>Bonus, Pokémon yang muncul, dan riset lengkapnya ada di halaman LeekDuck (tombol Buka sumber).</p>` +
        `<p><small>Data dari ScrapedDuck, rangkuman otomatis situs fan LeekDuck.</small></p>`,
      link: e.link
    })
  }
  return out
}

// ---------- Fate/Grand Order NA (Atlas Academy) ----------
interface AtlasEvent {
  id: number
  type: string
  name: string
  startedAt: number
  endedAt: number
}
let atlasCache: { at: number; items: AtlasEvent[] } | null = null

async function fetchFgo(): Promise<RemoteEvent[]> {
  if (!atlasCache || Date.now() - atlasCache.at > 6 * HOUR) {
    const items = (await (await get('https://api.atlasacademy.io/export/NA/basic_event.json')).json()) as AtlasEvent[]
    if (!Array.isArray(items)) throw new Error('Respons tidak valid')
    atlasCache = { at: Date.now(), items }
  }
  const out: RemoteEvent[] = []
  for (const e of atlasCache.items) {
    // eventQuest = event dengan quest; campaign (diskon AP, bonus EXP) bukan tugas
    if (e.type !== 'eventQuest') continue
    const start = e.startedAt * 1000
    const end = e.endedAt * 1000
    if (end - start > 70 * DAY) continue // quest permanen (tahun 2030)
    const title = e.name.replace(/\s+/g, ' ').trim()
    const externalId = `fgo:${e.id}`
    out.push({ externalId, title, start, end, banner: false })
    details.set(externalId, {
      title,
      html:
        `<p>Event FGO server NA. Kerjakan quest event dan tukar item di toko event sebelum berakhir.</p>` +
        `<p>Daftar quest, drop, dan toko lengkap ada di database Atlas Academy (tombol Buka sumber).</p>` +
        `<p><small>Data jadwal dari Atlas Academy, database komunitas FGO.</small></p>`,
      link: `https://apps.atlasacademy.io/db/NA/event/${e.id}`
    })
  }
  return out
}

/** Decode ISO-8859-1 (tanpa Buffer, supaya jalan juga di versi Tauri). */
function latin1(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return s
}
