/** Where a piece starts and ends to arrive, in heights of the window, from the bottom up. */
export type Arrival = {
  from: number
  length: number
  onProgress: (progress: number) => void
}

type Piece = Arrival & {
  element: HTMLElement
  top: number
  last: number
}

/** How long the page takes to catch up with the wheel, so that nothing moves in steps. */
const CATCH_UP_MS = 85
const MAX_FRAME_MS = 50
const CLOSE_PX = 0.2

const pieces = new Set<Piece>()
const loop = { frame: 0, before: 0, scroll: 0, sizes: null as ResizeObserver | null }

/** Measured once, and again only when the page changes size: measuring while it scrolls is slow. */
const topOf = (element: HTMLElement) => {
  let top = 0
  let parent: Element | null = element

  while (parent instanceof HTMLElement) {
    top += parent.offsetTop
    parent = parent.offsetParent
  }

  return top
}

const place = (piece: Piece) => {
  const height = window.innerHeight
  const seen = height * (1 - piece.from) - (piece.top - loop.scroll)
  const progress = Math.min(1, Math.max(0, seen / (height * piece.length)))

  if (progress === piece.last) return

  piece.last = progress
  piece.onProgress(progress)
}

const step = (now: number) => {
  const target = window.scrollY
  const time = Math.min(MAX_FRAME_MS, now - loop.before)

  loop.before = now
  loop.scroll += (target - loop.scroll) * Math.min(1, time / CATCH_UP_MS)

  const isThere = Math.abs(target - loop.scroll) < CLOSE_PX

  if (isThere) loop.scroll = target

  for (const piece of pieces) place(piece)

  loop.frame = isThere ? 0 : requestAnimationFrame(step)
}

const wake = () => {
  if (loop.frame !== 0) return

  loop.before = performance.now()
  loop.frame = requestAnimationFrame(step)
}

const measure = () => {
  for (const piece of pieces) piece.top = topOf(piece.element)

  wake()
}

const start = () => {
  loop.scroll = window.scrollY
  loop.sizes = new ResizeObserver(measure)
  loop.sizes.observe(document.body)
  window.addEventListener('scroll', wake, { passive: true })
  window.addEventListener('resize', measure)
}

const stop = () => {
  cancelAnimationFrame(loop.frame)
  loop.frame = 0
  loop.sizes?.disconnect()
  window.removeEventListener('scroll', wake)
  window.removeEventListener('resize', measure)
}

/** Tells a piece how much of its way it has done, from 0 (coming in) to 1 (in its place). */
export const watchArrival = (element: HTMLElement, arrival: Arrival) => {
  const piece: Piece = { ...arrival, element, top: topOf(element), last: -1 }

  if (pieces.size === 0) start()

  pieces.add(piece)
  place(piece)
  wake()

  return () => {
    pieces.delete(piece)

    if (pieces.size === 0) stop()
  }
}
