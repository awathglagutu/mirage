import type { BrowserWindow } from 'electron'

/** This many crashes within this time are no accident. Loading again would only go on forever. */
const TOO_MANY = 3
const WITHIN_MS = 60_000

/**
 * Loads a page again after it crashed. All state lives in the main process, so
 * the page comes back as it was. `crashed` tidies up what it can't finish anymore.
 */
export function recover(window: BrowserWindow, crashed: (again: boolean) => void): void {
  let times: number[] = []
  window.webContents.on('render-process-gone', (_, { reason }) => {
    if (reason === 'clean-exit' || window.isDestroyed()) return
    const now = Date.now()
    times = [...times.filter((t) => now - t < WITHIN_MS), now]
    const again = times.length < TOO_MANY
    console.error(`The page of "${window.getTitle()}" crashed (${reason})`)
    crashed(again)
    if (again) window.webContents.reload()
  })
}
