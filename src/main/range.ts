export type ByteRange = { start: number; end: number }

/**
 * Reads a "Range: bytes=…" header. Returns null when the whole file is wanted
 * and 'invalid' when the range lies outside the file.
 */
export function parseRange(header: string | null, size: number): ByteRange | null | 'invalid' {
  const match = header ? /^bytes=(\d*)-(\d*)$/.exec(header.trim()) : null
  if (!match || (!match[1] && !match[2])) return null
  const last = size - 1
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), last) : last
  return start > end || start > last ? 'invalid' : { start, end }
}
