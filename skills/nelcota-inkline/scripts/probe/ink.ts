// Real ink of icons: the painted shapes of an SVG, projected to the viewport, and their centroid.

import { clipBox, toBox, unionBox, type Box } from './geometry.ts'

const DRAWABLE = 'path, circle, ellipse, line, polyline, polygon, rect, text, use, image'
const NOT_PAINTED = 'defs, clipPath, mask, symbol, marker, pattern'

// Points sampled along each outline: enough for a stable centroid of a 24px glyph.
const OUTLINE_SAMPLES = 48

type Point = { x: number; y: number }
type Weighted = Point & { weight: number }

const isUnpainted = (paint: string) => paint === 'none' || paint === 'rgba(0, 0, 0, 0)' || paint === 'transparent'

const isZeroOpacity = (opacity: string) => opacity !== '' && Number(opacity) === 0

const hasSvgFill = (style: CSSStyleDeclaration) => !isUnpainted(style.fill) && !isZeroOpacity(style.fillOpacity)

const hasSvgStroke = (style: CSSStyleDeclaration) =>
  !isUnpainted(style.stroke) && !isZeroOpacity(style.strokeOpacity) && Number.parseFloat(style.strokeWidth) > 0

const isPainted = (shape: Element) => {
  if (shape.closest(NOT_PAINTED) !== null) return false


  const style = getComputedStyle(shape)

  if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return false


  return hasSvgFill(style) || hasSvgStroke(style)
}

// getBBox covers the fill only; half the stroke width spills out on every side.
const strokePad = (shape: Element) => {
  const style = getComputedStyle(shape)

  if (!hasSvgStroke(style)) return 0


  const width = Number.parseFloat(style.strokeWidth)

  return Number.isFinite(width) ? width / 2 : 0
}

const localBox = (shape: SVGGraphicsElement): Box | null => {
  const box = shape.getBBox()

  if (box.width === 0 && box.height === 0) return null


  const pad = strokePad(shape)

  return { l: box.x - pad, t: box.y - pad, r: box.x + box.width + pad, b: box.y + box.height + pad }
}

const project = (box: Box, matrix: DOMMatrix): Box => {
  const corners = [
    new DOMPoint(box.l, box.t),
    new DOMPoint(box.r, box.t),
    new DOMPoint(box.l, box.b),
    new DOMPoint(box.r, box.b),
  ].map((point) => point.matrixTransform(matrix))
  const xs = corners.map((point) => point.x)
  const ys = corners.map((point) => point.y)

  return { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) }
}

// Shared by svgInk and svgCentroid: an icon checked for both reads its shapes once.
export const paintedShapes = (svg: SVGSVGElement) => [...svg.querySelectorAll<SVGGraphicsElement>(DRAWABLE)].filter(isPainted)

// The union of every painted shape, clipped to the icon's own box (an svg hides its overflow).
export const svgInk = (svg: SVGSVGElement, shapes = paintedShapes(svg)): Box | null => {
  const boxes: Box[] = []

  for (const shape of shapes) {
    const local = localBox(shape)
    const matrix = shape.getScreenCTM()

    if (local !== null && matrix !== null) boxes.push(project(local, matrix))
  }

  const ink = unionBox(boxes)

  if (ink === null) return null


  return clipBox(ink, toBox(svg.getBoundingClientRect()))
}

const samplePoints = (shape: SVGGeometryElement, matrix: DOMMatrix): Point[] => {
  const length = shape.getTotalLength()

  if (!(length > 0)) return []


  return Array.from({ length: OUTLINE_SAMPLES }, (_, index) => shape.getPointAtLength((length * index) / OUTLINE_SAMPLES).matrixTransform(matrix))
}

// Shoelace centroid of a closed outline; an open stroke (area near zero) weighs by its points.
export const polygonCentroid = (points: Point[]): Weighted | null => {
  if (points.length < 2) return null


  let twiceArea = 0
  let cx = 0
  let cy = 0

  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length] ?? point
    const cross = point.x * next.y - next.x * point.y

    twiceArea += cross
    cx += (point.x + next.x) * cross
    cy += (point.y + next.y) * cross
  })

  if (Math.abs(twiceArea) < 0.01) {
    const sum = points.reduce((all, point) => ({ x: all.x + point.x, y: all.y + point.y }), { x: 0, y: 0 })

    return { x: sum.x / points.length, y: sum.y / points.length, weight: 0.01 }
  }

  return { x: cx / (3 * twiceArea), y: cy / (3 * twiceArea), weight: Math.abs(twiceArea) / 2 }
}

// Where the glyph's visual mass sits: the area-weighted centroid of its shapes.
export const svgCentroid = (svg: SVGSVGElement, shapes = paintedShapes(svg)): Point | null => {
  const parts: Weighted[] = []

  for (const shape of shapes) {
    const matrix = shape.getScreenCTM()

    if (!(shape instanceof SVGGeometryElement) || matrix === null) continue


    const part = polygonCentroid(samplePoints(shape, matrix))

    if (part !== null) parts.push(part)
  }

  const total = parts.reduce((sum, part) => sum + part.weight, 0)

  if (total === 0) return null


  return {
    x: parts.reduce((sum, part) => sum + part.x * part.weight, 0) / total,
    y: parts.reduce((sum, part) => sum + part.y * part.weight, 0) / total,
  }
}

// The box an icon was laid out in: the svg or img itself, or the content box of an icon-font element.
export const iconFrame = (el: Element): Box => {
  const rect = toBox(el.getBoundingClientRect())

  if (el instanceof SVGSVGElement || el instanceof HTMLImageElement) return rect


  const style = getComputedStyle(el)
  const zoom = el.currentCSSZoom
  const left = zoom * (Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.borderLeftWidth))
  const right = zoom * (Number.parseFloat(style.paddingRight) + Number.parseFloat(style.borderRightWidth))
  const top = zoom * (Number.parseFloat(style.paddingTop) + Number.parseFloat(style.borderTopWidth))
  const bottom = zoom * (Number.parseFloat(style.paddingBottom) + Number.parseFloat(style.borderBottomWidth))

  return { l: rect.l + left, t: rect.t + top, r: rect.r - right, b: rect.b - bottom }
}
