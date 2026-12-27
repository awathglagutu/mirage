import {
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type WheelEvent
} from 'react'
import { glassIsLive } from '@shared/settings'
import { CARD_H, PITCH, place } from '@shared/carousel'
import { songs as countSongs } from '@shared/format'
import { buildGroups, searchTracks, type Group } from '@shared/groups'
import { albumOf } from '@shared/looks'
import type { Track } from '@shared/types'
import { useApp, useTracks } from '../common/app-state'
import {
  isDirty,
  preview,
  saveDraft,
  Studio,
  STUDIO_TOP,
  type Draft,
  type Target
} from '../studio/Studio'
import { Heart, Icon } from '../common/icons'
import { GroupCard, SongCard } from './Card'
import { Behind, StripContext, useStrip } from './glass'
import { Empty, SettingsPanel, SongMenu } from './Panel'
import { flatRows, rowsOf, songKey, useFolding, type Placed, type Row } from './rows'

const { mirage } = window
/** Height of the search bar and the space around it. */
const TOP = 92
const MARGIN = 16
const WHEEL_STEP = 50

/** A group with the unsaved changes from the studio on it. */
function dressed(group: Group, { title, ...look }: ReturnType<typeof preview>): Group {
  return { ...group, name: title, look }
}

export function Songs(): ReactElement {
  const { library, playback, user, settings, ui, horizon } = useApp()
  const tracks = useTracks()
  const side = ui.songsSide

  const [query, setQuery] = useState('')
  const [lovedOnly, setLovedOnly] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [unfolded, setUnfolded] = useState<string | null>(null)
  const [panel, setPanel] = useState<'settings' | { menu: Track; row: string } | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  /** Follows `ui.songsOpen` a moment later, so the cards are in place before they slide in. */
  const [shown, setShown] = useState(false)
  const [sliding, setSliding] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const wheel = useRef(0)

  const strip = useStrip(ui.songsOpen, glassIsLive(settings), ui.displayId, side, settings.darkness)
  const groups = useMemo(
    () => buildGroups(tracks, user, settings.groupBy),
    [tracks, user, settings.groupBy]
  )

  const wanted = useDeferredValue(query)
  const filtering = wanted.trim() !== '' || lovedOnly
  const rows = useMemo<Row[]>(() => {
    if (!filtering) return rowsOf(groups, open)
    const loved = new Set(user.loved)
    return flatRows(
      searchTracks(lovedOnly ? tracks.filter((t) => loved.has(t.id)) : tracks, wanted)
    )
  }, [filtering, groups, open, tracks, user.loved, lovedOnly, wanted])

  const found = rows.findIndex((r) => r.key === focus)
  const at = Math.max(0, found)

  /** Selects a song in the full list, with its group open. */
  const reveal = (id: string | null, prefer: string | null = playback.contextKey): void => {
    const group =
      groups.find((g) => g.key === prefer && g.tracks.some((t) => t.id === id)) ??
      groups.find((g) => g.tracks.some((t) => t.id === id)) ??
      null
    setOpen(group?.key ?? null)
    setFocus(group && id ? songKey(group, id) : (groups[0]?.key ?? null))
  }

  // Opening always starts fresh: no search, the current song in the middle.
  const isOpen = ui.songsOpen
  useLayoutEffect(() => {
    setSliding(true)
    const settle = window.setTimeout(() => setSliding(false), 700)
    if (!isOpen) {
      setShown(false)
      return () => window.clearTimeout(settle)
    }
    // Unless something is half done in the studio: then that comes back as it was.
    if (!draft) {
      setQuery('')
      setLovedOnly(false)
      setPanel(null)
      reveal(playback.trackId)
      search.current?.focus({ preventScroll: true })
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setShown(true))
    })
    return () => {
      window.clearTimeout(settle)
      cancelAnimationFrame(frame)
    }
    // Only when it opens or closes, not when the song changes meanwhile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  // Move along with the music, unless the user went to look at something else.
  const [last, setLast] = useState(playback.trackId)
  if (last !== playback.trackId) {
    const row = rows[at]
    if (!draft && row?.kind === 'song' && row.track.id === last) {
      const next = rows.find((r) => r.kind === 'song' && r.track.id === playback.trackId)
      if (next) setFocus(next.key)
    }
    setLast(playback.trackId)
  }

  /** Back to the full list, at the song that was selected. */
  const clearFilter = (): void => {
    const row = rows[at]
    setQuery('')
    setLovedOnly(false)
    reveal(row?.kind === 'song' ? row.track.id : playback.trackId)
  }

  const step = (by: number): void => {
    const next = rows[Math.max(0, Math.min(rows.length - 1, at + by))]
    if (next) setFocus(next.key)
  }

  /** A song together with the list it is in, so the music carries on from there. */
  const chosen = (
    row: Row & { kind: 'song' }
  ): { id: string; context: string[]; contextKey: string } => {
    const list = row.group?.tracks ?? rows.flatMap((r) => (r.kind === 'song' ? r.track : []))
    return {
      id: row.track.id,
      context: list.map((t) => t.id),
      contextKey: row.group?.key ?? 'found'
    }
  }

  const play = (row: Row & { kind: 'song' }): void => {
    setFocus(row.key)
    mirage.dispatch({ type: 'play', ...chosen(row) })
  }

  /** The song whose card is out of the list, on its way to the big view. */
  const out = ['pulling', 'back', 'loose'].includes(horizon.phase) ? horizon.trackId : null

  const pick = (row: Row): void => {
    if (row.kind === 'song') return play(row)
    const opening = open !== row.key
    setOpen(opening ? row.key : null)
    setUnfolded(opening ? row.key : null)
    setFocus(row.key)
  }

  useEffect(() => {
    if (!unfolded) return
    const timer = window.setTimeout(() => setUnfolded(null), 420)
    return () => window.clearTimeout(timer)
  }, [unfolded])

  // What the studio is working on. It is looked up again each time, because a
  // scan or another change can happen while the studio is open.
  const target = useMemo<Target | null>(() => {
    if (!draft) return null
    const group = groups.find((g) => g.key === draft.row)
    if (group) return { kind: 'group', group }
    const track = library.tracks.find((t) => t.id === draft.id)
    const shownAs = tracks.find((t) => t.id === draft.id)
    if (!track || !shownAs) return null
    return { kind: 'song', track, saved: user.edits[track.id], album: albumOf(shownAs, tracks) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.row, draft?.id, groups, library.tracks, tracks, user.edits])
  if (draft && !target && !library.scan.busy) setDraft(null)

  const inStudio = draft !== null
  useEffect(() => mirage.command({ type: 'studio', on: inStudio }), [inStudio])

  const openStudio = (row: Row): void => {
    setPanel(null)
    setFocus(row.key)
    setDraft({
      row: row.key,
      id: row.kind === 'song' ? row.track.id : row.key,
      patch: {},
      whole: false,
      leaving: false
    })
  }
  const closeStudio = (): void => {
    setDraft(null)
    search.current?.focus({ preventScroll: true })
  }
  /** Closes the studio, but asks first when there is something to lose. */
  const leaveStudio = (): void => {
    if (!draft || !target) return
    if (isDirty(target, draft) && !draft.leaving) setDraft({ ...draft, leaving: true })
    else if (draft.leaving) setDraft({ ...draft, leaving: false })
    else closeStudio()
  }

  // Changing an artist or album can move a song to another group. Go along with it.
  const [moved, setMoved] = useState<{ id: string; from: typeof user } | null>(null)
  if (moved && moved.from !== user) {
    setMoved(null)
    if (!filtering) reveal(moved.id, open)
  }
  const saveStudio = (): void => {
    if (!draft || !target) return
    saveDraft(target, draft)
    if (target.kind === 'song') setMoved({ id: draft.id, from: user })
    closeStudio()
  }

  const close = (): void => (draft ? leaveStudio() : mirage.command({ type: 'songs', open: false }))

  // Listens on the window: the focused element may just have left the page.
  const onKeyDown = useEffectEvent((e: KeyboardEvent): void => {
    const typing = (e.target as Element).matches?.('input:not(#find)')
    const steps: Record<string, number> = {
      ArrowDown: 1,
      ArrowUp: -1,
      PageDown: 6,
      PageUp: -6
    }
    if (e.key === 'Escape') {
      if (draft) leaveStudio()
      else if (panel) setPanel(null)
      else if (query || lovedOnly) clearFilter()
      else close()
    } else if (draft || panel || typing) return
    else if (e.ctrlKey && e.key.toLowerCase() === 'e' && rows[at]) {
      e.preventDefault()
      openStudio(rows[at])
    } else if (steps[e.key]) {
      e.preventDefault()
      step(steps[e.key]!)
    } else if (e.key === 'Enter' && e.target === search.current && rows[at]) {
      pick(rows[at]!)
    } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && e.key !== ' ') {
      search.current?.focus({ preventScroll: true })
    }
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent): void => onKeyDown(e)
    // Without this, a file that misses the studio would open in place of the songs.
    const stay = (e: DragEvent): void => e.preventDefault()
    window.addEventListener('keydown', listener)
    window.addEventListener('dragover', stay)
    window.addEventListener('drop', stay)
    return () => {
      window.removeEventListener('keydown', listener)
      window.removeEventListener('dragover', stay)
      window.removeEventListener('drop', stay)
    }
  }, [])

  const onWheel = (e: WheelEvent): void => {
    if (panel || draft) return
    wheel.current += e.deltaY
    const steps = Math.trunc(wheel.current / WHEEL_STEP)
    if (!steps) return
    wheel.current -= steps * WHEEL_STEP
    step(steps)
  }

  const middle = strip.height / 2
  const space = { above: middle - TOP + 20, below: middle }
  const reach = Math.ceil(middle / PITCH) + 1
  const visible = rows
    .slice(Math.max(0, at - reach), at + reach + 1)
    .map((row, i): Placed => ({ row, at: Math.max(0, at - reach) + i - at }))
  const cards = useFolding(visible)
  const unfoldedAt = visible.find((p) => p.row.key === unfolded)?.at ?? 0
  const hidden = !shown || panel !== null || draft !== null || !tracks.length
  const songCount = filtering ? countSongs(rows.length) : ''

  return (
    <StripContext value={strip}>
      <main
        className={`strip ${sliding ? 'sliding' : ''}`}
        data-side={side}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <button
          type="button"
          className="empty-space"
          tabIndex={-1}
          aria-label="Hide the songs"
          onClick={close}
        />

        {cards.map(({ row, at: offset, leaving }) => {
          const selected = !leaving && offset === 0
          const isSong = row.kind === 'song'
          const current = isSong
            ? row.track.id === playback.trackId
            : row.key === playback.contextKey && row.key !== open
          const where = place(
            offset * PITCH,
            { selected, indent: isSong, current, open: !hidden, side },
            space
          )
          if (leaving || hidden) where.opacity = 0
          // In the studio, the card itself moves to the top and shows every change.
          const working = shown && draft?.row === row.key && target !== null
          if (working) {
            where.x = side === 'right' ? -34 : 34
            where.y = STUDIO_TOP - 80 - (middle - CARD_H / 2)
            where.opacity = 1
          }
          const common = {
            place: where,
            side,
            height: strip.height,
            selected: selected || working,
            still: working,
            wait: sliding ? Math.abs(offset) * 26 : 0,
            onSelect: () => setFocus(row.key),
            onPick: () => pick(row)
          }
          if (!isSong) {
            return (
              <GroupCard
                key={row.key}
                {...common}
                group={working ? dressed(row.group, preview(target, draft.patch)) : row.group}
                onStudio={() => openStudio(row)}
                open={row.key === open}
                current={current}
                onPlay={() => {
                  const [first] = row.group.tracks
                  if (!first) return
                  mirage.dispatch({
                    type: 'play',
                    id: first.id,
                    context: row.group.tracks.map((t) => t.id),
                    contextKey: row.key
                  })
                }}
              />
            )
          }
          const unfolding = unfolded !== null && row.group?.key === unfolded
          return (
            <SongCard
              key={row.key}
              {...common}
              className={unfolding ? 'unfold' : ''}
              from={unfolding ? (unfoldedAt - offset) * PITCH : 0}
              track={working ? (preview(target, draft.patch) as Track) : row.track}
              current={current}
              playing={playback.playing}
              loved={user.loved.includes(row.track.id)}
              queued={playback.queue.includes(row.track.id)}
              away={row.track.id === out}
              onPull={(at) =>
                mirage.command({ type: 'horizon:pull', pull: { ...chosen(row), side, ...at } })
              }
              onMenu={() => setPanel({ menu: row.track, row: row.key })}
            />
          )
        })}

        <div
          className="find glass"
          data-open={(shown && !draft) || undefined}
          inert={draft !== null}
          style={{ [side]: MARGIN, top: MARGIN }}
        >
          <Behind style={{ [side]: -MARGIN, top: -MARGIN }} />
          <div className="tint" />
          <div className="edge" />
          <Icon name="search" />
          <input
            id="find"
            ref={search}
            type="text"
            aria-label="Find a song"
            placeholder="Type to find a song"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setPanel(null)
              if (!e.target.value.trim() && !lovedOnly) return clearFilter()
              setQuery(e.target.value)
              setFocus(null)
            }}
          />
          <span className="count" aria-live="polite">
            {songCount}
          </span>
          <button
            type="button"
            className="icon"
            aria-label="Only show loved songs"
            title="Loved songs"
            aria-pressed={lovedOnly}
            onClick={() => {
              setPanel(null)
              if (lovedOnly && !query.trim()) return clearFilter()
              setLovedOnly(!lovedOnly)
              setFocus(null)
            }}
          >
            <Heart on={lovedOnly} />
          </button>
          <button
            type="button"
            className="icon"
            aria-label="Settings"
            title="Settings"
            aria-pressed={panel === 'settings'}
            onClick={() => setPanel(panel === 'settings' ? null : 'settings')}
          >
            <Icon name="gear" />
          </button>
        </div>

        {shown && filtering && !rows.length && !panel && !draft && (
          <p className="nothing glass" style={{ [side]: MARGIN }}>
            <Behind style={{ [side]: -MARGIN, top: -(middle - 32) }} />
            <span className="tint" />
            <span className="edge" />
            <span className="words">
              {wanted.trim()
                ? `Nothing matches "${wanted.trim()}".`
                : 'No loved songs yet. Press the heart on a song to keep it here.'}
            </span>
          </p>
        )}
        {!tracks.length && !panel && <Empty side={side} open={shown} />}
        {panel === 'settings' && (
          <SettingsPanel side={side} open={shown} onClose={() => setPanel(null)} />
        )}
        {panel !== null && panel !== 'settings' && (
          <SongMenu
            side={side}
            open={shown}
            track={panel.menu}
            onBigView={() => {
              const row = rows.find((r) => r.key === panel.row)
              setPanel(null)
              if (row?.kind !== 'song') return
              // As if the card had been pulled from the middle of the list.
              const x = window.screenX + (side === 'right' ? strip.width - 160 : 160)
              const y = window.screenY + middle
              mirage.command({
                type: 'horizon:show',
                pull: { ...chosen(row), side, x, y, from: { x, y } }
              })
            }}
            onStudio={() => {
              const row = rows.find((r) => r.key === panel.row)
              if (row) openStudio(row)
            }}
            onClose={() => setPanel(null)}
          />
        )}
        {draft && target && (
          <Studio
            side={side}
            open={shown}
            target={target}
            draft={draft}
            onChange={(change) => setDraft({ ...draft, ...change })}
            onSave={saveStudio}
            onLeave={leaveStudio}
            onDiscard={closeStudio}
          />
        )}
      </main>
    </StripContext>
  )
}
