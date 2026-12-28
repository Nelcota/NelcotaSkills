// Column axis for filled pills: the chosen tab or filter whose words sit on the line of the column while its fill
// starts before it. The words are aligned, yet the eye reads the edge of the fill beside the edge of the field above.

import { findCause } from './cause.ts'
import { makeFinding } from './finding.ts'
import { iconFrame } from './ink.ts'
import { round2, toBox, type Box } from './geometry.ts'
import { paintReader } from './paint.ts'
import { signature } from './selector.ts'
import { textInk } from './text.ts'
import { classify } from './truth.ts'
import type { CheckContext, CheckOutput, Item } from './types.ts'
import { ancestorsOf, composedChildren, composedParent, hasArea, nearestAncestors, regionOf } from './walk.ts'

type Content = { items: Item[]; surfaces: Element[]; fields: Element[] }

// Edges measured along the reading direction, so the start edge is always the smaller number.
type Span = { start: number; end: number }

type Pill = { el: Element; box: Box; span: Span; content: number; rtl: boolean }
type Drawn = { el: Element; box: Box }

// Everything the pills are compared with, measured once for all of them: a page can hold thousands of badges.
type Page = { words: Drawn[]; boxed: Drawn[]; cards: Set<Element>; kinOf: (pill: Element) => Kin }

const PILL_DEPTH = 4
const MAX_PILL_HEIGHT = 64
const MIN_LINE = 3
const SAME_EDGE = 1

const isRtlText = (el: Element) => getComputedStyle(el).direction === 'rtl'

const spanOf = (box: Box, rtl: boolean): Span => (rtl ? { start: -box.r, end: -box.l } : { start: box.l, end: box.r })

// The one-line box drawn around an item. A highlight inside a sentence is part of its text, not a control.
const pillAround = (item: Item, isPainted: (el: Element) => boolean) => {
  const el = nearestAncestors(item.el, PILL_DEPTH).find((ancestor) => hasArea(ancestor) && isPainted(ancestor))

  if (el === undefined || getComputedStyle(el).display === 'inline') return null


  return el.getBoundingClientRect().height <= MAX_PILL_HEIGHT ? el : null
}

const boxOfItem = (item: Item): Box | null => {
  if (item.kind === 'icon') return iconFrame(item.el)


  const ink = textInk(item.el)

  return ink === null ? null : { l: ink.l, t: ink.capTop, r: ink.r, b: ink.baseline }
}

type Inked = { item: Item; box: Box }

