import { CARD_H } from '@shared/carousel'
import { HORIZON_WINDOW, paneInWindow } from '@shared/horizon'
import {
  BESIDE,
  BUTTONS,
  JACKET,
  LEAN,
  opening,
  OPENS_IN,
  ORIGIN,
  partsOf,
  STRIP,
  TIME_ROOM,
  TITLE,
  titlePlace,
  type Around,
  type ButtonName
} from '@shared/sliver'
import { Listener } from '@shared/sound'
import type { Side } from '@shared/types'
import { approach } from '../common/motion'
import { CARD_W } from '../songs/Card'
import { Row } from './row'
import type { Box, Feeling, Scene } from './scene'
import { CUT_PIECES } from './shader'

/** How far a cut of the jacket slides when its part of the music is as loud as it gets. */
const AMOUNT = 7
/** The band each cut listens to. The wide one in the middle is the bass. */
const HEARS = [34, 42, 14, 2, 27, 8, 38]
const WAY = [1, -1, -1, 1, -1, -1, 1]
/** Closing is the opening backwards, but it has to be over before the window is. */
const CLOSES_IN = 0.42
/** The buttons come out when the mouse is this close, and stay for a while. */
const NEAR = 60
const STAY_MS = 1000
/** After opening they stay longer, so that everyone has seen them once. */
const HELLO_MS = 3500
const GLINT_EVERY = 9
/** Width of the picture on the card it all grows out of. */
const CARD_ART = 124
const PAD = 15
/** The part of the volume that belongs to the speaker. The slider starts after it. */
const SPEAKER = 0.3
/** Room at the end of the title, where its glass fades out. A bit more than in the shader. */
const FADE = 40

/** How far away each piece hangs. It decides how much it shifts with the mouse. */
const DEPTH = { jacket: 0.25, title: 0.95, strip: 0.6, buttons: 1, beside: [0, -0.25, -0.6, -0.9] }
/** How long each piece takes to follow the jacket when that is dragged, in seconds. */
const TRAILS: Record<string, number> = {
  title: 0.065,
  strip: 0.085,
  beside1: 0.05,
  beside2: 0.085,
  beside3: 0.12
}
const FURTHEST = 60

const NAMES = Object.keys(BUTTONS) as ButtonName[]
const clamp = (n: number, from = 0, to = 1): number => Math.max(from, Math.min(to, n))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const smooth = (t: number): number => clamp(t) ** 2 * (3 - 2 * clamp(t))

/** What the stage has to know for a frame. */
export interface Now {
  big: boolean
  closing: boolean
  side: Side
  scale: number
  playing: boolean
  /** How far the song is, from 0 to 1. */
  played: number
  volume: number
  calm: boolean
  /** How dark the glass is, from 0 to 1. */
  darkness: number
  sound: Float32Array | null
}

/** Moves everything, frame by frame: the real buttons on the page, and the glass drawn under them. */
export class Stage {
  readonly row = new Row()
  private readonly music = new Listener()
  private readonly slide = new Float32Array(CUT_PIECES)
  private readonly trails = new Map<string, { x: number; y: number }>()
  private readonly feelings = new Map<string, Feeling>()
  private readonly awake = new Map<ButtonName, number>()
  private readonly ruler = document.createElement('canvas').getContext('2d')!
  /** Seconds since the card let go. It runs backwards while closing. */
  private t = 0
  private apart = 0
  private bob = 0
  private glint = GLINT_EVERY
  private bead = 0
  private title = { width: 0, goal: 0, font: 27 }
  private words = ''
  private song: string | null = null
  private screen: { x: number; y: number } | null = null
  private mouse = { near: false, last: 0, x: 0, y: 0, goalX: 0, goalY: 0 }
  private opened = 0
  private told = ''
  private moving = false

  constructor(private readonly root: HTMLElement) {}

  show(around: Around): void {
    // Before the songs have unfolded, nobody can see them move.
    this.row.show(around, this.t < 0.5)
    if (this.song !== around.now && this.t > 0.5) this.glint = 0
    this.song = around.now
  }

