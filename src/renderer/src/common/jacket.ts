import { drawJacket, jacketFor } from '@shared/art'
import { mainColours, toHex, toPalette, toRgb } from '@shared/colour'
import { MIDDLE } from '@shared/looks'
import type { Crop, DrawnJacket, Palette, Track } from '@shared/types'
import { pictureUrl } from './cover'

/** Drawn jackets are made of fine lines. This is the size they look best at. */
const DRAWN = 150

/** A jacket as a picture, with the colours of the world around it. */
export interface Sleeve {
  track: Track
  canvas: HTMLCanvasElement
  palette: Palette
}

function newCanvas(size: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('No canvas')
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

/** The same piece of the picture as on the round button of the player. */
async function photographed(url: string, crop: Crop, size: number): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(await (await fetch(url)).blob())
  const { canvas, context } = newCanvas(size)
  const ratio = image.width / image.height
  const width = Math.max(1, ratio) * crop.zoom * size
  const height = width / ratio
  context.drawImage(image, (size - width) * crop.x, (size - height) * crop.y, width, height)
  return canvas
}

/** Drawn jackets are CSS. A tiny SVG page turns that into a picture. */
async function drawn(jacket: DrawnJacket, size: number): Promise<HTMLCanvasElement> {
  const style = `width:${DRAWN}px;height:${DRAWN}px;background:${drawJacket(jacket)}`
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${DRAWN} ${DRAWN}">` +
    `<foreignObject width="${DRAWN}" height="${DRAWN}"><div xmlns="http://www.w3.org/1999/xhtml" style="${style}"></div></foreignObject></svg>`
  const image = new Image()
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  await image.decode()
  const { canvas, context } = newCanvas(size)
  context.drawImage(image, 0, 0, size, size)
  return canvas
}

/** Colours for a landscape: the light has to be light and the dark has to be dark. */
function landscape(colours: Palette): Palette {
  const [light, middle, dark] = [toRgb(colours[0]), toRgb(colours[1]), toRgb(colours[2])]
  const lift = Math.max(1, 225 / Math.max(1, ...light))
  const sink = Math.min(1, 74 / Math.max(1, ...dark))
  const calm = Math.min(1, 200 / Math.max(1, ...middle))
  return [
    toHex(light.map((n) => n * lift)),
    toHex(middle.map((n) => n * calm)),
    toHex(dark.map((n) => n * sink))
  ]
}

/** `size` is the number of pixels on each side. */
export async function sleeveOf(track: Track, size = 512): Promise<Sleeve> {
  const { jacket } = track
  const drawing =
    jacket?.kind === 'drawn' ? jacket : jacket || track.cover ? null : jacketFor(track.id)
  if (drawing) {
    return { track, canvas: await drawn(drawing, size), palette: landscape(drawing.colours) }
  }

  const picture = jacket?.kind === 'picture' ? jacket : null
  const canvas = await photographed(
    pictureUrl(picture?.picture ?? 'own', track.id),
    picture?.disc ?? MIDDLE,
    size
  )
  const small = document.createElement('canvas')
  small.width = small.height = 48
  const context = small.getContext('2d')!
  context.drawImage(canvas, 0, 0, 48, 48)
  const found = mainColours(context.getImageData(0, 0, 48, 48).data, 3)
  return { track, canvas, palette: landscape(toPalette(found)) }
}
