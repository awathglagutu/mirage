import { useEffect, useState } from 'react'
import { mainColours } from '@shared/colour'

/** Big enough for a full card on a sharp screen, even when zoomed in. */
const LARGEST = 1400
const SAMPLE = 48

export interface Picture {
  id: string
  ratio: number
  colours: string[]
}

function canvasOf(image: ImageBitmap, largest: number): HTMLCanvasElement {
  const scale = Math.min(1, largest / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No canvas')
  // See-through parts would turn black in a JPEG.
  context.fillStyle = '#14212b'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

function coloursIn(image: ImageBitmap): string[] {
  const canvas = canvasOf(image, SAMPLE)
  const context = canvas.getContext('2d')!
  return mainColours(context.getImageData(0, 0, canvas.width, canvas.height).data)
}

/** Makes a jacket picture out of any image the user gives, or returns null if it isn't one. */
export async function takePicture(source: Blob): Promise<Picture | null> {
  try {
    const image = await createImageBitmap(source)
    const canvas = canvasOf(image, LARGEST)
    const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9))
    const id = jpeg && (await window.mirage.addPicture(await jpeg.arrayBuffer()))
    return id ? { id, ratio: image.width / image.height, colours: coloursIn(image) } : null
  } catch {
    return null
  }
}

/** Shape and main colours of a picture Mirage already has. */
export function usePicture(url: string | null): { ratio: number; colours: string[] } | null {
  const [loaded, setLoaded] = useState<{ url: string; ratio: number; colours: string[] } | null>(
    null
  )
  useEffect(() => {
    if (!url) return
    let stale = false
    fetch(url)
      .then((r) => r.blob())
      .then((blob) => createImageBitmap(blob))
      .then((image) => {
        if (!stale) setLoaded({ url, ratio: image.width / image.height, colours: coloursIn(image) })
      })
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [url])
  return loaded?.url === url ? loaded : null
}
