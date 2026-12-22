import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { Readable } from 'node:stream'
import { protocol } from 'electron'
import type { Library } from './library'
import type { Pictures } from './pictures'
import { parseRange } from './range'
import { MIME } from './tags'

const SCHEME = 'mirage'

/** Has to run before the app is ready. */
export function registerScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        corsEnabled: true
      }
    }
  ])
}

/**
 * Serves mirage://track/<id>, mirage://cover/<id> and mirage://jacket/<id>. The
 * windows only ever see ids, so they can't open any other file.
 */
export function serveMedia(library: Library, pictures: Pictures): void {
  protocol.handle(SCHEME, async (request) => {
    const url = new URL(request.url)
    const id = url.pathname.slice(1)
    const sound = url.host === 'track'
    const path = sound
      ? library.pathOf(id)
      : url.host === 'jacket'
        ? pictures.pathOf(id)
        : library.coverOf(id)
    const info = path ? await stat(path).catch(() => null) : null
    if (!path || !info) return new Response(null, { status: 404 })

    const headers = new Headers({
      'Content-Type': sound ? (MIME[extname(path).toLowerCase()] ?? 'audio/mpeg') : 'image/jpeg',
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-cache'
    })
    const range = parseRange(request.headers.get('Range'), info.size)
    if (range === 'invalid') {
      headers.set('Content-Range', `bytes */${info.size}`)
      return new Response(null, { status: 416, headers })
    }
    const { start, end } = range ?? { start: 0, end: info.size - 1 }
    headers.set('Content-Length', String(info.size ? end - start + 1 : 0))
    if (range) headers.set('Content-Range', `bytes ${start}-${end}/${info.size}`)
    if (!info.size) return new Response(null, { status: 200, headers })

    const file = createReadStream(path, { start, end })
    // The browser drops a request when the user seeks. That is not an error.
    file.on('error', () => file.destroy())
    return new Response(Readable.toWeb(file) as unknown as ReadableStream, {
      status: range ? 206 : 200,
      headers
    })
  })
}
