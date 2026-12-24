import { screen, type BrowserWindow } from 'electron'
import type { Part, Rect } from '@shared/geometry'
import { distanceTo, takesMouse } from '@shared/hit'

/** While the mouse moves or is close, look often enough to be ready before anyone can click. */
const NEAR = 260
const OFTEN_MS = 10
const SELDOM_MS = 30
/** Say it again now and then, in case something else changed the window. */
const REPEAT_MS = 400
/** A page that takes longer than this to answer isn't going to. */
const PATIENCE_MS = 500

/** Where the mouse is, measured from the corner of the window. */
type Spot = { x: number; y: number }

interface Entry {
  /** The parts that can be seen right now, measured from the corner of the window. */
  parts: () => readonly Part[]
  /** Hears where the mouse is while it is over the window, seen or empty, and null after that. */
  follow: ((at: Spot | null) => void) | undefined
  /** What `follow` heard last. */
  followed: Spot | null
  /** A button is down in this window, so it keeps the mouse wherever that goes. */
  held: boolean
  solid: boolean
  saidAt: number
  /** When the page was asked if it can let go of the mouse. 0 when it wasn't. */
  askedAt: number
  /** The page said that no button is down. */
  free: boolean
}

/**
 * Decides which windows take the mouse.
 *
 * Mirage's windows are larger than what you see of them, so the empty rest has to
 * let clicks through. Electron can tell a window about the mouse while it does
 * that, but those are made up movements: they also arrive when a click would
 * land somewhere else, so buttons light up and then do nothing. Here nothing is
 * made up. A window is either solid, and gets real hovering and real clicks, or
 * it gets neither. And because this only looks at where the mouse is, it can't
 * get stuck: whatever happened before, the next look puts it right.
 */
export class Clicks {
  private readonly entries = new Map<BrowserWindow, Entry>()
  private timer: NodeJS.Timeout | null = null
  private last = { x: 0, y: 0 }

  watch(
    window: BrowserWindow,
    parts: () => readonly Part[],
    follow?: (at: Spot | null) => void
  ): void {
    this.entries.set(window, {
      parts,
      follow,
      followed: null,
      held: false,
      solid: false,
      saidAt: 0,
      askedAt: 0,
      free: false
    })
    window.setIgnoreMouseEvents(true)
    window.once('closed', () => this.entries.delete(window))
    this.timer ??= setTimeout(this.look, OFTEN_MS)
  }

  /** The page of this window says whether a button is down in it. */
  hold(window: BrowserWindow, on: boolean): void {
    const entry = this.entries.get(window)
    if (!entry) return
    entry.held = on
    entry.free = !on && entry.askedAt > 0
  }

  /** True while a button is down in this window. Moving it now would spoil the click. */
  holds(window: BrowserWindow): boolean {
    return this.entries.get(window)?.held ?? false
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.entries.clear()
  }

  private readonly look = (): void => {
    const mouse = screen.getCursorScreenPoint()
    let busy = mouse.x !== this.last.x || mouse.y !== this.last.y
    this.last = mouse
    for (const [window, entry] of this.entries) {
      if (window.isDestroyed() || !window.isVisible()) {
        entry.held = false
        entry.followed = null
        continue
      }
      const bounds = window.getBounds()
      this.tell(entry, mouse, bounds)
      busy ||= distanceTo(mouse, bounds) < NEAR
      const solid = entry.held || takesMouse(mouse, bounds, entry.parts())
      if (solid || !entry.solid || this.mayLetGo(window, entry)) this.set(window, entry, solid)
    }
    this.timer = setTimeout(this.look, busy ? OFTEN_MS : SELDOM_MS)
  }

  /** A page only feels the mouse where its window is solid. This tells it about the rest. */
  private tell(entry: Entry, mouse: Spot, bounds: Rect): void {
    if (!entry.follow) return
    const { followed } = entry
    const at =
      distanceTo(mouse, bounds) === 0 ? { x: mouse.x - bounds.x, y: mouse.y - bounds.y } : null
    if (at?.x === followed?.x && at?.y === followed?.y) return
    entry.followed = at
    entry.follow(at)
  }

  /**
   * The mouse left what can be seen. Someone may have pressed a button just before
   * that, and a busy page tells so late. Letting go now would lose that press, so
   * ask first.
   */
  private mayLetGo(window: BrowserWindow, entry: Entry): boolean {
    if (!entry.askedAt) {
      entry.askedAt = Date.now()
      entry.free = false
      window.webContents.send('held?')
    }
    return entry.free || Date.now() - entry.askedAt > PATIENCE_MS
  }

  private set(window: BrowserWindow, entry: Entry, solid: boolean): void {
    entry.askedAt = 0
    entry.free = false
    if (solid === entry.solid && Date.now() - entry.saidAt < REPEAT_MS) return
    entry.solid = solid
    entry.saidAt = Date.now()
    window.setIgnoreMouseEvents(!solid)
  }
}
