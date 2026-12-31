import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react'

import { positionAfterKey, positionAt } from '../home.service'

const START = 50

// How far to the side a finger goes before it drags the handle instead of scrolling the page.
const DRAG_DISTANCE = 8

/** Where the handle is, and what the keys do to it. */
const usePosition = () => {
  const [position, setPosition] = useState(START)
  /** Once the person moved it, nothing else does. */
  const isTouched = useRef(false)

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const next = positionAfterKey(position, event.key)

    if (next === null) return

    event.preventDefault()
    isTouched.current = true
    setPosition(next)
  }

  const touch = () => {
    isTouched.current = true
  }

  return { position, setPosition, isTouched, touch, onKeyDown }
}

/** The handle of a before and after: mouse, finger and keyboard move the same position. */
export const useCompare = () => {
  const { position, setPosition, isTouched, touch, onKeyDown } = usePosition()
  const [isDragging, setIsDragging] = useState(false)
  /** Where a finger landed, until it moves enough to the side. */
  const landing = useRef<number | null>(null)
  const handle = useRef<HTMLInputElement>(null)

  const follow = (event: PointerEvent<HTMLElement>) => {
    setPosition(positionAt(event.clientX, event.currentTarget.getBoundingClientRect()))
  }

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return

    touch()

    // Without this the browser takes the focus from the slider right after it is given.
    event.preventDefault()
    // Keeps the drag when the pointer leaves the picture.
    event.currentTarget.setPointerCapture(event.pointerId)
    handle.current?.focus({ preventScroll: true })
    setIsDragging(true)

    // A finger may only be starting to scroll the page: it moves the handle by dragging or tapping.
    if (event.pointerType === 'touch') {
      landing.current = event.clientX

      return
    }

    follow(event)
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!isDragging) return

    if (landing.current !== null && Math.abs(event.clientX - landing.current) < DRAG_DISTANCE) {
      return
    }

    landing.current = null
    follow(event)
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (isDragging) follow(event)

    setIsDragging(false)
  }

  return {
    position,
    isTouched,
    setPosition,
    handle,
    onKeyDown,
    stage: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onLostPointerCapture: () => setIsDragging(false),
    },
  }
}
