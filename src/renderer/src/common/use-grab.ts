import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { isClick } from '@shared/press'

export interface Grip {
  x: number
  y: number
}

interface Options {
  /** False for the parts that have something better to do with a press. */
  allows(target: Element): boolean
  /** How far the pointer has to go, and in which direction, before this is more than a click. */
  far(dx: number, dy: number): boolean
  /** It began. `from` is where the button went down, on the screen. */
  start(element: HTMLElement, from: Grip): void
  end(): void
}

export interface GrabEvents {
  onPointerDown(e: ReactPointerEvent<HTMLElement>): void
  onClickCapture(e: { stopPropagation(): void; preventDefault(): void }): void
}

/**
 * Picking something up, as opposed to clicking it. From the press on, this follows
 * the pointer everywhere: a quick flick can be off the element, or off the window,
 * before the first movement arrives.
 */
export function useGrab(options: Options): GrabEvents {
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })
  const letGo = useRef<() => void>(() => {})
  const justMoved = useRef(false)
  useEffect(() => () => letGo.current(), [])

  return {
    onPointerDown: (down) => {
      letGo.current()
      if (down.button !== 0 || !latest.current.allows(down.target as Element)) return
      const element = down.currentTarget
      const from = { x: down.screenX, y: down.screenY }
      const onButton = (down.target as Element).closest('button') !== null
      let moving = false

      const move = (e: PointerEvent): void => {
        const dx = e.screenX - from.x
        const dy = e.screenY - from.y
        // The button came up somewhere else. The pointer is only passing by.
        if (!(e.buttons & 1)) stop()
        // Most presses on a button are meant for it, also when the hand isn't quite still.
        else if (!moving && !(onButton && isClick(dx, dy)) && latest.current.far(dx, dy)) {
          moving = true
          // Keeps everything else from reacting to the pointer until it is put down.
          element.setPointerCapture(e.pointerId)
          latest.current.start(element, from)
        }
      }
      const stop = (): void => {
        window.removeEventListener('pointermove', move, true)
        window.removeEventListener('pointerup', stop, true)
        window.removeEventListener('pointercancel', stop, true)
        letGo.current = () => {}
        if (!moving) return
        moving = false
        // The button under the pointer must not take the end of this for a click.
        justMoved.current = true
        window.setTimeout(() => (justMoved.current = false), 80)
        latest.current.end()
      }
      letGo.current = stop
      window.addEventListener('pointermove', move, true)
      window.addEventListener('pointerup', stop, true)
      window.addEventListener('pointercancel', stop, true)
    },
    onClickCapture: (e) => {
      if (!justMoved.current) return
      e.stopPropagation()
      e.preventDefault()
    }
  }
}
