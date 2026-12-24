// A dialog that stops the page from scrolling takes the scrollbar away, and everything behind it steps sideways.
// The audit's browser has no scrollbar, so the page is told there is one: a script that makes up for it adds the
// padding, and a page that does not is reported.

const PRETEND_BAR = 15
const LOCKED = /hidden|clip/

type Lock = { isLocked: boolean; padding: number }

const lockState: { before: Lock | null; innerWidth: PropertyDescriptor | undefined } = { before: null, innerWidth: undefined }

const rightSpace = (el: Element) => {
  const style = getComputedStyle(el)

  return Number.parseFloat(style.paddingRight) + Number.parseFloat(style.marginRight)
}

const readLock = (): Lock => ({
  isLocked: LOCKED.test(getComputedStyle(document.documentElement).overflowY) || LOCKED.test(getComputedStyle(document.body).overflowY),
  padding: rightSpace(document.documentElement) + rightSpace(document.body),
})

const isScrollable = () => document.documentElement.scrollHeight > window.innerHeight

const hasGutter = () => getComputedStyle(document.documentElement).scrollbarGutter.includes('stable')

const pretendBar = () => {
  const width = window.innerWidth + PRETEND_BAR

  lockState.innerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth')
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => width })
}

const dropBar = () => {
  if (lockState.innerWidth !== undefined) Object.defineProperty(window, 'innerWidth', lockState.innerWidth)
}

export const beforeLock = () => {
  lockState.before = isScrollable() && !hasGutter() ? readLock() : null

  if (lockState.before !== null) pretendBar()
}

// The element whose overflow took the scrollbar, or null when nothing did or the space was kept.
export const lockedElement = () => {
  const { before } = lockState
  const now = readLock()

  if (before === null) return null

  dropBar()
  lockState.before = null

  if (before.isLocked || !now.isLocked || now.padding > before.padding) return null


  return LOCKED.test(getComputedStyle(document.body).overflowY) ? document.body : document.documentElement
}
