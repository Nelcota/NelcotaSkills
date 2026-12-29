// Everything on the page that a person would take for something to click.

import type { Spot, Thing } from './types.ts'
import { allIn, boxOf, isDrawn, isPressable, isWithin, nameOf, parentOf, whereIs } from './shown.ts'

const ROLES = ['button', 'link', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'switch', 'checkbox', 'radio']
const INPUTS = ['button', 'submit', 'reset', 'image', 'checkbox', 'radio', 'file']
const CONTROL = ['a[href]', 'area[href]', 'button', 'summary', '[onclick]', ...INPUTS.map((type) => `input[type="${type}"]`), ...ROLES.map((role) => `[role="${role}"]`)].join(', ')
const FIELD = 'input, select, textarea, label, option, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="combobox"], [role="slider"]'
const SELECTED = '[aria-selected="true"], [aria-pressed="true"], [aria-checked="true"], [aria-current]:not([aria-current="false"]), input[type="radio"]:checked'
const PAGE_SHARE = 0.8
const GROUP_DEPTH = 4

// Kept between calls: a key names one element for as long as its page lives.
const known: Element[] = []

export const elementOf = (key: number) => known[key] ?? null

const keyOf = (element: Element) => {
  const at = known.indexOf(element)

  return at === -1 ? known.push(element) - 1 : at
}

const closestDeep = (element: Element | null, selector: string): Element | null => {
  for (let node = element; node !== null; node = parentOf(node)) {
    if (node.matches(selector)) return node
  }

  return null
}

const isOff = (element: Element) => closestDeep(element, ':disabled, [aria-disabled="true"], [inert]') !== null

// A label stands for its box or switch when the real one is hidden, as designed ones are.
const isLabel = (element: Element) => element instanceof HTMLLabelElement && element.control !== null && !isPressable(element.control)

const hasHand = (element: Element | null) => element !== null && getComputedStyle(element).cursor === 'pointer'

// The hand cursor is inherited: only the outermost element that has it was given it.
const isLookalike = (element: Element) => {
  if (!hasHand(element) || hasHand(parentOf(element)) || closestDeep(element, `${CONTROL}, ${FIELD}`) !== null) return false

  const box = boxOf(element)

  return box.width * box.height < innerWidth * innerHeight * PAGE_SHARE
}

const kindOf = (element: Element): Thing['kind'] | null => {
  if (element.matches(CONTROL) || isLabel(element)) return 'control'

  return isLookalike(element) ? 'lookalike' : null
}

const groupOf = (element: Element) => {
  const steps: string[] = []

  for (let node: Element | null = element; node !== null && steps.length < GROUP_DEPTH; node = parentOf(node)) {
    steps.push(`${node.localName}.${node.getAttribute('class') ?? ''}`)
  }

  return steps.join('<')
}

// The small button for the list, on the same line as the link and narrower than it.
const hasButtonBeside = (element: Element) => {
  const row = boxOf(element)
  const box = parentOf(element)

  return [...(box?.querySelectorAll('[aria-expanded]') ?? [])].some((button) => {
    const small = boxOf(button)
    const middle = small.top + small.height / 2

    return !isWithin(button, element) && isPressable(button) && small.width < row.width && middle > row.top && middle < row.bottom
  })
}

const folds = (element: Element) => element.hasAttribute('aria-expanded') && !element.matches('[role="combobox"], [aria-haspopup]:not([aria-haspopup="false"])')

const describeThing = (element: Element, kind: Thing['kind']): Omit<Thing, 'id'> => {
  const isLink = element instanceof HTMLAnchorElement

  return {
    key: keyOf(element),
    kind,
    name: nameOf(element),
    where: whereIs(element),
    group: groupOf(element),
    href: isLink ? element.href : null,
    rawHref: element.getAttribute('href'),
    hasList: folds(element) || (isLink && hasButtonBeside(element)),
    isSelected: element.matches(SELECTED),
  }
}

export const collect = (scope: string | null, skip: string | null): Thing[] => {
  const seen = new Map<string, number>()

  const isWanted = (element: Element) => {
    if (isOff(element)) return false

    if (scope !== null && closestDeep(element, scope) === null) return false

    return skip === null || closestDeep(element, skip) === null
  }

  return allIn(document).flatMap((element) => {
    if (!isWanted(element)) return []

    const kind = isPressable(element) ? kindOf(element) : null

    if (kind === null) return []

    const thing = describeThing(element, kind)
    const base = [thing.where, thing.name, thing.rawHref ?? ''].join('|')
    const nth = seen.get(base) ?? 0

    seen.set(base, nth + 1)

    return [{ ...thing, id: `${base}|${String(nth)}` }]
  })
}

const hitAt = (x: number, y: number) => {
  let hit = document.elementFromPoint(x, y)

  while (hit?.shadowRoot?.elementFromPoint(x, y) instanceof Element && hit.shadowRoot.elementFromPoint(x, y) !== hit) {
    hit = hit.shadowRoot.elementFromPoint(x, y)
  }

  return hit
}

const MIDDLE = 0.5
const PLACES = [MIDDLE, 0.25, 0.75]

const DIALOG = 'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]'

const coverOf = (cover: Element): Spot => {
  if (closestDeep(cover, DIALOG) !== null) return { by: 'modal', cover: whereIs(cover) }

  const isControl = kindOf(cover) !== null || closestDeep(cover, CONTROL) !== null

  return { by: isControl ? 'control' : 'other', cover: whereIs(cover) }
}

// Where to press: the middle, or another place when something else is there, such as a button inside a card.
export const spotOf = (key: number): Spot | null => {
  const element = elementOf(key)

  if (element === null || !element.isConnected || !isPressable(element) || isOff(element)) return null

  element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })

  const box = boxOf(element)
  const spots = PLACES.flatMap((down) => PLACES.map((across) => ({ x: box.x + box.width * across, y: box.y + box.height * down })))

  const isOwn = (hit: Element | null) => isWithin(hit, element) && [element, null].includes(closestInside(hit, element))

  const free = spots.find(({ x, y }) => isOwn(hitAt(x, y)))

  if (free !== undefined) {
    globalThis.__aimed = element

    return free
  }

  const [middle] = spots
  const cover = middle === undefined ? null : hitAt(middle.x, middle.y)

  return cover === null ? null : coverOf(cover)
}

// The control between a point and the thing around it: pressing there would press that one.
const closestInside = (hit: Element | null, thing: Element) => {
  for (let node = hit; node !== null && node !== thing; node = parentOf(node)) {
    if (node.matches(CONTROL)) return node
  }

  return thing
}

export const isSelectedNow = (key: number) => elementOf(key)?.matches(SELECTED) === true

export const hasPart = (hash: string) => {
  const id = decodeURIComponent(hash.replace(/^#/, ''))

  return id === 'top' || document.getElementById(id) !== null || document.getElementsByName(id).length > 0
}

export const isLit = (key: number) => {
  const element = elementOf(key)

  return element !== null && isDrawn(element)
}
