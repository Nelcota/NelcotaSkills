// Pictures that can vanish into what is behind them: logos, drawings, QR codes, icons. A black drawing on a dark
// page leaves no trace in a capture, so its shape is found by painting it all black and then all white.

import { parentAcross } from './paint.ts'
import type { PictureInfo } from './types.ts'

const PICTURES = 'img, svg, canvas'
const PICTURE_ICON = '[data-nelcota-icon]'
const PICTURE_CONTROL = 'a[href], button, [role="button"], [role="link"], summary'
const DECORATIVE = '[aria-hidden="true"], [role="presentation"], [role="none"]'
const MIN_PICTURE = 12
const PAINT_ATTRIBUTES = ['stroke', 'fill']
const NO_PAINT = new Set(['', 'none', 'currentColor', 'currentcolor', 'inherit', 'transparent'])

// Top-level pictures only: an <svg> inside another is part of it, and icons are read as icons.
export const picturesIn = (root: ParentNode) =>
  [...root.querySelectorAll(PICTURES)].filter((el) => {
    const rect = el.getBoundingClientRect()

    return rect.width >= MIN_PICTURE && rect.height >= MIN_PICTURE && el.closest(PICTURE_ICON) === null && el.parentElement?.closest('svg') === null
  })

const isHidden = (el: Element) => {
  for (let current: Element | null = el; current !== null; current = parentAcross(current)) {
    if (current.matches(DECORATIVE)) return true
  }

  return false
}

const hasName = (el: Element) => (el.getAttribute('aria-label') ?? '').trim() !== '' || el.hasAttribute('aria-labelledby')

// An image with no alt at all is taken as content: nobody said it is decoration.
const saysSomething = (el: Element) => {
  if (isHidden(el)) return false

  if (hasName(el)) return true

  if (el instanceof HTMLImageElement) return el.getAttribute('alt')?.trim() !== ''


  return el.getAttribute('role') === 'img' || el.querySelector(':scope > title') !== null
}

const fileName = (url: string) => (url.startsWith('data:') ? 'a data: URL' : (url.split(/[?#]/)[0]?.split('/').at(-1) ?? url))

// A color written in the drawing itself does not follow the theme.
const writtenPaint = (svg: Element) => {
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const name of PAINT_ATTRIBUTES) {
      const value = el.getAttribute(name) ?? ''

      if (!NO_PAINT.has(value) && !value.startsWith('url(')) return `${name}="${value}" in the inline <svg>`
    }
  }

  return null
}

// A shape nobody gave a color to is black in every theme.
const isUnpainted = (svg: Element) => {
  const shape = svg.querySelector('path, circle, rect, polygon, ellipse, use')

  if (shape === null) return false


  const { fill, stroke, color } = getComputedStyle(shape)

  return fill === 'rgb(0, 0, 0)' && stroke === 'none' && color !== fill
}

const sourceOf = (el: Element) => {
  if (el instanceof HTMLImageElement) return `src: ${fileName(el.currentSrc)}`

  if (!(el instanceof SVGSVGElement)) return null


  return writtenPaint(el) ?? (isUnpainted(el) ? 'no fill, so black, in the inline <svg>' : null)
}

// lone: the only thing in a link or a button. drawing: parts of it, such as the lines of a chart, may be faint on purpose.
export const pictureInfo = (el: Element, isLone: boolean): PictureInfo => ({
  lone: isLone,
  says: isLone || saysSomething(el),
  drawing: el instanceof HTMLCanvasElement || el.querySelector('text') !== null,
  source: sourceOf(el),
})

export const pictureControl = (el: Element) => el.closest(PICTURE_CONTROL)

type Look = 'hidden' | 'black' | 'white'

const LOOKS: Record<Look, string> = { hidden: '', black: 'brightness(0)', white: 'brightness(0) invert(1)' }

const looked: { styles: Array<{ el: Element; style: string | null }> } = { styles: [] }

export const unlook = () => {
  for (const { el, style } of looked.styles.toReversed()) {
    if (style === null) {
      el.removeAttribute('style')

      continue
    }

    el.setAttribute('style', style)
  }

  looked.styles = []
}

const lookOf = (el: Element, look: Look): Record<string, string> => {
  if (look === 'hidden') return { opacity: '0' }


  const { filter } = getComputedStyle(el)

  return { filter: `${filter === 'none' ? '' : filter} ${LOOKS[look]}`.trim(), 'mix-blend-mode': 'normal' }
}

export const lookLike = (els: Element[], look: Look) => {
  unlook()

  for (const el of els) {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) continue

    const styles = lookOf(el, look)

    looked.styles.push({ el, style: el.getAttribute('style') })

    for (const [name, value] of Object.entries(styles)) el.style.setProperty(name, value, 'important')
  }
}

const isDrawn = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })

const isLarger = (el: Element) => el.getBoundingClientRect().width > innerWidth || el.getBoundingClientRect().height > innerHeight

// What the audit cannot answer for: words drawn in a canvas, and pictures no single screen shows whole.
export const unreadPictures = () => {
  const drawn = picturesIn(document).filter(isDrawn)

  return { canvas: drawn.filter((el) => el instanceof HTMLCanvasElement).length, larger: drawn.filter((el) => saysSomething(el) && isLarger(el)).length }
}
