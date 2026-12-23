import type { Action, Playback } from './types'

export const emptyPlayback: Playback = {
  trackId: null,
  playing: false,
  startId: 0,
  shuffle: false,
  repeat: false,
  queue: [],
  ahead: [],
  context: [],
  contextKey: '',
  history: []
}

const HISTORY = 100
/** How many songs shuffle picks ahead, so that they can be shown before they play. */
export const AHEAD = 3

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
    const [pick, ...ahead] = shuffleAhead(p, random).ahead
    return start(p, pick!, { ahead, history: remember(p) })
  }
  // A queued song may not be in this list. Carry on after the last one that was.
  const from = at >= 0 ? at : lastInContext(p)
  return start(p, context[(from + 1) % context.length]!, { history: remember(p) })
}

/** Makes sure the next songs are picked while shuffle is on, and forgets them when it is off. */
function shuffleAhead(p: Playback, random: () => number): Playback {
  if (!p.shuffle || p.context.length < 2) return p.ahead.length ? { ...p, ahead: [] } : p
  const ahead: string[] = []
  // What was picked stays, unless its song is gone or would play twice in a row.
  for (const id of p.ahead) {
    if (p.context.includes(id) && id !== (ahead.at(-1) ?? p.trackId)) ahead.push(id)
  }
  if (ahead.length === p.ahead.length && ahead.length >= AHEAD) return p
  while (ahead.length < AHEAD) {
    const last = ahead.at(-1) ?? p.trackId
    const fresh = p.context.filter((id) => id !== p.trackId && !ahead.includes(id))
    const others = fresh.length ? fresh : p.context.filter((id) => id !== last)
    ahead.push(others[Math.floor(random() * others.length)] ?? p.context[0]!)
  }
  return { ...p, ahead }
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
  const steps = 'steps' in action ? Math.max(1, Math.min(HISTORY, action.steps ?? 1)) : 1
  let next = p
  for (let i = 0; i < steps; i++) next = shuffleAhead(reduce(next, action, random), random)
  return next
}

/**
 * The songs that `prev` and `next` would play, the closest first. This presses the
 * buttons on a copy, so it can't be wrong about them. It stops where the song that
 * is playing now would come again.
 */
export function around(p: Playback, count: number): { before: string[]; after: string[] } {
  const walk = (type: 'prev' | 'next'): string[] => {
    const ids: string[] = []
    let at = p
    while (ids.length < count) {
      at = reducePlayback(at, { type }, () => 0)
      if (!at.trackId || at.trackId === p.trackId) break
      ids.push(at.trackId)
    }
    return ids
  }
  return { before: walk('prev'), after: walk('next') }
}

function reduce(p: Playback, action: Action, random: () => number): Playback {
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
    ahead: p.ahead.map(to),
    context: p.context.map(to),
    history: p.history.map(to)
  }
}

/** Drops songs that are no longer in the library. */
export function prunePlayback(
  p: Playback,
  known: ReadonlySet<string>,
  random = Math.random
): Playback {
  const keep = (ids: string[]): string[] => ids.filter((id) => known.has(id))
  const gone = p.trackId !== null && !known.has(p.trackId)
  const left = {
    ...p,
    trackId: gone ? null : p.trackId,
    playing: gone ? false : p.playing,
    queue: keep(p.queue),
    ahead: keep(p.ahead),
    context: keep(p.context),
    history: keep(p.history)
  }
  return shuffleAhead(left, random)
}
