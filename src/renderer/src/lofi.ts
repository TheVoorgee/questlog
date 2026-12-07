// Radio lo-fi generatif: semua bunyi disintesis langsung dengan Web Audio.
// Tidak memakai rekaman/lagu siapa pun → bebas hak cipta & jalan offline.

type Rng = () => number
function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pick = <T>(r: Rng, xs: T[]): T => xs[Math.floor(r() * xs.length)]
const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

// akor dalam derajat tangga nada mayor: [akar (semiton dari tonika), interval akor]
const MAJ7 = [0, 4, 7, 11, 14]
const MIN7 = [0, 3, 7, 10, 14]
const DOM7 = [0, 4, 7, 10, 14]
const MIN9 = [0, 3, 7, 10, 14]
const SUS = [0, 5, 7, 10, 14]
const DEG: Record<string, [number, number[]]> = {
  I: [0, MAJ7],
  ii: [2, MIN7],
  iii: [4, MIN7],
  IV: [5, MAJ7],
  V: [7, DOM7],
  Vsus: [7, SUS],
  vi: [9, MIN9],
  bVII: [10, DOM7]
}
const PROGRESSIONS = [
  ['ii', 'V', 'I', 'vi'],
  ['I', 'vi', 'ii', 'V'],
  ['vi', 'IV', 'I', 'Vsus'],
  ['IV', 'iii', 'ii', 'I'],
  ['I', 'iii', 'vi', 'IV'],
  ['ii', 'Vsus', 'I', 'IV'],
  ['vi', 'ii', 'V', 'I'],
  ['IV', 'bVII', 'I', 'vi']
]
const PENTA = [0, 2, 4, 7, 9]

const NAMES_A = ['Senja', 'Hujan', 'Kopi', 'Langit', 'Jendela', 'Kereta', 'Lampu', 'Daun', 'Bintang', 'Awan', 'Teh', 'Kabut', 'Bulan', 'Peron']
const NAMES_B = [
  'Pukul Tiga',
  'yang Pelan',
  'Setelah Daily',
  'di Kamar',
  'Tanpa Gacha',
  'Hampir Reset',
  'Sore Hari',
  'Menunggu Panen',
  'di Ujung Event',
  'Dingin',
  'Kecil',
  'Lewat Tengah Malam'
]

export interface TrackInfo {
  name: string
  bpm: number
  key: string
}
const KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

interface Track {
  info: TrackInfo
  rng: Rng
  root: number // midi tonika (sekitar C3–B3)
  bpm: number
  swing: number
  prog: string[]
  bars: number // panjang lagu dalam bar
  kickPat: number[]
  hatDensity: number
  melodyChance: number
}

function makeTrack(seed: number): Track {
  const r = mulberry32(seed)
  const keyIdx = Math.floor(r() * 12)
  const bpm = 68 + Math.floor(r() * 18)
  const kickPats = [
    [0, 10],
    [0, 7, 10],
    [0, 3, 10],
    [0, 8, 11]
  ]
  return {
    info: { name: `${pick(r, NAMES_A)} ${pick(r, NAMES_B)}`, bpm, key: KEY_NAMES[keyIdx] },
    rng: r,
    root: 48 + keyIdx,
    bpm,
    swing: 0.12 + r() * 0.12,
    prog: pick(r, PROGRESSIONS),
    bars: 48 + Math.floor(r() * 24),
    kickPat: pick(r, kickPats),
    hatDensity: 0.55 + r() * 0.4,
    melodyChance: 0.35 + r() * 0.35
  }
}

