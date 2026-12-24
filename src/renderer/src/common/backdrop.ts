/**
 * The live glass.
 *
 * A web page can't blur what is behind its own window, and the blur Windows
 * offers turns into a flat colour whenever a window isn't focused, which for
 * this app is nearly always. So Mirage takes a small, slow video of the screen,
 * blurs it, and draws the right piece of it inside each glass shape. Nothing is
 * stored, and frames only arrive when something on the screen changes.
 */

const WIDTH = 480
const BLUR = 6
/** Long enough for a first picture. */
const REHEARSAL_MS = 900

interface Area {
  x: number
  y: number
  width: number
  height: number
}

/** Chromium's own constraints for screen capture. They are missing from the DOM types. */
function captureConstraints(sourceId: string, fps: number): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      mandatory: {
        chromeMediaSource: 'desktop',
        chromeMediaSourceId: sourceId,
        maxWidth: WIDTH * 2,
        maxHeight: WIDTH * 2,
        maxFrameRate: fps
      }
    } as unknown as MediaTrackConstraints
  }
}

export class Backdrop {
  private readonly video = document.createElement('video')
  private readonly frame = document.createElement('canvas')
  private readonly probe = document.createElement('canvas')
  private readonly listeners = new Set<() => void>()
  private stream: MediaStream | null = null
  private screen: Area | null = null
  private run = 0
  /** False until the first frame is in, and whenever capturing isn't possible. */
  ready = false

  constructor(private readonly fps: number) {
    this.video.muted = true
    this.probe.width = this.probe.height = 6
  }

  async start(displayId: number): Promise<void> {
    this.stop()
    const run = ++this.run
    try {
      const source = await window.mirage.screenSource(displayId)
      if (!source || run !== this.run) return
      const stream = await navigator.mediaDevices.getUserMedia(
        captureConstraints(source.id, this.fps)
      )
      if (run !== this.run) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = stream
      this.screen = source.bounds
      this.frame.width = WIDTH
      this.frame.height = Math.round((WIDTH * source.bounds.height) / source.bounds.width)
      this.video.srcObject = stream
      await this.video.play()
      this.next(run)
    } catch (error) {
      console.warn('Live glass is not available, using a plain tint', error)
    }
  }

  /** Captures for a moment, only so that the next start is quick. */
  rehearse(displayId: number): void {
    void this.start(displayId)
    const run = this.run
    window.setTimeout(() => run === this.run && this.stop(), REHEARSAL_MS)
  }

  stop(): void {
    this.run++
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.video.srcObject = null
    if (this.ready) {
      this.ready = false
      this.notify()
    }
  }

  onFrame(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Fills a canvas with what is behind `area`, given in screen coordinates. */
  draw(canvas: HTMLCanvasElement, area: Area): void {
    const context = canvas.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, canvas.width, canvas.height)
    if (!this.ready || !this.screen) return
    const scale = WIDTH / this.screen.width
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      this.frame,
      (area.x - this.screen.x) * scale,
      (area.y - this.screen.y) * scale,
      area.width * scale,
      area.height * scale,
      0,
      0,
      canvas.width,
      canvas.height
    )
  }

  /** How bright the screen is behind `area`, from 0 to 1. */
  brightness(area: Area): number {
    // The first call to getContext decides how a canvas is stored.
    const context = this.probe.getContext('2d', { willReadFrequently: true })
    if (!this.ready || !context) return 0.5
    this.draw(this.probe, area)
    const pixels = context.getImageData(0, 0, 6, 6).data
    let sum = 0
    let count = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue
      sum += 0.2126 * pixels[i]! + 0.7152 * pixels[i + 1]! + 0.0722 * pixels[i + 2]!
      count++
    }
    return count ? sum / count / 255 : 0.5
  }

  private next(run: number): void {
    this.video.requestVideoFrameCallback(() => {
      if (run !== this.run) return
      this.blur()
      this.ready = true
      this.notify()
      this.next(run)
    })
  }

  private blur(): void {
    const context = this.frame.getContext('2d')
    if (!context) return
    const { width, height } = this.frame
    // The plain picture goes first: a blur alone fades out at the edges of the
    // screen, which is exactly where the player lives.
    context.filter = 'none'
    context.drawImage(this.video, 0, 0, width, height)
    context.filter = `blur(${BLUR}px) saturate(1.5)`
    context.drawImage(this.video, 0, 0, width, height)
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }
}

/**
 * How dark the glass has to be, in percent. It gets darker over bright windows
 * so white text stays readable, and darker still when there is no blur.
 */
export function shade(darkness: number, brightness: number, live: boolean): number {
  return Math.min(94, darkness + (live ? Math.max(0, brightness - 0.35) * 34 : 22))
}
