import type { DrawnJacket, Palette, ShapeName } from './types'

/** Jackets that Mirage draws itself, as CSS backgrounds. */

export const PALETTES: readonly Palette[] = [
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

const flat = (colour: string): string => `linear-gradient(${colour}, ${colour})`

export const SHAPES: Record<ShapeName, { name: string; draw: (p: Palette) => string }> = {
  sun: {
    name: 'Sun',
    draw: ([a, b, c]) =>
      `radial-gradient(circle at 66% 44%, ${a} 0 21%, transparent 21.8%), linear-gradient(176deg, ${b} 0 60%, ${c} 60.8%)`
  },
  stripes: {
    name: 'Stripes',
    draw: ([a, b, c]) =>
      `repeating-linear-gradient(118deg, ${b} 0 14px, ${a} 14px 20px, ${c} 20px 38px)`
  },
  rings: {
    name: 'Rings',
    draw: ([a, b, c]) =>
      `repeating-radial-gradient(circle at 64% 56%, ${a} 0 6px, ${b} 6px 15px, ${c} 15px 24px)`
  },
  moons: {
    name: 'Moons',
    draw: ([a, b, c]) =>
      `radial-gradient(circle at 48% 50%, ${a} 0 20%, transparent 20.8%), radial-gradient(circle at 74% 50%, ${b} 0 20%, transparent 20.8%), ${flat(c)}`
  },
  dots: {
    name: 'Dots',
    draw: ([a, b, c]) =>
      `radial-gradient(circle, ${a} 0 32%, transparent 35%) 0 0 / 16px 16px, linear-gradient(116deg, ${b} 0 52%, ${c} 52.6%)`
  },
  slices: {
    name: 'Slices',
    draw: ([a, b, c]) =>
      `conic-gradient(from 40deg at 62% 52%, ${a} 0 24%, ${b} 0 56%, ${c} 0 82%, ${a} 0)`
  },
  // The app's own icon: a sun over the shimmer it leaves on hot sand.
  mirage: {
    name: 'Mirage',
    draw: ([a, b, c]) =>
      [
        `linear-gradient(${b} 0 0) 0 64% / 100% 3px no-repeat`,
        `linear-gradient(${b} 0 0) 0 80% / 100% 4px no-repeat`,
        `linear-gradient(${b} 0 0) 0 96% / 100% 5px no-repeat`,
        `radial-gradient(circle closest-side at 62% 50%, ${a} 0 80%, transparent 83%)`,
        `linear-gradient(${b} 0 56%, ${c} 56.8%)`
      ].join(', ')
  },
  blinds: {
    name: 'Blinds',
    draw: ([a, b, c]) =>
      `repeating-linear-gradient(90deg, ${c} 0 4px, transparent 4px 12px), linear-gradient(100deg, ${c}, ${b} 45%, ${a})`
  },
  peaks: {
    name: 'Peaks',
    draw: ([a, b, c]) =>
      `conic-gradient(from 135deg at 72% 34%, ${c} 0 90deg, transparent 0) , conic-gradient(from 140deg at 40% 22%, ${b} 0 80deg, transparent 0), ${flat(a)}`
  },
  tiles: {
    name: 'Tiles',
    draw: ([a, b, c]) =>
      `conic-gradient(${a} 0 25%, ${b} 0 50%, ${c} 0 75%, ${b} 0) 0 0 / 24px 24px`
  }
}

export const SHAPE_NAMES = Object.keys(SHAPES) as ShapeName[]

/** The jacket a song gets when its file has none. It depends only on the song's id. */
export function jacketFor(id: string): DrawnJacket {
  let hash = 7
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return {
    kind: 'drawn',
    shape: SHAPE_NAMES[Math.floor(hash / PALETTES.length) % SHAPE_NAMES.length]!,
    colours: PALETTES[hash % PALETTES.length]!
  }
}

export const drawJacket = (jacket: DrawnJacket): string => SHAPES[jacket.shape].draw(jacket.colours)

export const tintFor = (id: string): string => jacketFor(id).colours[2]
