import {
  memo,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
  type ReactNode
} from 'react'
import type { Place } from '@shared/carousel'
import { CARD_H } from '@shared/carousel'
import { clock, length, songs } from '@shared/format'
import { jacketTint } from '@shared/looks'
import type { Group } from '@shared/groups'
import type { Look, Pull, Side, Track } from '@shared/types'
import { groupArt, sliceOf, stripOf } from '../common/cover'
import { Heart, Icon } from '../common/icons'
import { useGrab } from '../common/use-grab'
import { Behind } from './glass'

const { mirage } = window

/** Part of a card that always hangs off the screen. */
const OFF = 60
export const CARD_W = 440
/** Width of the part where the jacket fades in. It is a bit less on the left, beside the text. */
export const ART = { left: 232, right: 250 }
/** The jacket sits inside the edge of the card. */
const ART_H = CARD_H - 2
const GROUP_TINT = '#7fa9b5'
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
  /** The card is being worked on in the studio: it shows, but does nothing. */
  still?: boolean
  /** Its copy is being pulled across the screen right now. */
  away?: boolean
  onSelect(): void
}

/** Shape of the jacket on a card, as width / height. */
export const artBox = (look: Look | undefined, side: Side): number =>
  (look?.fill ? CARD_W : ART[side]) / ART_H

/** Lets the shine follow the pointer. */
function follow(e: PointerEvent<HTMLElement>): void {
  const box = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--at', `${((e.clientX - box.x) / box.width) * 100}%`)
}

interface FrameProps extends CardProps {
  label: string
  title: string
  detail: ReactNode
  covers: string[]
  look?: Look
  tint: string
  current: boolean
  expanded?: boolean
  buttons: number
  actions: ReactNode
  onPick(): void
  onMenu?(): void
  /** Pulled towards the middle of the screen. `x` and `y` are the middle of the card. */
  onPull?(at: Pick<Pull, 'x' | 'y' | 'from'>): void
}

