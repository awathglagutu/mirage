import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type WheelEvent
} from 'react'
import { CARD_H } from '@shared/carousel'
import { clock } from '@shared/format'
import { clampScale, fitScale, HORIZON_WINDOW } from '@shared/horizon'
import { around } from '@shared/playback'
import { BESIDE, type ButtonName } from '@shared/sliver'
import type { Track } from '@shared/types'
import { useApp, useTrackMap, useTracks } from '../common/app-state'
import { Face, useKeys } from '../common/big-view'
import { discOf } from '../common/cover'
import { Heart, Icon } from '../common/icons'
import { SongClock } from '../common/song-clock'
import { useGrab } from '../common/use-grab'
import { useVolume } from '../common/use-volume'
import { CARD_W } from '../songs/Card'
import { Mark } from './marks'
import { useSliver } from './use-sliver'

const { mirage } = window
/** The blurred screen behind the glass is drawn at a quarter of its size. */
const DETAIL = 4
const PLACES = [-3, -2, -1, 1, 2, 3]
/** After using a slider with the mouse, the keys belong to the whole view again. */
const letGo = (e: PointerEvent<HTMLInputElement>): void => e.currentTarget.blur()

/**
 * The big view as loose pieces of dark glass, all cut at the same angle. What you
 * see is drawn in one picture. The elements in here lie exactly over it, invisible,
 * and are what you really press.
 */
export function Sliver(): ReactElement {
  const { playback, settings, horizon, ui, user } = useApp()
  const tracks = useTrackMap(useTracks())
  const { phase, side } = horizon
  const big = phase === 'loose' || phase === 'open'

  const area = { x: 0, y: 0, width: screen.availWidth, height: screen.availHeight }
  const scale = fitScale(area, settings.horizonScale, 'sliver')

  const songs = useMemo(() => {
    const { before, after } = around(playback, BESIDE)
    const known = (ids: string[]): string[] => ids.filter((id) => tracks.has(id))
    const now = playback.trackId && tracks.has(playback.trackId) ? playback.trackId : null
    const played = playback.history.length
    return { before: known(before), now, after: known(after), played }
  }, [playback, tracks])
  const track = songs.now ? tracks.get(songs.now) : undefined
  const pulled = horizon.trackId ? tracks.get(horizon.trackId) : undefined
  /** The song at a place beside the jacket. */
  const at = (place: number): Track | undefined => {
    const id = place < 0 ? songs.before[-place - 1] : songs.after[place - 1]
    return id ? tracks.get(id) : undefined
  }
  const wanted = [pulled, track, ...[1, -1, 2, -2, 3, -3].map(at)]

  const [time] = useState(() => new SongClock())
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const behind = useRef<HTMLCanvasElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const { plain } = useSliver({
    root,
    canvas,
    behind,
    card,
    alive: phase !== 'hidden',
    around: songs,
    tracks: wanted.filter((t, i) => t && wanted.indexOf(t) === i) as Track[],
    now: {
      big,
      closing: phase === 'closing',
      side,
      scale,
      playing: playback.playing,
      volume: settings.volume
    },
    time
  })

  // Every piece can be picked up, except where there is something to press.
  const drag = useGrab({
    allows: (target) => phase === 'open' && !target.closest('button, input'),
    far: (dx, dy) => Math.hypot(dx, dy) >= 4,
    start: (_, from) => mirage.command({ type: 'horizon:drag', phase: 'start', from }),
    end: () => mirage.command({ type: 'horizon:drag', phase: 'end' })
  })
  useKeys(time, playback.playing)

  const onWheel = (e: WheelEvent): void => {
    if (phase !== 'open') return
    mirage.settings({ horizonScale: clampScale(scale * (e.deltaY < 0 ? 1.05 : 1 / 1.05)) })
  }
  const loved = track ? user.loved.includes(track.id) : false
  const cardTrack = pulled ?? track

  return (
    <div className="sliver" data-phase={phase} data-side={side} onWheel={onWheel} {...drag}>
      <div
        ref={card}
        className="sliver-card glass"
        style={{ width: CARD_W, height: CARD_H, '--tint': cardTrack?.tint } as CSSProperties}
      >
        <canvas
          ref={behind}
          className="behind"
          width={Math.round(HORIZON_WINDOW.width / DETAIL)}
          height={Math.round(HORIZON_WINDOW.height / DETAIL)}
          style={{ width: HORIZON_WINDOW.width, height: HORIZON_WINDOW.height }}
        />
        <div className="tint" />
        {cardTrack && <Face track={cardTrack} side={side} />}
        <div className="edge" />
      </div>

      <canvas ref={canvas} className="sliver-glass" />

      <div
        ref={root}
        className="sliver-pieces"
        role="group"
        aria-label={track ? `Sliver, playing ${track.title} by ${track.artist}` : 'Sliver'}
        data-plain={plain || undefined}
        inert={!big}
      >
        <div data-piece="title" className="sliver-cut">
          <div key={track?.id} className="sliver-words">
            <b data-line>{track?.title ?? 'Mirage'}</b>
            <span data-line>{track?.artist ?? 'Pick a song to start'}</span>
          </div>
        </div>
        {PLACES.map((place) => {
          const song = at(place)
          return (
            <button
              key={place}
              type="button"
              className="sliver-cut"
              data-place={place}
              aria-label={song && `Play ${song.title} by ${song.artist}`}
              title={song && `${song.title}, ${song.artist}`}
              disabled={!song}
              style={plain && song ? { background: discOf(song) } : undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                mirage.dispatch({ type: place < 0 ? 'prev' : 'next', steps: Math.abs(place) })
              }
            />
          )
        })}
        <div
          data-piece="jacket"
          className="sliver-cut"
          style={plain && track ? { background: discOf(track) } : undefined}
        />
        <Seek track={track} time={time} />

        <Volume />
        <Press
          name="prev"
          label="Previous song"
          onClick={() => mirage.control({ type: 'previous' })}
        >
          <Mark name="prev" />
        </Press>
        <Press
          name="play"
          label={playback.playing ? 'Pause' : 'Play'}
          onClick={() => mirage.dispatch({ type: 'toggle' })}
        >
          <Mark name={playback.playing ? 'pause' : 'play'} />
        </Press>
        <Press name="next" label="Next song" onClick={() => mirage.dispatch({ type: 'next' })}>
          <Mark name="next" />
        </Press>
        <Press
          name="shuffle"
          label="Shuffle"
          on={playback.shuffle}
          onClick={() => mirage.dispatch({ type: 'shuffle' })}
        >
          <Icon name="shuffle" />
        </Press>
        <Press
          name="repeat"
          label="Repeat this song"
          on={playback.repeat}
          onClick={() => mirage.dispatch({ type: 'repeat' })}
        >
          <Icon name="repeat" />
        </Press>
        <Press
          name="love"
          label={loved ? 'Remove from loved songs' : 'Love this song'}
          on={loved}
          disabled={!track}
          onClick={() => track && mirage.user({ type: 'love', id: track.id })}
        >
          <Heart on={loved} />
        </Press>
        <Press
          name="songs"
          label={ui.songsOpen ? 'Hide the songs' : 'Show the songs'}
          onClick={() => mirage.command({ type: 'songs' })}
        >
          <Icon name="queue" />
        </Press>
        <Press
          name="close"
          label="Close Sliver. You can also throw it at an edge"
          onClick={() => mirage.command({ type: 'horizon:close' })}
        >
          <Icon name="close" />
        </Press>
      </div>
    </div>
  )
}

