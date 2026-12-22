import type { Side } from './types'

/** Distance from one card to the next, in pixels. */
export const PITCH = 72
export const CARD_H = 64
/** How far a card is pushed off screen when the list is closed. */
const AWAY = 520

export interface Space {
  /** Room above the middle of the list, below the search bar. */
  above: number
  /** Room below the middle of the list. */
  below: number
}

/**
 * How visible a card is, from 1 at the selected card to 0 at the end of the list.
 * It follows a cosine, so the cards beside the selected one stay readable and
 * the rest melt away without a visible edge.
 */
export function fade(offset: number, space: Space): number {
  const room = offset < 0 ? space.above : space.below
  const t = Math.abs(offset) / Math.max(1, room)
  if (t >= 1) return 0
  return Math.cos((t * Math.PI) / 2) ** 1.25
}

export interface Place {
  x: number
  y: number
  opacity: number
}

/** Position of one card. `offset` is its distance in pixels from the selected card. */
export function place(
  offset: number,
  options: { selected: boolean; indent: boolean; current: boolean; open: boolean; side: Side },
  space: Space
): Place {
  const { selected, indent, current, open, side } = options
  const rows = Math.abs(offset) / PITCH
  let x = selected
    ? -34
    : (indent ? 24 : 0) + Math.min(rows * rows * 5, 150) - (current && indent ? 14 : 0)
  if (!open) x = AWAY
  return {
    x: Math.round(side === 'right' ? x : -x),
    y: Math.round(offset),
    opacity: fade(offset, space)
  }
}
