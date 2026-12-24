/** How far the pointer may drift, in pixels, during a press that is still a click. */
const DRIFT = 14

/** Fast hands move while they click. Without some room for that, buttons seem to miss presses. */
export const isClick = (dx: number, dy: number): boolean => Math.hypot(dx, dy) < DRIFT
