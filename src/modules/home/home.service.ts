type Edges = {
  left: number
  width: number
}

/** How far each key moves the handle, in points of the picture's width. */
const KEY_STEPS = new Map([
  ['ArrowLeft', -5],
  ['ArrowDown', -5],
  ['ArrowRight', 5],
  ['ArrowUp', 5],
  ['PageDown', -10],
  ['PageUp', 10],
  ['Home', -100],
  ['End', 100],
])

const clamp = (position: number) => Math.max(0, Math.min(100, position))

/** Where the pointer is over the picture: 0 at its left edge and 100 at its right edge. */
export const positionAt = (pointerX: number, { left, width }: Edges) => {
  if (width === 0) return 0

  return clamp(((pointerX - left) / width) * 100)
}

/** Where a key takes the handle, or null for a key that does not move it. */
export const positionAfterKey = (position: number, key: string) => {
  const step = KEY_STEPS.get(key)

  if (step === undefined) return null

  return clamp(position + step)
}

/** The side that fills most of the picture. What is left of the handle is the side after. */
export const mainSide = (position: number) => (position >= 50 ? 'after' : 'before')

/** The item to go to, and how much to jump first, so that the middle copy is always the one used. */
export const wrapAround = (index: number, count: number) => {
  if (index < count) return { target: index + count, jump: count }

  if (index >= 2 * count) return { target: index - count, jump: -count }

  return { target: index, jump: 0 }
}

/** How many cards away, going around by the shorter side. */
export const distanceIn = (index: number, center: number, count: number) => {
  const forward = (index - center + 3 * count) % count

  return Math.min(forward, count - forward)
}

/** Which of the places is closest to where the row stopped. */
export const nearestTo = (places: readonly number[], scroll: number) => {
  let nearest = 0

  for (const [index, place] of places.entries()) {
    if (Math.abs(place - scroll) < Math.abs((places[nearest] ?? 0) - scroll)) nearest = index
  }

  return nearest
}
