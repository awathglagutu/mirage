import { screen, type BrowserWindow, type Display } from 'electron'
import { besideSongs, type Part, type Rect } from '@shared/geometry'
import {
  fitScale,
  horizonBounds,
  keepInside,
  letGoAt,
  LET_GO,
  MARGIN,
  paneInWindow,
  paneSize,
  stretch,
  type Point
} from '@shared/horizon'
import { glassIsLive } from '@shared/settings'
import type { BigView, HorizonView, Pull, Settings, Side } from '@shared/types'
import type { Clicks } from './clicks'
import { createWindow } from './window'

/** Time the glass needs to turn back into a card and fade. */
const CLOSE_MS = 520
/** Time for the window to empty itself before it moves somewhere else. */
const EMPTY_MS = 60
/** A click that closes the songs has to be over before the glass moves back. */
const RETURN_MS = 200

interface Options {
  clicks: Clicks
  settings: Settings
  changed: () => void
  /** A card let go: this song should be playing. */
  play: (pull: Pull) => void
  /** The glass was put down after being pulled out. */
  landed: () => void
  /** The windows may be in the wrong order, front to back. */
  stack: () => void
}

/**
 * The big view, in either look. Where it goes and how it gets there is the same
 * for both. They only differ in their size, and in what takes the mouse.
 *
 * Pulling a card really moves this window: it lies exactly over
 * the card with a copy of it inside, and grows once the card lets go.
 */
export class Horizon {
  window: BrowserWindow | null = null
  view: HorizonView = { phase: 'hidden', trackId: null, side: 'right', displayId: 0 }

  private settings: Settings
  /** The pieces of Sliver. Its page says so itself whenever they change. */
  private parts: readonly Part[] = []
  private ready = false
  private pull: Pull | null = null
  private at: Point = { x: 0, y: 0 }
  private goal: Point = { x: 0, y: 0 }
  private from: Point = { x: 0, y: 0 }
  /** Where the user put it. The songs can push it aside for a while. */
  private home: Point = { x: 0, y: 0 }
  private songs: { side: Side; displayId: number } | null = null
  private returning: NodeJS.Timeout | null = null
  /** Where the pointer holds the glass, measured from its middle. */
  private grip: Point | null = null
  private speed = 0
  private lastPointer = { x: 0, time: 0 }
  private loop: NodeJS.Timeout | null = null
  private timer: NodeJS.Timeout | null = null
  /** Something that has to wait until the window has loaded. */
  private waiting: (() => void) | null = null

  constructor(private readonly options: Options) {
    this.settings = options.settings
    screen.on('display-metrics-changed', () => this.stayOnScreen())
    screen.on('display-removed', () => this.stayOnScreen())
  }

  /** Loads the window ahead of time, so the first pull doesn't have to wait for it. */
  prepare(): void {
    if (this.window) return
    this.window = createWindow('horizon', horizonBounds({ x: 0, y: 0 }), true)
    this.protect()
    // Only the glass takes the mouse, not its glow. A card on its way takes nothing at all.
    this.options.clicks.watch(
      this.window,
      () => {
        if (this.view.phase !== 'open') return []
        return this.look === 'sliver' ? this.parts : [paneInWindow(this.scale, 'horizon')]
      },
      (at) => {
        if (this.look === 'sliver') this.window?.webContents.send('mouse', at)
      }
    )
    // The player hides while this is open, so it must never stay open without a picture.
    this.window.webContents.once('render-process-gone', () => {
      this.window?.destroy()
      this.window = null
      this.ready = false
      this.hide()
    })
    // Windows puts it in front of the player each time it is clicked.
    this.window.on('focus', () => this.options.stack())
    this.window.once('ready-to-show', () => {
      this.ready = true
      this.waiting?.()
      this.waiting = null
    })
  }

  applySettings(settings: Settings): void {
    const resized =
      settings.horizonScale !== this.settings.horizonScale ||
      settings.bigView !== this.settings.bigView
    this.settings = settings
    this.protect()
    if (resized) this.stayOnScreen()
  }

  /** Size of the glass on the screen it is on. */
  get scale(): number {
    return fitScale(this.display().workArea, this.settings.horizonScale, this.look)
  }

  setParts(parts: readonly Part[]): void {
    this.parts = parts
  }

  /** The songs came out, or went back in: move out of their way, or back. */
  makeRoom(songs: { side: Side; displayId: number } | null): void {
    if (songs?.side === this.songs?.side && songs?.displayId === this.songs?.displayId) return
    this.songs = songs
    if (this.returning) clearTimeout(this.returning)
    this.returning = setTimeout(() => this.stayOnScreen(), songs ? 0 : RETURN_MS)
  }

