import type { Lens, Spot } from './scene'

const approach = (now: number, goal: number, dt: number, seconds: number): number =>
  now + (goal - now) * (1 - Math.exp(-dt / seconds))

/**
 * Finds everything marked with `data-lens` and tells the scene where to put glass.
 * The page stays in charge: move, hide or press a button there, and its glass follows.
 */
export class Lenses {
  private readonly feelings = new WeakMap<Element, { over: number; pressed: number; on: number }>()
  /** True while a piece of glass is still changing. */
  busy = false

  /** `area` is the part of the page the scene covers. */
  read(root: HTMLElement, area: DOMRect, shown: number, dt: number): Lens[] {
    this.busy = false
    return Array.from(root.querySelectorAll<HTMLElement>('[data-lens]'), (element) => {
      const feeling = this.feelings.get(element) ?? { over: 0, pressed: 0, on: 0 }
      this.feelings.set(element, feeling)
      // The bead lies under the slider that moves it.
      const hand = element.dataset['lens'] === 'bead' ? element.parentElement! : element
      this.move(feeling, 'over', element.dataset['lens'] !== 'slab' && hand.matches(':hover'), dt)
      this.move(feeling, 'pressed', element.matches('button:active, [data-lens="bead"]:active'), dt)
      this.move(feeling, 'on', element.getAttribute('aria-pressed') === 'true', dt)
      const { opacity, borderTopLeftRadius } = getComputedStyle(element)
      const spot = spotOf(element.getBoundingClientRect(), area)
      const round =
        (parseFloat(borderTopLeftRadius) * element.getBoundingClientRect().width) /
        Math.max(1, element.offsetWidth) /
        area.height
      return {
        ...spot,
        corner: Math.min(round, spot.w, spot.h),
        ...feeling,
        seen: Number(opacity) * shown
      }
    })
  }

  private move<K extends string>(from: Record<K, number>, key: K, on: boolean, dt: number): void {
    const goal = on ? 1 : 0
    if (from[key] === goal) return
    from[key] = approach(from[key], goal, dt, on ? 0.05 : 0.14)
    if (Math.abs(from[key] - goal) < 0.004) from[key] = goal
    this.busy = true
  }
}

/** From pixels on the page to the measures of the scene. */
export const spotOf = (box: DOMRect, area: DOMRect): Spot => ({
  x: (box.x + box.width / 2 - area.x) / area.height,
  y: 1 - (box.y + box.height / 2 - area.y) / area.height,
  w: box.width / 2 / area.height,
  h: box.height / 2 / area.height
})
