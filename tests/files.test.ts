import { describe, expect, it } from 'vitest'
import { defaultSettings, mergeSettings } from '@shared/settings'
import type { Settings } from '@shared/types'
import { parseRange } from '../src/main/range'
import { guessFromName, isAudio } from '../src/main/tags'

describe('files without tags', () => {
  it.each([
    ['03 - Odd Weather - Window Seat.mp3', { no: 3, artist: 'Odd Weather', title: 'Window Seat' }],
    ['Odd Weather - Window Seat.mp3', { no: 0, artist: 'Odd Weather', title: 'Window Seat' }],
    ['07 Kettle_On.flac', { no: 7, artist: 'Unknown artist', title: 'Kettle On' }],
    ['1999.mp3', { no: 0, artist: 'Unknown artist', title: '1999' }],
    ['Kettle.mp3', { no: 0, artist: 'Unknown artist', title: 'Kettle' }]
  ])('%s', (name, expected) => {
    expect(guessFromName(`/music/${name}`)).toEqual(expected)
  })

  it('knows which files are songs', () => {
    expect(['a.MP3', 'b.flac', 'c.jpg', '._d.mp3'].filter(isAudio)).toEqual(['a.MP3', 'b.flac'])
  })
})

describe('seeking', () => {
  it('reads byte ranges', () => {
    expect(parseRange(null, 100)).toBeNull()
    expect(parseRange('bytes=0-', 100)).toEqual({ start: 0, end: 99 })
    expect(parseRange('bytes=10-19', 100)).toEqual({ start: 10, end: 19 })
    expect(parseRange('bytes=90-500', 100)).toEqual({ start: 90, end: 99 })
    expect(parseRange('bytes=-20', 100)).toEqual({ start: 80, end: 99 })
    expect(parseRange('bytes=100-', 100)).toBe('invalid')
  })
})

describe('settings', () => {
  it('keeps values within limits and ignores nonsense', () => {
    const s = mergeSettings(defaultSettings, {
      volume: 500,
      darkness: Number.NaN,
      groupBy: 'colour' as never,
      folders: ['a', 'a', 'b']
    })
    expect(s).toMatchObject({ volume: 100, darkness: 62, groupBy: 'folder', folders: ['a', 'b'] })
  })

  it('starts with Sliver, also for someone who only knew Horizon, and keeps a choice', () => {
    const old: Partial<Settings> = { ...defaultSettings }
    delete old.bigView
    expect(mergeSettings(defaultSettings, old).bigView).toBe('sliver')
    const chosen = mergeSettings(defaultSettings, { bigView: 'horizon' })
    expect(chosen.bigView).toBe('horizon')
    expect(mergeSettings(chosen, { bigView: 'cube' as never }).bigView).toBe('horizon')
  })
})
