// CSS colors as RGBA, with the opacity of every ancestor folded into the alpha: what the text is painted with.

type Paint = { r: number; g: number; b: number; a: number }

const RGB = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/

const canvasHolder: { ctx: CanvasRenderingContext2D | null } = { ctx: null }

const alphaPart = (value: string | undefined, percent: string | undefined) => {
  if (value === undefined) return 1


  return percent === '%' ? Number(value) / 100 : Number(value)
}

// Chrome returns oklch(), lab() and color() as written: a 1×1 canvas turns them into sRGB.
const viaCanvas = (text: string): Paint | null => {
  canvasHolder.ctx ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })

  const ctx = canvasHolder.ctx

  if (ctx === null) return null


  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = text
  ctx.fillRect(0, 0, 1, 1)

  const [r = 0, g = 0, b = 0, a = 0] = ctx.getImageData(0, 0, 1, 1).data

  return { r, g, b, a: a / 255 }
}

export const paintOf = (text: string): Paint | null => {
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }


  const match = RGB.exec(text.trim())

  if (match === null) return viaCanvas(text)


  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: alphaPart(match[4], match[5]) }
}

export const parentAcross = (el: Element): Element | null => {
  if (el.assignedSlot !== null) return el.assignedSlot

  if (el.parentElement !== null) return el.parentElement


  const root = el.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

export const opacityUp = (el: Element) => {
  let opacity = 1

  for (let current: Element | null = el; current !== null; current = parentAcross(current)) opacity *= Number(getComputedStyle(current).opacity)

  return opacity
}

// The color a text is painted with; -webkit-text-fill-color wins over color when set.
export const textPaint = (el: Element, pseudo: string | null): Paint | null => {
  const style = getComputedStyle(el, pseudo)
  const fill = style.webkitTextFillColor
  const paint = paintOf(fill !== '' && fill !== style.color ? fill : style.color)

  if (paint === null) return null


  return { ...paint, a: paint.a * opacityUp(el) }
}

// The labels of a chart: painted with fill, and drawn at the scale of the viewBox.
export const isSvgText = (el: Element): el is SVGTextContentElement => el instanceof SVGTextContentElement

// A gradient or a pattern has no single color: its pixels are read instead.
export const svgPaint = (el: Element): Paint | null => {
  const { fill, fillOpacity } = getComputedStyle(el)

  if (fill === 'none' || fill.startsWith('url(')) return null


  const paint = paintOf(fill)

  return paint === null ? null : { ...paint, a: paint.a * Number(fillOpacity) * opacityUp(el) }
}

export const svgScale = (el: Element) => {
  const matrix = isSvgText(el) ? el.getScreenCTM() : null

  return matrix === null ? 1 : Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c))
}

// Text these effects paint has no single color: its pixels are read instead.
export const hasPixelPaint = (el: Element) => {
  const style = getComputedStyle(el)
  const parent = el.parentElement
  const blended = style.mixBlendMode !== 'normal' || (parent !== null && getComputedStyle(parent).mixBlendMode !== 'normal')

  return blended || style.backgroundClip === 'text' || style.filter !== 'none' || paintOf(style.webkitTextFillColor)?.a === 0
}
