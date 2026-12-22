import type { UserAction, UserData } from './types'

export const emptyUser: UserData = { loved: [], playlists: [] }

function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}

/** Loved songs and playlists. `newId` is only used when a playlist is made. */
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
      return { ...user, playlists: user.playlists.filter((p) => p.id !== action.id) }
    case 'playlist:toggle':
      return {
        ...user,
        playlists: user.playlists.map((p) =>
          p.id === action.id ? { ...p, trackIds: toggle(p.trackIds, action.trackId) } : p
        )
      }
  }
}
