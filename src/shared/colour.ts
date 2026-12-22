type Rgb = [number, number, number]

/** The brightest a glass colour may get. White text has to stay readable on it. */
const GLASS_MAX = 104

export const isHex = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

export function toRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const toHex = (rgb: readonly number[]): string =>
  `#${rgb
    .map((n) =>
      Math.round(Math.max(0, Math.min(255, n)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`

/** The same colour, dark enough to tint glass with. */
export function glassTint(hex: string): string {
  const rgb = toRgb(hex)
  const scale = Math.min(1, GLASS_MAX / Math.max(1, ...rgb))
  return toHex(rgb.map((n) => n * scale))
}

const brightness = ([r, g, b]: readonly number[]): number => 0.2126 * r! + 0.7152 * g! + 0.0722 * b!

const distance = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)

/**
 * The colours that stand out in a picture, strongest first. `pixels` holds
 * red, green, blue and alpha for each pixel, as a canvas gives them.
 */
export function mainColours(pixels: ArrayLike<number>, count = 5): string[] {
  const buckets = new Map<number, { sum: Rgb; n: number }>()
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3]! < 128) continue
    const rgb: Rgb = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!]
    // Colours that are nearly the same end up in one bucket.
    const key = ((rgb[0] >> 5) << 6) | ((rgb[1] >> 5) << 3) | (rgb[2] >> 5)
    const bucket = buckets.get(key) ?? { sum: [0, 0, 0], n: 0 }
    rgb.forEach((v, c) => (bucket.sum[c]! += v))
    bucket.n++
    buckets.set(key, bucket)
  }
  const ranked = [...buckets.values()]
    .map(({ sum, n }) => {
      const rgb = sum.map((v) => v / n) as Rgb
      const vivid = (Math.max(...rgb) - Math.min(...rgb)) / 255
      return { rgb, score: Math.sqrt(n) * (0.25 + vivid) }
    })
    .sort((a, b) => b.score - a.score)

  const chosen: Rgb[] = []
  for (const { rgb } of ranked) {
    if (chosen.length === count) break
    if (chosen.every((c) => distance(c, rgb) > 60)) chosen.push(rgb)
  }
  return chosen.map(toHex)
}

/** Leaves out colours that look the same as an earlier one, or as one in `not`. */
export function distinct(colours: string[], not: string[] = [], apart = 30): string[] {
  const seen = not.map(toRgb)
  return colours.filter((colour) => {
    const rgb = toRgb(colour)
    if (seen.some((other) => distance(other, rgb) < apart)) return false
    seen.push(rgb)
    return true
  })
}

/** Sorts three colours into light, middle and dark, making up any that are missing. */
export function toPalette(colours: string[]): [string, string, string] {
  const rgb = colours.slice(0, 3).map(toRgb)
  if (!rgb.length) rgb.push([95, 147, 168])
  while (rgb.length < 3) {
    const base = rgb[0]!
    const f = rgb.length === 1 ? 0.35 : 1.7
    rgb.push(base.map((n) => Math.min(245, n * f + (f > 1 ? 40 : 0))) as Rgb)
  }
  const [a, b, c] = rgb.sort((x, y) => brightness(y) - brightness(x))
  return [toHex(a!), toHex(b!), toHex(c!)]
}
