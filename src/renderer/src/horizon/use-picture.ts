import { useEffect, useRef, useState, type RefObject } from 'react'
import { HORIZON_WINDOW } from '@shared/horizon'
import { Listener } from '@shared/sound'
import { glassIsLive } from '@shared/settings'
import type { Track } from '@shared/types'
import { useApp } from '../common/app-state'
import { Backdrop, shade } from '../common/backdrop'
import { sleeveOf, type Sleeve } from '../common/jacket'
import type { SongClock } from '../common/song-clock'
import { Lenses, spotOf } from './lenses'
import { Scene } from './scene'

/** Screens can be faster than this. The picture doesn't get better from it, only warmer. */
const FASTEST = 1 / 72
/** Nothing heard for this long means the music has stopped. */
const SILENCE_MS = 150
/** The controls wait for the glass to grow around them. */
const CONTROLS_AFTER = 0.26
/** How far the jacket has to go down to be under water, in pixels at normal size. */
const UNDER = 250

interface Parts {
  /** The screen behind the glass. */
  behind: RefObject<HTMLCanvasElement | null>
  scene: RefObject<HTMLCanvasElement | null>
  piece: RefObject<HTMLDivElement | null>
  /** The glow around the glass. */
  halo: RefObject<HTMLDivElement | null>
  /** Everything in front of the scene. */
  front: RefObject<HTMLDivElement | null>
  stand: RefObject<HTMLDivElement | null>
  jacket: RefObject<HTMLCanvasElement | null>
}

interface Options {
  alive: boolean
  big: boolean
  track: Track | undefined
  playing: boolean
  pane: { width: number; height: number }
  time: SongClock
}

