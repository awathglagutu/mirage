import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type WheelEvent
} from 'react'
import { clock } from '@shared/format'
import type { Track } from '@shared/types'
import { useApp } from '../common/app-state'
import { Heart, Icon } from '../common/icons'
import type { SongClock } from '../common/song-clock'
import { useVolume } from '../common/use-volume'

const { mirage } = window

/** The name of the song, how far it is, and the buttons. They float on the water like drops. */
export function Controls({ track, time }: { track?: Track; time: SongClock }): ReactElement {
  const { playback, user } = useApp()
  const loved = track ? user.loved.includes(track.id) : false
  return (
    <>
      <div className="names" key={track?.id}>
        <div className="cut song">{track?.title ?? 'Mirage'}</div>
        <div className="cut">{track?.artist ?? 'Pick a song to start'}</div>
      </div>

      <Progress track={track} time={time} />

      <div className="drops">
        <Drop
          label={loved ? 'Remove from loved songs' : 'Love this song'}
          on={loved}
          disabled={!track}
          onClick={() => track && mirage.user({ type: 'love', id: track.id })}
        >
          <Heart on={loved} size={19} />
        </Drop>
        <Drop
          label="Shuffle"
          on={playback.shuffle}
          onClick={() => mirage.dispatch({ type: 'shuffle' })}
        >
          <Icon name="shuffle" size={19} />
        </Drop>
        <Drop
          label="Previous song"
          size="medium"
          onClick={() => mirage.control({ type: 'previous' })}
        >
          <Icon name="prev" size={23} />
        </Drop>
        <Drop
          label={playback.playing ? 'Pause' : 'Play'}
          size="large"
          onClick={() => mirage.dispatch({ type: 'toggle' })}
        >
          <Icon name={playback.playing ? 'pause' : 'play'} size={33} />
        </Drop>
        <Drop label="Next song" size="medium" onClick={() => mirage.dispatch({ type: 'next' })}>
          <Icon name="next" size={23} />
        </Drop>
        <Drop
          label="Repeat this song"
          on={playback.repeat}
          onClick={() => mirage.dispatch({ type: 'repeat' })}
        >
          <Icon name="repeat" size={19} />
        </Drop>
        <Volume />
      </div>
    </>
  )
}

interface DropProps {
  label: string
  size?: 'small' | 'medium' | 'large'
  /** For a button that stays on. */
  on?: boolean
  disabled?: boolean
  className?: string
  onClick(): void
  children: ReactNode
}

/** A glass button. The glass itself is drawn by the scene, wherever this is. */
export function Drop(props: DropProps): ReactElement {
  const { label, size = 'small', on, disabled, className = '', onClick, children } = props
  return (
    <button
      type="button"
      className={`drop ${size} ${className}`}
      data-lens=""
      aria-label={label}
      aria-pressed={on}
      // The large ones explain themselves.
      title={size === 'small' ? label : undefined}
      disabled={disabled}
      // Clicking must not give it the focus, or the space bar would press it again.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function Progress({ track, time }: { track?: Track; time: SongClock }): ReactElement {
  const [{ at, length }, setClock] = useState({ at: 0, length: 0 })
  useEffect(
    () =>
      mirage.onTime((now) => {
        time.hear(now)
        setClock(now)
      }),
    [time]
  )
  const seek = (to: number): void => {
    time.jump(to)
    setClock({ at: to, length })
    mirage.control({ type: 'seek', to })
  }
  const full = length || track?.duration || 0
  return (
    <div className="progress">
      <span>{clock(at)}</span>
      <div className="bar">
        <div className="tube" />
        <div className="bead" data-lens="bead" />
        <input
          type="range"
          aria-label="Position in the song"
          aria-valuetext={`${clock(at)} of ${clock(full)}`}
          min={0}
          max={Math.max(1, full)}
          step={0.1}
          value={Math.min(at, Math.max(1, full))}
          disabled={!track}
          onChange={(e) => seek(Number(e.target.value))}
        />
      </div>
      <span>{clock(full)}</span>
    </div>
  )
}

/** A drop like the others, that stretches into a slider when you point at it. */
function Volume(): ReactElement {
  const { settings } = useApp()
  const [volume, change] = useVolume(settings.volume)
  const before = useRef(50)
  const onWheel = (e: WheelEvent): void => {
    // Everywhere else on the glass, scrolling changes its size.
    e.stopPropagation()
    change(volume - Math.sign(e.deltaY) * 4)
  }
  const mute = (): void => {
    if (volume) before.current = volume
    change(volume ? 0 : before.current)
  }
  return (
    <div className="volume-room">
      <div className="drop volume" data-lens="" role="group" aria-label="Volume" onWheel={onWheel}>
        <button
          type="button"
          aria-label={volume ? 'Mute' : 'Turn the sound back on'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={mute}
        >
          <Icon name={volume ? 'volume' : 'muted'} size={19} />
        </button>
        <input
          className="slider"
          type="range"
          aria-label="Volume"
          min={0}
          max={100}
          value={volume}
          style={{ '--value': `${volume}%` } as CSSProperties}
          onChange={(e) => change(Number(e.target.value))}
        />
      </div>
    </div>
  )
}
