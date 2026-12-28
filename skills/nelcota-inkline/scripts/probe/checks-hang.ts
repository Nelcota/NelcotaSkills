// Column axis for filled pills: the chosen tab or filter whose words sit on the line of the column while its fill
// starts before it. The words are aligned, yet the eye reads the edge of the fill beside the edge of the field above.

import { findCause } from './cause.ts'
import { makeFinding } from './finding.ts'
import { iconFrame } from './ink.ts'
import { round2, toBox, type Box } from './geometry.ts'
import { signature } from './selector.ts'
import { textInk } from './text.ts'
import { classify } from './truth.ts'
import type { CheckContext, CheckOutput, Item } from './types.ts'
import { composedChildren, composedParent, hasArea, nearestAncestors, regionOf } from './walk.ts'

type Content = { items: Item[]; surfaces: Element[]; fields: Element[] }

// Edges measured along the reading direction, so the start edge is always the smaller number.
type Span = { start: number; end: number }

type Pill = { el: Element; box: Box; span: Span; content: number }
type Peer = { el: Element; box: Box; span: Span; isBoxed: boolean }

const PILL_DEPTH = 4
const MAX_PILL_HEIGHT = 64
const MIN_LINE = 3
const SAME_EDGE = 1

const isRtlText = (el: Element) => getComputedStyle(el).direction === 'rtl'

const spanOf = (box: Box, rtl: boolean): Span => (rtl ? { start: -box.r, end: -box.l } : { start: box.l, end: box.r })

// A color with no alpha draws nothing: utility classes leave such borders and shadows on boxes nobody sees.
const isClear = (color: string) => color === 'transparent' || /^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(color)

const drawsEdge = (style: CSSStyleDeclaration) => {
  if (Number(style.opacity) === 0) return false

  if (!isClear(style.backgroundColor)) return true


  return Number.parseFloat(style.borderTopWidth) > 0 && !isClear(style.borderTopColor)
}

const isSameSize = (width: number, height: number, rect: DOMRect) => Math.abs(width - rect.width) <= 2 && Math.abs(height - rect.height) <= 2

// The fill of a chosen tab is often a layer of its own: an empty child, or a pseudo-element, as large as the tab.
const isFilledByLayer = (el: Element) => {
  const rect = el.getBoundingClientRect()
  const hasLayer = composedChildren(el).some((child) => {
    const layer = child.getBoundingClientRect()

    return isSameSize(layer.width, layer.height, rect) && drawsEdge(getComputedStyle(child))
  })

  if (hasLayer) return true


  return ['::before', '::after'].some((pseudo) => {
    const style = getComputedStyle(el, pseudo)

    return style.content !== 'none' && isSameSize(Number.parseFloat(style.width), Number.parseFloat(style.height), rect) && drawsEdge(style)
  })
}

const isDrawn = (el: Element) => drawsEdge(getComputedStyle(el)) || isFilledByLayer(el)

// The one-line box drawn around an item. A highlight inside a sentence is part of its text, not a control.
const pillAround = (item: Item) => {
  const el = nearestAncestors(item.el, PILL_DEPTH).find((ancestor) => hasArea(ancestor) && isDrawn(ancestor))

  if (el === undefined || getComputedStyle(el).display === 'inline') return null


  return el.getBoundingClientRect().height <= MAX_PILL_HEIGHT ? el : null
}

const boxOfItem = (item: Item): Box | null => {
  if (item.kind === 'icon') return iconFrame(item.el)


  const ink = textInk(item.el)

  return ink === null ? null : { l: ink.l, t: ink.capTop, r: ink.r, b: ink.baseline }
}

// Every filled pill with where its content starts: its first icon or word.
const pillsOf = (items: Item[], rtl: (el: Element) => boolean) => {
  const pills = new Map<Element, Pill>()

  for (const item of items) {
    const el = pillAround(item)
    const ink = boxOfItem(item)

    if (el === null || ink === null) continue


    const { start } = spanOf(ink, rtl(el))
    const known = pills.get(el)

    if (known !== undefined) {
      known.content = Math.min(known.content, start)

      continue
    }

    const box = toBox(el.getBoundingClientRect())

    pills.set(el, { el, box, span: spanOf(box, rtl(el)), content: start })
  }

  return [...pills.values()]
}

const isStacked = (a: Element, b: Element) => {
  const first = a.getBoundingClientRect()
  const second = b.getBoundingClientRect()

  return first.bottom <= second.top + SAME_EDGE || second.bottom <= first.top + SAME_EDGE
}

// The pill as an item of its group: past the wrappers that hold nothing else, such as the <li> around a link.
const unitOf = (pill: Element) => {
  let unit = pill
  let parent = composedParent(unit)

  while (parent !== null && parent !== document.body && composedChildren(parent).filter(hasArea).length === 1) {
    unit = parent
    parent = composedParent(unit)
  }

  return { unit, group: parent }
}

// The other tabs of its row, or the other rows of its list.
const siblingsLike = ({ unit, group }: ReturnType<typeof unitOf>) =>
  group === null ? [] : composedChildren(group).filter((el) => el !== unit && hasArea(el) && signature(el) === signature(unit))

