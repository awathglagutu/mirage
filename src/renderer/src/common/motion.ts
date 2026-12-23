/** Goes to `goal` smoothly, at the same speed whatever the frame rate. */
export const approach = (now: number, goal: number, dt: number, seconds: number): number =>
  now + (goal - now) * (1 - Math.exp(-dt / seconds))
