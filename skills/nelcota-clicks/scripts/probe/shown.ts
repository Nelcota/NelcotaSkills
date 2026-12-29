// What is on the screen: every element drawn, and the words a person would use for it.

const NAME_LIMIT = 60
const SMALLEST = 4

export const allIn = (root: ParentNode): Element[] =>
  [...root.querySelectorAll('*')].flatMap((element) => (element.shadowRoot === null ? [element] : [element, ...allIn(element.shadowRoot)]))

export const parentOf = (element: Element): Element | null => {
  if (element.parentElement !== null) return element.parentElement

  const root = element.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

export const isWithin = (element: Element | null, box: Element) => {
  for (let node = element; node !== null; node = parentOf(node)) {
    if (node === box) return true
  }

  return false
}

export const isDrawn = (element: Element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true })

export const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()

const labelOf = (element: Element) => {
  if (element instanceof HTMLInputElement) return element.labels?.[0]?.textContent ?? element.value

  return element.querySelector('img[alt]')?.getAttribute('alt') ?? element.getAttribute('title') ?? ''
}

export const nameOf = (element: Element) => {
  const own = tidy(element.getAttribute('aria-label') ?? '')
  const text = tidy(element instanceof HTMLElement ? element.innerText : element.textContent)

  return [own, text, tidy(labelOf(element))].find((name) => name !== '')?.slice(0, NAME_LIMIT) ?? ''
}

// The first box: a link that wraps over two lines has nothing in the middle of the box around both.
export const boxOf = (element: Element) => {
  const [first] = element.getClientRects()

  return first === undefined || first.width === 0 ? element.getBoundingClientRect() : first
}

// How pages hide words meant for screen readers only: cut to nothing, or left in one pixel.
const isCutAway = (element: Element) => {
  const style = getComputedStyle(element)
  const clip = style.getPropertyValue('clip')

  return /^rect\((?:0px|1px)(?:,? (?:0px|1px)){3}\)$/.test(clip) || /^inset\((?:50|100)%\)$/.test(style.clipPath)
}

export const isPressable = (element: Element) => {
  const box = boxOf(element)

  return !isCutAway(element) && box.width >= SMALLEST && box.height >= SMALLEST && isDrawn(element)
}

// Where it is in the code: enough of its tag, id and classes to search for it.
export const whereIs = (element: Element) => {
  const short = (node: Element) => {
    const mark = node.id === '' ? (node.getAttribute('data-testid') ?? node.classList.item(0) ?? '') : `#${node.id}`

    return `${node.localName}${mark === '' || mark.startsWith('#') ? mark : `.${mark}`}`.replace(/[^\w.#-]/g, '').slice(0, 40)
  }

  const parent = parentOf(element)

  return parent === null || element.id !== '' ? short(element) : `${short(parent)} > ${short(element)}`
}
