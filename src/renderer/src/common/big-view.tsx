import { useEffect, type ReactElement } from 'react'
import type { Track } from '@shared/types'
import { ART, artBox, CARD_W } from '../songs/Card'
import { useApp } from './app-state'
import { stripOf } from './cover'
import type { SongClock } from './song-clock'

/** What both looks of the big view have in common. */

const { mirage } = window
const SKIP = 5

/** The card as it was in the list. It is what gets pulled, and what the glass grows out of. */
export function Face({ track, side }: { track: Track; side: 'left' | 'right' }): ReactElement {
  const right = side === 'right'
  return (
    <div className="face card" data-fill={track.fill || undefined}>
      <div
        className="art"
        data-side={side}
        style={{ [side]: 0, width: track.fill ? CARD_W : ART[side] }}
      >
        <span style={{ background: stripOf(track, artBox(track, side)) }} />
      </div>
      {track.fill && <div className="veil" data-side={side} />}
      <div className="face-text" style={right ? { left: 20 } : { right: 16, width: 218 }}>
        <div className="cut name">{track.title}</div>
        <div className="cut detail">{track.artist}</div>
      </div>
    </div>
  )
}

/** The keyboard while the big view has the focus. */
export function useKeys(time: SongClock, playing: boolean): void {
  const { settings } = useApp()
  const { volume } = settings
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const target = e.target as Element
      const skip = (by: number): void => {
        const to = Math.max(0, time.seconds(playing) + by)
        time.jump(to)
        mirage.control({ type: 'seek', to })
      }
      const louder = (by: number): void =>
        mirage.settings({ volume: Math.max(0, Math.min(100, volume + by)) })
      // Someone who walks through the buttons with Tab presses them with the space bar.
      if (e.key === ' ' && target.matches('button:focus-visible')) return
      if (e.key === 'Escape') mirage.command({ type: 'horizon:close' })
      else if (e.key === ' ') mirage.dispatch({ type: 'toggle' })
      else if (target.matches('input:focus-visible')) return
      else if (e.key === 'ArrowLeft') skip(-SKIP)
      else if (e.key === 'ArrowRight') skip(SKIP)
      else if (e.key === 'ArrowUp') louder(4)
      else if (e.key === 'ArrowDown') louder(-4)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [time, playing, volume])
}
