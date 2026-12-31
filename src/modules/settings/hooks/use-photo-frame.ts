import { type KeyboardEvent, useEffect, useRef, useState } from 'react'

import { centerOf, type Frame, keepInside, sideOf, ZOOM_STEP } from '../photo.service'
import { useFramePointer } from './use-frame-pointer'

/** The pixels of the photo that is kept. The biggest place it appears in is a third of it. */
const SAVED_SIDE = 320
const QUALITY = 0.86

/** How much an arrow moves, as a part of what is in the circle. */
const ARROW = 0.06

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-ARROW, 0],
  ArrowRight: [ARROW, 0],
  ArrowUp: [0, -ARROW],
  ArrowDown: [0, ARROW],
}

const ZOOMS: Readonly<Record<string, number>> = {
  '+': ZOOM_STEP,
  '=': ZOOM_STEP,
  '-': -ZOOM_STEP,
}

const draw = (canvas: HTMLCanvasElement, picture: ImageBitmap, frame: Frame) => {
  const side = sideOf(picture, frame.zoom)

  canvas
    .getContext('2d')
    ?.drawImage(
      picture,
      frame.x - side / 2,
      frame.y - side / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    )
}

/** Moving a picture under a circle: drag it, tap what goes to the center, or use the keyboard. */
export const usePhotoFrame = (picture: ImageBitmap) => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const small = useRef<HTMLCanvasElement>(null)
  const [frame, setFrame] = useState(() => centerOf(picture))

  useEffect(() => {
    for (const { current } of [canvas, small]) {
      if (current !== null) draw(current, picture, frame)
    }
  }, [picture, frame])

  const put = (next: Frame) => setFrame(keepInside(picture, next))

  const zoomBy = (step: number) => put({ ...frame, zoom: frame.zoom + step })

  const pointer = useFramePointer({ picture, frame, onMove: put })

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const arrow = ARROWS[event.key]
    const zoom = ZOOMS[event.key]

    if (arrow === undefined && zoom === undefined) return

    event.preventDefault()

    if (zoom !== undefined) {
      zoomBy(zoom)

      return
    }

    const side = sideOf(picture, frame.zoom)
    const [x = 0, y = 0] = arrow ?? []

    put({ ...frame, x: frame.x + x * side, y: frame.y + y * side })
  }

  /** Drawing it again leaves behind what cameras write in a file, such as where it was taken. */
  const read = () => {
    const saved = document.createElement('canvas')

    saved.width = SAVED_SIDE
    saved.height = SAVED_SIDE
    draw(saved, picture, frame)

    return saved.toDataURL('image/webp', QUALITY)
  }

  return { canvas, small, frame, zoomBy, read, handlers: { ...pointer, onKeyDown } }
}
