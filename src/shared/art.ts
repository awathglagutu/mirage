/** Covers for songs that don't have one: simple shapes picked from the song's id. */

type Palette = readonly [light: string, mid: string, dark: string]

const PALETTES: readonly Palette[] = [
  ['#ffd27a', '#d8574f', '#5b1f3a'],
  ['#bfe9f5', '#2b7fb8', '#123a63'],
  ['#f3efe0', '#3f8f86', '#14403f'],
  ['#ff7f9f', '#38c7c1', '#1d2146'],
  ['#ffe08a', '#c7472e', '#6d1f1f'],
  ['#cfe3ea', '#5f93a8', '#1f3d4d'],
  ['#d7e6dd', '#4d8a78', '#1b4238'],
  ['#e4d5b8', '#53708c', '#1d2c40'],
  ['#c8ff70', '#1f9d6b', '#0e3b33'],
  ['#ffd166', '#ef6f6c', '#26547c'],
  ['#fff0c7', '#e08a4f', '#7a3b3a'],
  ['#d9dde6', '#6b7ea8', '#262f4a']
]

const SHAPES: readonly ((p: Palette) => string)[] = [
  ([a, b, c]) =>
    `radial-gradient(circle at 66% 44%, ${a} 0 21%, transparent 21.8%), linear-gradient(176deg, ${b} 0 60%, ${c} 60.8%)`,
  ([a, b, c]) => `repeating-linear-gradient(118deg, ${b} 0 14px, ${a} 14px 20px, ${c} 20px 38px)`,
  ([a, b, c]) =>
    `repeating-radial-gradient(circle at 64% 56%, ${a} 0 6px, ${b} 6px 15px, ${c} 15px 24px)`,
  ([a, b, c]) =>
    `radial-gradient(circle at 48% 50%, ${a} 0 20%, transparent 20.8%), radial-gradient(circle at 74% 50%, ${b} 0 20%, transparent 20.8%), linear-gradient(${c}, ${c})`,
  ([a, b, c]) =>
    `radial-gradient(circle, ${a} 0 32%, transparent 35%) 0 0 / 16px 16px, linear-gradient(116deg, ${b} 0 52%, ${c} 52.6%)`,
  ([a, b, c]) => `conic-gradient(from 40deg at 62% 52%, ${a} 0 24%, ${b} 0 56%, ${c} 0 82%, ${a} 0)`
]

function pick(id: string): { palette: Palette; shape: (p: Palette) => string } {
  let hash = 7
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return {
    palette: PALETTES[hash % PALETTES.length]!,
    shape: SHAPES[Math.floor(hash / PALETTES.length) % SHAPES.length]!
  }
}

export function artFor(id: string): string {
  const { palette, shape } = pick(id)
  return shape(palette)
}

export function tintFor(id: string): string {
  return pick(id).palette[2]
}