function Press(props: {
  name: ButtonName
  label: string
  /** For a button that stays on. */
  on?: boolean
  disabled?: boolean
  onClick(): void
  children: ReactNode
}): ReactElement {
  const { name, label, on, disabled, onClick, children } = props
  return (
    <button
      type="button"
      className="sliver-cut"
      data-piece={name}
      aria-label={label}
      aria-pressed={on}
      // The large ones explain themselves.
      title={['play', 'prev', 'next'].includes(name) ? undefined : label}
      disabled={disabled}
      // Clicking must not give it the focus, or the space bar would press it again.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function Seek({ track, time }: { track?: Track; time: SongClock }): ReactElement {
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
    <>
      <span data-piece="from" className="sliver-time">
        {clock(at)}
      </span>
      <input
        data-piece="seek"
        className="sliver-cut"
        type="range"
        aria-label="Position in the song"
        aria-valuetext={`${clock(at)} of ${clock(full)}`}
        min={0}
        max={Math.max(1, full)}
        step={0.1}
        value={Math.min(at, Math.max(1, full))}
        disabled={!track}
        onPointerUp={letGo}
        onChange={(e) => seek(Number(e.target.value))}
      />
      <span data-piece="to" className="sliver-time">
        {clock(full)}
      </span>
    </>
  )
}

/** The piece itself fills with light, up to how loud it is. */
function Volume(): ReactElement {
  const { settings } = useApp()
  const [volume, change] = useVolume(settings.volume)
  const before = useRef(50)
  const onWheel = (e: WheelEvent): void => {
    // Everywhere else, scrolling changes the size.
    e.stopPropagation()
    change(volume - Math.sign(e.deltaY) * 4)
  }
  const mute = (): void => {
    if (volume) before.current = volume
    change(volume ? 0 : before.current)
  }
  return (
    <div
      className="sliver-cut"
      data-piece="volume"
      role="group"
      aria-label="Volume"
      onWheel={onWheel}
    >
      <button
        type="button"
        aria-label={volume ? 'Mute' : 'Turn the sound back on'}
        onMouseDown={(e) => e.preventDefault()}
        onClick={mute}
      >
        <Icon name={volume ? 'volume' : 'muted'} />
      </button>
      <input
        type="range"
        aria-label="Volume"
        min={0}
        max={100}
        value={volume}
        onPointerUp={letGo}
        onChange={(e) => change(Number(e.target.value))}
      />
    </div>
  )
}
