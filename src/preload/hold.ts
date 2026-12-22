import { ipcRenderer } from 'electron'

/**
 * Tells the main process when a mouse button is down in this window. It then
 * keeps the mouse, also when that leaves the visible part. Otherwise a slider
 * would let go halfway.
 */
export function reportHold(): void {
  let held = false
  const set = (on: boolean): void => {
    if (on === held) return
    held = on
    ipcRenderer.send('hold', on)
  }
  const up = (): void => set(false)
  window.addEventListener('pointerdown', () => set(true), true)
  window.addEventListener('pointerup', up, true)
  window.addEventListener('pointercancel', up, true)
  window.addEventListener('blur', up)
  // The release can get lost, in a system dialog for example. The next movement tells.
  window.addEventListener('pointermove', (e) => !e.buttons && up(), true)
  // By the time this arrives, any press from before it has been handled.
  ipcRenderer.on('held?', () => ipcRenderer.send('hold', held))
}
