import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement
} from 'react'
import type { Side } from '@shared/types'
import { Backdrop, shade } from '../common/backdrop'

const DETAIL = 4
/** Some time after the start, when Mirage has nothing else to do. */
const REHEARSE_MS = 1600
/** The cards are in place after this long. */
const SLID_MS = 750
/** The cards are gone after this long. */
const GONE_MS = 450

export interface Strip {
  backdrop: Backdrop
  width: number
  height: number
}

export const StripContext = createContext<Strip | null>(null)

const here = (strip: Strip): { x: number; y: number; width: number; height: number } => ({
  x: window.screenX,
  y: window.screenY,
  width: strip.width,
  height: strip.height
})

/** Captures the screen only while the songs are open. */
export function useStrip(
  open: boolean,
  live: boolean,
  displayId: number,
  side: Side,
  darkness: number
): Strip {
  const [backdrop] = useState(() => new Backdrop(6))
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })

  useEffect(() => {
    const onResize = (): void => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // The very first capture takes Windows long enough to make the cards stutter. So get it
  // over with before anyone looks. Whoever is faster than that sees the cards arrive first.
  const first = useRef(true)
  useEffect(() => {
    if (open || !live || !first.current) return
    const timer = window.setTimeout(() => {
      first.current = false
      backdrop.rehearse(displayId)
    }, REHEARSE_MS)
    return () => window.clearTimeout(timer)
  }, [backdrop, open, live, displayId])

  useEffect(() => {
    const start = (): void => {
      first.current = false
      void backdrop.start(displayId)
    }
    const timer =
      open && live
        ? window.setTimeout(start, first.current ? SLID_MS : 0)
        : // Keep the last picture while the cards slide out.
          window.setTimeout(() => backdrop.stop(), live ? GONE_MS : 0)
    return () => window.clearTimeout(timer)
  }, [backdrop, open, live, displayId])
  useEffect(() => () => backdrop.stop(), [backdrop])

  useEffect(() => {
    let last = 0
    const adapt = (): void => {
      if (performance.now() - last < 600) return
      last = performance.now()
      const brightness = backdrop.brightness(here({ backdrop, ...size }))
      document.documentElement.style.setProperty(
        '--shade',
        `${shade(darkness, brightness, backdrop.ready)}%`
      )
    }
    adapt()
    return backdrop.onFrame(adapt)
  }, [backdrop, size, darkness, live])

  // A new one makes every card draw again. On the other side of the screen, they have to.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => ({ backdrop, ...size }), [backdrop, size, side])
}

/**
 * The picture behind one shape. It is as big as the whole window and always
 * stays in place on the screen, while the shape moves over it like a window
 * pane. `style` has to undo the position of the shape.
 */
export function Behind({ style }: { style: CSSProperties }): ReactElement | null {
  const strip = useContext(StripContext)
  const canvas = useRef<HTMLCanvasElement>(null)

  const draw = useCallback(() => {
    if (!strip || !canvas.current) return
    strip.backdrop.draw(canvas.current, here(strip))
    canvas.current.style.opacity = strip.backdrop.ready ? '1' : '0'
  }, [strip])

  // Not each time the card moves: that is all the time, and the picture is still the same.
  useLayoutEffect(draw, [draw])
  useEffect(() => strip?.backdrop.onFrame(draw), [strip, draw])

  if (!strip) return null
  return (
    <canvas
      ref={canvas}
      className="behind"
      width={Math.round(strip.width / DETAIL)}
      height={Math.round(strip.height / DETAIL)}
      style={{ width: strip.width, height: strip.height, ...style }}
    />
  )
}
