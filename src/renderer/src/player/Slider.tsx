import type { CSSProperties, PointerEvent as Press, ReactElement } from 'react'
import { knobAt, onKnob, partAt, slides } from '@shared/slide'

interface Props {
  label: string
  value: number
  max: number
  disabled?: boolean
  /** How far the player lets the pointer go before it moves along. */
  far(dx: number, dy: number): boolean
  onChange(value: number): void
}

/**
 * A slider that never changes by accident when the player is picked up by it. Only
 * its knob slides. A click on the line jumps there, but not before the button is up:
 * until then it may still turn out to be a drag, and that belongs to the player.
 */
export function Slider({ label, value, max, disabled, far, onChange }: Props): ReactElement {
  const part = max ? value / max : 0

  const onPointerDown = (down: Press<HTMLElement>): void => {
    if (down.button !== 0 || disabled) return
    const element = down.currentTarget
    const { x: left, width } = element.getBoundingClientRect()
    const held = onKnob(down.clientX - left, part, width)
    // The knob stays where it is under the pointer, instead of jumping to its middle.
    const beside = held ? down.clientX - left - knobAt(part, width) : 0
    let last = value
    let doing: 'nothing' | 'sliding' | 'dragging' = 'nothing'

    const go = (e: PointerEvent): void => {
      const next = Math.round(partAt(e.clientX - left - beside, width) * max)
      if (next !== last) onChange(next)
      last = next
    }
    const move = (e: PointerEvent): void => {
      // The button came up somewhere else.
      if (!(e.buttons & 1)) return stop()
      const dx = e.screenX - down.screenX
      const dy = e.screenY - down.screenY
      if (doing === 'nothing' && held && slides(dx, dy)) {
        doing = 'sliding'
        element.setPointerCapture(e.pointerId)
      } else if (doing === 'nothing' && far(dx, dy)) doing = 'dragging'
      if (doing !== 'sliding') return
      // This was here before the player's own listener, so the player never hears of it.
      e.stopImmediatePropagation()
      go(e)
    }
    const up = (e: PointerEvent): void => {
      stop()
      if (doing === 'nothing' && !held) go(e)
    }
    const stop = (): void => {
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', stop, true)
    }
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', stop, true)
  }

  return (
    <span className="slides" data-off={disabled || undefined} onPointerDown={onPointerDown}>
      {/* Only the keyboard and screen readers reach this. The mouse goes to the part around it. */}
      <input
        className="slider"
        type="range"
        aria-label={label}
        min={0}
        max={max}
        value={value}
        disabled={disabled}
        style={{ '--value': `${part * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </span>
  )
}
