import { memo, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import type { Place } from '@shared/carousel'
import { CARD_H } from '@shared/carousel'
import { clock, length, songs } from '@shared/format'
import type { Group } from '@shared/groups'
import type { Side, Track } from '@shared/types'
import { coverOf } from '../common/cover'
import { Heart, Icon } from '../common/icons'
import { Behind } from './glass'

const { mirage } = window

/** Part of a card that always hangs off the screen. */
const OFF = 60
const WIDTH = 440
const ART = 250
const BUTTON = 36
const BUTTON_GAP = 6

export interface CardProps {
  place: Place
  side: Side
  height: number
  selected: boolean
  /** Milliseconds this card waits when the list opens or closes. */
  wait: number
  className?: string
  /** Where a card starts when its group opens, in pixels from its own place. */
  from?: number
  onSelect(): void
}

interface FrameProps extends CardProps {
  label: string
  title: string
  detail: ReactNode
  covers: string[]
  tint: string
  current: boolean
  expanded?: boolean
  buttons: number
  actions: ReactNode
  onPick(): void
  onMenu?(): void
}

function Frame(props: FrameProps): ReactElement {
  const { place, side, height, selected, buttons, current } = props
  const right = side === 'right'
  // How far this card is pushed towards its edge. Buttons and text make up for it.
  const pushed = right ? place.x : -place.x
  const actionsWidth = buttons * BUTTON + (buttons - 1) * BUTTON_GAP
  const actionsLeft = right ? WIDTH - OFF - 10 - actionsWidth - pushed : OFF + 10 + pushed
  const textLeft = right ? 20 : Math.max(206, OFF + 14 + pushed)
  const text = { left: textLeft, width: right ? 250 : WIDTH - 16 - textLeft }
  const besideButtons = right
    ? { left: 20, width: Math.max(60, Math.min(250, actionsLeft - 30)) }
    : { left: Math.max(textLeft, actionsLeft + actionsWidth + 12), width: 0 }
  if (!right) besideButtons.width = WIDTH - 16 - besideButtons.left

  // The blur stays longer than the card on top of it. Distant cards become plain
  // frosted glass first, so sharp text behind them never mixes with their title.
  const frost = Math.min(1, place.opacity * 2.2)
  const move = `translate(${place.x}px, ${place.y}px)`
  const stay = `translate(${-place.x}px, ${-place.y}px)`
  return (
    <div
      className={`card glass ${selected ? 'selected' : ''} ${props.className ?? ''}`}
      style={
        {
          [side]: -OFF,
          width: WIDTH,
          height: CARD_H,
          transform: move,
          opacity: frost,
          '--ink': frost ? place.opacity / frost : 0,
          visibility: place.opacity > 0.01 ? 'visible' : 'hidden',
          zIndex: selected ? 60 : Math.max(1, 40 - Math.abs(Math.round(place.y / 60))),
          '--wait': `${props.wait}ms`,
          '--from': `${props.from ?? 0}px`,
          '--tint': props.tint,
          '--mix': selected || current ? '42%' : '24%',
          '--text-left': `${text.left}px`,
          '--text-width': `${text.width}px`,
          '--busy-left': `${besideButtons.left}px`,
          '--busy-width': `${besideButtons.width}px`
        } as CSSProperties
      }
      onContextMenu={props.onMenu}
    >
      <Behind
        style={{
          [side]: OFF,
          top: -(height / 2 - CARD_H / 2),
          transform: stay
        }}
      />
      <div className="tint" />
      <div className="art" data-side={side} style={{ [side]: 0, width: right ? ART : 232 }}>
        {props.covers.map((background, i) => (
          <span key={i} style={{ background }} />
        ))}
      </div>
      <button
        type="button"
        className="hit"
        aria-label={props.label}
        aria-expanded={props.expanded}
        aria-current={current || undefined}
        onClick={props.onPick}
        onFocus={(e) => e.target.matches(':focus-visible') && props.onSelect()}
      />
      <div className="text">
        <div className="words">
          <div className="cut name">{props.title}</div>
          <div className="detail">{props.detail}</div>
        </div>
      </div>
      <div className="actions" style={{ left: actionsLeft }}>
        {props.actions}
      </div>
      <div className="edge" />
    </div>
  )
}

export const SongCard = memo(function SongCard(
  props: CardProps & {
    track: Track
    current: boolean
    playing: boolean
    loved: boolean
    queued: boolean
    onPick(): void
    onMenu(): void
  }
): ReactElement {
  const { track, current, playing, loved, queued } = props
  return (
    <Frame
      {...props}
      label={`Play ${track.title} by ${track.artist}`}
      title={track.title}
      detail={
        <>
          {current && (
            <span className={`bars ${playing ? '' : 'still'}`} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
          <span className="cut">
            {track.artist}
            {track.duration > 0 && `, ${clock(track.duration)}`}
          </span>
        </>
      }
      covers={[coverOf(track)]}
      tint={track.tint}
      buttons={3}
      actions={
        <>
          <button
            type="button"
            className="icon solid"
            aria-label={loved ? 'Remove from loved songs' : 'Love this song'}
            title="Love"
            onClick={() => mirage.user({ type: 'love', id: track.id })}
          >
            <Heart on={loved} />
          </button>
          <button
            type="button"
            className="icon solid"
            aria-label={queued ? 'Remove from up next' : 'Play next'}
            title={queued ? 'Remove from up next' : 'Play next'}
            onClick={() => mirage.dispatch({ type: 'queue', id: track.id })}
          >
            <Icon name={queued ? 'check' : 'queue'} />
          </button>
          <button
            type="button"
            className="icon solid"
            aria-label="Playlists and more"
            title="Playlists and more"
            onClick={props.onMenu}
          >
            <Icon name="more" />
          </button>
        </>
      }
    />
  )
})

export const GroupCard = memo(function GroupCard(
  props: CardProps & {
    group: Group
    open: boolean
    current: boolean
    onPick(): void
    onPlay(): void
  }
): ReactElement {
  const { group, open } = props
  const [mode, setMode] = useState<'normal' | 'rename' | 'delete'>('normal')
  const id = group.playlistId
  const total = group.tracks.reduce((sum, t) => sum + t.duration, 0)

  if (id && mode !== 'normal') {
    return (
      <Frame
        {...props}
        className={`${props.className ?? ''} asking`}
        label={group.name}
        title={mode === 'delete' ? `Delete "${group.name}"?` : ''}
        detail={
          mode === 'delete' ? (
            'The songs stay in your library'
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const name = String(new FormData(e.currentTarget).get('name'))
                mirage.user({ type: 'playlist:rename', id, name })
                setMode('normal')
              }}
            >
              <input
                name="name"
                className="field"
                aria-label="Playlist name"
                autoFocus
                defaultValue={group.name}
                maxLength={60}
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => {
                  e.stopPropagation()
                  if (e.key === 'Escape') setMode('normal')
                }}
              />
            </form>
          )
        }
        covers={[]}
        tint="#7fa9b5"
        buttons={mode === 'delete' ? 2 : 1}
        onPick={() => setMode('normal')}
        actions={
          <>
            {mode === 'delete' && (
              <button
                type="button"
                className="icon solid"
                aria-label="Delete playlist"
                title="Delete"
                onClick={() => mirage.user({ type: 'playlist:delete', id })}
              >
                <Icon name="check" />
              </button>
            )}
            <button
              type="button"
              className="icon solid"
              aria-label="Cancel"
              title="Cancel"
              onClick={() => setMode('normal')}
            >
              <Icon name="close" />
            </button>
          </>
        }
      />
    )
  }

  return (
    <Frame
      {...props}
      label={`${open ? 'Close' : 'Open'} ${group.name}`}
      title={group.name}
      detail={
        <>
          <span className={`turn ${open ? 'open' : ''}`}>
            <Icon name="chevron" size={14} />
          </span>
          <span className="cut">
            {group.tracks.length
              ? `${songs(group.tracks.length)}, ${length(total)}`
              : 'No songs yet'}
          </span>
        </>
      }
      covers={spread(group.tracks).map(coverOf)}
      tint="#7fa9b5"
      expanded={open}
      buttons={id ? 3 : 1}
      actions={
        <>
          {id && (
            <>
              <button
                type="button"
                className="icon solid"
                aria-label={`Rename ${group.name}`}
                title="Rename"
                onClick={() => setMode('rename')}
              >
                <Icon name="pencil" />
              </button>
              <button
                type="button"
                className="icon solid"
                aria-label={`Delete ${group.name}`}
                title="Delete"
                onClick={() => setMode('delete')}
              >
                <Icon name="bin" />
              </button>
            </>
          )}
          <button
            type="button"
            className="icon solid"
            aria-label={`Play ${group.name}`}
            title="Play"
            disabled={!group.tracks.length}
            onClick={props.onPlay}
          >
            <Icon name="play" />
          </button>
        </>
      }
    />
  )
})

/** Up to five songs from all over the list, so the covers say something about it. */
function spread(tracks: Track[]): Track[] {
  const seen = new Set<string>()
  const different = tracks.filter((t) => {
    const key = t.cover ? `${t.album}/${t.tint}` : t.id
    return !seen.has(key) && seen.add(key)
  })
  const step = Math.max(1, different.length / 5)
  return Array.from(
    { length: Math.min(5, different.length) },
    (_, i) => different[Math.floor(i * step)]!
  )
}
