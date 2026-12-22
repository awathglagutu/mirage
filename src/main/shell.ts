import { join } from 'node:path'
import { BrowserWindow, desktopCapturer, screen, type Display } from 'electron'
import {
  corePosition,
  dockAt,
  growsUp,
  playerBounds,
  songsBounds,
  type Rect
} from '@shared/geometry'
import type { Dock, ScreenSource, Settings, Side, Ui } from '@shared/types'

const MOVE_MS = 340
/** The song cards need this long to slide out before their window can go. */
const SONGS_OUT_MS = 420

interface Options {
  dock: Partial<Dock>
  settings: Settings
  /** Something in `ui` changed. */
  changed: () => void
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
      displayId: display.id,
      shortcut: null
    }

    this.core = corePosition(display.workArea, this.dock, false)
    this.player = createWindow('player', playerBounds(this.core), false)
    this.songs = createWindow('songs', songsBounds(display.workArea, this.ui.songsSide), true)
    this.protect()

    this.player.once('ready-to-show', () => {
      this.player.showInactive()
      this.clickThrough(true)
    })
    this.songs.on('blur', () => {
      if (!this.ui.songsOpen || this.busy) return
      this.blurredAt = Date.now()
      this.openSongs(false)
    })
    const relayout = (): void => this.relayout()
    screen.on('display-metrics-changed', relayout)
    screen.on('display-removed', relayout)
    screen.on('display-added', relayout)
  }

  applySettings(settings: Settings): void {
    this.settings = settings
    this.protect()
    if (this.ui.songsSide !== this.songsSide()) this.relayout()
  }

  setShortcut(shortcut: string | null): void {
    this.update({ shortcut })
  }

  toggleSongs(): void {
    // A click that closed the songs by taking their focus must not open them again.
    if (!this.ui.songsOpen && Date.now() - this.blurredAt < 250) return
    this.openSongs(!this.ui.songsOpen)
  }

  openSongs(open: boolean): void {
    if (this.hiding) clearTimeout(this.hiding)
    this.hiding = null
    const songsSide = this.songsSide()
    if (open) {
      this.placeSongs(songsSide)
      this.songs.show()
      this.songs.focus()
      this.protect()
      this.player.moveTop()
      this.update({ songsOpen: true, songsSide, tucked: false })
    } else if (this.ui.songsOpen) {
      this.update({ songsOpen: false })
      this.hiding = setTimeout(() => this.songs.hide(), SONGS_OUT_MS)
    }
    this.slideTo(this.home())
  }

  tuck(tucked: boolean): void {
    if (tucked) this.openSongs(false)
    this.update({ tucked })
  }

  /** While the pointer is over empty space, clicks go to whatever is behind the player. */
  clickThrough(on: boolean): void {
    // Linux can't report the pointer while clicks pass through, so leave it alone there.
    if (process.platform === 'linux') return
    if (on) this.player.setIgnoreMouseEvents(true, { forward: true })
    else this.player.setIgnoreMouseEvents(false)
  }

  startDrag(): void {
    if (this.dragging) return
    this.stopAnimation()
    if (this.ui.songsOpen) {
      this.update({ songsOpen: false })
      this.hiding = setTimeout(() => this.songs.hide(), SONGS_OUT_MS)
    }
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
    if (!this.settings.liveGlass) return null
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 0, height: 0 }
    })
    const displays = screen.getAllDisplays()
    const index = displays.findIndex((d) => d.id === displayId)
    const display = displays[index]
    const source =
      sources.find((s) => s.display_id === String(displayId)) ?? sources[Math.max(0, index)]
    return source && display ? { id: source.id, bounds: display.bounds } : null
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
      window.setContentProtection(this.settings.liveGlass)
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

function createWindow(page: 'player' | 'songs', bounds: Rect, focusable: boolean): BrowserWindow {
  const window = new BrowserWindow({
    ...bounds,
    show: false,
    title: 'Mirage',
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    roundedCorners: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // The player never has focus, but has to keep playing at full speed.
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())

  const dev = process.env['ELECTRON_RENDERER_URL']
  if (dev) void window.loadURL(`${dev}/${page}.html`)
  else void window.loadFile(join(import.meta.dirname, `../renderer/${page}.html`))
  return window
}
