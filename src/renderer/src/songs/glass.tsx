import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement
} from 'react'
import { Backdrop, shade } from '../common/backdrop'

const DETAIL = 4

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
export function useStrip(open: boolean, live: boolean, displayId: number, darkness: number): Strip {
  const [backdrop] = useState(() => new Backdrop(6))
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })

  useEffect(() => {
    const onResize = (): void => setSize({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (open && live) void backdrop.start(displayId)
    // Keep the last picture while the cards slide out.
    else window.setTimeout(() => backdrop.stop(), 450)
    return () => backdrop.stop()
  }, [backdrop, open, live, displayId])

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

  return { backdrop, ...size }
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

  useLayoutEffect(draw)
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