  /** Back to a card. */
  reset(): void {
    this.t = 0
    this.told = ''
    this.screen = null
    this.opened = performance.now()
    this.mouse = { near: false, last: 0, x: 0, y: 0, goalX: 0, goalY: 0 }
    this.trails.clear()
    this.awake.clear()
    this.title.width = this.title.goal
  }

  /** Where the mouse is in the window, or null when it is somewhere else. */
  follow(at: { x: number; y: number } | null, scale: number): void {
    const box = paneInWindow(scale, 'sliver')
    const away = at
      ? Math.hypot(
          Math.max(box.x - at.x, 0, at.x - box.x - box.width),
          Math.max(box.y - at.y, 0, at.y - box.y - box.height)
        )
      : Infinity
    const { mouse } = this
    if (mouse.near && away >= NEAR) mouse.last = performance.now()
    mouse.near = away < NEAR
    mouse.goalX = at && mouse.near ? clamp(((at.x - box.x) / box.width) * 2 - 1, -1) : 0
    mouse.goalY = at && mouse.near ? clamp(((at.y - box.y) / box.height) * 2 - 1, -1) : 0
  }

  /** Moves on and draws. Returns false when everything has come to rest. */
  frame(now: Now, scene: Scene | null, dt: number): boolean {
    const { scale: S, calm, playing } = now
    this.moving = false
    this.time(now, dt)
    this.listen(now, dt)
    this.drift(now, dt)
    const open = opening(this.t)
    const middle = { x: HORIZON_WINDOW.width / 2, y: HORIZON_WINDOW.height / 2 }
    const origin = { x: middle.x + ORIGIN.x * S, y: middle.y + ORIGIN.y * S }

    /** The middle of a piece, in pixels, after trailing and depth. */
    const place = (
      trail: string,
      depth: number,
      u: number,
      y: number
    ): { x: number; y: number } => {
      const behind = this.trails.get(trail) ?? { x: 0, y: 0 }
      return {
        x: origin.x + behind.x - this.mouse.x * depth * 9 * S + (u - LEAN * y) * S,
        y: origin.y + behind.y - this.mouse.y * depth * 7 * S + y * S
      }
    }
    const float = (amount: number, phase: number): number =>
      calm ? 0 : Math.sin(this.bob * 0.8 + phase) * amount * S * open.grow

    scene?.begin(this.song, dt, calm)
    this.words = this.write(S, dt)

    // The songs, from left to right.
    const pointed = open.beside > 0.9 ? this.pointed() : null
    this.row.step(dt, pointed, calm)
    const songs = this.row.songs
    const main = songs.reduce<(typeof songs)[number] | null>(
      (a, b) => (!a || Math.abs(b.at) < Math.abs(a.at) ? b : a),
      null
    )
    const way = now.side === 'right' ? 1 : -1
    const boxes = songs.map((song) => {
      const far = Math.min(BESIDE, Math.round(Math.abs(song.at)))
      if (song === main) {
        const at = place('jacket', DEPTH.jacket, song.u, song.y)
        const card = middle.x + way * (CARD_W / 2 - CARD_ART / 2)
        return {
          song,
          seen: song.seen,
          box: {
            x: mix(card, at.x, open.grow),
            y: mix(middle.y, at.y, open.grow) + float(1.6, 0),
            w: mix(CARD_ART / 2, song.w * S, open.grow),
            h: mix(CARD_H / 2, song.h * S, open.grow)
          }
        }
      }
      const u = mix(Math.sign(song.at) * JACKET.w, song.u, open.beside)
      const at = place(`beside${Math.max(1, far)}`, DEPTH.beside[far] ?? 0, u, song.y)
      return {
        song,
        seen: song.seen * open.beside,
        box: {
          x: at.x,
          y: at.y + float(1.2 + far * 0.6, song.at * 1.4),
          w: song.w * S * open.beside,
          h: song.h * S * mix(0.7, 1, open.beside)
        }
      }
    })
    const jacket = boxes.find((b) => b.song === main)
    const lively = this.row.settled ** 2
    /** The whole cover has to be large enough to fill a slanted shape. It is never slanted itself. */
    const coverSize = (box: Box): number => Math.max(2 * (box.w + LEAN * box.h), 2 * box.h)

    // The title.
    const named = titlePlace(this.title.width)
    const titleAt = place('title', DEPTH.title, named.u, named.y)
    const title: Box = {
      x: mix(middle.x - way * (CARD_ART / 2), titleAt.x, open.grow),
      y: mix(middle.y, titleAt.y, open.grow),
      w: mix((CARD_W - CARD_ART) / 2, named.w * S, open.grow),
      h: mix(CARD_H / 2, named.h * S, open.grow)
    }

    // The strip with the ticks.
    const stripAt = place('strip', DEPTH.strip, STRIP.u, STRIP.y)
    const strip: Box = { ...stripAt, w: STRIP.w * S * open.strip, h: STRIP.h * S }
    const ticks: Box = { ...strip, w: Math.max(1, strip.w - TIME_ROOM * S) }
    const head = ticks.x + (now.played * 2 - 1) * ticks.w

    if (scene) {
      if (jacket) scene.glow(jacket.box, main!.id, coverSize(jacket.box), jacket.seen * open.grow)
      for (const { box, seen, song } of boxes) {
        const large = song === main
        const lower = { ...box, y: box.y + (large ? 14 : 6) * S }
        scene.shadow(lower, seen * (large ? 0.5 : 0.3), (large ? 20 : 9) * S)
      }
      scene.shadow({ ...title, w: title.w * 0.8, x: title.x - title.w * 0.2 }, 0.26, 10 * S)
      scene.shadow({ ...strip, y: strip.y + 6 * S }, 0.32 * open.strip, 10 * S)
      for (const { box, seen, song } of boxes) {
        if (song === main) continue
        const focus = this.button(song.at)?.matches(':focus-visible') ? song.peek : 0
        scene.beside(box, song.id, coverSize(box), seen, song.peek, focus)
      }
      scene.glass(title, 1, 'title', undefined, smooth((open.grow - 0.5) * 2))
    }

    const isAwake = this.isAwake(now)
    for (const [i, name] of NAMES.entries())
      this.press(name, i, isAwake, open, place, now, scene, dt)

    if (scene) {
      const focus = this.find('seek')?.matches(':focus-visible') ? 1 : 0
      scene.glass(strip, open.strip, 'plain', { over: 0, pressed: 0, on: 0, focus })
      scene.ticks(ticks, now.played, open.strip)
      if (jacket) scene.jacket(jacket.box, main!.id, coverSize(jacket.box), jacket.seen)
      const side = smooth((open.grow - 0.5) * 2)
      const beside = { x: title.x - title.w - 4 * S, y: title.y, w: 1, h: 37 * S * side }
      scene.slash(beside, side, false)
      const last = this.awake.get('love')! * smooth((this.t - 1) / 0.4)
      const love = place('love', DEPTH.buttons, STRIP.w + 4.5, BUTTONS.love.y)
      scene.slash({ ...love, w: 1, h: BUTTONS.play.h * S * last }, last, false)
      const seek = this.find('seek')?.matches(':hover, :focus-visible, :active') ? 1 : 0
      this.bead = this.toward(this.bead, seek, dt, 0.08)
      const h = mix(20, 24, this.bead) * S * open.strip
      scene.slash({ x: head, y: strip.y, w: 1, h }, open.strip, true)
      const seam = middle.x + way * (CARD_W / 2 - CARD_ART)
      const cut = { x: seam, y: middle.y, w: 1, h: mix(20, 62, open.cut) }
      scene.slash(cut, now.closing ? 0 : open.flash, true)
      scene.end({
        scale: S,
        lean: open.lean,
        bass: this.music.bass * (calm ? 0.3 : 1),
        smoke: now.darkness * 0.9,
        apart: this.apart * lively,
        glint: this.glint < 1.5 && !calm ? mix(-900, 1100, this.glint / 1.5) * S : 1e5,
        slide: this.slide.map((s) => s * lively * S * smooth((this.t - 0.6) / 0.4)),
        levels: this.music.bands
      })
    }

    // The page follows.
    if (scene) this.root.style.setProperty('--lit', scene.light)
    const lean = open.lean
    this.put(this.find('title'), title, lean)
    this.lines(title, S, lean)
    if (jacket) this.put(this.find('jacket'), jacket.box, lean)
    this.put(this.find('seek'), { ...ticks, h: ticks.h + S }, lean)
    for (let place = -BESIDE; place <= BESIDE; place++) {
      const button = place ? this.button(place) : null
      if (!button) continue
      const at = this.row.offset(place)
      const found = boxes.find((b) => b.song !== main && Math.abs(b.song.at - at) < 0.01)
      const there = !!found && found.seen > 0.2
      button.style.visibility = there ? '' : 'hidden'
      if (there) this.put(button, found.box, lean)
    }
    const times = smooth((open.strip - 0.7) / 0.3)
    this.clockAt('from', strip.x - strip.w + (TIME_ROOM / 2) * S, strip.y, times, S)
    this.clockAt('to', strip.x + strip.w - (TIME_ROOM / 2) * S, strip.y, times, S)
    this.tell(now, songs.length ? this.row : null, pointed, isAwake)

    const { music } = this
    return (
      playing || this.moving || this.row.busy || !music.still || !!scene?.fading || this.glint < 1.5
    )
  }

