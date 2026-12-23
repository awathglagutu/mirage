import { join } from 'node:path'
import { BrowserWindow } from 'electron'
import type { Rect } from '@shared/geometry'

/** A see-through window without a frame that stays above everything else. */
export function createWindow(
  page: 'player' | 'songs' | 'horizon',
  bounds: Rect,
  focusable: boolean
): BrowserWindow {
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
