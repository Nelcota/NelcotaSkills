/** The part of a picture that is in the circle: its center, in pixels of the picture, and the zoom. */
export type Frame = {
  x: number
  y: number
  zoom: number
}

export type Size = {
  width: number
  height: number
}

export const MAX_ZOOM = 4
export const ZOOM_STEP = 0.25

const MAX_BYTES = 5 * 1024 * 1024
const TYPES: ReadonlySet<string> = new Set(['image/jpeg', 'image/png', 'image/webp'])

/** Why a file cannot be a photo, or null when it can. */
export const checkFile = ({ type, size }: { type: string; size: number }) => {
  if (!TYPES.has(type)) return 'type' as const

  return size > MAX_BYTES ? ('size' as const) : null
}

/** How many pixels of the picture the circle shows across. */
export const sideOf = ({ width, height }: Size, zoom: number) => Math.min(width, height) / zoom

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

/** The same frame without leaving the picture, so the circle is always full. */
export const keepInside = (size: Size, frame: Frame): Frame => {
  const zoom = clamp(frame.zoom, 1, MAX_ZOOM)
  const half = sideOf(size, zoom) / 2

  return {
    zoom,
    x: clamp(frame.x, half, size.width - half),
    y: clamp(frame.y, half, size.height - half),
  }
}

/** The whole picture, as much as fits. */
export const centerOf = ({ width, height }: Size): Frame => ({
  x: width / 2,
  y: height / 2,
  zoom: 1,
})
