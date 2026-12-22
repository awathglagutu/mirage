import { basename, dirname, extname } from 'node:path'

export const AUDIO = new Set(['.mp3', '.m4a', '.aac', '.flac', '.ogg', '.opus', '.wav', '.weba'])

export const isAudio = (path: string): boolean =>
  AUDIO.has(extname(path).toLowerCase()) && !basename(path).startsWith('._')

export const MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.weba': 'audio/webm'
}

/**
 * Best guess for files without tags: "03 - Odd Weather - Window Seat.mp3"
 * becomes track 3, "Window Seat" by "Odd Weather".
 */
export function guessFromName(path: string): { title: string; artist: string; no: number } {
  let name = basename(path, extname(path)).replace(/_/g, ' ').trim()
  let no = 0
  const numbered = /^(\d{1,3})(?:\s*[-.)]\s*|\s+)(?=\S)(.+)$/.exec(name)
  if (numbered && !/^\d+$/.test(numbered[2]!)) {
    no = Number(numbered[1])
    name = numbered[2]!
  }
  const split = /^(.+?)\s+[-–]\s+(.+)$/.exec(name)
  return split
    ? { artist: split[1]!, title: split[2]!, no }
    : { artist: 'Unknown artist', title: name, no }
}

export const folderName = (path: string): string => basename(dirname(path)) || 'Music'
