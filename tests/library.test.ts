import { describe, expect, it } from 'vitest'
import { artFor, tintFor } from '@shared/art'
import { clock, length } from '@shared/format'
import { buildGroups, searchTracks } from '@shared/groups'
import { emptyUser, reduceUser } from '@shared/user'
import type { Track } from '@shared/types'

const track = (id: string, more: Partial<Track> = {}): Track => ({
  id,
  title: id,
  artist: 'Someone',
  album: 'Album',
  duration: 60,
  no: 0,
  folder: 'Music',
  cover: false,
  tint: '#000000',
  ...more
})

const tracks = [
  track('1', { title: 'Café Rain', artist: 'Odd Weather', folder: 'Rain', no: 2 }),
  track('2', { title: 'Window', artist: 'Café Owls', folder: 'Rain', no: 1 }),
  track('3', { title: 'Song 10', folder: 'Drive' }),
  track('4', { title: 'Song 9', folder: 'Drive' })
]

describe('groups', () => {
  it('splits by folder in natural order and sorts by track number, then title', () => {
    const groups = buildGroups(tracks, emptyUser, 'folder')
    expect(groups.map((g) => g.name)).toEqual(['Drive', 'Rain'])
    expect(groups[0]!.tracks.map((t) => t.title)).toEqual(['Song 9', 'Song 10'])
    expect(groups[1]!.tracks.map((t) => t.title)).toEqual(['Window', 'Café Rain'])
  })

  it('puts playlists first, in their own order, without missing songs', () => {
    const user = { loved: [], playlists: [{ id: 'p', name: 'Mine', trackIds: ['3', 'gone', '1'] }] }
    const [first] = buildGroups(tracks, user, 'artist')
    expect(first).toMatchObject({ name: 'Mine', playlistId: 'p' })
    expect(first!.tracks.map((t) => t.id)).toEqual(['3', '1'])
  })
})

describe('search', () => {
  it('ignores accents and puts title matches first', () => {
    expect(searchTracks(tracks, 'cafe').map((t) => t.id)).toEqual(['1', '2'])
  })

  it('needs every word, across title and artist', () => {
    expect(searchTracks(tracks, 'rain odd').map((t) => t.id)).toEqual(['1'])
    expect(searchTracks(tracks, 'rain nope')).toEqual([])
  })
})

describe('playlists', () => {
  const id = (): string => 'new'

  it('makes one with a song in it, then adds, renames and removes', () => {
    let user = reduceUser(emptyUser, { type: 'playlist:create', name: ' Gym ', trackId: '1' }, id)
    expect(user.playlists).toEqual([{ id: 'new', name: 'Gym', trackIds: ['1'] }])
    user = reduceUser(user, { type: 'playlist:toggle', id: 'new', trackId: '2' }, id)
    user = reduceUser(user, { type: 'playlist:toggle', id: 'new', trackId: '1' }, id)
    user = reduceUser(user, { type: 'playlist:rename', id: 'new', name: 'Run' }, id)
    expect(user.playlists).toEqual([{ id: 'new', name: 'Run', trackIds: ['2'] }])
    expect(reduceUser(user, { type: 'playlist:delete', id: 'new' }, id).playlists).toEqual([])
  })

  it('refuses an empty name', () => {
    expect(reduceUser(emptyUser, { type: 'playlist:create', name: '  ' }, id)).toBe(emptyUser)
  })
})

describe('small things', () => {
  it('writes times', () => {
    expect([clock(222), clock(5), clock(3750), clock(NaN)]).toEqual([
      '3:42',
      '0:05',
      '1:02:30',
      '0:00'
    ])
    expect([length(1260), length(11100)]).toEqual(['21 min', '3 h 5 min'])
  })

  it('always draws the same cover for the same song', () => {
    expect(artFor('abc')).toBe(artFor('abc'))
    expect(tintFor('abc')).toMatch(/^#[0-9a-f]{6}$/)
  })
})
