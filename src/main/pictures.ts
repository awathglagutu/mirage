import { createHash } from 'node:crypto'
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { nativeImage } from 'electron'
import { isPictureId } from '@shared/looks'

const MAX_BYTES = 8 * 1024 * 1024
const DAY = 24 * 60 * 60 * 1000

/** The pictures people add in the studio. Mirage keeps its own copy of each. */
export class Pictures {
  private readonly folder: string

  constructor(dataFolder: string) {
    this.folder = join(dataFolder, 'jackets')
  }

  pathOf(id: string): string | null {
    return isPictureId(id) ? join(this.folder, `${id}.jpg`) : null
  }

  async add(jpeg: unknown): Promise<string | null> {
    if (!(jpeg instanceof ArrayBuffer) || jpeg.byteLength > MAX_BYTES) return null
    const data = Buffer.from(jpeg)
    if (nativeImage.createFromBuffer(data).isEmpty()) return null
    const id = createHash('sha1').update(data).digest('hex')
    await mkdir(this.folder, { recursive: true })
    await writeFile(join(this.folder, `${id}.jpg`), data)
    return id
  }

  /** Deletes pictures nobody uses any more. New ones stay a day, in case they are being edited. */
  async tidy(used: ReadonlySet<string>): Promise<void> {
    for (const name of await readdir(this.folder).catch(() => [])) {
      const id = name.replace(/\.jpg$/, '')
      if (!isPictureId(id) || used.has(id)) continue
      const path = join(this.folder, name)
      const info = await stat(path).catch(() => null)
      if (info && Date.now() - info.mtimeMs > DAY) await unlink(path).catch(() => {})
    }
  }
}
