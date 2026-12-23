import { describe, expect, it } from 'vitest'
import {
  clampScale,
  fitScale,
  keepInside,
  LET_GO,
  letGoAt,
  HORIZON_WINDOW,
  paneInWindow,
  paneSize,
  stretch
} from '@shared/horizon'
import { BANDS, EDGES, Listener, toBands } from '@shared/sound'

const RATE = 48000
const BINS = 2048

/** What an analyser shows for one clear tone. */
const tone = (hertz: number, level = 230): number[] => {
  const bins = new Array<number>(BINS).fill(0)
  bins[Math.round(hertz / (RATE / 2 / BINS))] = level
  return bins
}
const loudest = (bands: Float32Array): number => bands.indexOf(Math.max(...bands))

describe('hearing', () => {
  it('puts low sounds first and high sounds last', () => {
    const found = [60, 250, 1000, 4000, 12000].map((hz) => loudest(toBands(tone(hz), RATE)))
    expect([...found].sort((a, b) => a - b)).toEqual(found)
    for (const [i, hz] of [250, 1000, 4000, 12000].entries()) {
      const band = found[i + 1]!
      expect(hz).toBeGreaterThan(EDGES[band]! * 0.95)
      expect(hz).toBeLessThan(EDGES[band + 1]! * 1.05)
    }
  })

  it('stays between 0 and 1, and is silent for silence', () => {
    expect(Math.max(...toBands(new Array(BINS).fill(255), RATE))).toBeLessThanOrEqual(1)
    expect(Math.max(...toBands(new Array(BINS).fill(0), RATE))).toBe(0)
  })
})

describe('moving with the music', () => {
  const run = (l: Listener, sound: number[] | null, seconds: number, dt = 1 / 60): void => {
    for (let t = 0; t < seconds; t += dt) l.update(sound, dt)
  }
  const only = (from: number, to: number, level = 0.8): number[] =>
    Array.from({ length: BANDS }, (_, i) => (i >= from && i < to ? level : 0))

  it('tells bass from treble', () => {
    const low = new Listener()
    run(low, only(0, 11), 0.5)
    expect(low.bass).toBeGreaterThan(0.6)
    expect(low.treble).toBeLessThan(0.01)
    const high = new Listener()
    run(high, only(31, BANDS), 0.5)
    expect(high.treble).toBeGreaterThan(0.6)
    expect(high.bass).toBeLessThan(0.01)
  })

  it('moves as much for a quiet song as for a loud one', () => {
    const [loud, quiet] = [new Listener(), new Listener()]
    run(loud, only(0, 11, 0.9), 15)
    run(quiet, only(0, 11, 0.35), 15)
    expect(quiet.bass).toBeCloseTo(loud.bass, 1)
  })

  it('counts beats', () => {
    const l = new Listener()
    let beats = 0
    // Two drum hits a second, for four seconds.
    for (let frame = 0; frame < 240; frame++) {
      const before = l.beat
      l.update(frame % 30 < 5 ? only(0, 11) : only(0, 11, 0.05), 1 / 60)
      if (l.beat > before) beats++
    }
    expect(beats).toBe(8)
  })

  it('looks the same at any frame rate', () => {
    const [slow, fast] = [new Listener(), new Listener()]
    run(slow, only(0, 30), 0.3, 1 / 30)
    run(fast, only(0, 30), 0.3, 1 / 120)
    expect(slow.middle).toBeCloseTo(fast.middle, 1)
  })

  it('comes to rest when the music stops', () => {
    const l = new Listener()
    run(l, only(0, BANDS), 1)
    expect(l.still).toBe(false)
    run(l, null, 4)
    expect(l.still).toBe(true)
  })
})

describe.each(['sliver', 'horizon'] as const)('pulling a card out, with %s', (look) => {
  const area = { x: 0, y: 0, width: 1920, height: 1040 }

  it('holds on harder the further it is pulled', () => {
    const steps = [0, 50, 100, LET_GO].map(stretch)
    expect(steps[0]).toBe(0)
    expect(steps[1]! - steps[0]!).toBeGreaterThan(steps[2]! - steps[1]!)
    expect(steps[3]).toBeLessThan(LET_GO * 0.7)
    expect(stretch(-40)).toBe(0)
  })

  it('stays where it is put, but always on the screen', () => {
    expect(letGoAt(area, { x: 900, y: 500 }, 0, 1, look)).toEqual({ x: 900, y: 500 })
    const corner = keepInside(area, { x: 1700, y: 5000 }, 1, look)
    expect(corner.x + paneSize(1, look).width / 2).toBeLessThanOrEqual(1920)
    expect(corner.y + paneSize(1, look).height / 2).toBeLessThanOrEqual(1040)
  })

  it('closes at an edge, or when thrown there', () => {
    expect(letGoAt(area, { x: 60, y: 500 }, 0, 1, look)).toBe('left')
    expect(letGoAt(area, { x: 1880, y: 500 }, 0, 1, look)).toBe('right')
    expect(letGoAt(area, { x: 1200, y: 500 }, 2600, 1, look)).toBe('right')
    // Fast, but far away from the edge: just put it down.
    expect(letGoAt(area, { x: 500, y: 500 }, 1800, 1, look)).toMatchObject({ x: 500 })
  })

  it('works on a screen left of the main one', () => {
    const left = { x: -1920, y: 0, width: 1920, height: 1040 }
    expect(letGoAt(left, { x: -960, y: 500 }, 0, 1, look)).toEqual({ x: -960, y: 500 })
    expect(letGoAt(left, { x: -1900, y: 500 }, 0, 1, look)).toBe('left')
  })

  it('fits small screens', () => {
    const small = { x: 0, y: 0, width: 1024, height: 560 }
    const scale = fitScale(small, 1.3, look)
    expect(paneSize(scale, look).height).toBeLessThan(560)
    expect(fitScale(area, 1, look)).toBe(1)
    expect(clampScale(99)).toBeLessThan(2)
  })

  it('knows where the glass is in its window, at any size', () => {
    for (const scale of [0.65, 1, 1.3]) {
      const pane = paneInWindow(scale, look)
      expect(Math.abs(2 * pane.x + pane.width - HORIZON_WINDOW.width)).toBeLessThanOrEqual(2)
      expect(Math.abs(2 * pane.y + pane.height - HORIZON_WINDOW.height)).toBeLessThanOrEqual(2)
      expect(pane.x).toBeGreaterThan(60)
      expect(pane.y).toBeGreaterThan(60)
    }
  })
})
