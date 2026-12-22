import type { GroupBy, Look, Track, UserData } from './types'

export interface Group {
  key: string
  name: string
  /** Set for playlists the user made; folders, artists and albums have none. */
  playlistId?: string
  /** How the user dressed it up in the studio. */
  look?: Look
  tracks: Track[]
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** The user's playlists first, then the library split by folder, artist or album. */
export function buildGroups(tracks: Track[], user: UserData, by: GroupBy): Group[] {
  const byId = new Map(tracks.map((t) => [t.id, t]))
  const playlists = user.playlists.map((p) => ({
    key: `playlist:${p.id}`,
    name: p.name,
    playlistId: p.id,
    tracks: p.trackIds.flatMap((id) => byId.get(id) ?? [])
  }))

  const buckets = new Map<string, Track[]>()
  for (const track of tracks) {
    const name = track[by]
    const bucket = buckets.get(name)
    if (bucket) bucket.push(track)
    else buckets.set(name, [track])
  }
  const auto = [...buckets]
    .sort(([a], [b]) => collator.compare(a, b))
    .map(([name, list]) => ({
      key: `${by}:${name}`,
      name,
      tracks: list.sort(
        (a, b) =>
          (by === 'artist' ? collator.compare(a.album, b.album) : 0) ||
          a.no - b.no ||
          collator.compare(a.title, b.title)
      )
    }))
  return [...playlists, ...auto].map((group) => ({ ...group, look: user.looks[group.key] }))
}

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Every word has to appear in the title, artist or album. Title matches come first. */
export function searchTracks(tracks: Track[], query: string): Track[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  if (!words.length) return tracks
  const scored: { track: Track; score: number }[] = []
  for (const track of tracks) {
    const title = plain(track.title)
    const all = `${title} ${plain(track.artist)} ${plain(track.album)}`
    if (!words.every((w) => all.includes(w))) continue
    const score = title.startsWith(words[0]!) ? 0 : words.every((w) => title.includes(w)) ? 1 : 2
    scored.push({ track, score })
  }
  return scored
    .sort((a, b) => a.score - b.score || collator.compare(a.track.title, b.track.title))
    .map((s) => s.track)
}
