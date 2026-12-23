import { useMemo, useSyncExternalStore } from 'react'
import { applyEdits } from '@shared/looks'
import type { AppState, Track } from '@shared/types'

let state: AppState | null = null
const listeners = new Set<() => void>()

function set(next: AppState): void {
  state = next
  for (const listener of listeners) listener()
}

/** Loads the state and keeps it in step with the main process, which owns it. */
export async function connect(): Promise<AppState> {
  const early: Partial<AppState>[] = []
  window.mirage.onState((patch) => (state ? set({ ...state, ...patch }) : early.push(patch)))
  const first = Object.assign(await window.mirage.getState(), ...early) as AppState
  set(first)
  return first
}

export function useApp(): AppState {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state
  )
  if (!current) throw new Error('connect() has to finish before anything is drawn')
  return current
}

/** The library as the user wants to see it: with the changes made in the studio. */
export function useTracks(): Track[] {
  const { library, user } = useApp()
  return useMemo(() => applyEdits(library.tracks, user.edits), [library.tracks, user.edits])
}

export function useTrackMap(tracks: Track[]): Map<string, Track> {
  return useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks])
}
