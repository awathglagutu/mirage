import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type ReactElement,
  type WheelEvent
} from 'react'
import { clock } from '@shared/format'
import { CORE, EXTRA, GAP, PLAYER_WINDOW, WIDE } from '@shared/geometry'
import { glassIsLive } from '@shared/settings'
import type { Side, Track } from '@shared/types'
import { useApp, useTrackMap, useTracks } from '../common/app-state'
import { Backdrop, shade } from '../common/backdrop'
import { discOf } from '../common/cover'
import { Heart, Icon } from '../common/icons'
import { useGrab } from '../common/use-grab'
import { useVolume } from '../common/use-volume'
import { useAudio } from './use-audio'
import { Slider } from './Slider'
import { useSoundFeed } from './use-sound-feed'

const { mirage } = window
const { coreX, coreY } = PLAYER_WINDOW
const RING = 2 * Math.PI * 17.5
/** The glass behind the player is drawn at a quarter of its size. It is blurred anyway. */
const DETAIL = 4
/** What is left of the player when it is tucked away. The same size is in player.css. */
const SLIVER = { width: 32, height: 84 }
/** The pointer went far enough to mean moving the player, not a click. */
const far = (dx: number, dy: number): boolean => Math.hypot(dx, dy) >= 6

interface Message {
  title: string
  detail: string
  /** Shows the volume ring around the cover. */
  ring?: boolean
}

export function Player({ resume }: { resume: number }): ReactElement {
  const { library, playback, user, settings, ui, horizon } = useApp()
  const tracks = useTrackMap(useTracks())
  const track = playback.trackId ? tracks.get(playback.trackId) : undefined

  const [volume, changeVolume] = useVolume(settings.volume)
  const [message, say] = useMessage()
  const [hover, setHover] = useState(false)
  const [dragging, setDragging] = useState(false)

  const problem = useCallback(
    (t: Track) => say({ title: "Can't play this file", detail: t.title }),
    [say]
  )
  const audio = useAudio(playback, track, volume, resume, problem)

  // The big view shows what this window plays, and its buttons end up here.
  const watched = horizon.phase !== 'hidden'
  const { seek, previous } = audio
  useSoundFeed(audio.element, playback.playing && watched)
  useEffect(() => {
    if (watched) mirage.sendTime({ at: audio.time, length: audio.length })
  }, [watched, audio.time, audio.length])
  useEffect(
    () => mirage.onControl((c) => (c.type === 'seek' ? seek(c.to) : previous())),
    [seek, previous]
  )

  // Show the title for a moment whenever another song starts.
  const [announced, setAnnounced] = useState(playback.startId)
  useEffect(() => {
    if (playback.startId === announced || !track) return
    setAnnounced(playback.startId)
    say({ title: track.title, detail: track.artist })
  }, [playback.startId, announced, track, say])
  useEffect(() => mirage.onAnnounce(say), [say])

  // The big view has all the same buttons, so one of the two is enough. This window stays, unseen:
  // the music plays in here.
  const away = horizon.phase === 'loose' || horizon.phase === 'open'
  const full = hover && !dragging && !ui.tucked && !away
  const wide = full || (message !== null && !dragging && !away)
  const idle = useIdle(
    settings.fadeWhenIdle && !full && !wide && !dragging && !ui.songsOpen && !away
  )

  const { behind, pill } = useGlass(glassIsLive(settings) && !away, settings.darkness, dragging)
  useParts(away, ui.tucked, ui.side, ui.growUp, wide, full)
  const hoverEvents = useHover(setHover)
  // Dragging starts anywhere on the player. The main process moves the window.
  const drag = useGrab({
    allows: () => true,
    far,
    start: () => {
      setDragging(true)
      setHover(false)
      mirage.drag('start')
    },
    end: () => {
      setDragging(false)
      mirage.drag('end')
    }
  })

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
        className={[
          'pill glass',
          dragging && 'dragging',
          idle && 'idle',
          ui.tucked && 'tucked',
          away && 'away'
        ]
          .filter(Boolean)
          .join(' ')}
        data-side={across}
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
            style={{ background: track ? discOf(track) : undefined }}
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
            <Slider
              label="Position in the song"
              max={Math.max(1, Math.floor(audio.length))}
              value={Math.floor(audio.time)}
              disabled={!track}
              far={far}
              onChange={audio.seek}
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
            <Slider label="Volume" max={100} value={volume} far={far} onChange={changeVolume} />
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

      {ui.tucked && !away && (
        <button
          type="button"
          className="sliver"
          data-side={ui.side}
          aria-label="Bring the player back"
          title="Bring the player back"
          style={{ [across]: coreX - GAP, top: coreY - 16 }}
          onClick={() => mirage.command({ type: 'tuck', on: false })}
        >
          <span style={{ background: track ? discOf(track) : '#2b7f8f' }} />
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

/** Tells the main process where in its window the player is, whenever that changes. */
function useParts(
  away: boolean,
  tucked: boolean,
  side: Side,
  up: boolean,
  wide: boolean,
  full: boolean
): void {
  useEffect(() => {
    if (away) {
      mirage.parts([])
      return
    }
    const at = (inset: number, width: number): { x: number; width: number } => ({
      x: side === 'right' ? PLAYER_WINDOW.width - inset - width : inset,
      width
    })
    const height = CORE.height + (full ? EXTRA : 0)
    mirage.parts([
      tucked
        ? { ...at(coreX - GAP, SLIVER.width), y: coreY - 16, height: SLIVER.height }
        : {
            ...at(coreX, wide ? WIDE : CORE.width),
            y: up ? PLAYER_WINDOW.height - coreY - height : coreY,
            height
          }
    ])
  }, [away, tucked, side, up, wide, full])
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
