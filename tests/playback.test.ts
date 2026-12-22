import { describe, expect, it } from 'vitest'
import { emptyPlayback, prunePlayback, reducePlayback } from '@shared/playback'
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

  it('stops when its song is gone from the library', () => {
    expect(prunePlayback(playing, new Set(['a']))).toMatchObject({
      trackId: null,
      playing: false,
      context: ['a']
    })
  })
})
