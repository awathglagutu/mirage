import {
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement
} from 'react'
import { dragCrop, MAX_ZOOM } from '@shared/looks'
import type { Crop, PictureJacket } from '@shared/types'
import { jacketCss } from '../common/cover'

/** A piece of a picture that is dragged and zoomed into place, shown exactly as it will look. */
export function Cropper(props: {
  label: string
  jacket: PictureJacket
  trackId: string | null
  crop: Crop
  width: number
  height: number
  round?: boolean
  onChange(crop: Crop): void
}): ReactElement {
  const { label, jacket, trackId, crop, width, height, round, onChange } = props
  const last = useRef<{ x: number; y: number } | null>(null)
  const box = { width, height }

  const move = (x: number, y: number): void => onChange(dragCrop(jacket.ratio, crop, box, { x, y }))
  const zoom = (value: number): void =>
    onChange({ ...crop, zoom: Math.max(1, Math.min(MAX_ZOOM, value)) })

  const onPointerMove = (e: PointerEvent): void => {
    if (!last.current) return
    move(e.clientX - last.current.x, e.clientY - last.current.y)
    last.current = { x: e.clientX, y: e.clientY }
  }
  const onKeyDown = (e: KeyboardEvent): void => {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-8, 0],
      ArrowRight: [8, 0],
      ArrowUp: [0, -8],
      ArrowDown: [0, 8]
    }
    const by = steps[e.key]
    if (!by) return
    e.preventDefault()
    move(...by)
  }

  return (
    <div className="crop" data-round={round || undefined}>
      <div
        className="crop-picture"
        role="group"
        aria-label={`${label}. Drag the picture, or use the arrow keys`}
        tabIndex={0}
        style={{
          width,
          height,
          background: jacketCss(jacket, trackId, crop, width / height)
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          last.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMove={onPointerMove}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
        onKeyDown={onKeyDown}
        onWheel={(e) => zoom(crop.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))}
      />
      <label className="crop-zoom">
        <span>{label}</span>
        <input
          className="slider"
          type="range"
          aria-label={`${label}: zoom`}
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          style={{ '--value': `${((crop.zoom - 1) / (MAX_ZOOM - 1)) * 100}%` } as CSSProperties}
          onChange={(e) => zoom(Number(e.target.value))}
        />
      </label>
    </div>
  )
}
