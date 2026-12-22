import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
  type ReactElement,
  type WheelEvent
} from 'react'
import { clock } from '@shared/format'
import { CORE, EXTRA, GAP, PLAYER_WINDOW, WIDE } from '@shared/geometry'
import type { Track } from '@shared/types'
import { useApp, useTrackMap } from '../common/app-state'
import { Backdrop, shade } from '../common/backdrop'
import { coverOf } from '../common/cover'
import { Heart, Icon } from '../common/icons'
import { useAudio } from './use-audio'

const { mirage } = window
const { coreX, coreY } = PLAYER_WINDOW
const RING = 2 * Math.PI * 17.5
/** The glass behind the player is drawn at a quarter of its size. It is blurred anyway. */
const DETAIL = 4

interface Message {
  title: string
  detail: string
  /** Shows the volume ring around the cover. */
  ring?: boolean
}

export function Player({ resume }: { resume: number }): ReactElement {
  const { library, playback, user, settings, ui } = useApp()
  const tracks = useTrackMap(library.tracks)
  const track = playback.trackId ? tracks.get(playback.trackId) : undefined

  const [volume, setVolume] = useState(settings.volume)
  const [message, say] = useMessage()
  const [hover, setHover] = useState(false)
  const [dragging, setDragging] = useState(false)

  const problem = useCallback(
    (t: Track) => say({ title: "Can't play this file", detail: t.title }),
    [say]
  )
  const audio = useAudio(playback, track, volume, resume, problem)

  // Show the title for a moment whenever another song starts.
  const [announced, setAnnounced] = useState(playback.startId)
  useEffect(() => {
    if (playback.startId === announced || !track) return
    setAnnounced(playback.startId)
    say({ title: track.title, detail: track.artist })
  }, [playback.startId, announced, track, say])
  useEffect(() => mirage.onAnnounce(say), [say])

  const full = hover && !dragging && !ui.tucked
  const wide = full || (message !== null && !dragging)
  const idle = useIdle(settings.fadeWhenIdle && !full && !wide && !dragging && !ui.songsOpen)

  const { behind, pill } = useGlass(settings.liveGlass, settings.darkness, dragging)
  useClickThrough()
  const hoverEvents = useHover(setHover)
  const drag = useDrag(setDragging, setHover)

  const changeVolume = (value: number): void => {
    const next = Math.max(0, Math.min(100, Math.round(value)))
    setVolume(next)
    mirage.settings({ volume: next })
  }
  const onWheel = (e: WheelEvent): void => {
    const next = volume - Math.sign(e.deltaY) * 4
    changeVolume(next)
    say({ title: 'Volume', detail: next > 0 ? `${Math.min(100, next)}%` : 'Muted', ring: true })
  }

  const across = ui.side
  const down = ui.growUp ? 'bottom' : 'top'
  const loved = track ? user.loved.includes(track.id) : false
  const line1 =
    message?.title ?? track?.title ?? (library.scan.busy ? 'Reading your music' : 'Mirage')
  const line2 =
    message?.detail ??
    track?.artist ??
    (library.scan.busy
      ? library.scan.total
        ? `${library.scan.done} of ${library.scan.total}`
        : 'Looking for songs'
      : 'Pick a song to start')

  return (
    <>
      <div
        ref={pill}
        role="group"
        aria-label="Mirage player"
        className={['pill glass', dragging && 'dragging', idle && 'idle', ui.tucked && 'tucked']
          .filter(Boolean)
          .join(' ')}
        data-side={across}
        data-solid={ui.tucked ? undefined : ''}
        style={
          {
            [across]: coreX,
            [down]: coreY,
            width: wide ? WIDE : CORE.width,
            height: CORE.height + (full ? EXTRA : 0),
            '--tint': track?.tint
          } as CSSProperties
        }
        onWheel={onWheel}
        {...hoverEvents}
        {...drag}
      >
        <canvas
          ref={behind}
          className="behind"
          width={Math.round(PLAYER_WINDOW.width / DETAIL)}
          height={Math.round(PLAYER_WINDOW.height / DETAIL)}
          style={{
            width: PLAYER_WINDOW.width,
            height: PLAYER_WINDOW.height,
            [across]: -coreX,
            [down]: -coreY
          }}
        />
        <div className="tint" />

        <div className="title" style={{ [down]: 0 }} data-on={wide || undefined}>
          <div className="cut line1">{line1}</div>
          <div className="cut line2">{line2}</div>
        </div>

        <div className="core" style={{ [across]: 0, [down]: 0 }}>
          <button
            type="button"
            className="icon cover"
            aria-label={ui.songsOpen ? 'Hide the songs' : 'Show the songs'}
            aria-expanded={ui.songsOpen}
            title="Songs"
            style={{ background: track ? coverOf(track) : undefined }}
            onClick={() => mirage.command({ type: 'songs' })}
          >
            {!track && <Icon name="queue" size={18} />}
            <svg className="ring" viewBox="0 0 40 40" data-on={message?.ring || undefined}>
              <circle cx="20" cy="20" r="17.5" />
              <circle
                cx="20"
                cy="20"
                r="17.5"
                strokeDasharray={`${(RING * volume) / 100} ${RING}`}
              />
            </svg>
          </button>
          <button
            type="button"
            className="icon slim"
            aria-label="Previous song"
            onClick={audio.previous}
          >
            <Icon name="prev" size={18} />
          </button>
          <button
            type="button"
            className="icon play"
            aria-label={playback.playing ? 'Pause' : 'Play'}
            onClick={() =>
              track || playback.context.length
                ? mirage.dispatch({ type: 'toggle' })
                : mirage.command({ type: 'songs', open: true })
            }
          >
            <Icon name={playback.playing ? 'pause' : 'play'} size={24} />
          </button>
          <button
            type="button"
            className="icon slim"
            aria-label="Next song"
            onClick={() => mirage.dispatch({ type: 'next' })}
          >
            <Icon name="next" size={18} />
          </button>
        </div>

        <div
          className="extra"
          style={{ [across]: 14, [ui.growUp ? 'top' : 'bottom']: 4 }}
          data-on={full || undefined}
        >
          <div className="seek">
            <span>{clock(audio.time)}</span>
            <input
              className="slider"
              type="range"
              aria-label="Position in the song"
              min={0}
              max={Math.max(1, Math.floor(audio.length))}
              value={Math.floor(audio.time)}
              disabled={!track}
              style={
                { '--value': `${(audio.time / Math.max(1, audio.length)) * 100}%` } as CSSProperties
              }
              onChange={(e) => audio.seek(Number(e.target.value))}
            />
            <span>{clock(audio.length)}</span>
          </div>
          <div className="tools">
            <button
              type="button"
              className="icon"
              aria-label="Shuffle"
              title="Shuffle"
              aria-pressed={playback.shuffle}
              onClick={() => mirage.dispatch({ type: 'shuffle' })}
            >
              <Icon name="shuffle" />
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Repeat this song"
              title="Repeat this song"
              aria-pressed={playback.repeat}
              onClick={() => mirage.dispatch({ type: 'repeat' })}
            >
              <Icon name="repeat" />
            </button>
            <button
              type="button"
              className="icon"
              aria-label={loved ? 'Remove from loved songs' : 'Love this song'}
              title="Love this song"
              disabled={!track}
              onClick={() => track && mirage.user({ type: 'love', id: track.id })}
            >
              <Heart on={loved} />
            </button>
            <span className="speaker">
              <Icon name={volume ? 'volume' : 'muted'} />
            </span>
            <input
              className="slider"
              type="range"
              aria-label="Volume"
              min={0}
              max={100}
              value={volume}
              style={{ '--value': `${volume}%` } as CSSProperties}
              onChange={(e) => changeVolume(Number(e.target.value))}
            />
            <button
              type="button"
              className="icon tuck"
              aria-label="Tuck the player into the edge of the screen"
              title="Tuck away"
              onClick={() => mirage.command({ type: 'tuck', on: true })}
            >
              <Icon name={ui.side === 'right' ? 'tuckRight' : 'tuckLeft'} />
            </button>
          </div>
        </div>
        <div className="edge" />
      </div>

      {ui.tucked && (
        <button
          type="button"
          className="sliver"
          data-solid=""
          data-side={ui.side}
          aria-label="Bring the player back"
          title="Bring the player back"
          style={{ [across]: coreX - GAP, top: coreY - 16 }}
          onClick={() => mirage.command({ type: 'tuck', on: false })}
        >
          <span style={{ background: track ? coverOf(track) : '#2b7f8f' }} />
        </button>
      )}
    </>
  )
}

