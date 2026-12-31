// Copied from kit/aim.ts by `bun run sync:kit`: edit the original, then run it again.

// Presses an element the way a person does: when the page moves it between the aim and the click (a list that
// arrives, a banner, a clock), aims and presses again. A loaded computer turns every page into one of these.

export type Point = { x: number; y: number }

type Evaluate = (expression: string) => Promise<unknown>

declare global {
  // What finds the element leaves it here, in the page, and gives back where it is.
  var __aimed: Element | undefined
}

const PRESSES = 3
// A tap becomes a click a moment after the finger leaves.
const LATE_CLICK = 100

// Some buttons act when they are pressed and not on the click: what the element says of itself tells it was done.
const STATE = `(element) => [element.checked, ...['aria-expanded', 'aria-pressed', 'aria-checked', 'aria-selected', 'data-state', 'open'].map((name) => element.getAttribute(name))].join()`

const IS_OUTSIDE = `(element, x, y) => {
  const box = element.getBoundingClientRect()
  return x < box.left || x > box.right || y < box.top || y > box.bottom
}`

const at = ({ x, y }: Point) => `${String(x)}, ${String(y)}`

// under: what takes the click for the element, such as the label of a hidden checkbox. Pressing that is no miss.
const watchAt = (point: Point) => `((x, y) => {
  const element = globalThis.__aimed
  if (element === undefined) return
  let under = document.elementFromPoint(x, y)
  for (let inner = under?.shadowRoot?.elementFromPoint(x, y); inner && inner !== under; inner = under.shadowRoot?.elementFromPoint(x, y)) under = inner
  if ((${IS_OUTSIDE})(element, x, y) || under === document.body || under === document.documentElement) under = null
  const press = { element, isHit: null, state: (${STATE})(element) }
  press.note = (event) => {
    const path = event.composedPath()
    press.isHit = press.isHit === true || path.includes(element) || path.includes(under)
  }
  addEventListener('click', press.note, true)
  globalThis.__press = press
})(${at(point)})`

// Missed: the click fell on something else, and the element is now somewhere else. One still under the point was
// covered, and pressing again would change nothing.
const missedAt = (point: Point) => `(async (x, y) => {
  const press = globalThis.__press
  if (press === undefined) return false
  globalThis.__press = undefined
  if (press.isHit === null) await new Promise((resolve) => setTimeout(resolve, ${String(LATE_CLICK)}))
  removeEventListener('click', press.note, true)
  if (press.isHit !== false || !press.element.isConnected || (${STATE})(press.element) !== press.state) return false
  return (${IS_OUTSIDE})(press.element, x, y)
})(${at(point)})`

// aim finds the element, leaves it in __aimed and gives its point, or null to give up. A page that navigated has nothing left to ask.
export const pressAimed = async <P extends Point>(evaluate: Evaluate, aim: () => Promise<P | null>, press: (point: P) => Promise<unknown>) => {
  for (let tries = 1; tries <= PRESSES; tries += 1) {
    const point = await aim()

    if (point === null) return

    await evaluate(watchAt(point))
    await press(point)

    if ((await evaluate(missedAt(point)).catch(() => false)) !== true) return
  }
}
