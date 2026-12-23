/** Turns sound into movement. */

export const BANDS = 48
const LOWEST = 40
const HIGHEST = 14000

/** Edges between the bands, in hertz. Each is the same step up in pitch, as ears hear it. */
export const EDGES: readonly number[] = Array.from(
  { length: BANDS + 1 },
  (_, i) => LOWEST * (HIGHEST / LOWEST) ** (i / BANDS)
)

/**
 * Loudness per band, from 0 to 1. `bins` is what an AnalyserNode gives: 0 to 255
 * for equal steps in hertz, up to half the sample rate.
 */
export function toBands(bins: ArrayLike<number>, sampleRate: number): Float32Array {
  const width = sampleRate / 2 / bins.length
  const at = (hertz: number): number => {
    // The lowest bands are narrower than one bin, so read between the bins.
    const x = Math.min(bins.length - 1, hertz / width)
    const i = Math.floor(x)
    const a = bins[i] ?? 0
    return a + ((bins[i + 1] ?? a) - a) * (x - i)
  }
  return Float32Array.from({ length: BANDS }, (_, band) => {
    const from = EDGES[band]!
    const to = EDGES[band + 1]!
    let peak = Math.max(at(from), at((from + to) / 2))
    for (let i = Math.ceil(from / width); i * width < to && i < bins.length; i++) {
      peak = Math.max(peak, bins[i]!)
    }
    // Music gets quieter towards the top. Lift that end, so it can be seen as well.
    return Math.min(1, (peak / 255) * (0.82 + (0.5 * band) / BANDS))
  })
}

const mean = (bands: ArrayLike<number>, from: number, to: number): number => {
  let sum = 0
  for (let i = from; i < to; i++) sum += bands[i]!
  return sum / (to - from)
}

/** Rises at once, falls slowly, whatever the frame rate. Times are in seconds. */
const follow = (now: number, goal: number, dt: number, rise: number, fall: number): number =>
  now + (goal - now) * (1 - Math.exp(-dt / (goal > now ? rise : fall)))

/** Loud parts stand out more. The floor keeps noise in quiet parts from looking like music. */
const strength = (level: number): number => (Math.max(0, Math.min(1, level) - 0.12) / 0.88) ** 1.5

const SILENT = new Float32Array(BANDS)

/** Follows the music smoothly, so everything drawn from it moves like something real. */
export class Listener {
  readonly bands = new Float32Array(BANDS)
  bass = 0
  middle = 0
  treble = 0
  /** Jumps to 1 on a beat and fades. */
  beat = 0
  /** Loudest the song has been lately. Quiet songs move as much as loud ones. */
  private loudest = 0.4
  private quick = 0
  private slow = 0
  private restless = 0
  private usual = 0
  private sinceBeat = 1

  /** `sound` is null when nothing is playing. `dt` is the time since the last call, in seconds. */
  update(sound: ArrayLike<number> | null, dt: number): void {
    const heard = sound ?? SILENT
    let top = 0
    for (let i = 0; i < BANDS; i++) top = Math.max(top, heard[i]!)
    this.loudest = Math.max(0.25, follow(this.loudest, sound ? top : this.loudest, dt, 0.2, 6))

    for (let i = 0; i < BANDS; i++) {
      this.bands[i] = follow(this.bands[i]!, strength(heard[i]! / this.loudest), dt, 0.025, 0.22)
    }
    // A steady bass note fades into the background, so that each drum hit stands out.
    let low = 0
    for (let i = 0; i < 11; i++) low += strength(heard[i]! / this.loudest) / 11
    this.usual = follow(this.usual, low, dt, 1.2, 1.2)
    const punch = low * 0.6 + (low - this.usual) * 2.2
    this.bass = follow(this.bass, Math.max(0, Math.min(1, punch)), dt, 0.02, 0.2)
    this.middle = follow(this.middle, mean(this.bands, 11, 31), dt, 0.05, 0.4)
    this.treble = follow(this.treble, mean(this.bands, 31, BANDS), dt, 0.02, 0.25)

    // A beat is a sudden rise, compared with how much this song jumps around anyway.
    this.quick = follow(this.quick, low, dt, 0.015, 0.015)
    this.slow = follow(this.slow, low, dt, 0.11, 0.11)
    const rise = this.quick - this.slow
    this.restless = follow(this.restless, Math.abs(rise), dt, 1.5, 1.5)
    this.sinceBeat += dt
    this.beat *= Math.exp(-dt / 0.18)
    if (rise > 0.03 + this.restless && this.sinceBeat > 0.24) {
      this.beat = 1
      this.sinceBeat = 0
    }
  }

  /** True when everything has come to rest, so there is nothing left to draw. */
  get still(): boolean {
    return this.bass + this.middle + this.treble + this.beat < 0.004
  }
}
