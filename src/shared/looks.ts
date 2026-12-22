import { SHAPES } from './art'
import { glassTint, isHex } from './colour'
import type { Crop, Jacket, Look, Patch, Track, TrackEdit } from './types'

export const MAX_ZOOM = 5
export const MIDDLE: Crop = { x: 0.5, y: 0.5, zoom: 1 }

const PICTURE_ID = /^[0-9a-f]{40}$/
export const isPictureId = (id: string): boolean => PICTURE_ID.test(id)

const clamp = (n: number, min: number, max: number): number => Math.max(min, Math.min(max, n))

/**
 * Size and position of a picture inside a box, as CSS percentages. The picture
 * always covers the box, whatever the shape of either. `box` is width / height.
 */
export function cropStyle(ratio: number, crop: Crop, box: number): string {
  const width = Math.max(1, ratio / box) * crop.zoom * 100
  const part = (n: number): string => `${Math.round(clamp(n, 0, 1) * 10000) / 100}%`
  return `${part(crop.x)} ${part(crop.y)} / ${Math.round(width * 100) / 100}% auto`
}

/**
 * The crop after dragging the picture by some pixels. Where there is nothing
 * hidden in a direction, it doesn't move that way.
 */
export function dragCrop(
  ratio: number,
  crop: Crop,
  box: { width: number; height: number },
  by: { x: number; y: number }
): Crop {
  const width = Math.max(box.width, box.height * ratio) * crop.zoom
  const height = width / ratio
  const move = (at: number, hidden: number, d: number): number =>
    hidden < 0.5 ? at : clamp(at - d / hidden, 0, 1)
  return {
    ...crop,
    x: move(crop.x, width - box.width, by.x),
    y: move(crop.y, height - box.height, by.y)
  }
}

/** The glass colour that belongs to a jacket. */
export const jacketTint = (jacket: Jacket): string =>
  glassTint(jacket.kind === 'drawn' ? jacket.colours[2] : jacket.tint)

/** A song the way the user wants to see it. */
export function applyEdit(track: Track, edit: TrackEdit | undefined): Track {
  if (!edit) return track
  // "The cover inside the file" means nothing for a file without one.
  const jacket =
    edit.jacket?.kind === 'picture' && edit.jacket.picture === 'own' && !track.cover
      ? undefined
      : edit.jacket
  const { title, artist, album, tint } = track
  return {
    ...track,
    title: edit.title ?? title,
    artist: edit.artist ?? artist,
    album: edit.album ?? album,
    tint: edit.tint ?? (jacket ? jacketTint(jacket) : tint),
    jacket,
    fill: edit.fill,
    shine: edit.shine,
    original: { title, artist, album, tint }
  }
}

export function applyEdits(tracks: Track[], edits: Record<string, TrackEdit>): Track[] {
  return tracks.map((t) => applyEdit(t, edits[t.id]))
}

/** Songs that belong together: the same album, or the same folder when there is no album. */
export function albumOf(track: Track, tracks: Track[]): Track[] {
  const known = track.album !== 'Unknown album'
  return tracks.filter((t) =>
    known
      ? t.album === track.album && (t.artist === track.artist || t.folder === track.folder)
      : t.folder === track.folder && t.album === track.album
  )
}

/* Everything below checks what comes in, because it ends up in CSS and in a saved file. */

function crop(value: unknown): Crop {
  const c = (value ?? {}) as Partial<Crop>
  const number = (n: unknown, min: number, max: number, fallback: number): number =>
    typeof n === 'number' && Number.isFinite(n) ? clamp(n, min, max) : fallback
  return {
    x: number(c.x, 0, 1, 0.5),
    y: number(c.y, 0, 1, 0.5),
    zoom: number(c.zoom, 1, MAX_ZOOM, 1)
  }
}

function cleanJacket(value: unknown): Jacket | null {
  const j = (value ?? {}) as Record<string, unknown>
  if (j.kind === 'drawn') {
    const colours = j.colours
    if (!Object.hasOwn(SHAPES, String(j.shape))) return null
    if (!Array.isArray(colours) || colours.length !== 3 || !colours.every(isHex)) return null
    return { kind: 'drawn', shape: j.shape, colours: [...colours] } as Jacket
  }
  if (j.kind === 'picture') {
    const picture = String(j.picture)
    if (picture !== 'own' && !isPictureId(picture)) return null
    if (typeof j.ratio !== 'number' || !(j.ratio > 0.05 && j.ratio < 20)) return null
    if (!isHex(j.tint)) return null
    return {
      kind: 'picture',
      picture,
      ratio: j.ratio,
      card: crop(j.card),
      disc: crop(j.disc),
      tint: j.tint
    }
  }
  return null
}

const TEXT = ['title', 'artist', 'album'] as const

/** Applies a change to what was there. Returns null when nothing is left. */
export function mergeEdit(old: TrackEdit | undefined, patch: Patch<TrackEdit>): TrackEdit | null {
  const next: TrackEdit = { ...old }
  for (const key of TEXT) {
    if (patch[key] === undefined) continue
    const text = typeof patch[key] === 'string' ? patch[key].trim().slice(0, 200) : ''
    if (text) next[key] = text
    else delete next[key]
  }
  if (patch.jacket !== undefined) {
    const jacket = cleanJacket(patch.jacket)
    if (jacket) next.jacket = jacket
    else delete next.jacket
  }
  if (patch.tint !== undefined) {
    if (isHex(patch.tint)) next.tint = glassTint(patch.tint)
    else delete next.tint
  }
  for (const key of ['fill', 'shine'] as const) {
    if (patch[key] === undefined) continue
    if (patch[key]) next[key] = true
    else delete next[key]
  }
  return Object.keys(next).length ? next : null
}

/** Pictures that some jacket still uses. */
export function picturesIn(...sources: Record<string, Look>[]): Set<string> {
  const used = new Set<string>()
  for (const source of sources) {
    for (const { jacket } of Object.values(source)) {
      if (jacket?.kind === 'picture' && jacket.picture !== 'own') used.add(jacket.picture)
    }
  }
  return used
}
