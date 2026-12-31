import { type PointerEvent, useRef } from 'react'

import { type Frame, type Size, sideOf } from '../photo.service'

/** A press that moved less than this is a tap. */
const TAP_PX = 5

type Press = { startX: number; startY: number; frame: Frame }

type FramePointerInput = {
  picture: Size
  frame: Frame
  onMove: (frame: Frame) => void
}

/** The mouse and the finger over the circle: a drag moves the picture, a tap centers that point. */
export const useFramePointer = ({ picture, frame, onMove }: FramePointerInput) => {
  const press = useRef<Press | null>(null)

  /** Pixels of the picture for each pixel of the screen. */
  const scaleOf = (element: HTMLElement) => sideOf(picture, frame.zoom) / element.clientWidth

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    press.current = { startX: event.clientX, startY: event.clientY, frame }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (press.current === null) return

    const { startX, startY, frame: from } = press.current
    const scale = scaleOf(event.currentTarget)

    onMove({
      ...from,
      x: from.x - (event.clientX - startX) * scale,
      y: from.y - (event.clientY - startY) * scale,
    })
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const { current } = press

    press.current = null

    if (current === null) return

    const moved = Math.hypot(event.clientX - current.startX, event.clientY - current.startY)

    if (moved > TAP_PX) return

    const box = event.currentTarget.getBoundingClientRect()
    const scale = scaleOf(event.currentTarget)

    onMove({
      ...frame,
      x: frame.x + (event.clientX - box.left - box.width / 2) * scale,
      y: frame.y + (event.clientY - box.top - box.height / 2) * scale,
    })
  }

  return { onPointerDown, onPointerMove, onPointerUp }
}
