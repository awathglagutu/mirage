import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isClick } from '@shared/press'
import { steadyClicks } from '../src/renderer/src/common/steady-clicks'

describe('pressing a button', () => {
  it('leaves room for a hand that moves', () => {
    expect(isClick(0, 0)).toBe(true)
    expect(isClick(-9, 9)).toBe(true)
    expect(isClick(15, 0)).toBe(false)
    expect(isClick(10, -11)).toBe(false)
  })
})

/** Just enough of a page: buttons, and a window that hears everything first. */
class FakeButton {
  clicks = 0
  closest = (): FakeButton => this
  contains = (other: unknown): boolean => other === this
  click(): void {
    this.clicks++
    send('click', this)
  }
}
const nowhere = { closest: () => null }

let page: EventTarget
function send(type: string, target: unknown, x = 0, y = 0): void {
  const event = Object.assign(new Event(type), { button: 0, screenX: x, screenY: y })
  Object.defineProperty(event, 'target', { value: target })
  page.dispatchEvent(event)
}

describe('buttons that move', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    page = new EventTarget()
    vi.stubGlobal('window', Object.assign(page, { setTimeout: globalThis.setTimeout }))
    steadyClicks()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('get their click when they slid away during the press', () => {
    const button = new FakeButton()
    send('pointerdown', button)
    send('pointerup', nowhere, 5, 0)
    vi.runAllTimers()
    expect(button.clicks).toBe(1)
  })

  it('get no second click when the browser made one', () => {
    const button = new FakeButton()
    send('pointerdown', button)
    send('pointerup', button)
    send('click', button)
    vi.runAllTimers()
    expect(button.clicks).toBe(0)
  })

  it('get none after a drag, even one that came back', () => {
    const button = new FakeButton()
    send('pointerdown', button)
    send('pointermove', button, 60, 0)
    send('pointerup', nowhere, 2, 0)
    vi.runAllTimers()
    expect(button.clicks).toBe(0)
  })

  it('get none when the press began beside them, or was called off', () => {
    const button = new FakeButton()
    send('pointerdown', nowhere)
    send('pointerup', button)
    send('pointerdown', button)
    send('pointercancel', button)
    send('pointerup', nowhere)
    vi.runAllTimers()
    expect(button.clicks).toBe(0)
  })
})
