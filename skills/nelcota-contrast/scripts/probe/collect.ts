// Finds what has to be readable: every element that owns text, the text and placeholder of fields, the picture
// of icon-only controls, the edge of each field and every other picture. Each gets a key the CLI uses across screens.

import { backOf } from './back.ts'
import { clearBoxes, edgeCover, inksOnScreen, isShared } from './owner.ts'
import { hasPixelPaint, isSvgText, opacityUp, paintOf, parentAcross, svgPaint, svgScale, textPaint } from './paint.ts'
import { isPrintable, printedText } from './paper.ts'
import { pictureControl, pictureInfo, picturesIn } from './pictures.ts'
import { selectorOf } from './selector.ts'
import type { Border, Box, Fade, Kind, Paint, Seen, Side } from './types.ts'

type Entry = { kind: Kind; el: Element; nodes: Text[] }

const entries = new Map<number, Entry>()
const owners = new Map<Element, number>()

const ICON_ATTR = 'data-nelcota-icon'
const CLIP_ATTR = 'data-nelcota-clip'
const NO_TEXT = 'script, style, noscript, template, option, title, desc, metadata, textarea, select'
const INACTIVE = ':disabled, [aria-disabled="true"], [inert]'
const FIELD = 'input, textarea, select'
const NOT_FIELDS = new Set(['checkbox', 'radio', 'hidden', 'range', 'color', 'file', 'submit', 'button', 'reset', 'image'])
const CONTROL = 'a[href], button, [role="button"], [role="link"], summary'
// Icon fonts draw their glyphs from the private use area.
const PRIVATE_USE = /^[\uE000-\uF8FF\s]+$/u
const ICON_MAX = 64
const MIN_AREA = 4

const addEntry = (entry: Entry) => {
  const key = entries.size + 1

  entries.set(key, entry)

  return key
}

const isInactive = (el: Element) => el.closest(INACTIVE) !== null

// clip is read by name: it is deprecated, and old screen-reader-only helpers still set it.
const clipOf = (style: CSSStyleDeclaration) => style.getPropertyValue('clip')

const CLIPS = (style: CSSStyleDeclaration) => style.overflow !== 'visible' || !['', 'auto'].includes(clipOf(style)) || style.clipPath !== 'none'

// clip-path: inset(50%) and clip: rect(0 0 0 0) cut the whole box away, whatever its padding makes it.
const CUT_AWAY = /^inset\(\s*50%|^rect\(0px,? 0px,? 0px,? 0px\)/

const isCut = (style: CSSStyleDeclaration) => CUT_AWAY.test(style.clipPath) || CUT_AWAY.test(clipOf(style))

// Screen-reader-only text: a box of a pixel or less that clips what is inside it, or a clip that cuts it all.
const isClippedAway = (el: Element) => {
  for (let current: Element | null = el; current !== null && current !== document.body; current = parentAcross(current)) {
    const rect = current.getBoundingClientRect()
    const style = getComputedStyle(current)

    if (isCut(style) || (rect.width * rect.height <= MIN_AREA && CLIPS(style))) return true
  }

  return false
}

const shadowRootsIn = (root: ParentNode): ParentNode[] => [...root.querySelectorAll('*')].flatMap((el) => (el.shadowRoot === null ? [] : [el.shadowRoot, ...shadowRootsIn(el.shadowRoot)]))

const textKind = (el: Element, words: string): Kind => {
  if (isSvgText(el)) return 'svg-text'


  return PRIVATE_USE.test(words) ? 'icon' : 'text'
}

// Letters drawn inside the icon of a control are part of its picture.
const isInPicture = (el: Element) => isSvgText(el) && el.closest(CONTROL) !== null

const addText = (node: Text) => {
  const el = node.parentElement

  if (el === null || node.data.trim() === '' || el.closest(NO_TEXT) !== null || isInPicture(el) || isInactive(el)) return


  const known = owners.get(el)
  const entry = known === undefined ? undefined : entries.get(known)

  if (entry !== undefined) {
    entry.nodes.push(node)

    return
  }

  owners.set(el, addEntry({ kind: textKind(el, node.data), el, nodes: [node] }))
}

const collectTexts = (root: ParentNode) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)

  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node instanceof Text) addText(node)
  }
}

const isField = (el: Element) => !(el instanceof HTMLInputElement) || !NOT_FIELDS.has(el.type)

const shownValue = (el: Element) => {
  if (el instanceof HTMLSelectElement) return el.selectedOptions[0]?.text ?? ''

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value


  return ''
}

