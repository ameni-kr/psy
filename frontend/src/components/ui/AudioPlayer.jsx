import { useCallback, useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react'
import { formatDuration } from '../../lib/format'
import { Skeleton } from './Skeleton'
import { Button } from './Button'

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]

/**
 * Lecteur audio personnalisé. `load(signal)` doit renvoyer un Blob (récupéré avec l'en-tête d'authentification).
 */
export function AudioPlayer({ load, title = 'Enregistrement' }) {
  const audioRef = useRef(null)
  const trackRef = useRef(null)
  const [src, setSrc] = useState(null)
  const [state, setState] = useState('loading') // loading | ready | error
  const [error, setError] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [muted, setMuted] = useState(false)
  const [scrubbing, setScrubbing] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    let url = null
    load(ctrl.signal)
      .then((blob) => {
        url = URL.createObjectURL(blob)
        setSrc(url)
        setState('ready')
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return
        setError(e?.message || 'Lecture impossible.')
        setState('error')
      })
    return () => {
      ctrl.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [load, attempt])

  const seek = useCallback(
    (t) => {
      const a = audioRef.current
      if (!a || !duration) return
      a.currentTime = Math.max(0, Math.min(duration, t))
      setTime(a.currentTime)
    },
    [duration],
  )

  const toggle = () => {
    const a = audioRef.current
    if (!a) return
    if (a.paused) a.play().catch(() => setError('Lecture bloquée par le navigateur.'))
    else a.pause()
  }

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]
    setSpeed(next)
    if (audioRef.current) audioRef.current.playbackRate = next
  }

  const posFromEvent = (e) => {
    const rect = trackRef.current.getBoundingClientRect()
    return ((e.clientX - rect.left) / rect.width) * duration
  }

  const onTrackKey = (e) => {
    const steps = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -30, PageUp: 30 }
    if (steps[e.key] !== undefined) {
      e.preventDefault()
      seek(time + steps[e.key])
    } else if (e.key === 'Home') {
      e.preventDefault()
      seek(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      seek(duration)
    } else if (e.key === ' ' || e.key === 'k') {
      e.preventDefault()
      toggle()
    }
  }

  if (state === 'loading') {
    return (
      <div className="player is-loading" aria-busy="true" aria-label="Chargement de l’audio">
        <Skeleton width={44} height={44} radius={999} />
        <div className="player__main">
          <Skeleton width="40%" height={10} />
          <Skeleton height={28} radius={8} />
        </div>
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div className="player is-error" role="alert">
        <div className="player__main">
          <p className="player__title">Audio indisponible</p>
          <p className="faint">{error}</p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setState('loading')
            setAttempt((a) => a + 1)
          }}
        >
          Réessayer
        </Button>
      </div>
    )
  }

  const pct = duration ? (time / duration) * 100 : 0

  return (
    <div className="player">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration || 0)
          e.currentTarget.playbackRate = speed
        }}
        onDurationChange={(e) => Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => !scrubbing && setTime(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        muted={muted}
      />
      <button type="button" className={`player__play ${playing ? 'is-playing' : ''}`} onClick={toggle} aria-label={playing ? 'Pause' : 'Lecture'}>
        {playing ? <Pause size={18} strokeWidth={2} fill="currentColor" /> : <Play size={18} strokeWidth={2} fill="currentColor" className="player__play-icon" />}
      </button>

      <div className="player__main">
        <div className="player__row">
          <p className="player__title">{title}</p>
          <p className="player__time mono" aria-hidden>
            {formatDuration(time)} <span className="faint">/ {formatDuration(duration)}</span>
          </p>
        </div>
        <div
          ref={trackRef}
          className={`player__track ${scrubbing ? 'is-scrubbing' : ''}`}
          role="slider"
          tabIndex={0}
          aria-label="Position de lecture"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(time)}
          aria-valuetext={`${formatDuration(time)} sur ${formatDuration(duration)}`}
          onKeyDown={onTrackKey}
          onPointerDown={(e) => {
            if (!duration) return
            e.currentTarget.setPointerCapture(e.pointerId)
            setScrubbing(true)
            setTime(Math.max(0, Math.min(duration, posFromEvent(e))))
          }}
          onPointerMove={(e) => {
            if (scrubbing) setTime(Math.max(0, Math.min(duration, posFromEvent(e))))
          }}
          onPointerUp={(e) => {
            if (!scrubbing) return
            setScrubbing(false)
            seek(posFromEvent(e))
          }}
          onPointerCancel={() => setScrubbing(false)}
        >
          <span className="player__ruler" aria-hidden />
          <span className="player__ruler player__ruler--lit" style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }} aria-hidden />
          <span className="player__head" style={{ left: `${pct}%` }} aria-hidden />
        </div>
        <div className="player__tools">
          <button type="button" className="icon-btn" onClick={() => seek(time - 10)} aria-label="Reculer de 10 secondes">
            <RotateCcw size={15} strokeWidth={1.75} />
          </button>
          <button type="button" className="icon-btn" onClick={() => seek(time + 10)} aria-label="Avancer de 10 secondes">
            <RotateCw size={15} strokeWidth={1.75} />
          </button>
          <button type="button" className="player__speed mono" onClick={cycleSpeed} aria-label={`Vitesse de lecture ${speed}×, changer`}>
            {String(speed).replace('.', ',')}×
          </button>
          <button type="button" className="icon-btn" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Réactiver le son' : 'Couper le son'} aria-pressed={muted}>
            {muted ? <VolumeX size={15} strokeWidth={1.75} /> : <Volume2 size={15} strokeWidth={1.75} />}
          </button>
        </div>
      </div>

    </div>
  )
}
