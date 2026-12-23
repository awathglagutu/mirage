import { useEffect, useState, type CSSProperties, type ReactElement, type WheelEvent } from 'react'
import { CARD_H } from '@shared/carousel'
import { clampScale, fitScale, HORIZON_WINDOW, PANE, paneSize } from '@shared/horizon'
import type { Track } from '@shared/types'
import { useApp, useTrackMap, useTracks } from '../common/app-state'
import { stripOf } from '../common/cover'
import { Icon } from '../common/icons'
import { useGrab } from '../common/use-grab'
import { ART, artBox, CARD_W } from '../songs/Card'
import { Controls, Drop } from './Controls'
import { SongClock } from './song-clock'
import { usePicture } from './use-picture'

const { mirage } = window
/** The blurred screen behind the glass is drawn at a quarter of its size. */
const DETAIL = 4
/** Pixels on each side of the jacket, enough for the largest size on a sharp screen. */
const JACKET = 512
const SKIP = 5

export function Horizon(): ReactElement {
  const { playback, settings, horizon, ui } = useApp()
  const tracks = useTrackMap(useTracks())
  const { phase, side } = horizon
  const big = phase === 'loose' || phase === 'open'
  const alive = phase !== 'hidden'

  const playing = playback.trackId ? tracks.get(playback.trackId) : undefined
  const pulled = horizon.trackId ? tracks.get(horizon.trackId) : undefined
  const track = big || phase === 'closing' ? (playing ?? pulled) : (pulled ?? playing)

  const area = { x: 0, y: 0, width: screen.availWidth, height: screen.availHeight }
  const scale = fitScale(area, settings.horizonScale)
  const pane = paneSize(scale)

  const [time] = useState(() => new SongClock())
  const picture = usePicture({
    alive,
    big,
    track: playing,
    playing: playback.playing,
    pane,
    time
  })
  // The glass can be picked up anywhere. The main process moves the window.
  const drag = useGrab({
    allows: (target) => phase === 'open' && !target.closest('button, input, .volume'),
    far: (dx, dy) => Math.hypot(dx, dy) >= 4,
    start: (_, from) => mirage.command({ type: 'horizon:drag', phase: 'start', from }),
    end: () => mirage.command({ type: 'horizon:drag', phase: 'end' })
  })
  useKeys(time, playback.playing)

  const onWheel = (e: WheelEvent): void => {
    if (phase !== 'open') return
    mirage.settings({ horizonScale: clampScale(scale * (e.deltaY < 0 ? 1.05 : 1 / 1.05)) })
  }

  return (
    <div
      className="horizon"
      data-phase={phase}
      data-side={side}
      style={
        {
          '--pane-w': `${pane.width}px`,
          '--pane-h': `${pane.height}px`,
          '--scale': scale,
          // Text never gets smaller than it is at 85%, however small the glass.
          '--text': Math.max(1, 0.85 / scale),
          '--tint': track?.tint
        } as CSSProperties
      }
    >
      <div ref={picture.halo} className="halo">
        <div className="aura" />
        <div className="aura second" />
      </div>
      <div
        ref={picture.piece}
        className="piece glass"
        role="group"
        aria-label={track ? `Horizon, playing ${track.title} by ${track.artist}` : 'Horizon'}
        style={{ width: big ? pane.width : CARD_W, height: big ? pane.height : CARD_H }}
        onWheel={onWheel}
        {...drag}
      >
        <canvas
          ref={picture.behind}
          className="behind"
          width={Math.round(HORIZON_WINDOW.width / DETAIL)}
          height={Math.round(HORIZON_WINDOW.height / DETAIL)}
          style={{ width: HORIZON_WINDOW.width, height: HORIZON_WINDOW.height }}
        />
        <div className="tint" />
        <canvas ref={picture.scene} className="scene" />
        {track && <Face track={track} side={side} />}
        <div
          ref={picture.front}
          className="front"
          data-plain={picture.plain || undefined}
          data-paused={!playback.playing || undefined}
          style={PANE}
          inert={!big}
        >
          <div className="sky">
            <div ref={picture.stand} className="stand">
              <div className="slab" data-lens="slab" />
              <canvas ref={picture.jacket} className="jacket" width={JACKET} height={JACKET} />
            </div>
          </div>
          <Controls track={playing} time={time} />
          <Drop
            className="corner left"
            label={ui.songsOpen ? 'Hide the songs' : 'Show the songs'}
            onClick={() => mirage.command({ type: 'songs' })}
          >
            <Icon name="queue" size={18} />
          </Drop>
          <Drop
            className="corner right"
            label="Close Horizon"
            onClick={() => mirage.command({ type: 'horizon:close' })}
          >
            <Icon name="close" size={18} />
          </Drop>
          <div className="hint">Scroll to resize. Drag to an edge to close.</div>
        </div>
        <div className="edge" />
      </div>
    </div>
  )
}

/** The card as it was in the list. It is what gets pulled, and what the glass turns back into. */
function Face({ track, side }: { track: Track; side: 'left' | 'right' }): ReactElement {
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

function useKeys(time: SongClock, playing: boolean): void {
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