// A field shows its value, or its placeholder when empty.
const textKindOf = (el: Element): Kind | null => {
  if (shownValue(el).trim() !== '') return 'value'


  return (el.getAttribute('placeholder') ?? '').trim() === '' ? null : 'placeholder'
}

const collectFields = (root: ParentNode) => {
  for (const el of root.querySelectorAll(FIELD)) {
    if (!isField(el) || isInactive(el)) continue

    addEntry({ kind: 'field', el, nodes: [] })

    const shows = textKindOf(el)

    if (shows !== null) addEntry({ kind: shows, el, nodes: [] })
  }
}

const isSized = (el: Element) => {
  const rect = el.getBoundingClientRect()

  return rect.width > 0 && rect.height > 0
}

const isIcon = (el: Element) => {
  if (el instanceof SVGSVGElement) return true


  const rect = el.getBoundingClientRect()

  return rect.width <= ICON_MAX && rect.height <= ICON_MAX
}

// Words a sighted user reads in the control; the <title> of an inline svg is not drawn.
const hasWords = (control: Element) => {
  const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT)

  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if ((node.textContent ?? '').trim() !== '' && node.parentElement?.closest('svg') === null) return true
  }

  return false
}

// Only controls with no words: their picture is all that says what they do (WCAG 1.4.11).
const collectIcons = (root: ParentNode) => {
  for (const control of root.querySelectorAll(CONTROL)) {
    if (hasWords(control) || isInactive(control)) continue

    const pictures = [...control.querySelectorAll('svg, img')].filter((el) => el.parentElement?.closest('svg') === null && isSized(el))

    for (const picture of pictures.filter(isIcon)) {
      picture.setAttribute(ICON_ATTR, '')
      addEntry({ kind: 'icon', el: picture, nodes: [] })
    }
  }
}

// Whatever is not an icon: a larger image is judged only by whether it can be told from what is behind it.
const collectPictures = (root: ParentNode) => {
  for (const el of picturesIn(root)) {
    if (!isInactive(el)) addEntry({ kind: 'picture', el, nodes: [] })
  }
}

// Gradient text paints its background through the glyphs: the bare capture drops that background.
const markClippedText = () => {
  for (const entry of entries.values()) {
    if (getComputedStyle(entry.el).backgroundClip === 'text') entry.el.setAttribute(CLIP_ATTR, '')
  }
}

export const collect = (scope: string) => {
  entries.clear()
  owners.clear()

  const root = document.querySelector(scope)

  if (root === null) throw new Error(`--scope ${scope} matches nothing`)


  for (const part of [root, ...shadowRootsIn(root)]) {
    collectTexts(part)
    collectFields(part)
    collectIcons(part)
    collectPictures(part)
  }

  markClippedText()

  return entries.size
}

const toBox = (rect: DOMRect): Box => ({ x: rect.x, y: rect.y, w: rect.width, h: rect.height })

const isInView = (box: Box) => box.w * box.h > MIN_AREA && box.x >= 0 && box.y >= 0 && box.x + box.w <= innerWidth && box.y + box.h <= innerHeight

const textBoxes = (nodes: Text[]) =>
  nodes.flatMap((node) => {
    const range = document.createRange()

    range.selectNodeContents(node)

    return [...range.getClientRects()].map(toBox)
  })

// CSS zoom enlarges what is on screen and not what getComputedStyle answers.
const zoomOf = (el: Element) => el.currentCSSZoom

// A field's own text sits in its content box, inside the padding and the border.
const contentBox = (el: Element): Box => {
  const rect = el.getBoundingClientRect()
  const style = getComputedStyle(el)
  const zoom = zoomOf(el)
  const left = zoom * (Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft))
  const top = zoom * (Number.parseFloat(style.borderTopWidth) + Number.parseFloat(style.paddingTop))
  const right = zoom * (Number.parseFloat(style.borderRightWidth) + Number.parseFloat(style.paddingRight))
  const bottom = zoom * (Number.parseFloat(style.borderBottomWidth) + Number.parseFloat(style.paddingBottom))

  return { x: rect.x + left, y: rect.y + top, w: rect.width - left - right, h: rect.height - top - bottom }
}

const boxesOf = (entry: Entry): Box[] => {
  if (entry.nodes.length > 0) return textBoxes(entry.nodes)

  if (entry.kind === 'value' || entry.kind === 'placeholder') return [contentBox(entry.el)]


  return [toBox(entry.el.getBoundingClientRect())]
}

const SIDES: Side[] = ['top', 'right', 'bottom', 'left']

