import { createHash } from 'node:crypto'
import { existsSync, watch, type FSWatcher } from 'node:fs'
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { nativeImage } from 'electron'
import { parseFile, selectCover } from 'music-metadata'
import { tintFor } from '@shared/art'
import type { Library as LibraryState, Track } from '@shared/types'
import { fingerprint } from './fingerprint'
import { JsonFile } from './json-file'
import { folderName, guessFromName, isAudio } from './tags'

interface Entry {
  path: string
  size: number
  changed: number
  track: Track
}

interface Cache {
  version: number
  entries: Entry[]
}

const VERSION = 2
const PARALLEL = 6
const COVER_SIZE = 480

const inside = (path: string, folder: string): boolean =>
  path === folder ||
  path.startsWith(folder.replace(/[\\/]$/, '') + (folder.includes('\\') ? '\\' : '/'))

/** How songs were recognised before `fingerprint`: by where they are. */
const legacyId = (path: string): string =>
  createHash('sha1')
    .update(process.platform === 'win32' ? path.toLowerCase() : path)
    .digest('hex')
    .slice(0, 16)

/** Finds the music in the user's folders, reads the tags and keeps up with changes. */
export class Library {
  private entries = new Map<string, Entry>()
  private readonly cache: JsonFile<Cache>
  private readonly covers: string
  private watchers: FSWatcher[] = []
  private rescanTimer: NodeJS.Timeout | null = null
  private run = 0
  private scan = { busy: false, done: 0, total: 0 }

  constructor(
    dataFolder: string,
    private readonly changed: () => void
  ) {
    this.cache = new JsonFile<Cache>(join(dataFolder, 'library.json'), { delay: 1500 })
    this.covers = join(dataFolder, 'covers')
    const saved = this.cache.read()
    if (saved.version === VERSION) {
      for (const entry of saved.entries ?? []) this.entries.set(entry.track.id, entry)
    }
  }

  get state(): LibraryState {
    return { tracks: [...this.entries.values()].map((e) => e.track), scan: this.scan }
  }

  get ids(): Set<string> {
    return new Set(this.entries.keys())
  }

  /** Old ids of the songs in the library, with their new ones. */
  get legacyIds(): Map<string, string> {
    return new Map([...this.entries].map(([id, entry]) => [legacyId(entry.path), id]))
  }

  pathOf(id: string): string | null {
    return this.entries.get(id)?.path ?? null
  }

  coverOf(id: string): string | null {
    return this.entries.get(id)?.track.cover ? join(this.covers, `${id}.jpg`) : null
  }

  flush(): void {
    this.cache.flush()
  }

  /** Reads all folders again. Files that did not change are not opened. */
  async update(folders: string[]): Promise<void> {
    const run = ++this.run
    this.watch(folders)
    this.scan = { busy: true, done: 0, total: 0 }
    this.changed()

    // Songs on a drive that is not connected right now are kept, not forgotten.
    const missing = folders.filter((f) => !existsSync(f))
    const found: string[] = []
    for (const folder of folders) if (!missing.includes(folder)) await this.walk(folder, found)
    if (run !== this.run) return

    const known = new Map([...this.entries.values()].map((e) => [e.path, e]))
    const next = new Map<string, Entry>()
    for (const [id, entry] of this.entries) {
      if (missing.some((folder) => inside(entry.path, folder))) next.set(id, entry)
    }

    const todo: { path: string; size: number; changed: number }[] = []
    for (const path of found) {
      const info = await stat(path).catch(() => null)
      if (!info) continue
      const old = known.get(path)
      if (old && old.size === info.size && old.changed === info.mtimeMs) next.set(old.track.id, old)
      else todo.push({ path, size: info.size, changed: info.mtimeMs })
    }
    if (run !== this.run) return

    this.entries = next
    this.scan = { busy: todo.length > 0, done: 0, total: todo.length }
    this.changed()

    await mkdir(this.covers, { recursive: true })
    const taken = new Set(next.keys())
    let shown = Date.now()
    const worker = async (): Promise<void> => {
      for (let file = todo.pop(); file; file = todo.pop()) {
        const base = await fingerprint(file.path, file.size).catch(() => legacyId(file!.path))
        // The same song can be in two folders. Each copy gets an id of its own.
        let id = base
        for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
        taken.add(id)
        const track = await this.read(id, file.path)
        if (run !== this.run) return
        this.entries.set(id, { ...file, track })
        this.scan = { ...this.scan, done: this.scan.done + 1 }
        if (Date.now() - shown > 500) {
          shown = Date.now()
          this.changed()
        }
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker))
    if (run !== this.run) return

    this.scan = { busy: false, done: 0, total: 0 }
    this.cache.save(() => ({ version: VERSION, entries: [...this.entries.values()] }))
    this.changed()
    await this.tidyCovers()
  }

