import { artFor } from '@shared/art'
import type { Track } from '@shared/types'

/** CSS background for a song: its own cover, or a drawn one. */
export function coverOf(track: Track): string {
  return track.cover
    ? `url("mirage://cover/${track.id}") center / cover no-repeat ${track.tint}`
    : artFor(track.id)
}
