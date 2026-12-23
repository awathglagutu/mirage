import { describe, expect, it } from 'vitest'
import type { Part } from '@shared/geometry'
import { takesMouse } from '@shared/hit'
import { HORIZON_WINDOW, LARGEST, paneInWindow, SMALLEST } from '@shared/horizon'
import {
  BUTTONS,
  JACKET,
  LEAN,
  movedBy,
  opening,
  OPENS_IN,
  partOf,
  partsOf,
  placeRow,
  SPACE,
  STRIP,
  TITLE,
  titlePlace
} from '@shared/sliver'

const all = { titleWidth: 999, before: 3, after: 3, peek: null, awake: true }
const still = (from: number, to: number): { at: number; peek: number }[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ at: from + i, peek: 0 }))

describe('the pieces of Sliver', () => {
  it.each([SMALLEST, 1, LARGEST])('stay inside their box, at size %f', (scale) => {
    const box = paneInWindow(scale, 'sliver')
    for (const part of partsOf({ ...all, scale })) {
      expect(part.x).toBeGreaterThan(box.x - 2)
      expect(part.y).toBeGreaterThan(box.y - 2)
      expect(part.x + part.width).toBeLessThan(box.x + box.width + 2)
      expect(part.y + part.height).toBeLessThan(box.y + box.height + 2)
    }
  })

  it('stand in rows, with the same space between them', () => {
    const row = Object.values(BUTTONS)
      .filter((b) => b.y === BUTTONS.play.y)
      .sort((a, b) => a.u - b.u)
    expect(row).toHaveLength(7)
    for (const [i, b] of row.slice(1).entries()) {
      expect(b.u - b.w - (row[i]!.u + row[i]!.w)).toBeCloseTo(SPACE)
    }
    // The row is exactly as wide as the strip above it.
    expect(row[0]!.u - row[0]!.w).toBeCloseTo(-STRIP.w)
    expect(row[6]!.u + row[6]!.w).toBeCloseTo(STRIP.w)
  })

  it('share their slanted lines', () => {
    const songs = placeRow(still(-3, 3))
    const [left, right] = [songs[2]!, songs[4]!]
    expect(BUTTONS.songs.u - BUTTONS.songs.w).toBeCloseTo(left.u - left.w)
    expect(BUTTONS.songs.u + BUTTONS.songs.w).toBeCloseTo(left.u + left.w)
    expect(BUTTONS.volume.u + BUTTONS.volume.w).toBeCloseTo(-JACKET.w)
    expect(BUTTONS.shuffle.u - BUTTONS.shuffle.w).toBeCloseTo(JACKET.w)
    expect(TITLE.from).toBe(-JACKET.w)
    expect(TITLE.to).toBeCloseTo(right.u + right.w)
  })

  it('make room for a short title and stop at a long one', () => {
    expect(titlePlace(200)).toMatchObject({ u: -40, w: 100 })
    expect(titlePlace(5000).u + titlePlace(5000).w).toBe(TITLE.to)
  })
})

describe('the songs beside the jacket', () => {
  it('are thin cuts, and thinner further out', () => {
    const row = placeRow(still(-3, 3))
    expect(row[3]).toMatchObject({ u: 0, w: JACKET.w, h: JACKET.h, seen: 1 })
    expect(row[4]!.w).toBeGreaterThan(row[5]!.w)
    expect(row[5]!.w).toBeGreaterThan(row[6]!.w)
    expect(row[2]!.u).toBeCloseTo(-row[4]!.u)
  })

  it('never touch, also while they move', () => {
    for (let move = 0; move <= 1; move += 0.05) {
      const row = placeRow(still(-3, 4).map((r) => ({ ...r, at: r.at - move })))
      for (const [i, song] of row.slice(1).entries()) {
        expect(song.u - song.w - (row[i]!.u + row[i]!.w)).toBeCloseTo(SPACE)
      }
    }
  })

  it('move without a jump, from one song to the next', () => {
    const at = (move: number): number =>
      placeRow(still(-3, 4).map((r) => ({ ...r, at: r.at - move })))[4]!.u
    for (let move = 0; move < 1; move += 0.02) {
      expect(Math.abs(at(move + 0.02) - at(move))).toBeLessThan(8)
    }
    expect(at(1)).toBeCloseTo(0)
  })

  it('work with songs on one side, or with none', () => {
    expect(placeRow(still(0, 2))[0]!.u).toBeCloseTo(0)
    expect(placeRow(still(-2, 0))[2]!.u).toBeCloseTo(0)
    expect(placeRow(still(0, 0))).toHaveLength(1)
    expect(placeRow([])).toEqual([])
  })

  it('open a little when they are pointed at', () => {
    const row = still(-3, 3).map((r) => ({ ...r, peek: r.at === 1 ? 1 : 0 }))
    expect(placeRow(row)[4]!.w).toBeGreaterThan(placeRow(still(-3, 3))[4]!.w)
    expect(placeRow(row)[3]!.u).toBe(0)
  })
})

