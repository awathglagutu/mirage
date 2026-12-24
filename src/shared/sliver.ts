import type { Part } from './geometry'
import { HORIZON_WINDOW } from './horizon'

/** Rules for Sliver: one angle, and where each piece of glass is. */

/** Every edge leans 15 degrees. This is how far to the right that is, for each pixel up. */
export const LEAN = Math.tan(Math.PI / 12)

/**
 * Where a piece is, in pixels at normal size. All of it is measured from the
 * middle of the jacket's lower edge, and `y` goes down.
 *
 * `u` is measured along the slant: everything with the same `u` lies on one
 * slanted line, whatever its height. That is how the rows line up.
 */
export interface Place {
  u: number
  y: number
  /** Half the width and half the height. */
  w: number
  h: number
}

/** The point everything is measured from, seen from the middle of the window. */
export const ORIGIN = { x: -8, y: 101 }

/** Space between pieces that stand side by side. */
export const SPACE = 8

export const JACKET: Place = { u: 0, y: -125, w: 140, h: 125 }
/** The title starts above the edge of the jacket and gets as wide as its text, up to a point. */
export const TITLE = { y: -288, h: 25, from: -140, to: 198 }
export const STRIP: Place = { u: 0, y: 33, w: 284, h: 14 }
/** Room for the time at each end of the strip. */
export const TIME_ROOM = 46

/** Three buttons fill the space between the edge of the jacket and the end of the strip. */
const THIRD = (STRIP.w - JACKET.w - 2 * SPACE) / 6

/** They line up with the edges of the jacket and of the songs beside it. */
export const BUTTONS = {
  play: { u: 0, y: 92, w: 52, h: 30 },
  prev: { u: -96, y: 92, w: 36, h: 24 },
  next: { u: 96, y: 92, w: 36, h: 24 },
  volume: { u: -212, y: 92, w: 72, h: 19 },
  shuffle: { u: JACKET.w + THIRD, y: 92, w: THIRD, h: 19 },
  repeat: { u: JACKET.w + 3 * THIRD + SPACE, y: 92, w: THIRD, h: 19 },
  love: { u: STRIP.w - THIRD, y: 92, w: THIRD, h: 19 },
  songs: { u: -173, y: -288, w: 25, h: 19 },
  close: { u: 226.5, y: -288, w: 20.5, h: 19 }
} as const satisfies Record<string, Place>

export type ButtonName = keyof typeof BUTTONS

/** Songs shown on each side of the jacket. */
export const BESIDE = 3
/** How much a song beside the jacket opens when it is pointed at. */
const PEEK = 30
/** Width, height and strength of a song, by how far it is from the middle. */
const WIDTHS = [2 * JACKET.w, 50, 25, 8, 0]
const HEIGHTS = [2 * JACKET.h, 225, 200, 175, 150]
const SEEN = [1, 1, 0.8, 0.34, 0]

const read = (table: readonly number[], at: number): number => {
  const i = Math.min(table.length - 2, Math.floor(at))
  return table[i]! + (table[i + 1]! - table[i]!) * Math.min(1, at - i)
}

export interface InRow {
  /** Places from the middle. Not a whole number while the row moves. */
  at: number
  /** How far it is opened by the mouse, from 0 to 1. */
  peek: number
}

/**
 * Lays the songs out, the one in the middle wide and the others as thin cuts.
 * They have to come in order. While the row moves, the widths go from one song to
 * the next, so one unfolds as the other closes.
 */
export function placeRow(row: readonly InRow[]): (Place & { seen: number })[] {
  let edge = 0
  const placed = row.map(({ at, peek }) => {
    const far = Math.min(BESIDE + 1, Math.abs(at))
    const open = peek * Math.min(1, far)
    const w = (read(WIDTHS, far) + open * PEEK) / 2
    const place = { u: edge + w, y: JACKET.y, w, h: (read(HEIGHTS, far) + open * 10) / 2 }
    edge += 2 * w + SPACE
    return { ...place, seen: read(SEEN, far) }
  })
  // Slide all of it, so that place 0 is in the middle.
  const next = row.findIndex((r) => r.at > 0)
  const last = next < 0 ? row.length - 1 : next - 1
  const [a, b] = [placed[last], placed[next]]
  const part = a && b ? -row[last]!.at / (row[next]!.at - row[last]!.at) : 0
  const middle = a && b ? a.u + (b.u - a.u) * part : ((a ?? b)?.u ?? 0)
  return placed.map((p) => ({ ...p, u: p.u - middle }))
}