function useMessage(): [Message | null, (message: Message) => void] {
  const [message, setMessage] = useState<Message | null>(null)
  const timer = useRef<number>(0)
  const say = useCallback((next: Message) => {
    window.clearTimeout(timer.current)
    setMessage(next)
    timer.current = window.setTimeout(() => setMessage(null), next.ring ? 1300 : 2600)
  }, [])
  return [message, say]
}

/** True after a few quiet seconds. */
function useIdle(quiet: boolean): boolean {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    if (!quiet) {
      setIdle(false)
      return
    }
    const timer = window.setTimeout(() => setIdle(true), 5000)
    return () => window.clearTimeout(timer)
  }, [quiet])
  return idle
}

/** Opens after a short rest, so passing over the player does nothing. */
function useHover(setHover: (on: boolean) => void): {
  onPointerEnter(): void
  onPointerLeave(): void
  onFocus(e: FocusEvent): void
  onBlur(e: FocusEvent): void
} {
  const timer = useRef<number>(0)
  const later = (on: boolean, ms: number): void => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setHover(on), ms)
  }
  return {
    onPointerEnter: () => later(true, 220),
    onPointerLeave: () => later(false, 320),
    onFocus: (e) => e.target.matches(':focus-visible') && later(true, 0),
    onBlur: (e) => !e.currentTarget.contains(e.relatedTarget) && later(false, 0)
  }
}