describe('moving to another song', () => {
  const from = { before: ['b', 'a'], now: 'c', after: ['d', 'e'], played: 2 }

  it('goes as far as that song was away', () => {
    expect(movedBy(from, { before: ['c'], now: 'd', after: [], played: 3 })).toBe(1)
    expect(movedBy(from, { before: ['d'], now: 'e', after: [], played: 4 })).toBe(2)
    expect(movedBy(from, { before: ['a'], now: 'b', after: ['d'], played: 1 })).toBe(-1)
    expect(movedBy(from, { before: [], now: 'a', after: [], played: 0 })).toBe(-2)
  })

  it('goes one ahead for a song from somewhere else', () => {
    expect(movedBy(from, { before: ['c'], now: 'x', after: [], played: 3 })).toBe(1)
  })

  it('knows back from ahead when the same song is on both sides', () => {
    const two = { before: ['b'], now: 'a', after: ['b'], played: 4 }
    expect(movedBy(two, { before: ['a'], now: 'b', after: ['a'], played: 5 })).toBe(1)
    expect(movedBy(two, { before: ['a'], now: 'b', after: ['a'], played: 3 })).toBe(-1)
  })

  it('stays when the song stays', () => {
    expect(movedBy(from, { ...from, after: ['x', 'y'] })).toBe(0)
    expect(movedBy({ ...from, now: null }, from)).toBe(0)
  })
})

describe('clicks on Sliver', () => {
  const window = { x: 0, y: 0, ...HORIZON_WINDOW }
  /** A point along the slant, on the screen. */
  const at = (u: number, y: number): { x: number; y: number } => {
    const spot: Part = partOf({ u, y, w: 0, h: 0 }, 1)
    return { x: spot.x, y: spot.y }
  }
  const hits = (u: number, y: number, more = {}): boolean =>
    takesMouse(at(u, y), window, partsOf({ ...all, scale: 1, ...more }))

  it('land on its pieces', () => {
    expect(hits(0, -125)).toBe(true)
    expect(hits(BUTTONS.love.u, BUTTONS.love.y)).toBe(true)
    expect(hits(-100, TITLE.y)).toBe(true)
  })

  it('reach the desktop between and around them', () => {
    expect(hits(0, 54)).toBe(false)
    expect(hits(-280, -100)).toBe(false)
    // The empty corner beside the jacket, where an upright box would catch them.
    expect(hits(-JACKET.w - 5, -JACKET.h * 2 + 2, { before: 0 })).toBe(false)
  })

  it('do nothing when they just miss a button', () => {
    expect(hits((BUTTONS.play.w + BUTTONS.next.u - BUTTONS.next.w) / 2, 92)).toBe(true)
  })

  it('pass where the buttons have folded away', () => {
    expect(hits(0, 92, { awake: false })).toBe(false)
    expect(hits(BUTTONS.close.u, BUTTONS.close.y, { awake: false })).toBe(false)
    expect(hits(0, 33, { awake: false })).toBe(true)
  })
})

describe('opening', () => {
  it('starts as a card and ends as all of it', () => {
    const [start, end] = [opening(0), opening(OPENS_IN)]
    expect(start).toMatchObject({ cut: 0, flash: 0, lean: 0, grow: 0, beside: 0, strip: 0 })
    expect(end.lean).toBeCloseTo(LEAN)
    expect(end).toMatchObject({ flash: 0, grow: 1, beside: 1, strip: 1 })
    for (let i = 0; i < Object.keys(BUTTONS).length; i++) {
      expect(start.button(i)).toBe(0)
      expect(end.button(i)).toBe(1)
    }
  })

  it('only ever goes one way', () => {
    for (let t = 0; t < OPENS_IN; t += 0.02) {
      const [a, b] = [opening(t), opening(t + 0.02)]
      for (const key of ['cut', 'lean', 'grow', 'beside', 'strip'] as const) {
        expect(b[key]).toBeGreaterThanOrEqual(a[key])
      }
    }
  })
})
