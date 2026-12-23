import { toRgb } from '@shared/colour'
import { BANDS } from '@shared/sound'
import type { Palette } from '@shared/types'
import { compile } from '../common/gl'
import type { Sleeve } from '../common/jacket'
import { approach } from '../common/motion'
import { CUT_PIECES, FRAGMENT, KIND, STYLE, VERTEX } from './shader'

/** Pixels on each side of a cover. Enough for the largest jacket on a sharp screen. */
export const COVER = 640
/** Covers that are kept. Seven show at once, and up to three more while the row moves. */
const LAYERS = 12
const MOST = 64
const NUMBERS = 12

const SHARPEST = 1.5
const SOFTEST = 0.5
const SLOW_FRAME = 1 / 40

/** A slanted box. Middle, half the width along the slant and half the height, in pixels. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** How a piece of glass is being used. Everything runs from 0 to 1. */
export interface Feeling {
  over: number
  pressed: number
  on: number
  focus: number
}

interface Kept {
  layer: number
  /** What the cover looked like when it was kept. */
  look: string
  palette: Palette
  /** Fades in once it is there. */
  shown: number
  used: number
}

/** What is the same for all pieces in one frame. */
export interface Air {
  scale: number
  lean: number
  bass: number
  smoke: number
  apart: number
  glint: number
  slide: Float32Array
  levels: Float32Array
}