export class LofiRadio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private music!: BiquadFilterNode
  private crackle: AudioBufferSourceNode | null = null
  private noise!: AudioBuffer
  private wobble!: OscillatorNode
  private wobbleGain!: GainNode
  private timer: number | null = null
  private track!: Track
  private step = 0 // langkah 1/16
  private nextTime = 0
  private volume = 0.5
  onTrack?: (t: TrackInfo) => void
  playing = false

  get current(): TrackInfo | null {
    return this.track?.info ?? null
  }

  private init() {
    const ctx = new AudioContext()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = this.volume
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 3
    this.music = ctx.createBiquadFilter() // filter "radio tua"
    this.music.type = 'lowpass'
    this.music.frequency.value = 2600
    this.music.Q.value = 0.5
    this.music.connect(comp).connect(this.master).connect(ctx.destination)

    // getaran pita kaset: LFO kecil ke detune semua nada
    this.wobble = ctx.createOscillator()
    this.wobble.frequency.value = 0.35
    this.wobbleGain = ctx.createGain()
    this.wobbleGain.gain.value = 7
    this.wobble.connect(this.wobbleGain)
    this.wobble.start()

    const len = ctx.sampleRate * 2
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  }

  private startCrackle() {
    const ctx = this.ctx!
    const len = ctx.sampleRate * 4
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * 0.012 // desis halus
      if (Math.random() < 0.0006) d[i] += (Math.random() * 2 - 1) * 0.5 // "kretek"
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 900
    const g = ctx.createGain()
    g.gain.value = 0.35
    src.connect(hp).connect(g).connect(this.master)
    src.start()
    this.crackle = src
  }

  /** sambungkan LFO kaset, lalu lepas saat nada selesai supaya tidak bocor memori */
  private attachWobble(o: OscillatorNode) {
    this.wobbleGain.connect(o.detune)
    o.onended = () => {
      try {
        this.wobbleGain.disconnect(o.detune)
      } catch {
        /* sudah terlepas */
      }
    }
  }

  // ---------- instrumen ----------
  private keys(t: number, midi: number, dur: number, vel: number) {
    const ctx = this.ctx!
    const out = ctx.createGain()
    out.gain.setValueAtTime(0, t)
    out.gain.linearRampToValueAtTime(0.09 * vel, t + 0.012)
    out.gain.exponentialRampToValueAtTime(0.045 * vel, t + 0.35)
    out.gain.exponentialRampToValueAtTime(0.0008, t + dur + 0.6)
    const f = midiHz(midi)
    for (const [type, mul, gain] of [
      ['sine', 1, 1],
      ['triangle', 2, 0.18],
      ['sine', 3.01, 0.05]
    ] as [OscillatorType, number, number][]) {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = f * mul
      o.detune.value = (this.track.rng() - 0.5) * 8
      this.attachWobble(o)
      const g = ctx.createGain()
      g.gain.value = gain
      o.connect(g).connect(out)
      o.start(t)
      o.stop(t + dur + 0.7)
    }
    out.connect(this.music)
  }

  private bass(t: number, midi: number, dur: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.value = midiHz(midi)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 420
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.22, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(lp).connect(g).connect(this.music)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  private lead(t: number, midi: number, dur: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = 'square'
    o.frequency.value = midiHz(midi)
    this.attachWobble(o)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1300
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.025, t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur)
    o.connect(lp).connect(g).connect(this.music)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  private kick(t: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(115, t)
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.55, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32)
    o.connect(g).connect(this.music)
    o.start(t)
    o.stop(t + 0.35)
  }

  private noiseHit(t: number, type: BiquadFilterType, freq: number, gain: number, dur: number) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    src.connect(f).connect(g).connect(this.music)
    src.start(t, Math.random() * 1.5)
    src.stop(t + dur + 0.02)
  }

  private snare(t: number) {
    this.noiseHit(t, 'bandpass', 1700, 0.32, 0.18)
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.frequency.value = 190
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.12, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09)
    o.connect(g).connect(this.music)
    o.start(t)
    o.stop(t + 0.1)
  }

  // ---------- penjadwal ----------
  private scheduleStep(step: number, t: number) {
    const tr = this.track
    const r = tr.rng
    const sixteenth = 60 / tr.bpm / 4
    const inBar = step % 16
    const bar = Math.floor(step / 16)
    const [deg, shape] = DEG[tr.prog[bar % tr.prog.length]]
    const chordRoot = tr.root + deg

    // drum: kick, snare di ketukan 2 & 4, hi-hat 1/8 dengan swing
    if (tr.kickPat.includes(inBar) || (inBar === 14 && r() < 0.25)) this.kick(t)
    if (inBar === 4 || inBar === 12) this.snare(t)
    if (inBar % 2 === 0 && r() < tr.hatDensity) this.noiseHit(t, 'highpass', 7000, 0.06 + r() * 0.05, 0.05)

    // akor di awal bar (sedikit "strum"), kadang diulang di ketukan 3
    if (inBar === 0 || (inBar === 8 && r() < 0.3)) {
      const dur = sixteenth * (inBar === 0 ? 14 : 7)
      shape.forEach((iv, i) => {
        const m = chordRoot + 12 + iv - (iv > 12 && r() < 0.5 ? 12 : 0)
        this.keys(t + i * 0.018, m, dur, 0.75 + r() * 0.25)
      })
    }
    // bass
    if (inBar === 0) this.bass(t, chordRoot - 12, sixteenth * 7)
    if (inBar === 10 && r() < 0.6) this.bass(t, chordRoot - 12 + (r() < 0.5 ? 7 : 0), sixteenth * 5)

    // melodi pentatonik yang malas
    if (inBar % 2 === 0 && r() < tr.melodyChance * 0.35) {
      const n = tr.root + 24 + pick(r, PENTA) + (r() < 0.3 ? 12 : 0)
      this.lead(t, n, sixteenth * (2 + Math.floor(r() * 4)))
    }
  }

  private loop = () => {
    const ctx = this.ctx!
    while (this.nextTime < ctx.currentTime + 0.15) {
      const tr = this.track
      const sixteenth = 60 / tr.bpm / 4
      const swingOffset = this.step % 2 === 1 ? sixteenth * tr.swing : 0
      this.scheduleStep(this.step, this.nextTime + swingOffset)
      this.nextTime += sixteenth
      this.step++
      if (this.step >= tr.bars * 16) this.newTrack()
    }
  }

  private newTrack(seed = Math.floor(Math.random() * 2 ** 31)) {
    this.track = makeTrack(seed)
    this.step = 0
    this.nextTime = Math.max(this.nextTime, (this.ctx?.currentTime ?? 0) + 0.6) // jeda kecil antarlagu
    this.onTrack?.(this.track.info)
  }

  async play() {
    if (!this.ctx) this.init()
    const ctx = this.ctx!
    if (ctx.state === 'suspended') await ctx.resume()
    if (!this.track) this.newTrack()
    if (!this.crackle) this.startCrackle()
    this.nextTime = ctx.currentTime + 0.1
    this.master.gain.cancelScheduledValues(ctx.currentTime)
    this.master.gain.setTargetAtTime(this.volume, ctx.currentTime, 0.2)
    if (this.timer === null) this.timer = window.setInterval(this.loop, 40)
    this.playing = true
  }

  async pause() {
    if (!this.ctx) return
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15)
    this.playing = false
    setTimeout(() => !this.playing && this.ctx?.suspend(), 600)
  }

  skip() {
    this.newTrack()
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.3
  }

  setVolume(v: number) {
    this.volume = v
    if (this.ctx && this.playing) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1)
  }
}

export const radio = new LofiRadio()
