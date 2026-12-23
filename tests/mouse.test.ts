import { describe, expect, it } from 'vitest'
import { besideSongs, songsBounds } from '@shared/geometry'
import { distanceTo, takesMouse } from '@shared/hit'
import { keepInside, MARGIN, paneSize } from '@shared/horizon'

const window = { x: 100, y: 200, width: 400, height: 300 }
const button = { x: 50, y: 40, width: 100, height: 60 }

describe('who gets the click', () => {
  it('is the window, where something can be seen', () => {
    expect(takesMouse({ x: 160, y: 250 }, window, [button])).toBe(true)
    expect(takesMouse({ x: 150, y: 240 }, window, [button])).toBe(true)
  })

  it('is whatever is behind it, everywhere else', () => {
    expect(takesMouse({ x: 110, y: 210 }, window, [button])).toBe(false)
    expect(takesMouse({ x: 250, y: 300 }, window, [button])).toBe(false)
    expect(takesMouse({ x: 160, y: 250 }, window, [])).toBe(false)
  })

  it('is never a window the mouse is not over, whatever that says about itself', () => {
    const everything = { x: -5000, y: -5000, width: 10000, height: 10000 }
    expect(takesMouse({ x: 99, y: 250 }, window, [everything])).toBe(false)
  })

  it('works on a screen left of the main one', () => {
    const left = { ...window, x: -1800 }
    expect(takesMouse({ x: -1740, y: 250 }, left, [button])).toBe(true)
  })

  it('follows slanted sides, so the empty corners let clicks through', () => {
    // 100 wide, 60 high, and each side goes 30 to the right on its way up.
    const slanted = { ...button, lean: 0.5 }
    const at = (x: number, y: number): boolean =>
      takesMouse({ x: 150 + x, y: 240 + y }, window, [slanted])
    expect(at(50, 30)).toBe(true)
    expect([at(2, 2), at(98, 58)]).toEqual([false, false])
    expect([at(2, 58), at(98, 1)]).toEqual([true, true])
    expect([at(14, 30), at(16, 30), at(84, 30), at(86, 30)]).toEqual([false, true, true, false])
    expect([at(50, -1), at(50, 60)]).toEqual([false, false])
  })

  it('looks more often when the mouse comes close', () => {
    expect(distanceTo({ x: 300, y: 300 }, window)).toBe(0)
    expect(distanceTo({ x: 40, y: 120 }, window)).toBe(100)
    expect(distanceTo({ x: 600, y: 300 }, window)).toBe(100)
  })
})

describe.each(['sliver', 'horizon'] as const)('making room for the songs, with %s', (look) => {
  const needs = paneSize(1, look).width + 2 * MARGIN

  it.each([1280, 1366, 1440, 1920, 2560])('keeps clear of the songs, %i wide', (width) => {
    const area = { x: 0, y: 0, width, height: 900 }
    for (const side of ['left', 'right'] as const) {
      const at = keepInside(besideSongs(area, side, needs), { x: width / 2, y: 400 }, 1, look)
      const half = paneSize(1, look).width / 2
      const [from, to] = [at.x - half, at.x + half]
      const songs = songsBounds(area, side)
      expect(from).toBeGreaterThanOrEqual(0)
      expect(to).toBeLessThanOrEqual(width)
      if (side === 'right') expect(to).toBeLessThanOrEqual(songs.x)
      else expect(from).toBeGreaterThanOrEqual(songs.x + songs.width)
    }
  })

  it('stays on the screen when there is no room at all', () => {
    const area = { x: 0, y: 0, width: 900, height: 600 }
    const at = keepInside(besideSongs(area, 'right', needs), { x: 450, y: 300 }, 1, look)
    expect(at.x - paneSize(1, look).width / 2).toBeGreaterThanOrEqual(0)
    expect(at.x + paneSize(1, look).width / 2).toBeLessThanOrEqual(900)
  })
})
