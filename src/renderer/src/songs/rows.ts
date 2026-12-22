import { useEffect, useState } from 'react'
import type { Group } from '@shared/groups'
import type { Track } from '@shared/types'

export type Row =
  | { kind: 'group'; key: string; group: Group }
  | { kind: 'song'; key: string; track: Track; group: Group | null }

export const songKey = (group: Group | null, id: string): string => `${group?.key ?? 'found'}/${id}`

/** What the list shows: every group, with the songs of the open one below it. */
export function rowsOf(groups: Group[], open: string | null): Row[] {
  return groups.flatMap((group): Row[] => [
    { kind: 'group', key: group.key, group },
    ...(group.key === open
      ? group.tracks.map((track): Row => ({
          kind: 'song',
          key: songKey(group, track.id),
          track,
          group
        }))
      : [])
  ])
}

export const flatRows = (tracks: Track[]): Row[] =>
  tracks.map((track) => ({ kind: 'song', key: songKey(null, track.id), track, group: null }))

export interface Placed {
  row: Row
  /** Distance in rows from the selected one. */
  at: number
  /** Set while the card folds back into its group. */
  leaving?: boolean
}

/**
 * Adds the cards of a group that was just closed, so they can fold back into
 * the group instead of vanishing.
 */
export function useFolding(placed: Placed[]): Placed[] {
  const signature = placed.map((p) => p.row.key).join('\n')
  const [last, setLast] = useState({ signature, placed })
  const [leaving, setLeaving] = useState<Placed[]>([])

  if (last.signature !== signature) {
    const now = new Map(placed.map((p) => [p.row.key, p]))
    setLeaving(
      last.placed.flatMap((p): Placed[] => {
        if (p.leaving || p.row.kind !== 'song' || !p.row.group || now.has(p.row.key)) return []
        const parent = now.get(p.row.group.key)
        const stillOpen = placed.some(
          (n) => n.row.kind === 'song' && n.row.group?.key === parent?.row.key
        )
        return parent && !stillOpen ? [{ row: p.row, at: parent.at, leaving: true }] : []
      })
    )
    setLast({ signature, placed })
  }

  useEffect(() => {
    if (!leaving.length) return
    const timer = window.setTimeout(() => setLeaving([]), 320)
    return () => window.clearTimeout(timer)
  }, [leaving])

  return leaving.length ? [...placed, ...leaving] : placed
}
