import { describe, expect, it } from 'vitest'
import {
  AHEAD,
  around,
  emptyPlayback,
  prunePlayback,
  reducePlayback,
  renamePlayback
} from '@shared/playback'
import type { Action, Playback } from '@shared/types'

const run = (p: Playback, ...actions: Action[]): Playback =>
  actions.reduce((state, action) => reducePlayback(state, action, () => 0), p)

const playing = run(emptyPlayback, {
  type: 'play',
  id: 'b',
  context: ['a', 'b', 'c'],
  contextKey: 'folder:x'
})

describe('playback', () => {
  it('starts a song and remembers the list it came from', () => {
    expect(playing).toMatchObject({
      trackId: 'b',
      playing: true,
      startId: 1,
      contextKey: 'folder:x'
    })
  })

  it('goes to the next song and wraps around', () => {
    expect(run(playing, { type: 'next' }).trackId).toBe('c')
    expect(run(playing, { type: 'next' }, { type: 'next' }).trackId).toBe('a')
  })

  it('goes back through the songs that were really played', () => {
    const p = run(playing, { type: 'play', id: 'a' }, { type: 'prev' })
    expect(p.trackId).toBe('b')
    expect(run(p, { type: 'prev' }).trackId).toBe('a')
  })

  it('plays queued songs first, then carries on in the list', () => {
    const p = run(playing, { type: 'queue', id: 'z' }, { type: 'next' })
    expect(p.trackId).toBe('z')
    expect(p.queue).toEqual([])
    expect(run(p, { type: 'next' }).trackId).toBe('c')
  })

  it('takes a song out of the queue when it is queued twice', () => {
    expect(run(playing, { type: 'queue', id: 'z' }, { type: 'queue', id: 'z' }).queue).toEqual([])
  })

  it('never shuffles to the same song', () => {
    const p = run(playing, { type: 'shuffle' })
    for (const r of [0, 0.5, 0.99]) {
      expect(reducePlayback(p, { type: 'next' }, () => r).trackId).not.toBe('b')
    }
  })

  it('repeats the song when it ends, but still skips on request', () => {
    const p = run(playing, { type: 'repeat' })
    expect(run(p, { type: 'ended' })).toMatchObject({ trackId: 'b', startId: 2 })
    expect(run(p, { type: 'next' }).trackId).toBe('c')
  })

  it('restarts a list with one song', () => {
    const p = run(emptyPlayback, { type: 'play', id: 'a', context: ['a'] }, { type: 'next' })
    expect(p).toMatchObject({ trackId: 'a', startId: 2 })
  })

  it('goes several songs at once, and back the same way', () => {
    const p = run(playing, { type: 'next', steps: 2 })
    expect(p).toMatchObject({ trackId: 'a', history: ['b', 'c'] })
    expect(run(p, { type: 'prev', steps: 2 })).toMatchObject({ trackId: 'b', history: [] })
  })

  it('stops when its song is gone from the library', () => {
    expect(prunePlayback(playing, new Set(['a']))).toMatchObject({
      trackId: null,
      playing: false,
      context: ['a']
    })
  })
})

describe('the songs around this one', () => {
  const songs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  const dice = (): (() => number) => {
    let seed = 7
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647
  }

  it('are the ones in the list', () => {
    const p = run(emptyPlayback, { type: 'play', id: 'c', context: songs })
    expect(around(p, 3)).toEqual({ before: ['b', 'a', 'h'], after: ['d', 'e', 'f'] })
  })

  it('are queued songs first, and what was really played before', () => {
    const p = run(
      emptyPlayback,
      { type: 'play', id: 'c', context: songs },
      { type: 'play', id: 'g' },
      { type: 'queue', id: 'a' }
    )
    expect(around(p, 3)).toEqual({ before: ['c', 'b', 'a'], after: ['a', 'b', 'c'] })
  })

  it('stop before the same song comes again', () => {
    expect(around(playing, 3)).toEqual({ before: ['a', 'c'], after: ['c', 'a'] })
    expect(around(run(emptyPlayback, { type: 'play', id: 'a' }), 3)).toEqual({
      before: [],
      after: []
    })
    expect(around(emptyPlayback, 3)).toEqual({ before: [], after: [] })
  })

  it('are really what comes next, also with shuffle', () => {
    const random = dice()
    let p = run(emptyPlayback, { type: 'play', id: 'c', context: songs })
    p = reducePlayback(p, { type: 'shuffle' }, random)
    for (let i = 0; i < 200; i++) {
      const { after } = around(p, 1)
      const last = p.trackId
      p = reducePlayback(p, { type: 'next' }, random)
      expect(p.trackId).toBe(after[0])
      expect(p.trackId).not.toBe(last)
      expect(p.ahead).toHaveLength(AHEAD)
    }
  })

  it('stay the same until they are played', () => {
    const random = dice()
    const p = reducePlayback({ ...playing, context: songs }, { type: 'shuffle' }, random)
    const [first, ...rest] = p.ahead
    expect(new Set(p.ahead).size).toBe(AHEAD)
    expect(reducePlayback(p, { type: 'pause' }, random).ahead).toEqual(p.ahead)
    const next = reducePlayback(p, { type: 'next' }, random)
    expect(next.trackId).toBe(first)
    expect(next.ahead.slice(0, rest.length)).toEqual(rest)
    expect(reducePlayback(p, { type: 'shuffle' }, random).ahead).toEqual([])
  })

  it('shuffle through every song of a list about as often', () => {
    const random = dice()
    let p = reducePlayback({ ...playing, context: songs }, { type: 'shuffle' }, random)
    const count = new Map<string, number>()
    for (let i = 0; i < 4000; i++) {
      p = reducePlayback(p, { type: 'next' }, random)
      count.set(p.trackId!, (count.get(p.trackId!) ?? 0) + 1)
    }
    for (const id of songs) expect(Math.abs(count.get(id)! - 500)).toBeLessThan(110)
  })

  it('leave with their files, and keep their place when they are renamed', () => {
    const p = {
      ...playing,
      shuffle: true,
      context: ['a', 'b', 'c', 'd', 'e'],
      ahead: ['c', 'a', 'd']
    }
    const pruned = prunePlayback(p, new Set(['a', 'b', 'd', 'e']), () => 0)
    expect(pruned.ahead).toEqual(['a', 'd', 'e'])
    expect(renamePlayback(p, new Map([['c', 'z']])).ahead).toEqual(['z', 'a', 'd'])
  })

  it('are picked for someone who had shuffle on before this version', () => {
    const old: Partial<Playback> = { ...playing, shuffle: true }
    delete old.ahead
    const p = prunePlayback({ ...emptyPlayback, ...old }, new Set(['a', 'b', 'c']))
    expect(p.ahead).toHaveLength(AHEAD)
    expect(p.ahead[0]).not.toBe('b')
  })
})
