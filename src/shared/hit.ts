import type { Part, Rect } from './geometry'

interface Point {
  x: number
  y: number
}

const within = (p: Point, r: Rect): boolean =>
  p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height

const covers = (part: Part, p: Point): boolean => {
  if (!within(p, part)) return false
  const { lean = 0 } = part
  const down = p.y - part.y
  return p.x >= part.x + lean * (part.height - down) && p.x < part.x + part.width - lean * down
}

/**
 * Whether a window should take the mouse at this point of the screen. `parts`
 * are the pieces of it that can be seen, measured from its top left corner.
 */
export function takesMouse(mouse: Point, window: Rect, parts: readonly Part[]): boolean {
  if (!within(mouse, window)) return false
  const local = { x: mouse.x - window.x, y: mouse.y - window.y }
  return parts.some((part) => covers(part, local))
}

/** How far the mouse is from a window. 0 when it is over it. */
export function distanceTo(mouse: Point, window: Rect): number {
  const x = Math.max(window.x - mouse.x, 0, mouse.x - (window.x + window.width))
  const y = Math.max(window.y - mouse.y, 0, mouse.y - (window.y + window.height))
  return Math.hypot(x, y)
}