function Frame(props: FrameProps): ReactElement {
  const { place, side, height, selected, buttons, current, look, still } = props
  const right = side === 'right'
  // Pulled out of the list, instead of clicked.
  const onPull = still ? undefined : props.onPull
  const pull = useGrab({
    allows: (target) => !!onPull && !target.closest('.actions'),
    far: (dx, dy) => {
      const inwards = right ? -dx : dx
      return inwards >= 8 && inwards >= Math.abs(dy)
    },
    start: (element, from) => {
      const box = element.getBoundingClientRect()
      onPull?.({
        x: window.screenX + box.x + box.width / 2,
        y: window.screenY + box.y + box.height / 2,
        from
      })
    },
    end: () => mirage.command({ type: 'horizon:release' })
  })
  // How far this card is pushed towards its edge. Buttons and text make up for it.
  const pushed = right ? place.x : -place.x
  const actionsWidth = buttons * BUTTON + (buttons - 1) * BUTTON_GAP
  const actionsLeft = right ? CARD_W - OFF - 10 - actionsWidth - pushed : OFF + 10 + pushed
  const textLeft = right ? 20 : Math.max(206, OFF + 14 + pushed)
  const text = { left: textLeft, width: right ? 250 : CARD_W - 16 - textLeft }
  const besideButtons = right
    ? { left: 20, width: Math.max(60, Math.min(250, actionsLeft - 30)) }
    : { left: Math.max(textLeft, actionsLeft + actionsWidth + 12), width: 0 }
  if (!right) besideButtons.width = CARD_W - 16 - besideButtons.left
  const busy = still ? text : besideButtons

  // The blur stays longer than the card on top of it. Distant cards become plain
  // frosted glass first, so sharp text behind them never mixes with their title.
  const frost = Math.min(1, place.opacity * 2.2)
  const move = `translate(${place.x}px, ${place.y}px)`
  const stay = `translate(${-place.x}px, ${-place.y}px)`
  return (
    <div
      className={`card glass ${selected ? 'selected' : ''} ${props.away ? 'away' : ''} ${props.className ?? ''}`}
      data-side={side}
      style={
        {
          [side]: -OFF,
          width: CARD_W,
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
          '--busy-left': `${busy.left}px`,
          '--busy-width': `${busy.width}px`
        } as CSSProperties
      }
      data-fill={look?.fill || undefined}
      onContextMenu={still ? undefined : props.onMenu}
      {...pull}
      onPointerMove={look?.shine ? follow : undefined}
    >
      <Behind
        style={{
          [side]: OFF,
          top: -(height / 2 - CARD_H / 2),
          transform: stay
        }}
      />
      <div className="tint" />
      <div
        className="art"
        data-side={side}
        style={{ [side]: 0, width: look?.fill ? CARD_W : ART[side] }}
      >
        {props.covers.map((background, i) => (
          <span key={i} style={{ background }} />
        ))}
      </div>
      {look?.fill && <div className="veil" data-side={side} />}
      {look?.shine && <div className="shine" />}
      <button
        type="button"
        className="hit"
        aria-label={props.label}
        aria-expanded={props.expanded}
        aria-current={current || undefined}
        disabled={still}
        onClick={props.onPick}
        onFocus={(e) => e.target.matches(':focus-visible') && props.onSelect()}
      />
      <div className="text">
        <div className="words">
          <div className="cut name">{props.title}</div>
          <div className="detail">{props.detail}</div>
        </div>
      </div>
      {!still && (
        <div className="actions" style={{ left: actionsLeft }}>
          {props.actions}
        </div>
      )}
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
    onPull(at: Pick<Pull, 'x' | 'y' | 'from'>): void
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
      covers={[stripOf(track, artBox(track, props.side))]}
      look={track}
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
    onStudio(): void
  }
): ReactElement {
  const { group, open } = props
  const [deleting, setDeleting] = useState(false)
  const id = group.playlistId
  const total = group.tracks.reduce((sum, t) => sum + t.duration, 0)

  if (id && deleting) {
    return (
      <Frame
        {...props}
        className={`${props.className ?? ''} asking`}
        label={group.name}
        title={`Delete "${group.name}"?`}
        detail="The songs stay in your library"
        covers={[]}
        tint={GROUP_TINT}
        buttons={2}
        onPick={() => setDeleting(false)}
        actions={
          <>
            <button
              type="button"
              className="icon solid"
              aria-label="Delete playlist"
              title="Delete"
              onClick={() => mirage.user({ type: 'playlist:delete', id })}
            >
              <Icon name="check" />
            </button>
            <button
              type="button"
              className="icon solid"
              aria-label="Cancel"
              title="Cancel"
              onClick={() => setDeleting(false)}
            >
              <Icon name="close" />
            </button>
          </>
        }
      />
    )
  }

  const { look } = group
  const box = artBox(look, props.side)
  const own = groupArt(look, box)
  const some = own ? [] : spread(group.tracks)
  return (
    <Frame
      {...props}
      look={look}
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
      covers={own ? [own] : some.map((t) => sliceOf(t, box / some.length))}
      tint={look?.tint ?? (look?.jacket ? jacketTint(look.jacket) : GROUP_TINT)}
      expanded={open}
      buttons={id ? 3 : 2}
      actions={
        <>
          <button
            type="button"
            className="icon solid"
            aria-label={`Open ${group.name} in the studio`}
            title="Studio"
            onClick={props.onStudio}
          >
            <Icon name="brush" />
          </button>
          {id && (
            <button
              type="button"
              className="icon solid"
              aria-label={`Delete ${group.name}`}
              title="Delete"
              onClick={() => setDeleting(true)}
            >
              <Icon name="bin" />
            </button>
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
    const key = t.jacket ? JSON.stringify(t.jacket) : t.cover ? `${t.album}/${t.tint}` : t.id
    return !seen.has(key) && seen.add(key)
  })
  const step = Math.max(1, different.length / 5)
  return Array.from(
    { length: Math.min(5, different.length) },
    (_, i) => different[Math.floor(i * step)]!
  )
}
