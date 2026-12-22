import { describe, expect, it } from 'vitest'
import { drawJacket, jacketFor, SHAPE_NAMES, tintFor } from '@shared/art'
import { distinct, glassTint, mainColours, toPalette, toRgb } from '@shared/colour'
import {
  albumOf,
  applyEdit,
  cropStyle,
  dragCrop,
  mergeEdit,
  MIDDLE,
  picturesIn
} from '@shared/looks'
import type { PictureJacket, Track } from '@shared/types'
import { emptyUser, reduceUser, renameSongs } from '@shared/user'

const track = (id: string, more: Partial<Track> = {}): Track => ({
  id,
  title: `Title ${id}`,
  artist: 'Someone',
  album: 'Album',
  duration: 60,
  no: 0,
  folder: 'Music',
  cover: false,
  tint: '#101010',
  ...more
})

const picture: PictureJacket = {
  kind: 'picture',
  picture: 'a'.repeat(40),
  ratio: 1.5,
  card: MIDDLE,
  disc: MIDDLE,
  tint: '#ff8040'
}

describe('cropping', () => {
  it('always covers the box', () => {
    // A square picture in a strip four times as wide: full width, most height hidden.
    expect(cropStyle(1, MIDDLE, 4)).toBe('50% 50% / 100% auto')
    // A wide picture in a circle: wider than the circle, full height.
    expect(cropStyle(2, MIDDLE, 1)).toBe('50% 50% / 200% auto')
    expect(cropStyle(1, { x: 0, y: 1, zoom: 3 }, 1)).toBe('0% 100% / 300% auto')
  })

  it('follows the pointer when dragged, and stops at the edges', () => {
    const box = { width: 100, height: 100 }
    // At zoom 2 there are 100 hidden pixels, so 10 pixels is a tenth of the way.
    const moved = dragCrop(1, { ...MIDDLE, zoom: 2 }, box, { x: 10, y: -10 })
    expect(moved.x).toBeCloseTo(0.4)
    expect(moved.y).toBeCloseTo(0.6)
    expect(dragCrop(1, { ...MIDDLE, zoom: 2 }, box, { x: 999, y: 0 }).x).toBe(0)
    // Nothing is hidden sideways here, so it can't move that way.
    expect(dragCrop(1, MIDDLE, { width: 400, height: 100 }, { x: 50, y: 0 }).x).toBe(0.5)
  })
})