const bordersOf = (el: Element): Border[] => {
  const style = getComputedStyle(el)
  const opacity = opacityUp(el)

  return SIDES.flatMap((side) => {
    const width = style.getPropertyValue(`border-${side}-style`) === 'none' ? 0 : zoomOf(el) * Number.parseFloat(style.getPropertyValue(`border-${side}-width`))
    const color = paintOf(style.getPropertyValue(`border-${side}-color`))

    return color === null ? [] : [{ side, width, color: { ...color, a: color.a * opacity } }]
  }).filter((border) => border.width > 0)
}

const paintFor = (entry: Entry): Paint | null => {
  if (entry.kind === 'placeholder') return textPaint(entry.el, '::placeholder')

  if (entry.kind === 'value') return textPaint(entry.el, null)

  if (entry.kind === 'svg-text') return svgPaint(entry.el)

  if (entry.kind !== 'text') return null


  return hasPixelPaint(entry.el) ? null : textPaint(entry.el, null)
}

// The tag and classes alone: every card that fades its note the same way is one finding.
const shortName = (el: Element) => [el.localName, ...[...el.classList].slice(0, 2)].join('.')

const fadeOf = (el: Element): Fade | null => {
  for (let current: Element | null = el; current !== null; current = parentAcross(current)) {
    if (Number(getComputedStyle(current).opacity) < 1) return { value: opacityUp(el), sel: shortName(current) }
  }

  return null
}

type Inks = ReturnType<typeof inksOnScreen>

// A field's edge is not ink: it only has to be clear of what is over it.
const ownership = (entry: Entry, boxes: Box[], inks: Inks): Pick<Seen, 'boxes' | 'shared' | 'cover'> => {
  if (entry.kind === 'field') return { boxes, shared: false, cover: edgeCover(entry.el, boxes) }


  const clear = clearBoxes(entry.el, boxes)

  // A picture is told apart by its own captures, whatever words are over it.
  if (entry.kind === 'picture') return { ...clear, shared: false }

  return { ...clear, shared: clear.cover !== 'none' || isShared(entry.el, clear.boxes, inks) }
}

const infoOf = (entry: Entry) => {
  if (entry.kind !== 'picture') return null


  const control = pictureControl(entry.el)

  return pictureInfo(entry.el, control !== null && !hasWords(control))
}

const seenOf = (key: number, entry: Entry, inks: Inks): Seen | null => {
  const boxes = boxesOf(entry).filter(isInView)
  const drawn = entry.el.checkVisibility({ opacityProperty: true, visibilityProperty: true })

  if (boxes.length === 0 || !drawn || isClippedAway(entry.el)) return null


  const style = getComputedStyle(entry.el)

  return {
    key,
    kind: entry.kind,
    sel: selectorOf(entry.el),
    shadow: style.textShadow !== 'none',
    ...ownership(entry, boxes, inks),
    paint: paintFor(entry),
    size: Number.parseFloat(style.fontSize) * svgScale(entry.el),
    weight: Number(style.fontWeight),
    borders: entry.kind === 'field' ? bordersOf(entry.el) : [],
    fade: fadeOf(entry.el),
    picture: infoOf(entry),
    back: entry.kind === 'picture' ? null : backOf(entry.el),
  }
}

// What is wholly on screen now, skipping keys the CLI has finished with.
export const visible = (done: number[]) => {
  const finished = new Set(done)
  const inks = inksOnScreen([document.body, ...shadowRootsIn(document.body)])

  return [...entries].flatMap(([key, entry]) => (finished.has(key) ? [] : (seenOf(key, entry, inks) ?? [])))
}

// Every text as it reaches the paper; null when the page has nothing to do with printing.
export const printed = () => (isPrintable() ? [...entries].flatMap(([key, entry]) => (entry.kind === 'text' ? (printedText(key, entry.el) ?? []) : [])) : null)

export const keysNow = () => [...entries.keys()]

export const elementsOf = (keys: number[]) => keys.flatMap((key) => entries.get(key)?.el ?? [])

export const elementOf = (key: number) => entries.get(key)?.el ?? null

// The element's area in page coordinates, for the screenshot with the findings drawn.
export const pageBoxOf = (key: number): Box | null => {
  const entry = entries.get(key)

  if (entry === undefined) return null


  const boxes = entry.nodes.length > 0 ? textBoxes(entry.nodes) : [toBox(entry.el.getBoundingClientRect())]

  if (boxes.length === 0) return null


  const left = Math.min(...boxes.map((box) => box.x))
  const top = Math.min(...boxes.map((box) => box.y))

  return { x: left + scrollX, y: top + scrollY, w: Math.max(...boxes.map((box) => box.x + box.w)) - left, h: Math.max(...boxes.map((box) => box.y + box.h)) - top }
}