  /** What the frame needs from the clock: opening, closing, and the glint that comes now and then. */
  private time({ big, closing, playing, calm }: Now, dt: number): void {
    const before = this.t
    if (big) this.t = calm ? OPENS_IN : Math.min(OPENS_IN, this.t + dt)
    else if (closing) this.t = Math.max(0, this.t - (dt * OPENS_IN) / CLOSES_IN)
    if (this.t !== before) this.moving = true
    if (playing && !calm) this.bob += dt
    if (this.glint < 1.5 || playing) this.glint += dt
    if (this.glint > GLINT_EVERY) this.glint = 0
  }

  private listen({ sound, calm, playing }: Now, dt: number): void {
    const { music } = this
    music.update(sound, dt)
    this.apart = this.toward(this.apart, playing ? 1 : 0, dt, 0.22)
    for (let i = 0; i < CUT_PIECES; i++) {
      const at = HEARS[i]!
      const loud = music.bands[at]! * 0.7 + music.bands[at + 1]! * 0.3
      this.slide[i] = WAY[i]! * loud * AMOUNT * (calm ? 0.4 : 1)
    }
  }

  /** The window moves with the jacket. Everything else follows a moment later. */
  private drift({ calm }: Now, dt: number): void {
    const { mouse } = this
    const at = { x: window.screenX, y: window.screenY }
    const moved = this.screen
      ? { x: at.x - this.screen.x, y: at.y - this.screen.y }
      : { x: 0, y: 0 }
    this.screen = at
    // A jump across the screen is the window being put somewhere, not a movement.
    const jump = calm || Math.hypot(moved.x, moved.y) > 300
    const names = [...Object.keys(TRAILS), ...NAMES]
    for (const name of names) {
      const trail = this.trails.get(name) ?? { x: 0, y: 0 }
      this.trails.set(name, trail)
      const seconds = TRAILS[name] ?? this.lateness(name as ButtonName)
      for (const axis of ['x', 'y'] as const) {
        const from = jump ? 0 : clamp(trail[axis] - moved[axis], -FURTHEST, FURTHEST)
        trail[axis] = this.toward(from, 0, dt, seconds, 0.05)
      }
    }
    mouse.x = this.toward(mouse.x, calm ? 0 : mouse.goalX, dt, 0.18)
    mouse.y = this.toward(mouse.y, calm ? 0 : mouse.goalY, dt, 0.18)
  }

