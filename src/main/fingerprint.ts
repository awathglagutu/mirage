import { createHash } from 'node:crypto'
import { open, type FileHandle } from 'node:fs/promises'

const PIECE = 64 * 1024
/** Several pieces, because many songs start with the same silence. */
const OFFSETS = [0, 256 * 1024, 1024 * 1024]

async function bytes(file: FileHandle, at: number, length: number): Promise<Buffer> {
  const buffer = Buffer.alloc(Math.max(0, length))
  const { bytesRead } = await file.read(buffer, 0, buffer.length, at)
  return buffer.subarray(0, bytesRead)
}

/**
 * Finds the part of a file that holds the sound, without titles and covers.
 * Tags sit in front of it in most formats, so changing them moves everything.
 */
async function sound(file: FileHandle, size: number): Promise<{ start: number; end: number }> {
  let start = 0
  let end = size
  let head = await bytes(file, 0, 12)

  // ID3 tags can sit in front of any format. Their size leaves out the top bit of each byte.
  if (head.toString('latin1', 0, 3) === 'ID3') {
    const [a, b, c, d] = head.subarray(6, 10)
    start = 10 + ((a! << 21) | (b! << 14) | (c! << 7) | d!) + (head[5]! & 0x10 ? 10 : 0)
    head = await bytes(file, start, 12)
  }
  const name = (at: number): string => head.toString('latin1', at, at + 4)

  if (name(0) === 'fLaC') {
    start += 4
    for (let last = false; !last && start < size;) {
      const block = await bytes(file, start, 4)
      if (block.length < 4) break
      last = (block[0]! & 0x80) !== 0
      start += 4 + block.readUIntBE(1, 3)
    }
  } else if (name(0) === 'RIFF' || name(4) === 'ftyp') {
    // Both are a row of labelled boxes. The sound is in the one called "data" or "mdat".
    const wav = name(0) === 'RIFF'
    let at = wav ? start + 12 : start
    while (at + 8 <= size) {
      const box = await bytes(file, at, 16)
      if (box.length < 8) break
      const label = box.toString('latin1', wav ? 0 : 4, wav ? 4 : 8)
      let length = wav ? box.readUInt32LE(4) + 8 : box.readUInt32BE(0)
      if (!wav && length === 1 && box.length === 16) length = Number(box.readBigUInt64BE(8))
      if (label === (wav ? 'data' : 'mdat')) {
        start = at + 8
        end = length > 8 ? Math.min(size, at + length) : size
        break
      }
      if (length < 8) break
      at += length + (wav ? length % 2 : 0)
    }
  } else if (name(0) === 'OggS') {
    // Titles are in the first pages, mixed with the sound. The end is only sound.
    start = Math.max(0, size - 4 * PIECE)
  }

  const tail = end >= 128 ? await bytes(file, end - 128, 3) : null
  if (tail?.toString('latin1') === 'TAG') end -= 128
  return start < end ? { start, end } : { start: 0, end: size }
}

/** An id that stays the same when a file is moved, renamed or gets new tags. */
export async function fingerprint(path: string, size: number): Promise<string> {
  const file = await open(path, 'r')
  try {
    const { start, end } = await sound(file, size)
    const hash = createHash('sha1')
    for (const offset of OFFSETS) {
      const at = start + offset
      if (at < end) hash.update(await bytes(file, at, Math.min(PIECE, end - at)))
    }
    return hash.digest('hex').slice(0, 16)
  } finally {
    await file.close()
  }
}
