import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

interface Options {
  /** Milliseconds between a change and saving it. */
  delay?: number
  /** Keeps the version before the last one, for when the file gets damaged. */
  backup?: boolean
}

/**
 * A small JSON file that is saved shortly after it changes. It is written to a
 * temporary file first, so a crash halfway never leaves a broken file behind.
 */
export class JsonFile<T> {
  private timer: NodeJS.Timeout | null = null
  private pending: (() => T) | null = null
  private readonly delay: number
  private readonly backup: boolean
  private damaged = false

  constructor(
    private readonly path: string,
    { delay = 400, backup = false }: Options = {}
  ) {
    this.delay = delay
    this.backup = backup
  }

  read(): Partial<T> {
    const main = this.parse(this.path)
    if (main) return main
    this.damaged = true
    return (this.backup && this.parse(`${this.path}.bak`)) || {}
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
      // A damaged file must not replace the good backup.
      if (this.backup && !this.damaged) renameSync(this.path, `${this.path}.bak`)
      renameSync(`${this.path}.tmp`, this.path)
      this.damaged = false
    } catch (error) {
      console.error(`Could not save ${this.path}`, error)
    }
  }

  private parse(path: string): Partial<T> | null {
    try {
      const value: unknown = JSON.parse(readFileSync(path, 'utf8'))
      return value && typeof value === 'object' ? (value as Partial<T>) : null
    } catch {
      return null
    }
  }
}
