import { join } from 'node:path'
import { app } from 'electron'

/**
 * What Windows starts when you sign in. Without an installer, that is the same as the
 * desktop icon. No quotes around the path: Electron adds them itself.
 */
const item = app.isPackaged ? {} : { args: [join(import.meta.dirname, '../../scripts/launch.mjs')] }

export function startWithWindows(on: boolean): void {
  app.setLoginItemSettings({ openAtLogin: on, ...item })
}

/** Compares the setting with what Windows will really do, and returns what it should say. */
export function checkStartUp(on: boolean): boolean {
  if (!on) return false
  const { openAtLogin, executableWillLaunchAtLogin } = app.getLoginItemSettings(item)
  // It can also be turned off in Windows itself, and that has to stay off.
  if (openAtLogin) return executableWillLaunchAtLogin
  // Windows doesn't know this Mirage, for example because its folder moved.
  startWithWindows(true)
  return true
}
