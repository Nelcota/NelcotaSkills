// The findings drawn over the page for the screenshot: a pink outline on every element below its ratio, with the
// finding id and the ratio it gets.

import type { Box } from './types.ts'

type Mark = { box: Box; label: string }

const OVERLAY_ID = 'nelcota-contrast-overlay'
const BAD = '#FF9BB5'
const INK = '#0E0E10'
const TAG_HEIGHT = 18
const CHAR_WIDTH = 7

const SVG_NS = 'http://www.w3.org/2000/svg'

const svgNode = (name: string, attributes: Record<string, string>) => {
  const node = document.createElementNS(SVG_NS, name)

  for (const [attribute, value] of Object.entries(attributes)) node.setAttribute(attribute, value)

  return node
}

const outlineOf = (mark: Mark) =>
  svgNode('rect', { x: String(mark.box.x - 3), y: String(mark.box.y - 3), width: String(mark.box.w + 6), height: String(mark.box.h + 6), rx: '4', fill: 'none', stroke: BAD, 'stroke-width': '2' })

const tagOf = (mark: Mark) => {
  const group = svgNode('g', {})
  const width = mark.label.length * CHAR_WIDTH + 10
  const x = Math.max(mark.box.x - 3, 0)
  const y = Math.max(mark.box.y - 3 - TAG_HEIGHT, 0)
  const text = svgNode('text', { x: String(x + 5), y: String(y + 13), 'font-family': 'ui-monospace, monospace', 'font-size': '11', 'font-weight': '700', fill: INK })

  text.textContent = mark.label
  group.append(svgNode('rect', { x: String(x), y: String(y), width: String(width), height: String(TAG_HEIGHT), rx: '3', fill: BAD }), text)

  return group
}

export const clearOverlay = () => document.getElementById(OVERLAY_ID)?.remove()

export const drawOverlay = (marks: Mark[]) => {
  clearOverlay()

  const root = document.documentElement
  const svg = svgNode('svg', { id: OVERLAY_ID, width: String(root.scrollWidth), height: String(root.scrollHeight) })

  svg.setAttribute('style', 'position:absolute;left:0;top:0;pointer-events:none;z-index:2147483647;overflow:visible')
  svg.append(...marks.map(outlineOf), ...marks.map(tagOf))
  document.body.append(svg)
}
