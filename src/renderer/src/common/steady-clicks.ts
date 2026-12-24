import { isClick } from '@shared/press'

/**
 * The browser only makes a click out of a press if the button is still under the
 * pointer when that comes up. Things move in here: the list slides on, the player
 * steps aside. Whoever is quick would press a button and nothing would happen. So a
 * button that was pressed gets its click, wherever it has gone since.
 */
export function steadyClicks(): void {
  let forget = (): void => {}

  const onDown = (down: PointerEvent): void => {
    forget()
    const button = (down.target as Element).closest('button')
    if (down.button !== 0 || !button) return
    let still = true
    let clicked = false

    const move = (e: PointerEvent): void => {
      still &&= isClick(e.screenX - down.screenX, e.screenY - down.screenY)
    }
    const click = (e: MouseEvent): void => {
      clicked ||= button.contains(e.target as Node)
    }
    const up = (e: PointerEvent): void => {
      move(e)
      // The browser's own click comes right after this, if there is one.
      window.setTimeout(() => {
        stop()
        if (still && !clicked) button.click()
      })
    }
    const stop = (): void => {
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', stop, true)
      window.removeEventListener('click', click, true)
    }
    forget = stop
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', stop, true)
    window.addEventListener('click', click, true)
  }
  window.addEventListener('pointerdown', onDown, true)
}
