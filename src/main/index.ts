import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  screen,
  session,
  shell as system
} from 'electron'
import { songs as countSongs } from '@shared/format'
import type { Part } from '@shared/geometry'
import { applyEdit, picturesIn } from '@shared/looks'
import { emptyPlayback, prunePlayback, reducePlayback, renamePlayback } from '@shared/playback'
import { defaultSettings, mergeSettings } from '@shared/settings'
import type {
  Action,
  AppState,
  Clock,
  Command,
  Control,
  Dock,
  Playback,
  Pull,
  Settings,
  UserAction,
  UserData
} from '@shared/types'
import { emptyUser, reduceUser, renameSongs } from '@shared/user'
import { Clicks } from './clicks'
import { Horizon } from './horizon'
import { JsonFile } from './json-file'
import { Library } from './library'
import { registerScheme, serveMedia } from './media'
import { Pictures } from './pictures'
import { recover } from './recover'
import { isHelper, listenForRestart, runHelper } from './restart'
import { Shell } from './shell'
import { checkStartUp, startWithWindows } from './start-up'
import { createTray } from './tray'

const SONGS_SHORTCUT = 'Control+Alt+M'
/** The cards are in place after this long, and nothing else moves. */
const QUIET_MS = 900

interface Saved {
  settings: Settings
  user: UserData
  playback: Playback
  dock: Dock
  seconds: number
}

// Windows shows this app's name next to its media controls.
app.setAppUserModelId('com.mirage.player')
// Chromium puts a window to sleep while something covers it or the screen is off. The player
// doesn't fully wake up from that: it still shows and moves, but every press on it is lost.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')
registerScheme()

// Only one Mirage at a time: starting it again just opens the songs.
if (isHelper) runHelper()
else if (app.requestSingleInstanceLock()) void app.whenReady().then(start)
else app.quit()