/** Draws the pieces. It knows nothing about songs or buttons, only boxes, covers and glass. */
export class Scene {
  private readonly gl: WebGL2RenderingContext
  private readonly program: WebGLProgram
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>()
  private readonly pieces = new Float32Array(MOST * NUMBERS)
  private count = 0
  private readonly buffer: WebGLBuffer
  private readonly behind: WebGLTexture
  private readonly art: WebGLTexture
  private readonly kept = new Map<string, Kept>()
  private frame = 0
  private quality = 1
  private pace = { time: 0, frames: 0 }
  private readonly colours = [
    [255, 255, 255],
    [90, 90, 90],
    [20, 20, 26]
  ]
  private coloured = false
  private lamp: Box = { x: 0, y: 0, w: 1, h: 1 }
  private lampOn = 0

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: { width: number; height: number }
  ) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      powerPreference: 'low-power'
    })
    if (!gl) throw new Error('WebGL is not available')
    this.gl = gl
    this.program = gl.createProgram()
    gl.attachShader(this.program, compile(gl, gl.VERTEX_SHADER, VERTEX))
    gl.attachShader(this.program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT))
    gl.linkProgram(this.program)
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(this.program) ?? 'The shader does not link')
    }
    gl.useProgram(this.program)

    // One tile, drawn once for every piece.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    const tile = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])
    gl.bufferData(gl.ARRAY_BUFFER, tile, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.pieces.byteLength, gl.DYNAMIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i + 1)
      gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, NUMBERS * 4, i * 16)
      gl.vertexAttribDivisor(i + 1, 1)
    }

    this.behind = this.texture(gl.TEXTURE0, gl.TEXTURE_2D)
    const nothing = new Uint8Array(4)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, nothing)
    this.art = this.texture(gl.TEXTURE1, gl.TEXTURE_2D_ARRAY)
    const sizes = Math.floor(Math.log2(COVER)) + 1
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, sizes, gl.RGBA8, COVER, COVER, LAYERS)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.uniform1i(this.uniform('behind'), 0)
    gl.uniform1i(this.uniform('art'), 1)

    // Colours come multiplied by their strength.
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)
    this.resize()
  }

  /** The page is always the same size. Only the number of pixels in it changes. */
  resize(): void {
    const sharp = Math.min(SHARPEST, window.devicePixelRatio) * this.quality
    const width = Math.round(this.view.width * sharp)
    const height = Math.round(this.view.height * sharp)
    if (this.canvas.width === width && this.canvas.height === height) return
    this.canvas.width = width
    this.canvas.height = height
    this.gl.viewport(0, 0, width, height)
  }

  /** Call with the real time between two frames. After two slow seconds, it draws fewer pixels. */
  keepUp(dt: number): void {
    // A long pause is the computer doing something else, not a slow picture.
    if (dt > 0.5 || this.quality <= SOFTEST) return
    this.pace.time += dt
    this.pace.frames++
    if (this.pace.time < 2) return
    if (this.pace.time / this.pace.frames > SLOW_FRAME) {
      this.quality = Math.max(SOFTEST, this.quality * 0.75)
      this.resize()
    }
    this.pace = { time: 0, frames: 0 }
  }

  /** The blurred desktop. Empty where there is no picture of it. */
  setBehind(picture: HTMLCanvasElement): void {
    const { gl } = this
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.behind)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture)
  }

  has(id: string, look: string): boolean {
    return this.kept.get(id)?.look === look
  }

  /** Keeps a cover, in the place of the one that wasn't used for the longest time. */
  keep(id: string, look: string, sleeve: Sleeve): void {
    const { gl } = this
    const old = this.kept.get(id)
    let layer = old?.layer ?? this.kept.size
    if (layer >= LAYERS) {
      const [oldest, unused] = [...this.kept].reduce((a, b) => (b[1].used < a[1].used ? b : a))
      this.kept.delete(oldest)
      layer = unused.layer
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.art)
    const { RGBA, UNSIGNED_BYTE, TEXTURE_2D_ARRAY } = gl
    gl.texSubImage3D(
      TEXTURE_2D_ARRAY,
      0,
      0,
      0,
      layer,
      COVER,
      COVER,
      1,
      RGBA,
      UNSIGNED_BYTE,
      sleeve.canvas
    )
    gl.generateMipmap(TEXTURE_2D_ARRAY)
    const { palette } = sleeve
    this.kept.set(id, { layer, look, palette, shown: old?.shown ?? 0, used: this.frame })
  }

  /** Starts a frame. `song` is the one that gives everything its colour. */
  begin(song: string | null, dt: number, calm: boolean): void {
    this.count = 0
    this.lampOn = 0
    this.frame++
    for (const kept of this.kept.values()) {
      kept.shown = calm ? 1 : Math.min(1, kept.shown + dt / 0.25)
    }
    const palette = song ? this.kept.get(song)?.palette : undefined
    palette?.forEach((hex, i) =>
      toRgb(hex).forEach((n, c) => {
        const now = this.colours[i]![c]!
        this.colours[i]![c] = this.coloured ? approach(now, n, dt, 0.25) : n
      })
    )
    this.coloured ||= !!palette
  }

  /** True while a cover is still fading in. */
  get fading(): boolean {
    return [...this.kept.values()].some((k) => k.shown < 1)
  }

  get light(): string {
    return `rgb(${this.colours[0]!.map(Math.round).join(' ')})`
  }

  /** `size` is how large the whole cover is. The box shows a part of it. */
  glow(box: Box, id: string | null, size: number, seen: number): void {
    const [layer, shown] = this.find(id)
    this.add(KIND.glow, box, seen, layer, shown, 0, 0, 0, size)
    this.lamp = box
    this.lampOn = seen
  }

  shadow(box: Box, strength: number, blur: number): void {
    this.add(KIND.shadow, box, strength, blur, 0)
  }

  beside(box: Box, id: string, size: number, seen: number, open: number, focus: number): void {
    const [layer, shown] = this.find(id)
    this.add(KIND.cover, box, seen, layer, shown, open, 0, focus, size)
  }

  jacket(box: Box, id: string | null, size: number, seen: number): void {
    const [layer, shown] = this.find(id)
    this.add(KIND.jacket, box, seen, layer, shown, 0, 0, 0, size)
  }

  glass(
    box: Box,
    seen: number,
    style: keyof typeof STYLE = 'plain',
    { over, pressed, on, focus }: Feeling = { over: 0, pressed: 0, on: 0, focus: 0 },
    value = 0
  ): void {
    this.add(KIND.glass, box, seen, STYLE[style], value, over, pressed, on, focus)
  }

  ticks(box: Box, played: number, seen: number): void {
    this.add(KIND.ticks, box, seen, 0, played)
  }

  /** `lit` is for one that shines by itself, on the glass. */
  slash(box: Box, seen: number, lit: boolean): void {
    this.add(KIND.slash, box, seen, lit ? 1 : 0, 0)
  }

  end(air: Air): void {
    const { gl } = this
    const number = (name: string, value: number): void => gl.uniform1f(this.uniform(name), value)
    const colour = (name: string, rgb: number[], by = 1): void =>
      gl.uniform3f(
        this.uniform(name),
        (rgb[0]! / 255) * by,
        (rgb[1]! / 255) * by,
        (rgb[2]! / 255) * by
      )
    gl.uniform2f(this.uniform('view'), this.view.width, this.view.height)
    for (const name of ['scale', 'lean', 'bass', 'smoke', 'apart', 'glint'] as const) {
      number(name, air[name])
    }
    colour('light', this.colours[0]!)
    colour('dark', this.colours[2]!)
    colour('lampColour', this.colours[1]!, this.lampOn)
    gl.uniform4f(this.uniform('lamp'), this.lamp.x, this.lamp.y, this.lamp.w, this.lamp.h)
    gl.uniform1fv(this.uniform('slide'), air.slide, 0, CUT_PIECES)
    gl.uniform1fv(this.uniform('levels'), air.levels, 0, BANDS)

    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pieces, 0, this.count * NUMBERS)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count)
  }

  /** Gives the memory back at once, instead of whenever the browser gets to it. */
  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private find(id: string | null): [layer: number, shown: number] {
    const kept = id ? this.kept.get(id) : undefined
    if (!kept) return [0, 0]
    kept.used = this.frame
    return [kept.layer, kept.shown]
  }

  private add(kind: number, { x, y, w, h }: Box, seen: number, ...more: number[]): void {
    if (seen < 0.004 || w <= 0 || h <= 0 || this.count === MOST) return
    const from = this.count++ * NUMBERS
    this.pieces.fill(0, from, from + NUMBERS)
    this.pieces.set([x, y, w, h, kind, seen, ...more], from)
  }

  private texture(unit: number, target: number): WebGLTexture {
    const { gl } = this
    const texture = gl.createTexture()
    gl.activeTexture(unit)
    gl.bindTexture(target, texture)
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    return texture
  }

  private uniform(name: string): WebGLUniformLocation | null {
    if (!this.uniforms.has(name)) {
      this.uniforms.set(name, this.gl.getUniformLocation(this.program, name))
    }
    return this.uniforms.get(name)!
  }
}
