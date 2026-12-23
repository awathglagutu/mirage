import { drawJacket, jacketFor } from '@shared/art'
import { cropStyle, MIDDLE } from '@shared/looks'
import type { Crop, Jacket, Look, Track } from '@shared/types'

/** Address of the picture on a jacket. `trackId` is for the cover inside a music file. */
export const pictureUrl = (picture: string, trackId: string | null): string =>
  picture === 'own' ? `mirage://cover/${trackId}` : `mirage://jacket/${picture}`

/** CSS background for a jacket, in a box with the given width / height. */
export function jacketCss(jacket: Jacket, trackId: string | null, crop: Crop, box: number): string {
  if (jacket.kind === 'drawn') return drawJacket(jacket)
  const url = pictureUrl(jacket.picture, trackId)
  return `url("${url}") ${cropStyle(jacket.ratio, crop, box)} no-repeat ${jacket.tint}`
}

function artOf(track: Track, which: 'card' | 'disc', box: number): string {
  const { jacket } = track
  if (jacket) {
    return jacketCss(jacket, track.id, jacket.kind === 'picture' ? jacket[which] : MIDDLE, box)
  }
  return track.cover
    ? `url("mirage://cover/${track.id}") center / cover no-repeat ${track.tint}`
    : drawJacket(jacketFor(track.id))
}

/** For the round button on the player. */
export const discOf = (track: Track): string => artOf(track, 'disc', 1)

/** For the wide end of a card. */
export const stripOf = (track: Track, box: number): string => artOf(track, 'card', box)

/** For a narrow slice of a group's card. */
export const sliceOf = (track: Track, box: number): string => artOf(track, 'disc', box)

export function groupArt(look: Look | undefined, box: number): string | null {
  const jacket = look?.jacket
  if (!jacket) return null
  return jacketCss(jacket, null, jacket.kind === 'picture' ? jacket.card : MIDDLE, box)
}
