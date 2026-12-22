import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { Readable } from 'node:stream'
import { protocol } from 'electron'
import type { Library } from './library'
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
 * Serves mirage://track/<id> and mirage://cover/<id>. The windows only ever see
 * ids, so they can't open any file that isn't in the library.
 */
export function serveMedia(library: Library): void {
  protocol.handle(SCHEME, async (request) => {
    const url = new URL(request.url)
    const id = url.pathname.slice(1)
    const cover = url.host === 'cover'
    const path = cover ? library.coverOf(id) : library.pathOf(id)
    const info = path ? await stat(path).catch(() => null) : null
    if (!path || !info) return new Response(null, { status: 404 })

    const headers = new Headers({
      'Content-Type': cover ? 'image/jpeg' : (MIME[extname(path).toLowerCase()] ?? 'audio/mpeg'),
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