  /** The outer buttons are the last ones to catch up. */
  private lateness(name: ButtonName): number {
    const { u, y } = BUTTONS[name]
    return y < 0 ? TRAILS['title']! : 0.095 + (Math.abs(u) / STRIP.w) * 0.08
  }

  /** The buttons are out while someone is there who could press them. */
  private isAwake({ playing, calm }: Now): boolean {
    const now = performance.now()
    return (
      this.mouse.near ||
      !playing ||
      calm ||
      now - this.mouse.last < STAY_MS ||
      now - this.opened < HELLO_MS ||
      !!this.root.querySelector(':focus-visible, :active')
    )
  }

  private press(
    name: ButtonName,
    index: number,
    isAwake: boolean,
    open: ReturnType<typeof opening>,
    place: (trail: string, depth: number, u: number, y: number) => { x: number; y: number },
    { scale: S, volume }: Now,
    scene: Scene | null,
    dt: number
  ): void {
    const element = this.find(name)
    if (!element) return
    const spot = BUTTONS[name]
    const out = this.toward(
      this.awake.get(name) ?? 1,
      isAwake ? 1 : 0,
      dt,
      isAwake ? 0.07 + 0.02 * index : 0.13
    )
    this.awake.set(name, out)
    // They fold into the edge of the piece they belong to.
    const there = Math.min(open.button(index), out)
    const from = spot.y + (spot.y < 0 ? 26 : -42)
    const at = place(name, DEPTH.buttons, spot.u, mix(from, spot.y, there))
    const box: Box = { ...at, w: spot.w * S, h: spot.h * S * mix(0.06, 1, there) }
    const seen = smooth(there * 1.5 - 0.1)
    const live = there > 0.7

    const feeling = this.feelings.get(name) ?? { over: 0, pressed: 0, on: 0, focus: 0 }
    this.feelings.set(name, feeling)
    const focused = element.matches(':focus-visible') || !!element.querySelector(':focus-visible')
    const enabled = !(element as HTMLButtonElement).disabled
    const over = live && enabled && element.matches(':hover')
    feeling.over = this.toward(feeling.over, over ? 1 : 0, dt, 0.06)
    const down = enabled && element.matches('button:active')
    feeling.pressed = this.toward(feeling.pressed, down ? 1 : 0, dt, 0.05)
    const on = element.getAttribute('aria-pressed') === 'true'
    feeling.on = this.toward(feeling.on, on ? 1 : 0, dt, 0.12)
    feeling.focus = this.toward(feeling.focus, focused ? 1 : 0, dt, 0.04)

    scene?.shadow({ ...box, y: box.y + 6 * S }, 0.32 * seen, 10 * S)
    const style = name === 'play' ? 'play' : name === 'volume' ? 'volume' : 'plain'
    // The first part of the volume belongs to the speaker, which is also the mute button.
    scene?.glass(box, seen, style, feeling, mix(SPEAKER, 1, volume / 100))
    this.put(element, { ...box, h: Math.max(1, box.h) }, open.lean)
    element.style.opacity = smooth(there * 2.2 - 1.2).toFixed(3)
    element.style.pointerEvents = live ? '' : 'none'
  }

