/** How sliders work on something that can be dragged itself, like the player. */

/** Width of the knob. The same size is in base.css. */
const KNOB = 12
/** How far from the middle of the knob a press still takes hold of it. */
const REACH = 9
/** The knob moves along from here on, in pixels. The player only takes off after a longer way. */
const SLIDES_AT = 3

const clamp = (n: number): number => Math.max(0, Math.min(1, n))

/** Where the middle of the knob is, on a slider of this width. `part` goes from 0 to 1. */
export const knobAt = (part: number, width: number): number =>
  KNOB / 2 + clamp(part) * Math.max(0, width - KNOB)

/** The other way around: how far along the slider this is, from 0 to 1. */
export const partAt = (x: number, width: number): number =>
  clamp((x - KNOB / 2) / Math.max(1, width - KNOB))

export const onKnob = (x: number, part: number, width: number): boolean =>
  Math.abs(x - knobAt(part, width)) <= REACH

/**
 * Whether someone who pressed the knob is sliding it. Going up or down can't be
 * meant for the slider, so that picks up the player, like everywhere else on it.
 */
export const slides = (dx: number, dy: number): boolean =>
  Math.abs(dx) >= SLIDES_AT && Math.abs(dx) > Math.abs(dy)
