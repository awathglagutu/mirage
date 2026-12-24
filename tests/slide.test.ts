import { describe, expect, it } from 'vitest'
import { knobAt, onKnob, partAt, slides } from '@shared/slide'

describe('sliders on the player', () => {
  it('finds the same place both ways', () => {
    for (const part of [0, 0.25, 0.5, 1]) expect(partAt(knobAt(part, 124), 124)).toBeCloseTo(part)
  })

  it('stops at both ends', () => {
    expect(partAt(-40, 124)).toBe(0)
    expect(partAt(400, 124)).toBe(1)
    expect(partAt(5, 0)).toBe(0)
  })

  it('only takes hold at the knob', () => {
    const knob = knobAt(0.3, 124)
    expect(onKnob(knob, 0.3, 124)).toBe(true)
    expect(onKnob(knob + 8, 0.3, 124)).toBe(true)
    expect(onKnob(knob + 20, 0.3, 124)).toBe(false)
    expect(onKnob(110, 0.3, 124)).toBe(false)
  })

  it('slides sideways, and leaves the rest to the player', () => {
    expect(slides(4, 1)).toBe(true)
    expect(slides(-9, 5)).toBe(true)
    expect(slides(2, 0)).toBe(false)
    expect(slides(3, 9)).toBe(false)
    expect(slides(7, -7)).toBe(false)
  })
})