/** Runs everything that changes from frame to frame, outside React. */
export function usePicture(options: Options): Parts & { plain: boolean } {
  const { alive, big, track, playing, pane, time } = options
  const { settings, horizon } = useApp()
  const parts: Parts = {
    behind: useRef(null),
    scene: useRef(null),
    piece: useRef(null),
    halo: useRef(null),
    front: useRef(null),
    stand: useRef(null),
    jacket: useRef(null)
  }
  const { behind, scene, piece, halo, front, stand, jacket } = parts
  /** This computer can't draw the scene, so the buttons need a simple kind of glass. */
  const [plain, setPlain] = useState(false)

  const [backdrop] = useState(() => new Backdrop(10))
  const [music] = useState(() => new Listener())
  const [lenses] = useState(() => new Lenses())
  const landscape = useRef<Scene | null>(null)
  const heard = useRef<{ sound: Float32Array; at: number } | null>(null)
  const wake = useRef<() => void>(() => {})
  const latest = useRef({ big, playing })
  useEffect(() => {
    latest.current = { big, playing }
    wake.current()
  }, [big, playing])

  useEffect(
    () =>
      window.mirage.onSound((sound) => {
        heard.current = { sound, at: performance.now() }
        wake.current()
      }),
    []
  )
  useEffect(() => window.mirage.onTime(() => wake.current()), [])

  const live = glassIsLive(settings)
  useEffect(() => {
    if (alive && live) void backdrop.start(horizon.displayId)
    else backdrop.stop()
    return () => backdrop.stop()
  }, [backdrop, alive, live, horizon.displayId])

  // The landscape is only made when it is first needed.
  const { width, height } = pane
  useEffect(() => {
    if (!big || !scene.current) return
    const wear = (sleeve: Sleeve): void => {
      jacket.current?.getContext('2d')?.drawImage(sleeve.canvas, 0, 0)
    }
    try {
      landscape.current ??= new Scene(scene.current, wear)
      landscape.current.resize(width, height)
      wake.current()
    } catch (error) {
      console.warn('The landscape cannot be drawn on this computer', error)
      setPlain(true)
    }
  }, [big, width, height, scene, jacket])
  useEffect(() => {
    if (big) landscape.current?.reset()
  }, [big])

  // Another song brings another jacket. The same song in a new jacket only changes clothes.
  const shown = useRef<string | null>(null)
  const id = track?.id
  const look = JSON.stringify(track?.jacket)
  useEffect(() => {
    if (!big || !track) return
    let stale = false
    sleeveOf(track)
      .then((sleeve) => {
        if (stale) return
        if (landscape.current) landscape.current.setJacket(sleeve, shown.current === track.id)
        else jacket.current?.getContext('2d')?.drawImage(sleeve.canvas, 0, 0)
        shown.current = track.id
        wake.current()
      })
      .catch((error) => console.warn('This jacket cannot be shown', error))
    return () => {
      stale = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [big, id, look])

  useEffect(() => {
    if (!alive) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let request = 0
    let last = performance.now()
    let drawnAt = ''
    let fresh = true
    let quietSince = 0
    let bigFor = 0
    let there = 0
    let swing = 0

    const glass = (): void => {
      const at = `${window.screenX},${window.screenY}`
      if (!behind.current || (!fresh && at === drawnAt)) return
      drawnAt = at
      fresh = false
      const all = { x: window.screenX, y: window.screenY, ...HORIZON_WINDOW }
      backdrop.draw(behind.current, all)
    }

    /** Puts the jacket, the controls and the bead where they belong right now. */
    const arrange = (view: Scene | null, isPlaying: boolean, dt: number): number => {
      bigFor += dt
      if (bigFor > CONTROLS_AFTER) there = Math.min(1, there + dt / 0.35)
      const box = front.current!
      box.style.opacity = there.toFixed(3)
      const bar = box.querySelector<HTMLElement>('.bar')!
      const bead = box.querySelector<HTMLElement>('.bead')!
      const played = time.part(isPlaying)
      bead.style.translate = `${(played * (bar.offsetWidth - bead.offsetWidth)).toFixed(2)}px 0`
      if (view) {
        // It floats: a slow swing of its own, and a small push from every beat.
        swing += isPlaying && !calm.matches ? dt : 0
        const push = calm.matches ? 0 : 0.012 * music.bass + 0.014 * music.beat
        const y = view.down * UNDER + Math.sin(swing * 1.1) * 2.5
        stand.current!.style.transform = `translateY(${y.toFixed(2)}px) scale(${(1 + push).toFixed(4)})`
      }
      return there
    }

    const frame = (now: number): void => {
      request = requestAnimationFrame(frame)
      const dt = (now - last) / 1000
      if (dt < FASTEST) return
      last = now
      glass()

      const { big: isBig, playing: isPlaying } = latest.current
      if (!isBig || !front.current) return
      const sound = heard.current
      const fits = sound && now - sound.at < SILENCE_MS ? sound.sound : null
      const step = Math.min(dt, 0.2)
      music.update(fits, step)
      const view = landscape.current
      const how = { music, playing: isPlaying, dt: step, calm: calm.matches }
      view?.keepUp(dt)
      view?.step(how)
      const controls = arrange(view, isPlaying, step)

      let busy = controls < 1 || isPlaying
      if (view && scene.current) {
        const area = scene.current.getBoundingClientRect()
        const spot = (selector: string): ReturnType<typeof spotOf> =>
          spotOf(front.current!.querySelector(selector)!.getBoundingClientRect(), area)
        const tube = spot('.tube')
        const bead = spot('.bead')
        const drawn = view.draw({
          ...how,
          jacket: spot('.jacket'),
          tube,
          // The light reaches into the bead, so that the glass has something to catch.
          played: (bead.x + bead.w * 0.7 - tube.x) / (2 * tube.w) + 0.5,
          lenses: lenses.read(front.current, area, controls, step),
          shown: controls
        })
        busy = drawn || busy || lenses.busy
        const { style } = halo.current!
        style.setProperty('--glow', view.glow.light)
        style.setProperty('--glow-2', view.glow.middle)
        style.setProperty('--bass', music.bass.toFixed(3))
        style.setProperty('--beat', music.beat.toFixed(3))
      }

      // Once everything stands still, stop drawing until something happens.
      if (busy) quietSince = now
      else if (now - quietSince > 1500 && !document.querySelector('.piece:active')) {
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

    const touch = (e: PointerEvent): void => {
      const drop = (e.target as Element).closest('.drop')
      const area = scene.current?.getBoundingClientRect()
      if (drop && area) landscape.current?.touch(spotOf(drop.getBoundingClientRect(), area))
      wake.current()
    }
    const nudge = (): void => wake.current()
    window.addEventListener('pointerdown', touch)
    for (const event of ['pointermove', 'pointerout', 'keydown', 'focusin'] as const) {
      window.addEventListener(event, nudge)
    }

    const offFrame = backdrop.onFrame(() => {
      fresh = true
      if (!request) glass()
      const box = piece.current?.getBoundingClientRect()
      if (!box) return
      const brightness = backdrop.brightness({
        x: window.screenX + box.x,
        y: window.screenY + box.y,
        width: box.width,
        height: box.height
      })
      piece.current!.style.setProperty(
        '--shade',
        `${shade(settings.darkness, brightness, backdrop.ready)}%`
      )
    })
    piece.current?.style.setProperty('--shade', `${shade(settings.darkness, 0.5, false)}%`)
    return () => {
      cancelAnimationFrame(request)
      wake.current = () => {}
      window.removeEventListener('pointerdown', touch)
      for (const event of ['pointermove', 'pointerout', 'keydown', 'focusin'] as const) {
        window.removeEventListener(event, nudge)
      }
      offFrame()
    }
    // The refs never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alive, backdrop, music, lenses, time, settings.darkness])

  // Whatever else changes on the page, such as a button that is now on, has to be drawn once.
  useEffect(() => wake.current())

  return { ...parts, plain }
}
