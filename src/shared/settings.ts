import { clampScale } from './horizon'
import type { Settings } from './types'

export const defaultSettings: Settings = {
  folders: [],
  groupBy: 'folder',
  volume: 70,
  darkness: 62,
  liveGlass: true,
  inScreenshots: false,
  songsFrom: 'auto',
  fadeWhenIdle: true,
  startWithWindows: false,
  bigView: 'sliver',
  horizonScale: 1
}

/**
 * The live glass is made from a picture of the screen. Mirage has to stay out of that, or
 * it would blur itself. Windows then keeps it out of every other picture too, so it is
 * either live glass or being seen in screenshots.
 */
export const glassIsLive = (settings: Settings): boolean =>
  settings.liveGlass && !settings.inScreenshots

const number = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value)))
    : fallback

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback

const flag = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback

/** Merges a change into the settings and ignores anything that makes no sense. */
export function mergeSettings(old: Settings, patch: Partial<Settings>): Settings {
  const s = { ...old, ...patch }
  return {
    folders: Array.isArray(s.folders)
      ? [...new Set(s.folders.filter((f) => typeof f === 'string' && f))]
      : old.folders,
    groupBy: oneOf(s.groupBy, ['folder', 'artist', 'album'], old.groupBy),
    volume: number(s.volume, 0, 100, old.volume),
    darkness: number(s.darkness, 30, 90, old.darkness),
    liveGlass: flag(s.liveGlass, old.liveGlass),
    inScreenshots: flag(s.inScreenshots, old.inScreenshots),
    songsFrom: oneOf(s.songsFrom, ['auto', 'left', 'right'], old.songsFrom),
    fadeWhenIdle: flag(s.fadeWhenIdle, old.fadeWhenIdle),
    startWithWindows: flag(s.startWithWindows, old.startWithWindows),
    bigView: oneOf(s.bigView, ['sliver', 'horizon'], old.bigView),
    horizonScale: Number.isFinite(s.horizonScale) ? clampScale(s.horizonScale) : old.horizonScale
  }
}
