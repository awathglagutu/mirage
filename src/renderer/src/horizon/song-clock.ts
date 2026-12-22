import type { Clock } from '@shared/types'

/**
 * How far the song is. The player says so a few times a second. In between, this
 * keeps counting, so that the bar flows instead of ticking.
 */
export class SongClock {
  private at = 0
  private length = 0
  private since = 0

  hear({ at, length }: Clock): void {
    this.at = at
    this.length = length
    this.since = performance.now()
  }

  jump(to: number): void {
    this.hear({ at: to, length: this.length })
  }

  /** Seconds right now. */
  seconds(running: boolean): number {
    // If the player stops talking, don't run off without it.
    const passed = running ? Math.min(0.6, (performance.now() - this.since) / 1000) : 0
    return Math.min(this.length, this.at + passed)
  }

  /** From 0 to 1. */
  part(running: boolean): number {
    return this.length > 0 ? this.seconds(running) / this.length : 0
  }
}
