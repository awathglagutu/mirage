import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fingerprint } from '../src/main/fingerprint'
import { JsonFile } from '../src/main/json-file'

let folder = ''
beforeEach(() => (folder = mkdtempSync(join(tmpdir(), 'mirage-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

/** Sound that never repeats, so every piece of it is different. */
const noise = (length: number, seed: number): Buffer => {
  const data = Buffer.alloc(length)
  for (let i = 0, x = seed; i < length; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff
    data[i] = x >> 16
  }
  return data
}

const idOf = async (...parts: (Buffer | string)[]): Promise<string> => {
  const data = Buffer.concat(
    parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : p))
  )
  const path = join(folder, 'song')
  writeFileSync(path, data)
  return fingerprint(path, data.length)
}

const uint = (n: number, little = false): Buffer => {
  const b = Buffer.alloc(4)
  if (little) b.writeUInt32LE(n)
  else b.writeUInt32BE(n)
  return b
}

const id3 = (length: number): Buffer =>
  Buffer.concat([
    Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, (length >> 7) & 127, length & 127]),
    noise(length, 9)
  ])

describe('recognising a song', () => {
  const music = noise(1_300_000, 1)

  it('sees the same MP3 whatever its tags say', async () => {
    const plain = await idOf(music)
    expect(plain).toMatch(/^[0-9a-f]{16}$/)
    expect(await idOf(id3(900), music)).toBe(plain)
    expect(await idOf(id3(5000), music, `TAG${' '.repeat(125)}`)).toBe(plain)
  })

  it('tells songs apart that start the same way', async () => {
    const silence = Buffer.alloc(200_000)
    expect(await idOf(silence, noise(900_000, 2))).not.toBe(await idOf(silence, noise(900_000, 3)))
  })

  it('looks past the tags of FLAC files', async () => {
    const block = (last: boolean, length: number): Buffer =>
      Buffer.concat([
        Buffer.from([last ? 0x84 : 0x04, 0, length >> 8, length & 255]),
        noise(length, 4)
      ])
    const a = await idOf('fLaC', block(false, 34), block(true, 300), music)
    expect(await idOf('fLaC', block(false, 34), block(false, 9000), block(true, 20), music)).toBe(a)
  })

  it('finds the sound inside M4A and WAV files', async () => {
    const box = (name: string, data: Buffer): Buffer =>
      Buffer.concat([uint(data.length + 8), Buffer.from(name), data])
    const m4a = (tags: number): Promise<string> =>
      idOf(box('ftyp', Buffer.from('M4A 0000')), box('moov', noise(tags, 5)), box('mdat', music))
    expect(await m4a(400)).toBe(await m4a(70_000))

    const chunk = (name: string, data: Buffer): Buffer =>
      Buffer.concat([Buffer.from(name), uint(data.length, true), data])
    const wav = (tags: number): Promise<string> =>
      idOf('RIFF', uint(0), 'WAVE', chunk('LIST', noise(tags, 6)), chunk('data', music))
    expect(await wav(40)).toBe(await wav(4000))
  })

  it('copes with files that are tiny or broken', async () => {
    expect(await idOf('x')).toMatch(/^[0-9a-f]{16}$/)
    expect(await idOf('fLaC')).toMatch(/^[0-9a-f]{16}$/)
    expect(await idOf('RIFF')).toMatch(/^[0-9a-f]{16}$/)
  })
})

describe('saving', () => {
  const open = (): JsonFile<{ n: number }> =>
    new JsonFile<{ n: number }>(join(folder, 'a.json'), { backup: true })
  const save = (file: JsonFile<{ n: number }>, n: number): void => {
    file.save(() => ({ n }))
    file.flush()
  }

  it('falls back to the version before when the file is damaged', () => {
    const file = open()
    expect(file.read()).toEqual({})
    save(file, 1)
    save(file, 2)
    expect(open().read()).toEqual({ n: 2 })

    writeFileSync(join(folder, 'a.json'), '{"n": 3')
    const again = open()
    expect(again.read()).toEqual({ n: 1 })
    save(again, 4)
    expect(open().read()).toEqual({ n: 4 })
    expect(readFileSync(join(folder, 'a.json.bak'), 'utf8')).toBe('{"n":1}')
  })
})
