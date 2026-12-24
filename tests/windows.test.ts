import type { BrowserWindow, Display } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultSettings } from '@shared/settings'
import type { Pull } from '@shared/types'
import type { Clicks } from '../src/main/clicks'
import { Horizon } from '../src/main/horizon'
import { Shell } from '../src/main/shell'

const area = { x: 0, y: 0, width: 1920, height: 1040 }
const display = { id: 1, bounds: area, workArea: area } as Display

vi.mock('electron', () => ({
  screen: {
    on: () => {},
    getCursorScreenPoint: () => ({ x: 400, y: 400 }),
    getAllDisplays: () => [display],
    getPrimaryDisplay: () => display,
    getDisplayNearestPoint: () => display
  },
  desktopCapturer: {}
}))

/** A window that remembers whether it is on the screen, and can be told what happened to it. */
class FakeWindow {
  visible = false
  private heard = new Map<string, () => void>()
  webContents = { once: () => {}, send: () => {} }
  on = (name: string, listener: () => void): void => void this.heard.set(name, listener)
  once = this.on
  happens = (name: string): void => this.heard.get(name)?.()
  show = (): void => void (this.visible = true)
  showInactive = this.show
  hide = (): void => void (this.visible = false)
  isVisible = (): boolean => this.visible
  getBounds = (): typeof area => area
  focus = (): void => {}
  moveTop = (): void => {}
  setBounds = (): void => {}
  setContentProtection = (): void => {}
}

vi.mock('../src/main/window', () => ({ createWindow: () => new FakeWindow() }))

const clicks = { watch: () => {}, holds: () => false } as unknown as Clicks
const fake = (window: BrowserWindow | null): FakeWindow => window as unknown as FakeWindow
const nothing = (): void => {}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('the songs', () => {
  const make = (): Shell => {
    const options = { clicks, dock: {}, settings: defaultSettings }
    return new Shell({ ...options, changed: nothing, stack: nothing, moved: nothing })
  }

  it('leave the screen when they are closed twice in a row', () => {
    const shell = make()
    shell.openSongs(true)
    shell.openSongs(false)
    vi.advanceTimersByTime(60)
    shell.openSongs(false)
    vi.advanceTimersByTime(1000)
    expect(shell.songs.isVisible()).toBe(false)
  })

  it('stay when they are opened again on their way out', () => {
    const shell = make()
    shell.openSongs(true)
    shell.openSongs(false)
    vi.advanceTimersByTime(60)
    shell.openSongs(true)
    vi.advanceTimersByTime(1000)
    expect(shell.songs.isVisible()).toBe(true)
  })

  it('open from the player right after a click somewhere else closed them', () => {
    const shell = make()
    shell.openSongs(true)
    fake(shell.songs).happens('blur')
    expect(shell.ui.songsOpen).toBe(false)
    // This may be the very click that closed them.
    shell.toggleSongs()
    expect(shell.ui.songsOpen).toBe(false)
    shell.toggleSongs(true)
    expect(shell.ui.songsOpen).toBe(true)
  })
})

describe('the big view', () => {
  const pull: Pull = {
    id: 'song',
    context: ['song'],
    contextKey: 'all',
    side: 'left',
    x: 200,
    y: 400,
    from: { x: 200, y: 400 }
  }
  let played: string[]
  const make = (): Horizon => {
    played = []
    const horizon = new Horizon({
      clicks,
      settings: defaultSettings,
      changed: nothing,
      play: (p) => played.push(p.id),
      landed: nothing,
      stack: nothing
    })
    horizon.prepare()
    fake(horizon.window).happens('ready-to-show')
    return horizon
  }
  const seen = (h: Horizon): unknown[] => [h.view.phase, h.window?.isVisible()]

  it('turns around when it is asked for while it closes', () => {
    const horizon = make()
    horizon.show(null, display)
    vi.advanceTimersByTime(1000)
    horizon.close()
    vi.advanceTimersByTime(200)
    horizon.show(pull, display)
    vi.advanceTimersByTime(2000)
    expect(seen(horizon)).toEqual(['open', true])
    expect(played).toEqual(['song'])
  })

  it('closes when it was only just asked for', () => {
    const horizon = make()
    horizon.show(null, display)
    vi.advanceTimersByTime(20)
    horizon.close()
    vi.advanceTimersByTime(2000)
    expect(seen(horizon)).toEqual(['hidden', false])
  })

  it('opens while a card is still on its way back', () => {
    const horizon = make()
    horizon.startPull(pull)
    vi.advanceTimersByTime(4)
    horizon.release()
    expect(horizon.view.phase).toBe('back')
    horizon.show(null, display)
    vi.advanceTimersByTime(2000)
    expect(seen(horizon)).toEqual(['open', true])
  })

  it('does not mind a card let go that it never took', () => {
    const horizon = make()
    horizon.show(null, display)
    horizon.release()
    vi.advanceTimersByTime(2000)
    expect(seen(horizon)).toEqual(['open', true])
  })
})
