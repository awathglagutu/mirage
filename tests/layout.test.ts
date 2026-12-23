import { describe, expect, it } from 'vitest'
import { fade, PITCH, place } from '@shared/carousel'
import {
  CORE,
  corePosition,
  dockAt,
  GAP,
  growsUp,
  hasRoom,
  playerBounds,
  PLAYER_WINDOW,
  songsBounds
} from '@shared/geometry'

const space = { above: 400, below: 460 }

describe('song list', () => {
  it('fades step by step from the selected card to nothing', () => {
    const steps = [0, 1, 2, 3, 4, 5].map((n) => fade(n * PITCH, space))
    expect(steps[0]).toBe(1)
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeLessThan(steps[i - 1]!)
    expect(steps[1]!).toBeGreaterThan(0.9)
    expect(fade(460, space)).toBe(0)
    expect(fade(-400, space)).toBe(0)
  })

  it('slides the selected card out, and mirrors on the left', () => {
    const options = { selected: true, indent: true, current: false, open: true }
    expect(place(0, { ...options, side: 'right' }, space).x).toBe(-34)
    expect(place(0, { ...options, side: 'left' }, space).x).toBe(34)
  })

  it('tucks cards further towards the edge the further away they are', () => {
    const x = (n: number): number =>
      place(
        n * PITCH,
        { selected: false, indent: true, current: false, open: true, side: 'right' },
        space
      ).x
    expect(x(1)).toBeLessThan(x(2))
    expect(x(2)).toBeLessThan(x(4))
  })
})

describe('docking', () => {
  // A second screen on the left, so its coordinates are negative.
  const area = { x: -1920, y: 0, width: 1920, height: 1040 }

  it('sits next to the edge it was dropped closest to', () => {
    const left = dockAt(area, 7, { x: -1500, y: 300 })
    const right = dockAt(area, 7, { x: -600, y: 300 })
    expect(left).toMatchObject({ side: 'left', displayId: 7 })
    expect(corePosition(area, left, false)).toEqual({ x: -1920 + GAP, y: 300 })
    expect(corePosition(area, right, false).x).toBe(-CORE.width - GAP)
  })

  it('stays on screen when it is dropped outside', () => {
    const { y } = corePosition(area, dockAt(area, 7, { x: 0, y: 5000 }), false)
    expect(y + CORE.height).toBeLessThanOrEqual(area.height)
  })

  it('makes room for the songs, unless the screen is too narrow', () => {
    const dock = { displayId: 1, side: 'right' as const, y: 0.5 }
    const narrow = { ...area, width: 800 }
    expect(corePosition(area, dock, true).x).toBeLessThan(corePosition(area, dock, false).x)
    expect(corePosition(narrow, dock, true)).toEqual(corePosition(narrow, dock, false))
  })

  it.each(['left', 'right'] as const)('never puts the songs over the player (%s)', (side) => {
    for (const width of [1040, 1280, 1366, 1920, 3840]) {
      const screen = { x: 0, y: 0, width, height: 720 }
      expect(hasRoom(screen)).toBe(true)
      const player = corePosition(screen, { displayId: 1, side, y: 0.5 }, true)
      const songs = songsBounds(screen, side)
      const apart = player.x >= songs.x + songs.width || player.x + CORE.width <= songs.x
      expect(apart, `${width} pixels wide`).toBe(true)
    }
  })

  it('opens upwards near the bottom of the screen', () => {
    expect(growsUp(area, { displayId: 1, side: 'left', y: 0.9 })).toBe(true)
    expect(growsUp(area, { displayId: 1, side: 'left', y: 0.1 })).toBe(false)
  })

  it('keeps the core in the middle of its window', () => {
    const bounds = playerBounds({ x: 100, y: 100 })
    expect(bounds.x + PLAYER_WINDOW.coreX).toBe(100)
    expect(2 * PLAYER_WINDOW.coreX + CORE.width).toBe(bounds.width)
  })
})
