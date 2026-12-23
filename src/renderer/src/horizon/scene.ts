import { toRgb } from '@shared/colour'
import { BANDS, type Listener } from '@shared/sound'
import type { Palette } from '@shared/types'
import type { Sleeve } from './jacket'
import { FRAGMENT, LENSES, VERTEX } from './shader'

/** Sharper than this costs a lot and can't be seen on something this soft. */
const SHARPEST = 1.5
/** A computer that can't keep up draws fewer pixels. The jacket and the text stay sharp. */
const SOFTEST = 0.5
const SLOW_FRAME = 1 / 40

const approach = (now: number, goal: number, dt: number, seconds: number): number =>
  now + (goal - now) * (1 - Math.exp(-dt / seconds))

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'The shader does not compile')
  }
  return shader
}

/** Where something is on the glass. Middle and half the size, in heights of the glass, from the bottom left. */
export interface Spot {
  x: number
  y: number
  w: number
  h: number
}

/** A piece of glass. Everything about how it is being used runs from 0 to 1. */
export interface Lens extends Spot {
  corner: number
  over: number
  pressed: number
  on: number
  seen: number
}

export interface Frame {
  music: Listener
  playing: boolean
  /** How far the song is, from 0 to 1. */
  played: number
  /** Seconds since the last frame. */
  dt: number
  /** Less movement was asked for. */
  calm: boolean
  jacket: Spot
  tube: Spot
  lenses: readonly Lens[]
  /** How far the controls have faded in. */
  shown: number
}

