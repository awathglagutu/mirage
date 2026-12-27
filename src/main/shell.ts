import {
  desktopCapturer,
  screen,
  type BrowserWindow,
  type DesktopCapturerSource,
  type Display
} from 'electron'
import {
  CORE,
  corePosition,
  dockAt,
  growsUp,
  PLAYER_WINDOW,
  playerBounds,
  songsBounds,
  type Rect
} from '@shared/geometry'
import { glassIsLive } from '@shared/settings'
import type { Dock, ScreenSource, Settings, Side, Ui } from '@shared/types'
import type { Clicks } from './clicks'
import { createWindow } from './window'

const MOVE_MS = 340
/** The song cards need this long to slide out before their window can go. */
const SONGS_OUT_MS = 420

interface Options {
  clicks: Clicks
  dock: Partial<Dock>
  settings: Settings
  /** Something in `ui` changed. */
  changed: () => void
  /** The windows may be in the wrong order, front to back. */
  stack: () => void
  /** The player was dropped in a new place. */
  moved: (dock: Dock) => void
}

/** The two windows of the app, and everything about where they are. */
export class Shell {
  readonly player: BrowserWindow
  readonly songs: BrowserWindow
  ui: Ui
  /** Set while a system dialog is open, so the songs don't close underneath it. */
  busy = false

  private dock: Dock
  private settings: Settings
  private core: { x: number; y: number }
  private animation: NodeJS.Timeout | null = null
  private dragging: NodeJS.Timeout | null = null
  private hiding: NodeJS.Timeout | null = null
  private blurredAt = 0
  /** Asking Windows for its screens stops everything for a moment, so this keeps the answer. */
  private sources: Promise<DesktopCapturerSource[]> | null = null
  /** The parts of the player that can be seen. It says so itself whenever they change. */
  private playerParts: readonly Rect[] = [
    { x: PLAYER_WINDOW.coreX, y: PLAYER_WINDOW.coreY, width: CORE.width, height: CORE.height }
  ]

  constructor(private readonly options: Options) {
    this.settings = options.settings
    const display = this.displayFor(options.dock.displayId)
    this.dock = {
      displayId: display.id,
      side: options.dock.side === 'left' ? 'left' : 'right',
      y: typeof options.dock.y === 'number' ? options.dock.y : 0.78
    }
    this.ui = {
      songsOpen: false,
      side: this.dock.side,
      songsSide: this.songsSide(),
      growUp: growsUp(display.workArea, this.dock),
      tucked: false,
      studio: false,
      displayId: display.id,
      shortcut: null,
      restartShortcut: null
    }

    this.core = corePosition(display.workArea, this.dock, false)
    this.player = createWindow('player', playerBounds(this.core), false)
    this.songs = createWindow('songs', songsBounds(display.workArea, this.ui.songsSide), true)
    this.protect()

    options.clicks.watch(this.player, () => this.playerParts)
    // The whole strip takes the mouse while the songs are open: scrolling works anywhere in it.
    options.clicks.watch(this.songs, () => {
      const { width, height } = this.songs.getBounds()
      return this.ui.songsOpen ? [{ x: 0, y: 0, width, height }] : []
    })

    this.player.once('ready-to-show', () => this.player.showInactive())
    this.songs.on('blur', () => {
      if (!this.ui.songsOpen || this.busy || this.ui.studio) return
      this.blurredAt = Date.now()
      this.openSongs(false)
    })
    // Windows lifts the songs to the front whenever they get the focus back.
    this.songs.on('focus', () => options.stack())
    const relayout = (): void => {
      this.sources = null
      this.relayout()
    }
    screen.on('display-metrics-changed', relayout)
    screen.on('display-removed', relayout)
    screen.on('display-added', relayout)
  }

  applySettings(settings: Settings): void {
    this.settings = settings
    this.protect()
    if (this.ui.songsSide !== this.songsSide()) this.relayout()
  }

  setShortcuts(shortcuts: Partial<Pick<Ui, 'shortcut' | 'restartShortcut'>>): void {
    this.update(shortcuts)
  }

  toggleSongs(byPlayer = false): void {
    // A click that closed the songs by taking their focus must not open them again.
    // The player never takes it, so a press there always counts.
    if (!byPlayer && !this.ui.songsOpen && Date.now() - this.blurredAt < 250) return
    this.openSongs(!this.ui.songsOpen)
  }

  openSongs(open: boolean): void {
    const songsSide = this.songsSide()
    if (open) {
      if (this.hiding) clearTimeout(this.hiding)
      this.hiding = null
      this.placeSongs(songsSide)
      this.songs.show()
      this.songs.focus()
      this.protect()
      this.update({ songsOpen: true, songsSide, tucked: false })
      this.options.stack()
    } else this.slideSongsOut()
    this.slideTo(this.home())
  }

