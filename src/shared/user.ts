import { mergeEdit } from './looks'
import type { UserAction, UserData } from './types'

export const emptyUser: UserData = { loved: [], playlists: [], edits: {}, looks: {} }

function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}

function put<T>(record: Record<string, T>, key: string, value: T | null): Record<string, T> {
  const next = { ...record }
  if (value) next[key] = value
  else delete next[key]
  return next
}

/** Loved songs, playlists and custom looks. `newId` is only used when a playlist is made. */
export function reduceUser(user: UserData, action: UserAction, newId: () => string): UserData {
  switch (action.type) {
    case 'love':
      return { ...user, loved: toggle(user.loved, action.id) }
    case 'playlist:create': {
      const name = action.name.trim()
      if (!name) return user
      const trackIds = action.trackId ? [action.trackId] : []
      return { ...user, playlists: [...user.playlists, { id: newId(), name, trackIds }] }
    }
    case 'playlist:rename': {
      const name = action.name.trim()
      if (!name) return user
      return {
        ...user,
        playlists: user.playlists.map((p) => (p.id === action.id ? { ...p, name } : p))
      }
    }
    case 'playlist:delete':
      return {
        ...user,
        playlists: user.playlists.filter((p) => p.id !== action.id),
        looks: put(user.looks, `playlist:${action.id}`, null)
      }
    case 'playlist:toggle':
      return {
        ...user,
        playlists: user.playlists.map((p) =>
          p.id === action.id ? { ...p, trackIds: toggle(p.trackIds, action.trackId) } : p
        )
      }
    case 'edit': {
      let { edits } = user
      for (const id of action.ids) edits = put(edits, id, mergeEdit(edits[id], action.patch))
      return { ...user, edits }
    }
    case 'look': {
      const { jacket, tint, fill, shine } = action.patch
      const look = mergeEdit(user.looks[action.key], { jacket, tint, fill, shine })
      return { ...user, looks: put(user.looks, action.key, look) }
    }
  }
}

/** Gives songs their new ids everywhere, after Mirage learned to recognise them in another way. */
export function renameSongs(user: UserData, ids: ReadonlyMap<string, string>): UserData {
  const to = (id: string): string => ids.get(id) ?? id
  const list = (old: string[]): string[] => [...new Set(old.map(to))]
  return {
    ...user,
    loved: list(user.loved),
    playlists: user.playlists.map((p) => ({ ...p, trackIds: list(p.trackIds) })),
    edits: Object.fromEntries(Object.entries(user.edits).map(([id, edit]) => [to(id), edit]))
  }
}
