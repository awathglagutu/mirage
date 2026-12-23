import type { Dock, Side } from './types'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Something that takes the mouse. */
export interface Part extends Rect {
  /**
   * Its sides slant like a "/": this many pixels to the right for each one up.
   * The corners this leaves empty, top left and bottom right, are not part of it.
   */
  lean?: number
}

/** The part of the player that is always there: cover, previous, play, next. */
export const CORE = { width: 166, height: 52 }
/** Full width once the title is showing, and the extra height of the controls. */
export const WIDE = 352
export const EXTRA = 86
/** Space between the player and the edge of the screen. */
export const GAP = 14
/** Room around the player for its shadow. */
const PAD = 24

const REACH = WIDE - CORE.width

/**
 * The player window is a fixed, mostly empty rectangle with the core in the
 * middle. The player can then open in any direction without the window itself
 * changing size, which would flicker.
 */
export const PLAYER_WINDOW = {
  width: CORE.width + 2 * (REACH + PAD),
  height: CORE.height + 2 * (EXTRA + PAD),
  coreX: REACH + PAD,
  coreY: EXTRA + PAD
}

/** How far the player steps aside while the songs are open on its side. */
export const STEP_ASIDE = 424
/**
 * The song window ends exactly where the player starts, so the two never cover
 * each other. All of it takes the mouse, also between the cards.
 */
export const SONGS_WIDTH = GAP + STEP_ASIDE

/** On a narrow screen there is no room to step aside, and the player stays on top of the songs. */
export const hasRoom = (area: Rect): boolean => area.width > SONGS_WIDTH + WIDE + 160

const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n))

/** Top left corner of the core for a docked player. */
export function corePosition(area: Rect, dock: Dock, aside: boolean): { x: number; y: number } {
  const inset = GAP + (aside && hasRoom(area) ? STEP_ASIDE : 0)
  const free = area.height - CORE.height - 2 * GAP
  return {
    x: Math.round(dock.side === 'left' ? area.x + inset : area.x + area.width - CORE.width - inset),
    y: Math.round(area.y + GAP + clamp(dock.y, 0, 1) * free)
  }
}

/** Window bounds that put the core at the given point. */
export function playerBounds(core: { x: number; y: number }): Rect {
  return {
    x: core.x - PLAYER_WINDOW.coreX,
    y: core.y - PLAYER_WINDOW.coreY,
    width: PLAYER_WINDOW.width,
    height: PLAYER_WINDOW.height
  }
}

/** Finds the closest edge for a core that was dropped somewhere on a screen. */
export function dockAt(area: Rect, displayId: number, core: { x: number; y: number }): Dock {
  const middle = core.x + CORE.width / 2
  const side: Side = middle < area.x + area.width / 2 ? 'left' : 'right'
  const free = Math.max(1, area.height - CORE.height - 2 * GAP)
  return { displayId, side, y: clamp((core.y - area.y - GAP) / free, 0, 1) }
}

/** The player opens upwards in the lower part of the screen. */
export function growsUp(area: Rect, dock: Dock): boolean {
  return corePosition(area, dock, false).y - area.y > area.height * 0.45
}

/**
 * What is left of the screen beside the open songs, and the player that stepped
 * aside for them. Never less than `needs`, even if that means overlapping.
 */
export function besideSongs(area: Rect, side: Side, needs: number): Rect {
  const taken = Math.min(SONGS_WIDTH + CORE.width + GAP, Math.max(0, area.width - needs))
  return { ...area, x: side === 'left' ? area.x + taken : area.x, width: area.width - taken }
}

export function songsBounds(area: Rect, side: Side): Rect {
  const width = Math.min(SONGS_WIDTH, area.width)
  return {
    x: side === 'left' ? area.x : area.x + area.width - width,
    y: area.y,
    width,
    height: area.height
  }
}
