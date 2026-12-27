import { useEffect, useRef, useState, type RefObject } from 'react'
import { HORIZON_WINDOW } from '@shared/horizon'
import { glassIsLive } from '@shared/settings'
import type { Around } from '@shared/sliver'
import type { Track } from '@shared/types'
import { useApp } from '../common/app-state'
import { Backdrop, shade } from '../common/backdrop'
import { sleeveOf } from '../common/jacket'
import type { SongClock } from '../common/song-clock'
import { COVER, Scene } from './scene'
import { Stage, type Now } from './stage'

/** Screens can be faster than this. The picture doesn't get better from it, only warmer. */
const FASTEST = 1 / 72
/** Nothing heard for this long means the music has stopped. */
const SILENCE_MS = 150
/** Everything stood still for this long, so stop drawing. */
const REST_MS = 1500

interface Options {
  /** Everything that moves is somewhere in here. */
  root: RefObject<HTMLDivElement | null>
  canvas: RefObject<HTMLCanvasElement | null>
  /** The blurred desktop, as large as the window. It is also shown inside the card. */
  behind: RefObject<HTMLCanvasElement | null>
  card: RefObject<HTMLDivElement | null>
  alive: boolean
  around: Around
  /** The songs in `around`, the most important first. */
  tracks: Track[]
  now: Omit<Now, 'played' | 'calm' | 'sound' | 'darkness'>
  time: SongClock
}

/** How a song's jacket looks. When this changes, it needs another picture. */
const lookOf = (track: Track): string => JSON.stringify([track.jacket, track.cover])

/** Runs everything that changes from frame to frame, outside React. */
export function useSliver(options: Options): { plain: boolean } {
  const { root, canvas, behind, card, alive, around, tracks, now, time } = options
  const { settings, horizon } = useApp()
  /** This computer can't draw the glass, so the pieces need a simple kind of it. */
  const [plain, setPlain] = useState(false)
  const [backdrop] = useState(() => new Backdrop(10))
  const stage = useRef<Stage | null>(null)
  const scene = useRef<Scene | null>(null)
  const heard = useRef<{ sound: Float32Array; at: number } | null>(null)
  const wake = useRef<() => void>(() => {})
  const latest = useRef(now)

  useEffect(
    () =>
      window.mirage.onSound((sound) => {
        heard.current = { sound, at: performance.now() }
        wake.current()
      }),
    []
  )
  useEffect(() => window.mirage.onTime(() => wake.current()), [])
  useEffect(
    () =>
      window.mirage.onMouse((at) => {
        stage.current?.follow(at, latest.current.scale)
        wake.current()
      }),
    []
  )

  const live = glassIsLive(settings)
  useEffect(() => {
    if (alive && live) void backdrop.start(horizon.displayId)
    else backdrop.stop()
    return () => backdrop.stop()
  }, [backdrop, alive, live, horizon.displayId])

  // Made while the card is still being pulled, so that it is ready when that lets go.
  useEffect(() => {
    if (!root.current) return
    stage.current ??= new Stage(root.current)
    if (!alive) return
    stage.current.reset()
    try {
      if (!canvas.current || scene.current) return
      scene.current = new Scene(canvas.current, HORIZON_WINDOW)
    } catch (error) {
      console.warn('The glass cannot be drawn on this computer', error)
      setPlain(true)
    }
  }, [alive, root, canvas])
  useEffect(
    () => () => {
      scene.current?.dispose()
      scene.current = null
    },
    []
  )

  const songs = JSON.stringify(around)
  useEffect(() => {
    stage.current?.show(around)
    wake.current()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songs, alive])

  // One cover after the other, so that the music and the movement never wait for them.
  const looks = tracks.map((t) => t.id + lookOf(t)).join()
  useEffect(() => {
    if (!alive || !scene.current) return
    const view = scene.current
    let stale = false
    void (async () => {
      for (const track of tracks) {
        const look = lookOf(track)
        if (view.has(track.id, look)) continue
        try {
          const sleeve = await sleeveOf(track, COVER)
          if (stale) return
          view.keep(track.id, look, sleeve)
          wake.current()
        } catch (error) {
          console.warn('This jacket cannot be shown', error)
        }
      }
    })()
    return () => {
      stale = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alive, looks])

  useEffect(() => {
    if (!alive) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let request = 0
    let last = performance.now()
    let drawnAt = ''
    let fresh = true
    let quietSince = 0

    /** Draws the desktop behind the window again when it, or the window, has changed. */
    const glass = (): void => {
      const at = `${window.screenX},${window.screenY}`
      if (!behind.current || (!fresh && at === drawnAt)) return
      drawnAt = at
      fresh = false
      const all = { x: window.screenX, y: window.screenY, ...HORIZON_WINDOW }
      backdrop.draw(behind.current, all)
      scene.current?.setBehind(behind.current)
    }

    const frame = (at: number): void => {
      request = requestAnimationFrame(frame)
      const dt = (at - last) / 1000
      if (dt < FASTEST) return
      last = at
      glass()
      const { current } = latest
      if (!stage.current || !(current.big || current.closing)) return
      const sound = heard.current
      scene.current?.keepUp(dt)
      const busy = stage.current.frame(
        {
          ...current,
          played: time.part(current.playing),
          calm: calm.matches,
          sound: sound && at - sound.at < SILENCE_MS ? sound.sound : null,
          darkness: settings.darkness / 100
        },
        scene.current,
        // One slow frame, such as the first, must not skip half of the opening.
        Math.min(dt, 0.05)
      )
      if (busy) quietSince = at
      else if (at - quietSince > REST_MS && !root.current?.querySelector(':active')) {
        cancelAnimationFrame(request)
        request = 0
      }
    }
    wake.current = () => {
      quietSince = performance.now()
      if (request) return
      last = performance.now()
      request = requestAnimationFrame(frame)
    }
    wake.current()

    const nudge = (): void => wake.current()
    const events = ['pointerdown', 'pointermove', 'pointerout', 'keydown', 'focusin'] as const
    for (const event of events) window.addEventListener(event, nudge)
    const sharpness = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    const sharpen = (): void => {
      scene.current?.resize()
      wake.current()
    }
    sharpness.addEventListener('change', sharpen)
    void document.fonts.ready.then(nudge)

    /** Only for the card. The pieces work out for themselves how dark they have to be. */
    const darken = (): void => {
      const box = card.current?.getBoundingClientRect()
      if (!box) return
      const brightness = backdrop.brightness({
        x: window.screenX + box.x,
        y: window.screenY + box.y,
        width: box.width,
        height: box.height
      })
      const percent = shade(settings.darkness, brightness, backdrop.ready)
      card.current!.style.setProperty('--shade', `${percent}%`)
    }
    darken()
    const offFrame = backdrop.onFrame(() => {
      fresh = true
      darken()
      wake.current()
    })
    return () => {
      cancelAnimationFrame(request)
      wake.current = () => {}
      for (const event of events) window.removeEventListener(event, nudge)
      sharpness.removeEventListener('change', sharpen)
      offFrame()
    }
  }, [alive, backdrop, time, settings.darkness, root, behind, card])

  // Whatever changes on the page has to be drawn at least once.
  useEffect(() => {
    latest.current = now
    wake.current()
  })

  return { plain }
}