describe('edits', () => {
  it('shows the changes and remembers the original', () => {
    const t = applyEdit(track('1'), { title: 'Better', jacket: picture })
    expect(t).toMatchObject({ title: 'Better', artist: 'Someone', original: { title: 'Title 1' } })
    expect(t.tint).toBe(glassTint('#ff8040'))
    expect(applyEdit(track('1'), { jacket: picture, tint: '#203040' }).tint).toBe('#203040')
  })

  it('ignores "own cover" for a song without a cover', () => {
    const own = { jacket: { ...picture, picture: 'own' } }
    expect(applyEdit(track('1'), own)).toMatchObject({ jacket: undefined, tint: '#101010' })
    expect(applyEdit(track('1', { cover: true }), own).jacket).toBeDefined()
  })

  it('merges, resets single things, and disappears when empty', () => {
    const a = mergeEdit(undefined, { title: ' New ', shine: true })
    expect(a).toEqual({ title: 'New', shine: true })
    const b = mergeEdit(a!, { title: null, fill: true })
    expect(b).toEqual({ shine: true, fill: true })
    expect(mergeEdit(b!, { shine: false, fill: null })).toBeNull()
  })

  it('refuses anything that is not a real look', () => {
    const bad = (jacket: unknown): unknown => mergeEdit(undefined, { jacket: jacket as never })
    expect(bad({ ...picture, picture: '../../secret' })).toBeNull()
    expect(bad({ ...picture, tint: 'red; background: url(x)' })).toBeNull()
    expect(
      bad({ kind: 'drawn', shape: 'constructor', colours: ['#000000', '#000000', '#000000'] })
    ).toBeNull()
    expect(bad({ kind: 'drawn', shape: 'sun', colours: ['#000000', 'blue', '#000000'] })).toBeNull()
    expect(mergeEdit(undefined, { tint: 'white' })).toBeNull()
  })

  it('changes a whole album at once', () => {
    const tracks = [
      track('1'),
      track('2'),
      track('3', { album: 'Other' }),
      track('4', { artist: 'Guest' }),
      track('5', { artist: 'Stranger', folder: 'Elsewhere' })
    ]
    const ids = albumOf(tracks[0]!, tracks).map((t) => t.id)
    expect(ids).toEqual(['1', '2', '4'])
    const user = reduceUser(emptyUser, { type: 'edit', ids, patch: { artist: 'Band' } }, () => '')
    expect(Object.keys(user.edits)).toEqual(['1', '2', '4'])
    const back = reduceUser(user, { type: 'edit', ids: ['1'], patch: { artist: null } }, () => '')
    expect(Object.keys(back.edits)).toEqual(['2', '4'])
  })

  it('dresses up a playlist, and forgets that when the playlist is deleted', () => {
    let user = reduceUser(emptyUser, { type: 'playlist:create', name: 'Mine' }, () => 'p')
    user = reduceUser(
      user,
      { type: 'look', key: 'playlist:p', patch: { jacket: picture, title: 'x' } as never },
      () => ''
    )
    expect(user.looks).toEqual({ 'playlist:p': { jacket: picture } })
    expect(picturesIn(user.edits, user.looks)).toEqual(new Set([picture.picture]))
    expect(reduceUser(user, { type: 'playlist:delete', id: 'p' }, () => '').looks).toEqual({})
  })

  it('moves hearts, playlists and edits to new ids', () => {
    const user = {
      ...emptyUser,
      loved: ['old', 'same'],
      playlists: [{ id: 'p', name: 'P', trackIds: ['old'] }],
      edits: { old: { title: 'T' } }
    }
    expect(renameSongs(user, new Map([['old', 'new']]))).toMatchObject({
      loved: ['new', 'same'],
      playlists: [{ trackIds: ['new'] }],
      edits: { new: { title: 'T' } }
    })
  })
})

describe('colours', () => {
  it('darkens glass, but keeps the colour', () => {
    const [r, g, b] = toRgb(glassTint('#ff8040'))
    expect(r).toBeLessThanOrEqual(104)
    expect(r).toBeGreaterThan(g)
    expect(g).toBeGreaterThan(b)
    expect(glassTint('#203040')).toBe('#203040')
  })

  it('finds the colours that stand out', () => {
    const pixels = [
      ...Array.from({ length: 60 }, () => [240, 240, 240, 255]),
      ...Array.from({ length: 30 }, () => [220, 40, 40, 255]),
      ...Array.from({ length: 10 }, () => [30, 60, 200, 255]),
      ...Array.from({ length: 50 }, () => [0, 255, 0, 0])
    ].flat()
    expect(mainColours(pixels)).toEqual(['#dc2828', '#1e3cc8', '#f0f0f0'])
  })

  it('leaves out colours that look the same', () => {
    expect(distinct(['#262668', '#282a6a', '#684d25', '#101010'], ['#121212'])).toEqual([
      '#262668',
      '#684d25'
    ])
  })

  it('makes a palette from light to dark out of any number of colours', () => {
    expect(toPalette(['#101010', '#f0f0f0', '#808080'])).toEqual(['#f0f0f0', '#808080', '#101010'])
    for (const colours of [[], ['#c04020']]) {
      expect(toPalette(colours)).toHaveLength(3)
      expect(new Set(toPalette(colours)).size).toBe(3)
    }
  })
})

describe('drawn jackets', () => {
  it('always draws the same one for the same song', () => {
    expect(jacketFor('abc')).toEqual(jacketFor('abc'))
    expect(tintFor('abc')).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('uses all three colours in every shape', () => {
    for (const shape of SHAPE_NAMES) {
      const css = drawJacket({ kind: 'drawn', shape, colours: ['#111111', '#222222', '#333333'] })
      for (const colour of ['#111111', '#222222', '#333333']) expect(css).toContain(colour)
    }
  })
})