  startPull(pull: Pull): void {
    const { window } = this
    if (!window || !this.ready || this.view.phase === 'pulling' || this.view.phase === 'loose') {
      return
    }
    const wasShown = this.view.phase !== 'hidden'
    this.stop()
    this.pull = pull
    this.from = pull.from
    this.at = { x: pull.x, y: pull.y }
    if (wasShown) this.update({ phase: 'hidden' })
    this.timer = setTimeout(() => this.overlay(window, pull), wasShown ? EMPTY_MS : 0)
  }

  /** The button was let go while a card was being pulled. */
  release(): void {
    if (this.view.phase === 'loose') this.land()
    else if (this.view.phase === 'pulling' && this.pull) {
      this.goal = { x: this.pull.x, y: this.pull.y }
      this.update({ phase: 'back' })
    } else if (this.view.phase === 'hidden') this.stop()
  }

  /** Opens it without pulling: from the menu, the tray or the keyboard. */
  show(pull: Pull | null, display: Display): void {
    const { window } = this
    const { phase } = this.view
    if (!window || phase === 'pulling' || phase === 'loose') return
    if (!this.ready) {
      this.waiting = () => this.show(pull, display)
      return
    }
    this.stop()
    if (phase === 'open' || phase === 'closing') {
      // Not gone yet, so it turns around where it is.
      this.grow(window, pull, this.home, this.display())
      return
    }
    if (phase === 'back') {
      this.hide()
      this.timer = setTimeout(() => this.show(pull, display), EMPTY_MS)
      return
    }
    const area = display.workArea
    const middle = { x: area.x + area.width / 2, y: area.y + area.height * 0.45 }
    this.at = pull ? { x: pull.x, y: pull.y } : middle
    this.goal = middle
    this.placeWindow()
    this.reveal(window)
    this.update({
      phase: 'pulling',
      trackId: pull?.id ?? null,
      side: pull?.side ?? 'right',
      displayId: display.id
    })
    // One moment as a card, so there is something to grow out of.
    this.timer = setTimeout(() => this.grow(window, pull, middle, display), 80)
  }

  close(side?: Side): void {
    // Shown a moment ago, and still a card.
    if (this.view.phase === 'pulling' && !this.pull) return this.hide()
    if (this.view.phase !== 'open' && this.view.phase !== 'loose') return
    const { workArea } = this.display()
    const to = side ?? (this.at.x < workArea.x + workArea.width / 2 ? 'left' : 'right')
    this.grip = null
    this.goal = { x: to === 'left' ? workArea.x : workArea.x + workArea.width, y: this.at.y }
    this.update({ phase: 'closing', side: to })
    this.run()
    this.timer = setTimeout(() => this.hide(), CLOSE_MS)
  }

  /** `from` is where the button went down. The pointer has moved on since. */
  startDrag(from: Point): void {
    if (this.view.phase !== 'open') return
    this.grip = { x: this.at.x - from.x, y: this.at.y - from.y }
    this.lastPointer = { x: from.x, time: performance.now() }
    this.speed = 0
    this.run()
  }

  endDrag(): void {
    if (!this.grip) return
    // A quick throw can be over before the glass has caught up with the pointer.
    const pointer = screen.getCursorScreenPoint()
    this.measure(pointer)
    this.goal = { x: pointer.x + this.grip.x, y: pointer.y + this.grip.y }
    this.grip = null
    this.land()
  }

  private grow(window: BrowserWindow, pull: Pull | null, home: Point, display: Display): void {
    if (pull) this.options.play(pull)
    this.update({ phase: 'open' })
    this.home = home
    this.goal = keepInside(this.room(display), this.home, this.scale, this.look)
    this.run()
    window.focus()
    this.options.stack()
    this.options.landed()
  }

  private overlay(window: BrowserWindow, pull: Pull): void {
    this.placeWindow()
    this.reveal(window)
    this.update({
      phase: 'pulling',
      trackId: pull.id,
      side: pull.side,
      displayId: this.displayAt(this.at).id
    })
    this.run()
  }

  private reveal(window: BrowserWindow): void {
    window.showInactive()
    this.protect()
    window.moveTop()
  }

