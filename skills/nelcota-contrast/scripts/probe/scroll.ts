// Areas that scroll on their own, such as the main column of an app: the window never scrolls, and what is below
// their edge would never be on screen.

const areas: { els: Element[] } = { els: [] }

// Smaller than this it is a menu or a text box, and one step of it shows little.
const MIN_AREA_SIDE = 80
const SCROLLABLE = /auto|scroll/
// As between two screens of the page: a line cut by the edge of one step is whole on the next.
const AREA_STEP = 0.75

type Position = { area: number; x: number; y: number }

const elementsIn = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => (el.shadowRoot === null ? [el] : [el, ...elementsIn(el.shadowRoot)]))

const isArea = (el: Element) => {
  const hasMore = el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1

  if (!hasMore || el.clientHeight < MIN_AREA_SIDE || el.clientWidth < MIN_AREA_SIDE || el === document.scrollingElement) return false


  const style = getComputedStyle(el)

  return (SCROLLABLE.test(style.overflowY) || SCROLLABLE.test(style.overflowX)) && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
}

const stepsOf = (full: number, shown: number, overflow: string) => {
  if (!SCROLLABLE.test(overflow) || full <= shown + 1) return []


  return Array.from({ length: Math.ceil((full - shown) / (shown * AREA_STEP)) }, (_, index) => Math.round((index + 1) * shown * AREA_STEP))
}

// Every place each area has to be scrolled to, its start included: it may sit below the page's first screen. The
// areas take turns, so a long menu does not spend the whole limit before the content beside it is read.
export const areaPositions = (scope: string): Position[] => {
  const root = document.querySelector(scope)

  areas.els = root === null ? [] : [root, ...elementsIn(root)].filter(isArea)


  return areas.els
    .flatMap((el, area) => {
    const style = getComputedStyle(el)
    const down = stepsOf(el.scrollHeight, el.clientHeight, style.overflowY).map((y) => ({ area, x: 0, y }))
    const across = stepsOf(el.scrollWidth, el.clientWidth, style.overflowX).map((x) => ({ area, x, y: 0 }))

    return [{ area, x: 0, y: 0 }, ...down, ...across].map((position, turn) => ({ position, turn }))
  })
    .toSorted((first, second) => first.turn - second.turn)
    .map((entry) => entry.position)
}

// Right-to-left text scrolls from zero to the left.
export const scrollArea = ({ area, x, y }: Position) => {
  const el = areas.els[area]

  if (el === undefined) return

  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
  el.scrollTo({ left: getComputedStyle(el).direction === 'rtl' ? -x : x, top: y, behavior: 'instant' })
}

export const resetAreas = () => {
  for (const el of areas.els) el.scrollTo({ left: 0, top: 0, behavior: 'instant' })

  window.scrollTo({ left: 0, top: 0, behavior: 'instant' })
}
