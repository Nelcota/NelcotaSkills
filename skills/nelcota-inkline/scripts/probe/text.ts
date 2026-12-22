// Text measured by its glyphs: Range rects for the edges, font metrics for the baseline and cap height.

import { lineCount, readPx } from './geometry.ts'

type Metrics = { ascent: number; descent: number; cap: number }

// baseline is the first line's; lastBaseline the last line's, the same on a single line.
export type TextInk = { l: number; r: number; capTop: number; baseline: number; lastBaseline: number; lines: number; align: string }

const metricsCache = new Map<string, Metrics>()
const canvasHolder: { context: CanvasRenderingContext2D | null } = { context: null }

export const resetMetrics = () => {
  metricsCache.clear()
}

const canvasContext = () => {
  canvasHolder.context ??= document.createElement('canvas').getContext('2d')


  return canvasHolder.context
}

// The cap height is read at a large size and scaled: at text sizes the browser rounds it to whole pixels.
const CAP_PROBE_SIZE = 200

// Ascent and descent of the font box (whole pixels, as layout uses them), and the ink height of a capital H.
export const fontMetrics = (style: CSSStyleDeclaration): Metrics | null => {
  const face = `${style.fontStyle} ${style.fontWeight}`
  const font = `${face} ${style.fontSize} ${style.fontFamily}`
  const cached = metricsCache.get(font)

  if (cached !== undefined) return cached


  const context = canvasContext()

  if (context === null) return null


  context.font = `${face} ${String(CAP_PROBE_SIZE)}px ${style.fontFamily}`

  const capRatio = context.measureText('H').actualBoundingBoxAscent / CAP_PROBE_SIZE

  context.font = font

  const measured = context.measureText('H')
  const metrics = { ascent: measured.fontBoundingBoxAscent, descent: measured.fontBoundingBoxDescent, cap: capRatio * Number.parseFloat(style.fontSize) }

  metricsCache.set(font, metrics)

  return metrics
}

export const ownTextNodes = (el: Element) => [...el.childNodes].filter((node): node is Text => node instanceof Text && node.data.trim() !== '')

export const hasOwnText = (el: Element) => ownTextNodes(el).length > 0

const textRange = (nodes: Text[]) => {
  const first = nodes[0]
  const last = nodes.at(-1)

  if (first === undefined || last === undefined) return null


  const range = document.createRange()

  range.setStart(first, first.data.length - first.data.trimStart().length)
  range.setEnd(last, last.data.trimEnd().length)

  return range
}

// The glyph runs of the element's own words, one text node at a time: an inline child between them (a bold number,
// a code span) has a font of its own, so its rects say nothing about the lines or the baseline of the label.
const ownTextRects = (nodes: Text[]) =>
  nodes.flatMap((node) => {
    const range = document.createRange()

    range.setStart(node, node.data.length - node.data.trimStart().length)
    range.setEnd(node, node.data.trimEnd().length)

    return [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
  })

export const toBand = (rect: DOMRectReadOnly) => ({ t: rect.top, b: rect.bottom })

// How much larger the text is on screen than its font says: CSS zoom and transforms scale the box, not the metrics.
const scaleOf = (rect: DOMRect, metrics: Metrics) => {
  const content = metrics.ascent + metrics.descent

  return content <= 0 ? 1 : rect.height / content
}

// The line box holds the font's ascent and descent; the baseline sits at the descent above its bottom.
const baselineOf = (rect: DOMRect, metrics: Metrics) => {
  if (metrics.ascent + metrics.descent <= 0) return rect.bottom


  return rect.top + metrics.ascent * scaleOf(rect, metrics)
}

// A bold word or link that opens the text (`<li><strong>Band</strong>: the shared height</li>`) is where the
// label starts: its own words begin after it. Leading elements with no text (a checkbox) are passed over.
const leadingInline = (el: Element): Element | null => {
  for (const node of el.childNodes) {
    if (node instanceof Text && node.data.trim() !== '') return null

    if (!(node instanceof Element) || node.textContent.trim() === '') continue


    return getComputedStyle(node).display === 'inline' ? node : null
  }

  return null
}

// The edges of the first line, the opening inline element included (by its box, as a pill lines up by it):
// on the left in left-to-right text, on the right in right-to-left text.
const firstLineEdges = (el: Element, firstLine: DOMRect[]) => {
  const l = Math.min(...firstLine.map((rect) => rect.left))
  const r = Math.max(...firstLine.map((rect) => rect.right))
  const lead = leadingInline(el)?.getClientRects()[0]

  if (lead === undefined) return { l, r }


  return { l: Math.min(l, lead.left), r: Math.max(r, lead.right) }
}

// letter-spacing is added after every letter, the last one included: the box of the words ends that much past the ink
// (or before it, when the spacing is negative).
export const spaceAfterInk = (el: Element) => (readPx(getComputedStyle(el).letterSpacing) ?? 0) * el.currentCSSZoom

// The edges come from the whole run of words, inline children included (an amount may end in a bold figure); the
// lines and the baselines come from the element's own words, set in its own font.
export const textInk = (el: Element): TextInk | null => {
  const nodes = ownTextNodes(el)
  const range = textRange(nodes)

  if (range === null) return null


  const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
  const own = ownTextRects(nodes)
  const first = own[0]
  const style = getComputedStyle(el)
  const metrics = fontMetrics(style)

  if (first === undefined || metrics === null) return null


  const middle = (first.top + first.bottom) / 2
  const firstLine = rects.filter((rect) => rect.top <= middle && rect.bottom >= middle)
  const baseline = baselineOf(first, metrics)
  const lowest = own.reduce((low, rect) => (rect.top > low.top ? rect : low), first)

  return {
    ...firstLineEdges(el, firstLine),
    capTop: baseline - metrics.cap * scaleOf(first, metrics),
    baseline,
    lastBaseline: baselineOf(lowest, metrics),
    lines: lineCount(own.map(toBand)),
    align: style.textAlign,
  }
}
