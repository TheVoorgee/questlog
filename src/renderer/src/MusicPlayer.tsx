import { useEffect, useRef, useState } from 'react'
import { dispatch } from './api'
import { Icon, Vinyl } from './icons'
import { radio, type TrackInfo } from './lofi'

/** Pemutar radio lo-fi mini di bawah sidebar. */
export function MusicPlayer({ volume }: { volume: number }) {
  const [playing, setPlaying] = useState(radio.playing)
  const [info, setInfo] = useState<TrackInfo | null>(radio.current)
  const [vol, setVol] = useState(volume)
  const saveTimer = useRef<number | null>(null)

  useEffect(() => {
    radio.onTrack = setInfo
    radio.setVolume(volume)
    return () => {
      radio.onTrack = undefined
    }
  }, [])

  const toggle = async () => {
    if (radio.playing) await radio.pause()
    else await radio.play()
    setPlaying(radio.playing)
    setInfo(radio.current)
  }

  const changeVol = (v: number) => {
    setVol(v)
    radio.setVolume(v)
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => dispatch({ type: 'settings/update', patch: { musicVolume: v } }), 500)
  }

  return (
    <div className={`player ${playing ? 'on' : ''}`}>
      <div className="player-top">
        <Vinyl size={42} spinning={playing} />
        <div className="player-info">
          <small>
            <Icon name="music" size={11} /> Radio Lo-fi
          </small>
          <b title={info?.name}>{info?.name ?? 'Siap diputar'}</b>
          <small>{info ? `${info.bpm} BPM · nada ${info.key}` : 'musik generatif, bebas hak cipta'}</small>
        </div>
      </div>
      <div className="player-controls">
        <button className="btn small primary round" onClick={toggle} title={playing ? 'Jeda' : 'Putar'}>
          <Icon name={playing ? 'pause' : 'play'} size={14} />
        </button>
        <button
          className="btn small round"
          onClick={() => {
            radio.skip()
            setInfo(radio.current)
          }}
          disabled={!playing}
          title="Lagu berikutnya"
        >
          <Icon name="next" size={14} />
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={vol}
          onChange={(e) => changeVol(Number(e.target.value))}
          className="vol"
          title={`Volume ${Math.round(vol * 100)}%`}
          style={{ '--v': `${vol * 100}%` } as React.CSSProperties}
        />
      </div>
    </div>
  )
}
