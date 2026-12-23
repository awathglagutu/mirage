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

  it('looks more often when the mouse comes close', () => {
    expect(distanceTo({ x: 300, y: 300 }, window)).toBe(0)
    expect(distanceTo({ x: 40, y: 120 }, window)).toBe(100)
    expect(distanceTo({ x: 600, y: 300 }, window)).toBe(100)
  })
})

describe('making room for the songs', () => {
  const needs = paneSize(1).width + 2 * MARGIN

  it.each([1280, 1366, 1440, 1920, 2560])('keeps clear of the songs, %i wide', (width) => {
    const area = { x: 0, y: 0, width, height: 900 }
    for (const side of ['left', 'right'] as const) {
      const at = keepInside(besideSongs(area, side, needs), { x: width / 2, y: 400 }, 1)
      const [from, to] = [at.x - paneSize(1).width / 2, at.x + paneSize(1).width / 2]
      const songs = songsBounds(area, side)
      expect(from).toBeGreaterThanOrEqual(0)
      expect(to).toBeLessThanOrEqual(width)
      if (side === 'right') expect(to).toBeLessThanOrEqual(songs.x)
      else expect(from).toBeGreaterThanOrEqual(songs.x + songs.width)
    }
  })

  it('stays on the screen when there is no room at all', () => {
    const area = { x: 0, y: 0, width: 900, height: 600 }
    const at = keepInside(besideSongs(area, 'right', needs), { x: 450, y: 300 }, 1)
    expect(at.x - paneSize(1).width / 2).toBeGreaterThanOrEqual(0)
    expect(at.x + paneSize(1).width / 2).toBeLessThanOrEqual(900)
  })
})