// The rows of a menu or list share the edge of their own: the chosen row is drawn wider than its words on purpose.
const isListRow = (place: ReturnType<typeof unitOf>) => {
  const others = siblingsLike(place)

  return others.length > 0 && others.every((other) => isStacked(other, place.unit))
}

// What shares the column of the pill: not another tab of its row, and not inside a card the pill is not in, whose
// padding sets a line of its own.
const peersFor = (pill: Pill, tabs: Element[], content: Content, rtl: boolean): Peer[] => {
  const region = regionOf(pill.el)
  const boxed = [...new Set([...content.surfaces, ...content.fields])].filter((el) => drawsEdge(getComputedStyle(el)))
  const cards = boxed.filter((el) => !el.contains(pill.el))

  const isInColumn = (el: Element) => regionOf(el) === region && !el.contains(pill.el) && !pill.el.contains(el) && !tabs.some((tab) => tab.contains(el)) && !cards.some((card) => card !== el && card.contains(el))

  const peers = boxed.map((el) => ({ el, box: toBox(el.getBoundingClientRect()), isBoxed: true }))
  const words = content.items.flatMap((item) => {
    const box = item.kind === 'text' ? boxOfItem(item) : null

    return box === null ? [] : [{ el: item.el, box, isBoxed: false }]
  })

  return [...peers, ...words].filter(({ el }) => isInColumn(el)).map((peer) => ({ ...peer, span: spanOf(peer.box, rtl) }))
}

const gapBetween = (a: Box, b: Box) => Math.max(a.t - b.b, b.t - a.b, 0)

// The eye compares the fill with the nearest box above or below it. When that one starts where the fill does, the
// fill has a line of its own; when it starts where the words do, it shows where the column begins. A box the pill
// also outgrows on the other side does not count: a band wider than the column is drawn that way on purpose.
const edgeOf = (pill: Pill, peers: Peer[], miss: number): Peer | null => {
  const isOnWords = (peer: Peer) => Math.abs(peer.span.start - pill.content) <= miss && pill.span.end <= peer.span.end + SAME_EDGE

  const isOnFill = (peer: Peer) => Math.abs(peer.span.start - pill.span.start) <= SAME_EDGE

  const [nearest] = peers
    .filter((peer) => peer.isBoxed && (isOnWords(peer) || isOnFill(peer)))
    .sort((one, other) => gapBetween(one.box, pill.box) - gapBetween(other.box, pill.box))

  return nearest === undefined || isOnFill(nearest) ? null : nearest
}

type Hang = { pill: Pill; edge: Peer; by: number; members: number }

// How far the fill of a pill starts before the line its words are on; null when nothing is off.
const hangOf = (pill: Pill, content: Content, context: CheckContext): Hang | null => {
  const { subpixel, miss } = context.options

  if (pill.content - pill.span.start <= subpixel) return null


  const place = unitOf(pill.el)

  if (isListRow(place)) return null


  const peers = peersFor(pill, siblingsLike(place), content, isRtlText(pill.el))
  const edge = edgeOf(pill, peers, miss)

  if (edge === null) return null


  const line = peers.filter((peer) => Math.abs(peer.span.start - edge.span.start) <= subpixel)

  return line.length < MIN_LINE ? null : { pill, edge, by: edge.span.start - pill.span.start, members: line.length }
}

const reportHang = ({ pill, edge, by, members }: Hang, context: CheckContext, output: CheckOutput) => {
  const { subpixel, miss } = context.options
  const rtl = isRtlText(pill.el)
  const sev = classify(Math.max(by, 0), subpixel, miss)

  if (sev === null) return


  const axis = rtl ? 'label-end' : 'label-x'
  const delta = rtl ? by : -by
  const x = rtl ? edge.box.r : edge.box.l
  const culprit = findCause(pill.el, edge.el, { axis, delta }, context.scale.base)
  const hint = `its words are on the line, but its fill starts ${String(round2(by))}px before it: start the fill on the line, as the nearest field or card does`

  output.findings.push(makeFinding({ axis, sev, delta, el: pill.el, size: members + 1, culprit, hint }, context))
  output.marks.push({ box: pill.box, tone: sev, key: context.keyOf(pill.el) })
  output.guides.push({ x1: x, y1: Math.min(edge.box.t, pill.box.t), x2: x, y2: Math.max(edge.box.b, pill.box.b) })
}

// Runs after the column checks: a pill they already judged, less than the window off its line, is left to them.
export const runHangChecks = (content: Content, context: CheckContext, output: CheckOutput) => {
  const judged = new Set(output.findings.map((finding) => finding.elKey))

  const isJudged = (pill: Pill) => content.items.some((item) => pill.el.contains(item.el) && judged.has(context.keyOf(item.el)))

  for (const pill of pillsOf(content.items, isRtlText)) {
    const hang = isJudged(pill) ? null : hangOf(pill, content, context)

    if (hang !== null) reportHang(hang, context, output)
  }
}
