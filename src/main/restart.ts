import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app, globalShortcut } from 'electron'
import { launcher } from './launcher'

/*
 * When Mirage hangs, it can't hear its own shortcut anymore. So a second, tiny
 * program listens for it: Mirage itself, started with this flag. The two are
 * connected by a line that breaks when either of them is gone.
 */
const FLAG = '--restart-helper'
const SHORTCUT = 'Control+Alt+Shift+M'
/** Mirage gets this long to save and close by itself. */
const PATIENCE_MS = 1000

type Message = 'ready' | 'taken' | 'close'

export const isHelper = process.argv.includes(FLAG)

/** All that the helper does. It never opens a window. */
export function runHelper(): void {
  let restarting = false

  app.setPath('userData', join(tmpdir(), 'mirage-helper'))
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('in-process-gpu')
  // Mirage has closed, in whatever way.
  process.on('disconnect', () => {
    if (restarting) startMirage()
    app.exit()
  })

  const restart = (): void => {
    if (restarting) return
    restarting = true
    tell('close')
    setTimeout(() => {
      // Still connected means it is still there, so this can't hit any other program.
      if (process.connected) process.kill(process.ppid)
    }, PATIENCE_MS)
  }
  void app.whenReady().then(() => {
    tell(globalShortcut.register(SHORTCUT, restart) ? 'ready' : 'taken')
  })
}

function tell(message: Message): void {
  // It may close right now. That is fine, and no reason for an error message.
  process.send?.(message, undefined, undefined, () => {})
}

function startMirage(): void {
  const env = { ...process.env }
  // `npm run dev` ends together with Mirage, and its pages with it.
  delete env['ELECTRON_RENDERER_URL']
  const options = process.argv.slice(process.argv.indexOf(FLAG) + 1)
  spawn(process.execPath, [...launcher, ...options], {
    env,
    detached: true,
    stdio: 'ignore'
  }).unref()
}

/** Starts the helper. `close` has to save and close, `available` hears if the shortcut works. */
export function listenForRestart(close: () => void, available: (shortcut: boolean) => void): void {
  const self = app.isPackaged ? [] : [join(import.meta.dirname, 'index.js')]
  // A new Mirage gets the same options as this one.
  const options = process.argv.slice(app.isPackaged ? 1 : 2)
  const helper = spawn(process.execPath, [...self, FLAG, ...options], {
    // Otherwise Windows ends it together with a Mirage that was closed by force.
    detached: true,
    stdio: ['ignore', 'ignore', 'ignore', 'ipc']
  })
  helper.on('message', (message: Message) => {
    if (message === 'close') close()
    else available(message === 'ready')
  })
  // Without a helper, Mirage listens by itself. That is enough unless it hangs completely.
  const listenAlone = (): void => {
    const restart = (): void => {
      app.relaunch()
      close()
    }
    available(globalShortcut.register(SHORTCUT, restart))
  }
  helper.on('error', listenAlone)
  helper.on('exit', listenAlone)
}