function start(): void {
  const data = app.getPath('userData')
  const file = new JsonFile<Saved>(join(data, 'mirage.json'), { backup: true })
  const saved = file.read()
  const firstRun = !saved.settings

  let settings = mergeSettings(
    defaultSettings,
    saved.settings ?? { folders: [app.getPath('music')] }
  )
  settings = { ...settings, startWithWindows: checkStartUp(settings.startWithWindows) }
  let user: UserData = { ...emptyUser, ...saved.user }
  let playback: Playback = { ...emptyPlayback, ...saved.playback, playing: false }
  let seconds = saved.seconds ?? 0
  let dock: Partial<Dock> = saved.dock ?? {}

  const save = (): void =>
    file.save(() => ({ settings, user, playback, dock: dock as Dock, seconds }))

  const library = new Library(data, () => {
    // Wait for the scan to finish: until then, "not found" may mean "not yet".
    if (!library.state.scan.busy) {
      const ids = library.legacyIds
      user = renameSongs(user, ids)
      playback = prunePlayback(renamePlayback(playback, ids), library.ids)
    }
    send({ library: library.state, playback, user })
  })

  const pictures = new Pictures(data)
  // Never clean up when the saved data could not be read: everything would look unused.
  if (saved.user) void pictures.tidy(picturesIn(user.edits, user.looks))

  const clicks = new Clicks()

  /**
   * Puts the windows in order. On the screen and for the mouse alike, the player
   * is in front, then the songs, then Horizon. Only a card on its way to become
   * Horizon passes over everything, and that one takes no clicks.
   */
  function stack(): void {
    const resting = horizon.view.phase === 'open' || horizon.view.phase === 'hidden'
    const order = resting
      ? [horizon.window, shell.songs, shell.player]
      : [shell.songs, shell.player, horizon.window]
    for (const window of order) {
      if (window && !window.isDestroyed() && window.isVisible()) window.moveTop()
    }
  }

  const shell = new Shell({
    clicks,
    dock,
    settings,
    stack,
    changed: () => {
      const { songsOpen, songsSide, displayId } = shell.ui
      horizon.makeRoom(songsOpen ? { side: songsSide, displayId } : null)
      send({ ui: shell.ui })
    },
    moved: (to) => {
      dock = to
      save()
    }
  })

  const horizon = new Horizon({
    clicks,
    settings,
    stack,
    changed: () => send({ horizon: horizon.view }),
    play: ({ id, context, contextKey }) => {
      // Pulling out the song that is already playing doesn't start it again.
      if (playback.trackId !== id) dispatch({ type: 'play', id, context, contextKey })
      else if (!playback.playing) dispatch({ type: 'toggle' })
    },
    // The card has left the list, so the list goes back to the edge.
    landed: () => shell.openSongs(false)
  })

  recover(shell.player, (again) => {
    // The button that was down in there will never come up.
    clicks.hold(shell.player, false)
    shell.endDrag()
    if (again) return
    // Without this window there is no music and nothing to press.
    dialog.showErrorBox('Mirage has to close', 'The player keeps crashing. Please start it again.')
    app.quit()
  })
  recover(shell.songs, (again) => {
    clicks.hold(shell.songs, false)
    shell.setStudio(false)
    // It would cover the edge of the screen without showing anything.
    if (!again) shell.openSongs(false)
  })

  const state = (): AppState => ({
    library: library.state,
    playback,
    user,
    settings,
    ui: shell.ui,
    horizon: horizon.view
  })

  // `shell` calls `changed` only after it is built, so both windows exist here.
  function send(patch: Partial<AppState>): void {
    for (const window of [shell.player, shell.songs, horizon.window]) {
      if (window && !window.isDestroyed()) window.webContents.send('state', patch)
    }
    // Too early to have loaded the big view. Not now, or the cards stutter on their way in.
    if (patch.ui?.songsOpen && !horizon.window) prepareLater()
    tray.refresh(state())
  }

  /**
   * Pulling a card out has to work at once, so the big view is loaded ahead of
   * time. That stops everything for a moment, so it waits until nothing moves.
   */
  let preparing: NodeJS.Timeout | undefined
  function prepareLater(): void {
    clearTimeout(preparing)
    preparing = setTimeout(() => horizon.prepare(), QUIET_MS)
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
      if (track) announce('Up next', applyEdit(track, user.edits[track.id]).title)
    }
    if (playback.startId !== before.startId) seconds = 0
    send({ playback })
    save()
  }

  function change(patch: Partial<Settings>): void {
    settings = mergeSettings(settings, patch)
    shell.applySettings(settings)
    horizon.applySettings(settings)
    if (patch.startWithWindows !== undefined) startWithWindows(settings.startWithWindows)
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
    const asking = shell.ui.songsOpen
      ? dialog.showOpenDialog(shell.songs, options)
      : dialog.showOpenDialog(options)
    const result = await asking.finally(() => (shell.busy = false))
    if (result.canceled) return
    change({ folders: [...settings.folders, ...result.filePaths] })
    await scan(true)
  }

  function showHorizon(pull?: Pull): void {
    const { displayId } = shell.ui
    const display = screen.getAllDisplays().find((d) => d.id === displayId)
    horizon.prepare()
    horizon.show(pull ?? null, display ?? screen.getPrimaryDisplay())
  }

  async function command(c: Command, byPlayer: boolean): Promise<void> {
    switch (c.type) {
      case 'songs':
        if (c.open === undefined) shell.toggleSongs(byPlayer)
        else shell.openSongs(c.open)
        break
      case 'tuck':
        shell.tuck(c.on)
        break
      case 'studio':
        shell.setStudio(c.on)
        break
      case 'horizon:pull':
        horizon.startPull(c.pull)
        break
      case 'horizon:release':
        horizon.release()
        break
      case 'horizon:drag':
        if (c.phase === 'start') horizon.startDrag(c.from)
        else horizon.endDrag()
        break
      case 'horizon:show':
        showHorizon(c.pull)
        break
      case 'horizon:close':
        horizon.close()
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
    horizon: () => (horizon.view.phase === 'open' ? horizon.close() : showHorizon()),
    next: () => dispatch({ type: 'next' }),
    prev: () => dispatch({ type: 'prev' }),
    addFolder: () => void addFolder(),
    quit: () => app.quit()
  })

  ipcMain.handle('state', state)
  ipcMain.handle('resume', () => seconds)
  ipcMain.handle('screen-source', (_, displayId: number) => shell.screenSource(displayId))
  ipcMain.handle('add-picture', (_, jpeg: unknown) => pictures.add(jpeg))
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
  ipcMain.on('command', (event, c: Command) => {
    void command(c, event.sender === shell.player.webContents)
  })
  ipcMain.on('progress', (_, value: number) => {
    seconds = value
    save()
  })
  ipcMain.on('parts', (event, parts: Part[]) => {
    if (event.sender === shell.player.webContents) shell.setPlayerParts(parts)
    else if (event.sender === horizon.window?.webContents) horizon.setParts(parts)
  })
  ipcMain.on('hold', (event, on: boolean) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (window) clicks.hold(window, on)
  })
  // The clock goes from the player to Horizon, and its buttons the other way.
  ipcMain.on('time', (_, time: Clock) => horizon.window?.webContents.send('time', time))
  ipcMain.on('control', (_, control: Control) => shell.player.webContents.send('control', control))
  ipcMain.on('sound', (_, sound: Float32Array) => {
    if (horizon.view.phase !== 'hidden') horizon.window?.webContents.send('sound', sound)
  })
  ipcMain.on('drag', (_, phase: 'start' | 'end') =>
    phase === 'start' ? shell.startDrag() : shell.endDrag()
  )

  // The live glass needs the screen. Nothing else is ever asked for, or allowed.
  session.defaultSession.setPermissionRequestHandler((_, permission, allow) =>
    allow(permission === 'media' || permission === 'display-capture')
  )

  serveMedia(library, pictures)
  prepareLater()
  tray.refresh(state())

  const saveNow = (): void => {
    file.flush()
    library.flush()
  }
  // Quitting asks every window first. This doesn't wait for anything that may be stuck.
  const closeNow = (): void => {
    saveNow()
    app.exit()
  }
  if (globalShortcut.register(SONGS_SHORTCUT, () => shell.toggleSongs())) {
    shell.setShortcuts({ shortcut: 'Ctrl + Alt + M' })
  }
  listenForRestart(closeNow, (works) =>
    shell.setShortcuts({ restartShortcut: works ? 'Ctrl + Alt + Shift + M' : null })
  )
  app.on('second-instance', () => shell.openSongs(true))
  app.on('window-all-closed', () => app.quit())
  app.on('will-quit', () => {
    clicks.stop()
    globalShortcut.unregisterAll()
    saveNow()
  })

  void scan(firstRun).then(() => {
    // Nothing to play yet: show where to pick a folder.
    const { tracks, scan: progress } = library.state
    if (firstRun && !progress.busy && !tracks.length) shell.openSongs(true)
  })
}
