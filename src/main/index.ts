import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { app, dialog, globalShortcut, ipcMain, session, shell as system } from 'electron'
import { songs as countSongs } from '@shared/format'
import { emptyPlayback, prunePlayback, reducePlayback } from '@shared/playback'
import { defaultSettings, mergeSettings } from '@shared/settings'
import type {
  Action,
  AppState,
  Command,
  Dock,
  Playback,
  Settings,
  UserAction,
  UserData
} from '@shared/types'
import { emptyUser, reduceUser } from '@shared/user'
import { JsonFile } from './json-file'
import { Library } from './library'
import { registerScheme, serveMedia } from './media'
import { Shell } from './shell'
import { createTray } from './tray'

const SONGS_SHORTCUT = 'Control+Alt+M'

interface Saved {
  settings: Settings
  user: UserData
  playback: Playback
  dock: Dock
  seconds: number
}

// Windows shows this app's name next to its media controls.
app.setAppUserModelId('com.mirage.player')
registerScheme()

// Only one Mirage at a time: starting it again just opens the songs.
if (app.requestSingleInstanceLock()) void app.whenReady().then(start)
else app.quit()

function start(): void {
  const data = app.getPath('userData')
  const file = new JsonFile<Saved>(join(data, 'mirage.json'))
  const saved = file.read()
  const firstRun = !saved.settings

  let settings = mergeSettings(
    defaultSettings,
    saved.settings ?? { folders: [app.getPath('music')] }
  )
  let user: UserData = { ...emptyUser, ...saved.user }
  let playback: Playback = { ...emptyPlayback, ...saved.playback, playing: false }
  let seconds = saved.seconds ?? 0
  let dock: Partial<Dock> = saved.dock ?? {}

  const save = (): void =>
    file.save(() => ({ settings, user, playback, dock: dock as Dock, seconds }))

  const library = new Library(data, () => {
    // Wait for the scan to finish: until then, "not found" may mean "not yet".
    if (!library.state.scan.busy) playback = prunePlayback(playback, library.ids)
    send({ library: library.state, playback })
  })

  const shell = new Shell({
    dock,
    settings,
    changed: () => send({ ui: shell.ui }),
    moved: (to) => {
      dock = to
      save()
    }
  })

  const state = (): AppState => ({ library: library.state, playback, user, settings, ui: shell.ui })

  // `shell` calls `changed` only after it is built, so both windows exist here.
  function send(patch: Partial<AppState>): void {
    for (const window of [shell.player, shell.songs]) {
      if (!window.isDestroyed()) window.webContents.send('state', patch)
    }
    tray.refresh(state())
  }

  function announce(title: string, detail: string): void {
    shell.player.webContents.send('announce', { title, detail })
  }

  function dispatch(action: Action): void {
    const before = playback
    playback = reducePlayback(playback, action)
    if (playback === before) return
    if (action.type === 'queue' && playback.queue.length > before.queue.length) {
      const track = library.state.tracks.find((t) => t.id === action.id)
      if (track) announce('Up next', track.title)
    }
    if (playback.startId !== before.startId) seconds = 0
    send({ playback })
    save()
  }

  function change(patch: Partial<Settings>): void {
    settings = mergeSettings(settings, patch)
    shell.applySettings(settings)
    if (app.isPackaged && patch.startWithWindows !== undefined) {
      app.setLoginItemSettings({ openAtLogin: settings.startWithWindows })
    }
    send({ settings })
    save()
  }

  async function scan(tellResult: boolean): Promise<void> {
    await library.update(settings.folders)
    const { tracks, scan: progress } = library.state
    if (tellResult && !progress.busy) {
      announce(
        tracks.length ? 'Library ready' : 'No music found',
        tracks.length ? countSongs(tracks.length) : 'Add a folder with songs'
      )
    }
  }

  async function addFolder(): Promise<void> {
    shell.busy = true
    const options: Electron.OpenDialogOptions = {
      title: 'Choose a folder with music',
      buttonLabel: 'Add folder',
      properties: ['openDirectory', 'multiSelections']
    }
    const result = shell.ui.songsOpen
      ? await dialog.showOpenDialog(shell.songs, options)
      : await dialog.showOpenDialog(options)
    shell.busy = false
    if (result.canceled) return
    change({ folders: [...settings.folders, ...result.filePaths] })
    await scan(true)
  }

  async function command(c: Command): Promise<void> {
    switch (c.type) {
      case 'songs':
        if (c.open === undefined) shell.toggleSongs()
        else shell.openSongs(c.open)
        break
      case 'tuck':
        shell.tuck(c.on)
        break
      case 'folder:add':
        await addFolder()
        break
      case 'folder:remove':
        change({ folders: settings.folders.filter((f) => f !== c.path) })
        await scan(false)
        break
      case 'rescan':
        await scan(true)
        break
      case 'show-file': {
        const path = library.pathOf(c.id)
        if (path) system.showItemInFolder(path)
        break
      }
      case 'quit':
        app.quit()
    }
  }

  const tray = createTray({
    songs: () => shell.toggleSongs(),
    show: () => shell.tuck(false),
    toggle: () => dispatch({ type: 'toggle' }),
    next: () => dispatch({ type: 'next' }),
    prev: () => dispatch({ type: 'prev' }),
    addFolder: () => void addFolder(),
    quit: () => app.quit()
  })

  ipcMain.handle('state', state)
  ipcMain.handle('resume', () => seconds)
  ipcMain.handle('screen-source', (_, displayId: number) => shell.screenSource(displayId))
  ipcMain.on('dispatch', (_, action: Action) => dispatch(action))
  ipcMain.on('user', (_, action: UserAction) => {
    user = reduceUser(user, action, randomUUID)
    send({ user })
    save()
  })
  ipcMain.on('settings', (_, patch: Partial<Settings>) => {
    // Folders only change through the folder dialog.
    change({ ...patch, folders: settings.folders })
  })
  ipcMain.on('command', (_, c: Command) => void command(c))
  ipcMain.on('progress', (_, value: number) => {
    seconds = value
    save()
  })
  ipcMain.on('solid', (_, on: boolean) => shell.clickThrough(!on))
  ipcMain.on('drag', (_, phase: 'start' | 'end') =>
    phase === 'start' ? shell.startDrag() : shell.endDrag()
  )

  // The live glass needs the screen. Nothing else is ever asked for, or allowed.
  session.defaultSession.setPermissionRequestHandler((_, permission, allow) =>
    allow(permission === 'media' || permission === 'display-capture')
  )

  serveMedia(library)
  tray.refresh(state())

  if (globalShortcut.register(SONGS_SHORTCUT, () => shell.toggleSongs())) {
    shell.setShortcut('Ctrl + Alt + M')
  }
  app.on('second-instance', () => shell.openSongs(true))
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => {
    globalShortcut.unregisterAll()
    file.flush()
    library.flush()
  })

  void scan(firstRun).then(() => {
    // Nothing to play yet: show where to pick a folder.
    const { tracks, scan: progress } = library.state
    if (firstRun && !progress.busy && !tracks.length) shell.openSongs(true)
  })
}