  /** Sets the title in a size that fits, and finds out how wide its glass has to be. */
  private write(scale: number, dt: number): string {
    const lines = this.lineElements()
    const text = lines.map((l) => l.textContent).join('\n')
    const key = `${text}|${scale}|${document.fonts.status}`
    if (key !== this.words && lines.length === 2) {
      const family = getComputedStyle(lines[0]!).fontFamily
      const width = (size: number, weight: number, line: HTMLElement): number => {
        this.ruler.font = `${weight} ${size}px ${family}`
        return this.ruler.measureText(line.textContent ?? '').width
      }
      const room = (TITLE.to - TITLE.from - PAD - FADE) * scale
      const large = Math.max(17, 27 * scale)
      const wide = width(large, 500, lines[0]!)
      const font = wide > room ? Math.max(15, 20 * scale, (large * room) / wide) : large
      const detail = Math.max(12.5, 14 * scale)
      const most = Math.max(width(font, 500, lines[0]!), width(detail, 400, lines[1]!))
      this.title.goal = most / scale + PAD + FADE
      this.title.font = font
      if (!this.title.width || this.t < 0.3) this.title.width = this.title.goal
    }
    this.title.width = this.toward(this.title.width, this.title.goal, dt, 0.12, 0.3)
    return key
  }