export interface Around {
  /** The songs before this one, the closest first. */
  before: string[]
  now: string | null
  after: string[]
  /** How many songs have been played before this one. */
  played: number
}

/** How many places the row has to move to get from one song to another. Above 0 is forwards. */
export function movedBy(from: Around, to: Around): number {
  if (!from.now || !to.now || from.now === to.now) return 0
  const back = to.played < from.played || to.played === 0
  const found = (back ? from.before : from.after).indexOf(to.now)
  return Math.max(1, found + 1) * (back ? -1 : 1)
}

/** The box around a piece in the window, slanted. `more` makes it that much wider on both sides. */
export function partOf(place: Place, scale: number, more = 0): Part {
  const w = place.w + more
  const width = 2 * w + LEAN * 2 * place.h
  const x = ORIGIN.x + place.u - LEAN * place.y
  const y = ORIGIN.y + place.y
  return {
    x: HORIZON_WINDOW.width / 2 + (x - width / 2) * scale,
    y: HORIZON_WINDOW.height / 2 + (y - place.h) * scale,
    width: width * scale,
    height: 2 * place.h * scale,
    lean: LEAN
  }
}

/** The title, up to the end of its text. */
export const titlePlace = (width: number): Place => {
  const to = Math.min(TITLE.to, TITLE.from + width)
  return { u: (TITLE.from + to) / 2, y: TITLE.y, w: (to - TITLE.from) / 2, h: TITLE.h }
}

/**
 * Everything that takes the mouse, once nothing moves any more. Pieces in a row
 * share the space between them: a click that just misses a button should do
 * nothing, and not land on the desktop.
 */
export function partsOf(state: {
  scale: number
  titleWidth: number
  before: number
  after: number
  /** The song that is pointed at, by its place in the row. */
  peek: number | null
  /** The buttons are out. */
  awake: boolean
}): Part[] {
  const { scale, titleWidth, before, after, peek, awake } = state
  const row = Array.from({ length: before + 1 + after }, (_, i) => ({
    at: i - before,
    peek: i - before === peek ? 1 : 0
  }))
  const places = [...placeRow(row), titlePlace(titleWidth), STRIP]
  if (awake) places.push(...Object.values(BUTTONS))
  return places.map((place) => partOf(place, scale, SPACE / 2))
}

const clamp = (n: number): number => Math.max(0, Math.min(1, n))
const smooth = (n: number): number => clamp(n) ** 2 * (3 - 2 * clamp(n))
const quick = (n: number): number => 1 - (1 - clamp(n)) ** 4

/** Seconds from a card to all of Sliver. */
export const OPENS_IN = 1.5

/**
 * How far everything is, `t` seconds after the card let go. A cut goes through the
 * card, its two halves lean over and grow into the title and the jacket, and the
 * rest unfolds from behind them. Closing is the same thing backwards.
 */
export function opening(t: number): {
  /** The light that cuts the card: how long it is, and how bright. */
  cut: number
  flash: number
  lean: number
  grow: number
  beside: number
  strip: number
  button(index: number): number
} {
  return {
    cut: smooth(t / 0.16),
    flash: smooth(t / 0.05) * (1 - smooth((t - 0.2) / 0.16)),
    lean: LEAN * smooth((t - 0.08) / 0.2),
    grow: quick((t - 0.2) / 0.6),
    beside: smooth((t - 0.5) / 0.45),
    strip: quick((t - 0.56) / 0.45),
    button: (index) => quick((t - 0.66 - index * 0.045) / 0.45)
  }
}