// Every filled pill with where its content starts: its first icon or word.
const pillsOf = (inked: Inked[], isPainted: (el: Element) => boolean) => {
  const pills = new Map<Element, Pill>()

  for (const { item, box: ink } of inked) {
    const el = pillAround(item, isPainted)

    if (el === null) continue


    const rtl = isRtlText(el)
    const { start } = spanOf(ink, rtl)
    const known = pills.get(el)

    if (known !== undefined) {
      known.content = Math.min(known.content, start)

      continue
    }

    const box = toBox(el.getBoundingClientRect())

    pills.set(el, { el, box, span: spanOf(box, rtl), content: start, rtl })
  }

  return [...pills.values()]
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

// Items of one kind under one parent. The rows of a menu or list, one under the other, share an edge of their own: the
// chosen one is drawn wider than its words on purpose. Tabs stand side by side, even when the last ones wrap.
type Kin = { els: Element[]; isList: boolean }

const isOneColumn = (els: Element[]) => {
  const rects = els.map((el) => el.getBoundingClientRect()).sort((a, b) => a.top - b.top)

  return els.length > 1 && rects.every((rect, index) => index === 0 || (rects[index - 1]?.bottom ?? 0) <= rect.top + SAME_EDGE)
}

const kinIn = (group: Element) => {
  const bySignature = new Map<string, Element[]>()

  for (const el of composedChildren(group).filter(hasArea)) {
    const key = signature(el)

    const same = bySignature.get(key)

    if (same !== undefined) {
      same.push(el)

      continue
    }

    bySignature.set(key, [el])
  }

  return new Map([...bySignature].map(([key, els]): [string, Kin] => [key, { els, isList: isOneColumn(els) }]))
}

// Each parent is read once for one measurement: a list asks for every row it holds.
const kinReader = () => {
  const known = new Map<Element, Map<string, Kin>>()

  return (pill: Element): Kin => {
    const { unit, group } = unitOf(pill)

    if (group === null) return { els: [unit], isList: false }


    const kin = known.get(group) ?? kinIn(group)

    known.set(group, kin)

    return kin.get(signature(unit)) ?? { els: [unit], isList: false }
  }
}

// What shares the column of the pill: not part of it nor around it, not another tab of its row, and not inside a card
// the pill is not in, whose padding sets a line of its own.
const columnOf = (pill: Pill, tabs: Element[], cards: Set<Element>) => {
  const region = regionOf(pill.el)
  const around = new Set(ancestorsOf(pill.el, null))
  const apart = new Set([pill.el, ...tabs])

  return (el: Element) => {
    if (regionOf(el) !== region || around.has(el)) return false


    return ancestorsOf(el, null).every((ancestor) => !apart.has(ancestor) && (ancestor === el || around.has(ancestor) || !cards.has(ancestor)))
  }
}

const gapBetween = (a: Box, b: Box) => Math.max(a.t - b.b, b.t - a.b, 0)

const startOf = (drawn: Drawn, pill: Pill) => spanOf(drawn.box, pill.rtl).start

// The boxes that show where a column starts: on the line of the words, or on the line of the fill. A box the pill also
// outgrows on the other side does not count: a band wider than the column is drawn that way on purpose.
const edgesOf = (pill: Pill, boxed: Drawn[], miss: number) => ({
  onWords: boxed.filter((drawn) => Math.abs(startOf(drawn, pill) - pill.content) <= miss && pill.span.end <= spanOf(drawn.box, pill.rtl).end + SAME_EDGE),
  onFill: boxed.filter((drawn) => Math.abs(startOf(drawn, pill) - pill.span.start) <= SAME_EDGE),
})

const nearestTo = (pill: Pill, boxed: Drawn[]) => [...boxed].sort((one, other) => gapBetween(one.box, pill.box) - gapBetween(other.box, pill.box))[0]

type Hang = { pill: Pill; edge: Drawn; by: number; members: number }

// How far the fill of a pill starts before the line its words are on; null when nothing is off. The eye compares the
// fill with the nearest box above or below it: when that one starts where the fill does, the fill has its own line.
const hangOf = (pill: Pill, page: Page, options: CheckContext['options']): Hang | null => {
  const { subpixel, miss } = options
  const { onWords, onFill } = edgesOf(pill, page.boxed, miss)

  // Most pills of a page stop here, before anything walks the tree.
  if (pill.content - pill.span.start <= subpixel || onWords.length === 0) return null


  const kin = page.kinOf(pill.el)

  if (kin.isList) return null


  const isInColumn = columnOf(pill, kin.els, page.cards)
  const edge = nearestTo(pill, [...onFill, ...onWords].filter(({ el }) => isInColumn(el)))

  if (edge === undefined || onFill.includes(edge)) return null


  const start = startOf(edge, pill)
  const line = [...page.boxed, ...page.words].filter((drawn) => Math.abs(startOf(drawn, pill) - start) <= subpixel && isInColumn(drawn.el))

  return line.length < MIN_LINE ? null : { pill, edge, by: start - pill.span.start, members: line.length }
}

const reportHang = ({ pill, edge, by, members }: Hang, context: CheckContext, output: CheckOutput) => {
  const { subpixel, miss } = context.options
  const { rtl } = pill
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

const pageOf = (content: Content, inked: Inked[], isPainted: (el: Element) => boolean): Page => {
  const painted = [...new Set([...content.surfaces, ...content.fields])].filter(isPainted)

  return {
    words: inked.filter(({ item }) => item.kind === 'text').map(({ item, box }) => ({ el: item.el, box })),
    boxed: painted.map((el) => ({ el, box: toBox(el.getBoundingClientRect()) })),
    cards: new Set(painted),
    kinOf: kinReader(),
  }
}

// Runs after the column checks: a pill they already judged, less than the window off its line, is left to them.
export const runHangChecks = (content: Content, context: CheckContext, output: CheckOutput) => {
  const isPainted = paintReader()
  const judged = new Set(output.findings.map((finding) => finding.elKey))

  const inked = content.items.flatMap((item) => {
    const box = boxOfItem(item)

    return box === null ? [] : [{ item, box }]
  })
  const page = pageOf(content, inked, isPainted)
  const judgedItems = content.items.filter((item) => judged.has(context.keyOf(item.el)))

  for (const pill of pillsOf(inked, isPainted)) {
    const hang = judgedItems.some((item) => pill.el.contains(item.el)) ? null : hangOf(pill, page, context.options)

    if (hang !== null) reportHang(hang, context, output)
  }
}