  private async tidyCovers(): Promise<void> {
    for (const name of await readdir(this.covers).catch(() => [])) {
      if (!this.entries.has(name.replace(/\.jpg$/, ''))) {
        await unlink(join(this.covers, name)).catch(() => {})
      }
    }
  }

  private async walk(folder: string, found: string[]): Promise<void> {
    const items = await readdir(folder, { withFileTypes: true }).catch(() => [])
    for (const item of items) {
      if (item.name.startsWith('.') || item.name === '$RECYCLE.BIN') continue
      const path = join(folder, item.name)
      if (item.isDirectory()) await this.walk(path, found)
      else if (item.isFile() && isAudio(path)) found.push(path)
    }
  }

  private async read(id: string, path: string): Promise<Track> {
    const guess = guessFromName(path)
    const track: Track = {
      id,
      ...guess,
      album: 'Unknown album',
      duration: 0,
      folder: folderName(path),
      cover: false,
      tint: tintFor(id)
    }
    try {
      const { common, format } = await parseFile(path)
      track.title = common.title?.trim() || guess.title
      track.artist = common.artist?.trim() || guess.artist
      track.album = common.album?.trim() || track.album
      track.no = (common.discNumber ?? 0) * 1000 + (common.trackNumber ?? guess.no)
      // Some MP3s don't state their length. Only then is the whole file read.
      track.duration =
        format.duration ?? (await parseFile(path, { duration: true })).format.duration ?? 0
      const picture = selectCover(common.picture)
      if (picture) Object.assign(track, await this.saveCover(id, Buffer.from(picture.data)))
    } catch (error) {
      console.warn(`Could not read the tags of ${path}`, error)
    }
    return track
  }

  private async saveCover(id: string, data: Buffer): Promise<Partial<Track>> {
    const image = nativeImage.createFromBuffer(data)
    if (image.isEmpty()) return {}
    const { width, height } = image.getSize()
    const small =
      Math.min(width, height) > COVER_SIZE
        ? image.resize(width < height ? { width: COVER_SIZE } : { height: COVER_SIZE })
        : image
    await writeFile(join(this.covers, `${id}.jpg`), small.toJPEG(84))
    return { cover: true, tint: darkTint(image) }
  }

  private watch(folders: string[]): void {
    for (const watcher of this.watchers) watcher.close()
    this.watchers = folders.flatMap((folder) => {
      try {
        const watcher = watch(folder, { recursive: true }, () => this.later(folders))
        watcher.on('error', () => watcher.close())
        return [watcher]
      } catch {
        return []
      }
    })
  }

  /** Copying an album causes many changes at once, so wait until it goes quiet. */
  private later(folders: string[]): void {
    if (this.rescanTimer) clearTimeout(this.rescanTimer)
    this.rescanTimer = setTimeout(() => void this.update(folders), 2000)
  }
}

/** Average colour of a picture, made dark enough for white text. */
function darkTint(image: Electron.NativeImage): string {
  const pixels = image.resize({ width: 12, height: 12, quality: 'good' }).toBitmap()
  const sum = [0, 0, 0]
  let weight = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [b, g, r] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!]
    // Colourful pixels say more about a cover than grey ones.
    const w = 12 + Math.max(r, g, b) - Math.min(r, g, b)
    sum[0]! += r * w
    sum[1]! += g * w
    sum[2]! += b * w
    weight += w
  }
  const rgb = sum.map((n) => n / weight)
  const scale = Math.min(1, 92 / Math.max(1, ...rgb))
  return `#${rgb
    .map((n) =>
      Math.round(n * scale)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}
