import { BESIDE, movedBy, placeRow, type Around, type Place } from '@shared/sliver'
import { approach } from '../common/motion'

interface Slot {
  id: string
  peek: number
  /** Fades in when another song takes this place. */
  fresh: number
}

export interface Song extends Place {
  id: string
  /** Its place from the middle. Not a whole number while the row moves. */
  at: number
  seen: number
  peek: number
}

/**
 * The songs before and after this one, on one long line of numbered places. The
 * row slides along that line, so a song that was beside the jacket really becomes it.
 */
export class Row {
  private readonly slots = new Map<number, Slot>()
  private around: Around = { before: [], now: null, after: [], played: 0 }
  private goal = 0
  private at = 0

  show(to: Around, atOnce: boolean): void {
    this.goal += movedBy(this.around, to)
    this.around = to
    if (atOnce) this.at = this.goal
    const songs = [...to.before.slice(0, BESIDE).reverse(), to.now, ...to.after.slice(0, BESIDE)]
    const first = this.goal - Math.min(BESIDE, to.before.length)
    const wanted = new Map(songs.map((id, i) => [first + i, id]))
    for (let place = this.goal - BESIDE; place <= this.goal + BESIDE; place++) {
      const id = wanted.get(place)
      if (!id) this.slots.delete(place)
      else if (this.slots.get(place)?.id !== id) {
        this.slots.set(place, { id, peek: 0, fresh: atOnce ? 1 : 0 })
      }
    }
  }

  /** `pointed` is the place of the song under the mouse, from the middle. */
  step(dt: number, pointed: number | null, calm: boolean): void {
    this.at = calm ? this.goal : approach(this.at, this.goal, dt, 0.15)
    if (Math.abs(this.at - this.goal) < 0.0008) this.at = this.goal
    for (const [place, slot] of this.slots) {
      if (Math.abs(place - this.at) > BESIDE + 1.5) this.slots.delete(place)
      const goal = pointed !== null && place === this.goal + pointed ? 1 : 0
      slot.peek = approach(slot.peek, goal, dt, 0.09)
      if (Math.abs(slot.peek - goal) < 0.004) slot.peek = goal
      slot.fresh = calm ? 1 : Math.min(1, slot.fresh + dt / 0.2)
    }
  }

  /** From left to right. */
  get songs(): Song[] {
    const slots = [...this.slots].sort(([a], [b]) => a - b)
    const row = slots.map(([place, slot]) => ({ at: place - this.at, peek: slot.peek }))
    return placeRow(row).map((place, i) => {
      const { id, fresh } = slots[i]![1]
      return { ...place, ...row[i]!, id, seen: place.seen * fresh }
    })
  }

  /** From 0, on the way, to 1, when a song stands exactly in the middle. */
  get settled(): number {
    return Math.max(0, 1 - Math.abs(this.at - Math.round(this.at)) * 2)
  }

  /** Where a button for the song at this place is right now, from the middle. */
  offset(place: number): number {
    return this.goal + place - this.at
  }

  get busy(): boolean {
    if (this.at !== this.goal) return true
    return [...this.slots.values()].some((s) => s.fresh < 1 || (s.peek > 0 && s.peek < 1))
  }
}
