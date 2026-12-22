import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * A small JSON file that is saved shortly after it changes. It is written to a
 * temporary file first, so a crash halfway never leaves a broken file behind.
 */
export class JsonFile<T> {
  private timer: NodeJS.Timeout | null = null
  private pending: (() => T) | null = null

  constructor(
    private readonly path: string,
    private readonly delay = 400
  ) {}

  read(): Partial<T> {
    try {
      return JSON.parse(readFileSync(this.path, 'utf8')) as Partial<T>
    } catch {
      return {}
    }
  }

  save(value: () => T): void {
    this.pending = value
    this.timer ??= setTimeout(() => this.flush(), this.delay)
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.pending) return
    const text = JSON.stringify(this.pending())
    this.pending = null
    try {
      mkdirSync(dirname(this.path), { recursive: true })
      writeFileSync(`${this.path}.tmp`, text)
      renameSync(`${this.path}.tmp`, this.path)
    } catch (error) {
      console.error(`Could not save ${this.path}`, error)
    }
  }
}