/** Draws the landscape. It knows nothing about songs: it gets jackets and sound. */
export class Scene {
  private readonly gl: WebGL2RenderingContext
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>()
  private readonly program: WebGLProgram
  private readonly jacket: WebGLTexture
  private readonly sound: WebGLTexture
  private readonly bands = new Uint8Array(BANDS * 4)
  private readonly colours = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0]
  ]
  private goal: Palette | null = null
  private next: Sleeve | null = null
  /** 1 when the jacket is under water. */
  down = 1
  private dusk = 0
  private clock = 0
  private splash = { x: 0, y: 0, age: 9 }
  private size = { width: 1, height: 1 }
  private quality = 1
  private pace = { time: 0, frames: 0 }
  private readonly lens = new Float32Array(LENSES * 4)
  private readonly feel = new Float32Array(LENSES * 4)
  private readonly seen = new Float32Array(LENSES)
  /** Light and middle colour right now, for the glow around the glass. */
  glow = { light: '', middle: '' }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    /** The old jacket is out of sight: now the next one can take its place. */
    private readonly changed: (sleeve: Sleeve) => void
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
    gl.useProgram(this.program)

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const corner = gl.getAttribLocation(this.program, 'corner')
    gl.enableVertexAttribArray(corner)
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)

    this.jacket = this.texture()
    this.sound = this.texture()
    gl.bindTexture(gl.TEXTURE_2D, this.jacket)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  }

  /** The old jacket goes under first, then this one comes up. */
  setJacket(sleeve: Sleeve, atOnce: boolean): void {
    this.next = sleeve
    // Only the look changed, not the song: swap it where it stands.
    if (atOnce) this.rise()
  }

  resize(width: number, height: number): void {
    this.size = { width, height }
    const sharp = Math.min(SHARPEST, window.devicePixelRatio) * this.quality
    this.canvas.width = Math.round(width * sharp)
    this.canvas.height = Math.round(height * sharp)
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height)
  }

  /** A button was pressed here. */
  touch(at: Spot): void {
    this.splash = { x: at.x, y: at.y, age: 0 }
  }

  /** Puts the jacket under water, so that opening starts with it coming up. */
  reset(): void {
    this.down = 1
    this.dusk = 0
  }

  /** Call with the real time between two frames. After two slow seconds, it draws less. */
  keepUp(dt: number): void {
    // A long pause is the computer doing something else, not a slow picture.
    if (dt > 0.5 || this.quality <= SOFTEST) return
    this.pace.time += dt
    this.pace.frames++
    if (this.pace.time < 2) return
    if (this.pace.time / this.pace.frames > SLOW_FRAME) {
      this.quality = Math.max(SOFTEST, this.quality * 0.75)
      this.resize(this.size.width, this.size.height)
    }
    this.pace = { time: 0, frames: 0 }
  }

  /** Moves everything on. The jacket has to be put in place after this, and before `draw`. */
  step({ music, playing, dt, calm }: Pick<Frame, 'music' | 'playing' | 'dt' | 'calm'>): void {
    if (this.next && this.down > 0.96) this.rise()
    this.down = approach(this.down, this.next ? 1 : 0, dt, this.next ? 0.13 : 0.34)
    if (!this.next && this.down < 0.0005) this.down = 0
    this.dusk = approach(this.dusk, playing ? 0 : 1, dt, 0.9)
    this.splash.age += dt
    // Loud music makes the water run faster. With reduced motion it only breathes.
    this.clock += dt * (calm ? 0.12 : 0.55 + 0.9 * music.middle + 0.5 * music.bass)
    this.recolour(dt)
  }

  /** Draws one frame. Returns false when the picture has come to rest. */
  draw({ music, playing, played, calm, jacket, tube, lenses, shown }: Frame): boolean {
    const { gl } = this
    const move = calm ? 0.3 : 1
    this.vector('size', this.canvas.width, this.canvas.height)
    this.number('time', this.clock)
    this.number('bass', music.bass * move)
    this.number('middle', music.middle * move)
    this.number('treble', music.treble * move)
    this.number('beat', music.beat * move)
    this.number('dusk', this.dusk)
    this.vector('jacketAt', jacket.x, jacket.y)
    this.number('jacketSize', Math.max(0.001, jacket.w))
    gl.uniform3f(this.uniform('splash'), this.splash.x, this.splash.y, this.splash.age)
    gl.uniform4f(this.uniform('tube'), tube.x, tube.y, tube.w, tube.h)
    this.number('played', played)
    this.number('shown', shown)
    this.colour('light', this.colours[0]!)
    this.colour('mid', this.colours[1]!)
    this.colour('dark', this.colours[2]!)

    this.seen.fill(0)
    lenses.slice(0, LENSES).forEach((l, i) => {
      this.lens.set([l.x, l.y, l.w, l.h], i * 4)
      this.feel.set([l.corner, l.over, l.pressed, l.on], i * 4)
      this.seen[i] = l.seen
    })
    gl.uniform4fv(this.uniform('lens'), this.lens)
    gl.uniform4fv(this.uniform('feel'), this.feel)
    gl.uniform1fv(this.uniform('seen'), this.seen)

    for (let i = 0; i < BANDS; i++) {
      // Neighbours blend a little, which turns bars into hills.
      const a = music.bands[Math.max(0, i - 1)]!
      const b = music.bands[i]!
      const c = music.bands[Math.min(BANDS - 1, i + 1)]!
      this.bands[i * 4] = Math.min(255, (a + 2 * b + c) * 64 * (calm ? 0.5 : 1))
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.sound)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, BANDS, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.bands)
    gl.uniform1i(this.uniform('sound'), 1)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.jacket)
    gl.uniform1i(this.uniform('jacket'), 0)

    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return playing || !!this.next || !music.still || this.down > 0 || this.splash.age < 1.6
  }

  private rise(): void {
    const { gl, next } = this
    if (!next) return
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.jacket)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, next.canvas)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    if (!this.goal) next.palette.forEach((c, i) => (this.colours[i] = toRgb(c)))
    this.goal = next.palette
    this.next = null
    this.changed(next)
  }

  private recolour(dt: number): void {
    // The land takes on the colours of the next song while its jacket is still coming.
    const goal = this.next?.palette ?? this.goal
    goal?.forEach((hex, i) => {
      toRgb(hex).forEach((n, c) => {
        this.colours[i]![c] = approach(this.colours[i]![c]!, n, dt, 0.7)
      })
    })
    const css = (c: number[]): string => `rgb(${c.map(Math.round).join(' ')})`
    this.glow = { light: css(this.colours[0]!), middle: css(this.colours[1]!) }
  }

  private texture(): WebGLTexture {
    const { gl } = this
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    return texture
  }

  private uniform(name: string): WebGLUniformLocation | null {
    if (!this.uniforms.has(name)) {
      this.uniforms.set(name, this.gl.getUniformLocation(this.program, name))
    }
    return this.uniforms.get(name)!
  }

  private number(name: string, value: number): void {
    this.gl.uniform1f(this.uniform(name), value)
  }

  private vector(name: string, x: number, y: number): void {
    this.gl.uniform2f(this.uniform(name), x, y)
  }

  private colour(name: string, rgb: number[]): void {
    this.gl.uniform3f(this.uniform(name), rgb[0]! / 255, rgb[1]! / 255, rgb[2]! / 255)
  }
}