/** Dragging starts anywhere on the player. The main process moves the window. */
function useDrag(
  setDragging: (on: boolean) => void,
  setHover: (on: boolean) => void
): {
  onPointerDown(e: PointerEvent<HTMLElement>): void
  onPointerMove(e: PointerEvent<HTMLElement>): void
  onPointerUp(): void
  onLostPointerCapture(): void
  onClickCapture(e: { stopPropagation(): void; preventDefault(): void }): void
} {
  const from = useRef<{ x: number; y: number } | null>(null)
  const active = useRef(false)
  const justDragged = useRef(false)

  const end = (): void => {
    from.current = null
    if (!active.current) return
    active.current = false
    justDragged.current = true
    window.setTimeout(() => (justDragged.current = false), 80)
    setDragging(false)
    mirage.drag('end')
  }

  return {
    onPointerDown: (e) => {
      if (e.button !== 0 || (e.target as Element).closest('input')) return
      from.current = { x: e.screenX, y: e.screenY }
    },
    onPointerMove: (e) => {
      if (!from.current || active.current) return
      if (Math.hypot(e.screenX - from.current.x, e.screenY - from.current.y) < 6) return
      active.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
      setDragging(true)
      setHover(false)
      mirage.drag('start')
    },
    onPointerUp: end,
    onLostPointerCapture: end,
    // The button under the pointer must not react to the end of a drag.
    onClickCapture: (e) => {
      if (!justDragged.current) return
      e.stopPropagation()
      e.preventDefault()
    }
  }
}

/** Only the player itself takes clicks. The empty rest of its window lets them through. */
function useClickThrough(): void {
  useEffect(() => {
    let solid = false
    const set = (on: boolean): void => {
      if (on === solid) return
      solid = on
      mirage.solid(on)
    }
    const move = (e: MouseEvent): void => {
      if (e.buttons) return
      set(!!document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-solid]'))
    }
    const leave = (e: MouseEvent): void => {
      if (!e.buttons) set(false)
    }
    window.addEventListener('mousemove', move)
    document.documentElement.addEventListener('mouseleave', leave)
    return () => {
      window.removeEventListener('mousemove', move)
      document.documentElement.removeEventListener('mouseleave', leave)
    }
  }, [])
}

/** Keeps the picture behind the glass up to date while the screen or the player moves. */
function useGlass(
  live: boolean,
  darkness: number,
  dragging: boolean
): { behind: (el: HTMLCanvasElement | null) => void; pill: (el: HTMLDivElement | null) => void } {
  const { ui } = useApp()
  const [backdrop] = useState(() => new Backdrop(10))
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const pill = useRef<HTMLDivElement | null>(null)

  const draw = useCallback(() => {
    if (!canvas.current) return
    backdrop.draw(canvas.current, {
      x: window.screenX,
      y: window.screenY,
      width: PLAYER_WINDOW.width,
      height: PLAYER_WINDOW.height
    })
  }, [backdrop])

  const adapt = useCallback(() => {
    const box = pill.current?.getBoundingClientRect()
    if (!box) return
    const brightness = backdrop.brightness({
      x: window.screenX + box.x,
      y: window.screenY + box.y,
      width: box.width,
      height: box.height
    })
    pill.current!.style.setProperty('--shade', `${shade(darkness, brightness, backdrop.ready)}%`)
  }, [backdrop, darkness])

  useEffect(() => {
    if (live) void backdrop.start(ui.displayId)
    else backdrop.stop()
    return () => backdrop.stop()
  }, [backdrop, live, ui.displayId])

  useEffect(() => {
    let last = 0
    adapt()
    return backdrop.onFrame(() => {
      draw()
      if (performance.now() - last < 400) return
      last = performance.now()
      adapt()
    })
  }, [backdrop, draw, adapt])

  // The window slides after a drop or when the songs open. Follow it for a moment.
  useEffect(() => {
    const until = dragging ? Infinity : performance.now() + 600
    let request = 0
    const step = (): void => {
      draw()
      if (performance.now() < until) request = requestAnimationFrame(step)
      else adapt()
    }
    step()
    return () => cancelAnimationFrame(request)
  }, [draw, adapt, dragging, ui.side, ui.songsOpen, ui.growUp, ui.displayId])

  return {
    behind: useCallback((el) => void (canvas.current = el), []),
    pill: useCallback((el) => void (pill.current = el), [])
  }
}
