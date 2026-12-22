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
import { PITCH, place } from '@shared/carousel'
import { songs as countSongs } from '@shared/format'
import { buildGroups, searchTracks } from '@shared/groups'
import type { Track } from '@shared/types'
import { useApp } from '../common/app-state'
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

export function Songs(): ReactElement {
  const { library, playback, user, settings, ui } = useApp()
  const { tracks } = library
  const side = ui.songsSide

  const [query, setQuery] = useState('')
  const [lovedOnly, setLovedOnly] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [unfolded, setUnfolded] = useState<string | null>(null)
  const [panel, setPanel] = useState<'settings' | { menu: Track } | null>(null)
  /** Follows `ui.songsOpen` a moment later, so the cards are in place before they slide in. */
  const [shown, setShown] = useState(false)
  const [sliding, setSliding] = useState(false)
  const search = useRef<HTMLInputElement>(null)
  const wheel = useRef(0)

  const strip = useStrip(ui.songsOpen, settings.liveGlass, ui.displayId, settings.darkness)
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
  const reveal = (id: string | null): void => {
    const group =
      groups.find((g) => g.key === playback.contextKey && g.tracks.some((t) => t.id === id)) ??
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
    setQuery('')
    setLovedOnly(false)
    setPanel(null)
    reveal(playback.trackId)
    search.current?.focus({ preventScroll: true })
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
    if (row?.kind === 'song' && row.track.id === last) {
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

  const play = (row: Row & { kind: 'song' }): void => {
    setFocus(row.key)
    const list = row.group?.tracks ?? rows.flatMap((r) => (r.kind === 'song' ? r.track : []))
    mirage.dispatch({
      type: 'play',
      id: row.track.id,
      context: list.map((t) => t.id),
      contextKey: row.group?.key ?? 'found'
    })
  }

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

  const close = (): void => mirage.command({ type: 'songs', open: false })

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
      if (panel) setPanel(null)
      else if (query || lovedOnly) clearFilter()
      else close()
    } else if (panel || typing) return
    else if (steps[e.key]) {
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
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const onWheel = (e: WheelEvent): void => {
    if (panel) return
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
  const hidden = !shown || panel !== null || !tracks.length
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
          const common = {
            place: where,
            side,
            height: strip.height,
            selected,
            wait: sliding ? Math.abs(offset) * 26 : 0,
            onSelect: () => setFocus(row.key),
            onPick: () => pick(row)
          }
          if (!isSong) {
            return (
              <GroupCard
                key={row.key}
                {...common}
                group={row.group}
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
              track={row.track}
              current={current}
              playing={playback.playing}
              loved={user.loved.includes(row.track.id)}
              queued={playback.queue.includes(row.track.id)}
              onMenu={() => setPanel({ menu: row.track })}
            />
          )
        })}

        <div
          className="find glass"
          data-open={shown || undefined}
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

        {shown && filtering && !rows.length && !panel && (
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
          <SongMenu side={side} open={shown} track={panel.menu} onClose={() => setPanel(null)} />
        )}
      </main>
    </StripContext>
  )
}
