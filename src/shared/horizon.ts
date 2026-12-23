import type { Rect } from './geometry'
import type { BigView, Side } from './types'

/** Rules for the big view, in both looks: pulling a card out, and where the glass may go. */

export interface Point {
  x: number
  y: number
}

/** Size of each look at normal size. For Sliver, that is the box around all of its pieces. */
export const PANES: Record<BigView, { width: number; height: number }> = {
  sliver: { width: 650, height: 450 },
  horizon: { width: 760, height: 500 }
}
export const SMALLEST = 0.65
export const LARGEST = 1.3
/** Room around the glass for its glow. */
const GLOW = 90

/**
 * The window has one fixed size, with the glass in the middle of it. A window
 * that changes size flickers, and this one has to grow out of a card. There is
 * room for either look, so switching between them doesn't change it either.
 */
export const HORIZON_WINDOW = {
  width: Math.round(Math.max(PANES.sliver.width, PANES.horizon.width) * LARGEST) + 2 * GLOW,
  height: Math.round(Math.max(PANES.sliver.height, PANES.horizon.height) * LARGEST) + 2 * GLOW
}

/** How far a card has to be pulled before it lets go. */
export const LET_GO = 150

/** How far the card itself has moved after pulling that much. It pulls back harder and harder. */
export const stretch = (pull: number): number => {
  const p = Math.max(0, pull)
  return (p * 1.15) / (1 + p / 170)
}

export const paneSize = (scale: number, look: BigView): { width: number; height: number } => ({
  width: Math.round(PANES[look].width * scale),
  height: Math.round(PANES[look].height * scale)
})

/** Where the glass is inside its window. */
export function paneInWindow(scale: number, look: BigView): Rect {
  const { width, height } = paneSize(scale, look)
  return {
    x: Math.round((HORIZON_WINDOW.width - width) / 2),
    y: Math.round((HORIZON_WINDOW.height - height) / 2),
    width,
    height
  }
}

export const clampScale = (scale: number): number =>
  Math.round(Math.max(SMALLEST, Math.min(LARGEST, scale)) * 100) / 100

/** The largest scale that fits a screen, no larger than the one that was asked for. */
export function fitScale(area: Rect, scale: number, look: BigView): number {
  const { width, height } = PANES[look]
  const fits = Math.min((area.width * 0.92) / width, (area.height * 0.92) / height)
  return clampScale(Math.min(scale, fits))
}

/** Space between the glass and the edge of the screen. */
export const MARGIN = 20

/** Keeps the glass on the screen. All points are the middle of the glass. */
export function keepInside(area: Rect, at: Point, scale: number, look: BigView): Point {
  const { width, height } = paneSize(scale, look)
  const within = (value: number, from: number, room: number, size: number): number => {
    const half = size / 2 + MARGIN
    if (size + 2 * MARGIN > room) return from + room / 2
    return Math.max(from + half, Math.min(from + room - half, value))
  }
  return {
    x: Math.round(within(at.x, area.x, area.width, width)),
    y: Math.round(within(at.y, area.y, area.height, height))
  }
}

/** Middle of the glass this close to the edge, and it closes. */
const DROP_ZONE = 110
/** Pixels per second that count as a throw. */
const THROW = 1700

/**
 * What letting go of the glass means: put it down, or throw it back to an edge.
 * `speed` is in pixels per second, to the right.
 */
export function letGoAt(
  area: Rect,
  at: Point,
  speed: number,
  scale: number,
  look: BigView
): Point | Side {
  if (at.x < area.x + DROP_ZONE) return 'left'
  if (at.x > area.x + area.width - DROP_ZONE) return 'right'
  // A throw only counts when it would really get there.
  const lands = at.x + speed * 0.35
  if (speed < -THROW && lands < area.x + area.width * 0.25) return 'left'
  if (speed > THROW && lands > area.x + area.width * 0.75) return 'right'
  return keepInside(area, at, scale, look)
}

export const horizonBounds = (middle: Point): Rect => ({
  x: Math.round(middle.x - HORIZON_WINDOW.width / 2),
  y: Math.round(middle.y - HORIZON_WINDOW.height / 2),
  ...HORIZON_WINDOW
})