  tuck(tucked: boolean): void {
    if (tucked) this.openSongs(false)
    this.update({ tucked })
  }

  setStudio(studio: boolean): void {
    this.update({ studio })
  }

  setPlayerParts(parts: readonly Rect[]): void {
    this.playerParts = parts
  }

  startDrag(): void {
    if (this.dragging) return
    this.stopAnimation()
    this.slideSongsOut()
    const from = screen.getCursorScreenPoint()
    const grab = { x: from.x - this.core.x, y: from.y - this.core.y }
    this.dragging = setInterval(() => {
      const to = screen.getCursorScreenPoint()
      this.jumpTo({ x: to.x - grab.x, y: to.y - grab.y })
    }, 8)
  }

  endDrag(): void {
    if (!this.dragging) return
    clearInterval(this.dragging)
    this.dragging = null
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    this.dock = dockAt(display.workArea, display.id, this.core)
    this.options.moved(this.dock)
    this.refresh(display)
    this.slideTo(this.home())
  }

  /** Lets a window blur the picture of the screen behind it. */
  async screenSource(displayId: number): Promise<ScreenSource | null> {
    if (!glassIsLive(this.settings)) return null
    const asked = (this.sources ??= desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 0, height: 0 }
    }))
    const sources = await asked.catch(() => [])
    // Without an answer, ask again next time.
    if (!sources.length && this.sources === asked) this.sources = null
    const displays = screen.getAllDisplays()
    const index = displays.findIndex((d) => d.id === displayId)
    const display = displays[index]
    const source =
      sources.find((s) => s.display_id === String(displayId)) ?? sources[Math.max(0, index)]
    return source && display ? { id: source.id, bounds: display.bounds } : null
  }

  /**
   * The window goes once the cards are out, however often this is asked meanwhile.
   * Unseen but still there, it would keep the keyboard to itself.
   */
  private slideSongsOut(): void {
    if (!this.ui.songsOpen) return
    this.update({ songsOpen: false })
    this.hiding = setTimeout(() => this.songs.hide(), SONGS_OUT_MS)
  }

  private home(): { x: number; y: number } {
    const { songsOpen, songsSide } = this.ui
    return corePosition(
      this.display().workArea,
      this.dock,
      songsOpen && songsSide === this.dock.side
    )
  }

  private placeSongs(side: Side): void {
    const to = songsBounds(this.display().workArea, side)
    const now = this.songs.getBounds()
    if (now.x !== to.x || now.y !== to.y || now.width !== to.width || now.height !== to.height) {
      this.songs.setBounds(to)
    }
  }

  private songsSide(): Side {
    return this.settings.songsFrom === 'auto' ? this.dock.side : this.settings.songsFrom
  }

  private displayFor(id?: number): Display {
    return screen.getAllDisplays().find((d) => d.id === id) ?? screen.getPrimaryDisplay()
  }

  private display(): Display {
    return this.displayFor(this.dock.displayId)
  }

  /** The screen, its size or the dock changed: work everything out again. */
  private refresh(display: Display): void {
    this.dock = { ...this.dock, displayId: display.id }
    this.update({
      side: this.dock.side,
      songsSide: this.songsSide(),
      growUp: growsUp(display.workArea, this.dock),
      displayId: display.id
    })
  }

  private relayout(): void {
    const display = this.display()
    this.refresh(display)
    this.placeSongs(this.ui.songsSide)
    this.slideTo(this.home())
  }

  /**
   * Keeps the app out of screen captures. The live glass is made from one, and
   * without this it would blur a picture of itself.
   */
  private protect(): void {
    for (const window of [this.player, this.songs]) {
      window.setContentProtection(glassIsLive(this.settings))
    }
  }

  private update(patch: Partial<Ui>): void {
    this.ui = { ...this.ui, ...patch }
    this.options.changed()
  }

  private jumpTo(core: { x: number; y: number }): void {
    this.core = core
    // Width and height are always sent along. Moving by position alone makes
    // the window grow on screens with display scaling.
    this.player.setBounds(playerBounds(core))
  }

  private slideTo(target: { x: number; y: number }): void {
    this.stopAnimation()
    const from = this.core
    if (from.x === target.x && from.y === target.y) return
    const started = performance.now()
    this.animation = setInterval(() => {
      const t = Math.min(1, (performance.now() - started) / MOVE_MS)
      const eased = 1 - (1 - t) ** 4
      this.jumpTo({
        x: Math.round(from.x + (target.x - from.x) * eased),
        y: Math.round(from.y + (target.y - from.y) * eased)
      })
      if (t === 1) this.stopAnimation()
    }, 8)
  }

  private stopAnimation(): void {
    if (this.animation) clearInterval(this.animation)
    this.animation = null
  }
}