  private lineElements(): HTMLElement[] {
    return Array.from(this.find('title')?.querySelectorAll<HTMLElement>('[data-line]') ?? [])
  }

  /** The two lines of the title start on the slant, like everything else. */
  private lines(title: Box, scale: number, lean: number): void {
    const [name, detail] = this.lineElements()
    if (!name || !detail) return
    const small = Math.max(12.5, 14 * scale)
    // Both have to fit when they are not allowed to get smaller with the rest.
    const spread = Math.max(scale, 0.8)
    const set = (element: HTMLElement, y: number, size: number): void => {
      const left = lean * title.h + PAD * scale - lean * y
      const room = (Math.min(TITLE.to - TITLE.from, this.title.goal) - PAD - FADE) * scale + 1
      element.style.fontSize = `${size.toFixed(2)}px`
      element.style.maxWidth = `${room.toFixed(1)}px`
      element.style.transform = `translate(${left.toFixed(2)}px, ${(title.h + y - size * 0.625).toFixed(2)}px)`
    }
    set(name, -9.5 * spread, this.title.font)
    set(detail, 13 * spread, small)
  }

  private clockAt(name: string, x: number, y: number, seen: number, scale: number): void {
    const element = this.find(name)
    if (!element) return
    element.style.fontSize = `${Math.max(11.5, 12.5 * scale).toFixed(1)}px`
    element.style.opacity = seen.toFixed(3)
    element.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) translate(-50%, -50%)`
  }

  /** Lays an element over its glass, cut to the same shape. */
  private put(element: HTMLElement | null, { x, y, w, h }: Box, lean: number): void {
    if (!element) return
    const slant = lean * 2 * h
    const width = 2 * w + slant
    const { style } = element
    style.transform = `translate(${(x - width / 2).toFixed(2)}px, ${(y - h).toFixed(2)}px)`
    style.width = `${width.toFixed(2)}px`
    style.height = `${(2 * h).toFixed(2)}px`
    style.setProperty('--slant', `${slant.toFixed(2)}px`)
  }

  /** Tells the main process what takes the mouse. Only once it changes, and never halfway. */
  private tell(now: Now, row: Row | null, peek: number | null, awake: boolean): void {
    if (!now.big) return
    const places = row ? row.songs.map((s) => Math.round(row.offset(0) - s.at)) : []
    const before = places.filter((p) => p > 0).length
    const after = places.filter((p) => p < 0).length
    const state = {
      scale: now.scale,
      titleWidth: this.title.goal,
      before: Math.min(BESIDE, before),
      after: Math.min(BESIDE, after),
      peek,
      awake
    }
    const key = JSON.stringify(state)
    if (key === this.told) return
    this.told = key
    window.mirage.parts(partsOf(state))
  }

  /** The song beside the jacket that is pointed at, by its place. */
  private pointed(): number | null {
    const button = this.root.querySelector('[data-place]:is(:hover, :focus-visible)')
    return button ? Number(button.getAttribute('data-place')) : null
  }

  private button(place: number): HTMLElement | null {
    return this.root.querySelector(`[data-place="${Math.round(place)}"]`)
  }

  private find(piece: string): HTMLElement | null {
    return this.root.querySelector(`[data-piece="${piece}"]`)
  }

  /** `approach` that arrives, and remembers whether it had to move. */
  private toward(now: number, goal: number, dt: number, seconds: number, close = 0.003): number {
    if (now === goal) return goal
    this.moving = true
    const next = approach(now, goal, dt, seconds)
    return Math.abs(next - goal) < close ? goal : next
  }
}