  /** Puts the glass down where it is, or closes it when it was thrown at an edge. */
  private land(): void {
    const pulledOut = this.view.phase === 'loose'
    const at = pulledOut ? this.at : this.goal
    const display = this.displayAt(at)
    const spot = letGoAt(display.workArea, at, this.speed, this.scale, this.look)
    if (typeof spot === 'string' && !pulledOut) {
      this.close(spot)
      return
    }
    this.home =
      typeof spot === 'string' ? keepInside(display.workArea, at, this.scale, this.look) : spot
    this.update({ phase: 'open', displayId: display.id })
    this.goal = keepInside(this.room(display), this.home, this.scale, this.look)
    if (!this.window) return
    if (pulledOut) {
      this.window.focus()
      this.options.stack()
      this.options.landed()
    }
    this.run()
  }

  private run(): void {
    let last = performance.now()
    this.loop ??= setInterval(() => {
      const now = performance.now()
      this.step(Math.min(0.05, (now - last) / 1000))
      last = now
    }, 8)
  }

  private step(dt: number): void {
    const { phase } = this.view
    const pointer = screen.getCursorScreenPoint()
    let settle = 0.09

    if (phase === 'pulling' && this.pull) {
      const inwards = this.pull.side === 'right' ? -1 : 1
      const pulled = (pointer.x - this.from.x) * inwards
      if (pulled >= LET_GO) {
        this.options.play(this.pull)
        this.lastPointer = { x: pointer.x, time: performance.now() }
        this.update({ phase: 'loose' })
        return
      }
      this.goal = {
        x: this.pull.x + stretch(pulled) * inwards,
        y: this.pull.y + (pointer.y - this.from.y) * 0.2
      }
      settle = 0.02
    } else if (phase === 'loose') {
      this.measure(pointer)
      this.goal = pointer
    } else if (this.grip) {
      this.measure(pointer)
      this.goal = { x: pointer.x + this.grip.x, y: pointer.y + this.grip.y }
      settle = 0.03
    } else if (phase === 'open' && this.window && this.options.clicks.holds(this.window)) {
      // Never slide away from under a button that is being pressed.
      return
    } else if (phase === 'closing') settle = 0.16
    else if (phase === 'back') settle = 0.05

    const part = 1 - Math.exp(-dt / settle)
    this.at = {
      x: this.at.x + (this.goal.x - this.at.x) * part,
      y: this.at.y + (this.goal.y - this.at.y) * part
    }
    const left = Math.hypot(this.goal.x - this.at.x, this.goal.y - this.at.y)
    if (left < 0.6 && !this.grip) {
      this.at = { ...this.goal }
      if (phase === 'back') {
        this.placeWindow()
        this.hide()
        return
      }
      if (phase === 'open') this.stopLoop()
    }
    this.placeWindow()
  }

  /** How fast the pointer moves sideways, smoothed over a few steps. */
  private measure(pointer: Point): void {
    const now = performance.now()
    const passed = now - this.lastPointer.time
    if (passed < 12) return
    const speed = ((pointer.x - this.lastPointer.x) / passed) * 1000
    this.speed += (speed - this.speed) * 0.4
    this.lastPointer = { x: pointer.x, time: now }
  }

  private stayOnScreen(): void {
    if (this.view.phase !== 'open') return
    this.goal = keepInside(this.room(this.display()), this.home, this.scale, this.look)
    this.options.changed()
    this.run()
  }

  private hide(): void {
    this.stop()
    this.pull = null
    this.update({ phase: 'hidden' })
    this.window?.hide()
  }

  private placeWindow(): void {
    this.window?.setBounds(horizonBounds(this.at))
  }

  private protect(): void {
    this.window?.setContentProtection(glassIsLive(this.settings))
  }

  /** The part of the screen it may use: all of it, or what the songs leave. */
  private room(display: Display): Rect {
    const { songs } = this
    if (songs?.displayId !== display.id) return display.workArea
    const { width } = paneSize(this.scale, this.look)
    return besideSongs(display.workArea, songs.side, width + 2 * MARGIN)
  }

  private get look(): BigView {
    return this.settings.bigView
  }

  private displayAt(point: Point): Display {
    return screen.getDisplayNearestPoint({ x: Math.round(point.x), y: Math.round(point.y) })
  }

  private display(): Display {
    const { displayId } = this.view
    return screen.getAllDisplays().find((d) => d.id === displayId) ?? this.displayAt(this.at)
  }

  private update(patch: Partial<HorizonView>): void {
    this.view = { ...this.view, ...patch }
    this.options.changed()
  }

  private stopLoop(): void {
    if (this.loop) clearInterval(this.loop)
    this.loop = null
  }

  private stop(): void {
    this.stopLoop()
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.grip = null
    this.speed = 0
  }
}
