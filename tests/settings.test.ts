import { describe, expect, it } from 'vitest'
import { defaultSettings, glassIsLive, mergeSettings } from '../src/shared/settings'

describe('showing up in screenshots', () => {
  it('is off for everyone who updates', () => {
    expect(mergeSettings(defaultSettings, { liveGlass: true }).inScreenshots).toBe(false)
  })

  it('rests the live glass, and brings it back afterwards', () => {
    const on = mergeSettings(defaultSettings, { inScreenshots: true })
    expect(on.liveGlass).toBe(true)
    expect(glassIsLive(on)).toBe(false)
    expect(glassIsLive(mergeSettings(on, { inScreenshots: false }))).toBe(true)
  })

  it('does not turn on live glass that was off', () => {
    const off = mergeSettings(defaultSettings, { liveGlass: false })
    expect(glassIsLive(off)).toBe(false)
  })
})
