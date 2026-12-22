import type { Action, Playback } from './types'

export const emptyPlayback: Playback = {
  trackId: null,
  playing: false,
  startId: 0,
  shuffle: false,
  repeat: false,
  queue: [],
  context: [],
  contextKey: '',
  history: []
}

const HISTORY = 100

function start(p: Playback, id: string, rest: Partial<Playback> = {}): Playback {
  return { ...p, ...rest, trackId: id, playing: true, startId: p.startId + 1 }
}

function remember(p: Playback): string[] {
  return p.trackId ? [...p.history, p.trackId].slice(-HISTORY) : p.history
}

function advance(p: Playback, random: () => number): Playback {
  const [queued, ...queue] = p.queue
  if (queued) return start(p, queued, { queue, history: remember(p) })

  const { context } = p
  if (!context.length) return { ...p, playing: false }

  const at = p.trackId ? context.indexOf(p.trackId) : -1
  if (p.shuffle && context.length > 1) {
    const others = context.filter((id) => id !== p.trackId)
    const pick = others[Math.floor(random() * others.length)] ?? context[0]!
    return start(p, pick, { history: remember(p) })
  }
  // A queued song may not be in this list. Carry on after the last one that was.
  const from = at >= 0 ? at : lastInContext(p)
  return start(p, context[(from + 1) % context.length]!, { history: remember(p) })
}

function lastInContext(p: Playback): number {
  for (let i = p.history.length - 1; i >= 0; i--) {
    const at = p.context.indexOf(p.history[i]!)
    if (at >= 0) return at
  }
  return -1
}

/** Every change to what is playing goes through here. */
export function reducePlayback(p: Playback, action: Action, random = Math.random): Playback {
  switch (action.type) {
    case 'play':
      return start(p, action.id, {
        context: action.context ?? (p.context.includes(action.id) ? p.context : [action.id]),
        contextKey: action.contextKey ?? p.contextKey,
        queue: p.queue.filter((id) => id !== action.id),
        history: p.trackId && p.trackId !== action.id ? remember(p) : p.history
      })
    case 'toggle':
      if (!p.trackId) return p.context.length ? advance(p, random) : p
      return { ...p, playing: !p.playing }
    case 'pause':
      return { ...p, playing: false }
    case 'next':
      return advance(p, random)
    case 'ended':
      return p.repeat && p.trackId ? start(p, p.trackId) : advance(p, random)
    case 'prev': {
      const last = p.history.at(-1)
      if (last) return start(p, last, { history: p.history.slice(0, -1) })
      if (!p.context.length) return p
      const at = p.trackId ? Math.max(0, p.context.indexOf(p.trackId)) : 0
      return start(p, p.context[(at - 1 + p.context.length) % p.context.length]!)
    }
    case 'shuffle':
      return { ...p, shuffle: !p.shuffle }
    case 'repeat':
      return { ...p, repeat: !p.repeat }
    case 'queue':
      return {
        ...p,
        queue: p.queue.includes(action.id)
          ? p.queue.filter((id) => id !== action.id)
          : [...p.queue, action.id]
      }
  }
}

/** Gives songs their new ids. See `renameSongs`. */
export function renamePlayback(p: Playback, ids: ReadonlyMap<string, string>): Playback {
  const to = (id: string): string => ids.get(id) ?? id
  return {
    ...p,
    trackId: p.trackId && to(p.trackId),
    queue: p.queue.map(to),
    context: p.context.map(to),
    history: p.history.map(to)
  }
}

/** Drops songs that are no longer in the library. */
export function prunePlayback(p: Playback, known: ReadonlySet<string>): Playback {
  const keep = (ids: string[]): string[] => ids.filter((id) => known.has(id))
  const gone = p.trackId !== null && !known.has(p.trackId)
  return {
    ...p,
    trackId: gone ? null : p.trackId,
    playing: gone ? false : p.playing,
    queue: keep(p.queue),
    context: keep(p.context),
    history: keep(p.history)
  }
}
