// Column axes: icon centers, label starts and ends, and trailing edges that nearly share a line.

import { findCause, type Culprit } from './cause.ts'
import { emptyChildOf, emptyHint } from './empty.ts'
import { lineCount, readPx, toBox, midX, unionBox, type Box } from './geometry.ts'
import { iconFrame } from './ink.ts'
import { hasVisibleBox, isIcon, isLetterTile } from './items.ts'
import { makeFinding } from './finding.ts'
import { childrenIn, signature } from './selector.ts'
import { hasOwnText, spaceAfterInk, textInk, toBand } from './text.ts'
import { linkedRuns } from './runs.ts'
import { tableColumnOf, type Tables } from './table.ts'
import { classify, isWithin, lineGroups, pickTruth } from './truth.ts'
import type { CheckContext, CheckOutput, Item, Sample } from './types.ts'
import { composedChildren, composedParent, hasArea, nearestAncestors, regionOf } from './walk.ts'

// A trailing item sits apart from the rest of its row: pushed by a wide gap, auto margin or growing label.
const TRAILING_GAP = 16
const MIN_GROUP = 3

const isRtl = (el: Element) => getComputedStyle(el).direction === 'rtl'

// In right-to-left layouts the trailing side is the left one.
const gapBefore = (last: Element, previous: Element, rtl: boolean) => {
  const lastRect = last.getBoundingClientRect()
  const previousRect = previous.getBoundingClientRect()

  return rtl ? previousRect.left - lastRect.right : lastRect.left - previousRect.right
}

// space-between and end push the last item to the trailing side whatever the flex direction; flex-end does in a
// row, and flex-start does in a reversed row, whose main axis runs the other way.
const isPushedToEnd = (style: CSSStyleDeclaration) => {
  const justify = style.justifyContent

  if (justify.endsWith('space-between') || justify.endsWith(' end') || justify === 'end') return true


  return justify.endsWith(style.flexDirection === 'row-reverse' ? 'flex-start' : 'flex-end')
}

const isTrailing = (last: Element, previous: Element, row: Element) => {
  if (isPushedToEnd(getComputedStyle(row))) return true

  if (Number.parseFloat(getComputedStyle(previous).flexGrow) > 0) return true


  return gapBefore(last, previous, isRtl(row)) >= TRAILING_GAP
}

// The glyph runs of every word inside an element, its children's included.
const textRectsIn = (el: Element) => {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const rects: DOMRect[] = []

  while (walker.nextNode() !== null) {
    const node = walker.currentNode

    if (!(node instanceof Text) || node.data.trim() === '') continue

    const range = document.createRange()

    range.selectNodeContents(node)
    rects.push(...[...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0))
  }

  return rects
}

// Start-aligned text that wraps ends where its words do: a ragged edge, not a trailing edge the eye lines up.
// Only words count: an icon beside a count, or a smaller word on the same line, is not a second line.
const isWrappedText = (el: Element) => {
  const style = getComputedStyle(el)

  if (hasVisibleBox(style) || isEndAligned(style.textAlign, isRtl(el)) || el.textContent.trim() === '') return false


  return lineCount(textRectsIn(el).map(toBand)) > 1
}

// The children of a row in the order the eye reads them: left to right, or right to left in RTL. A reversed row
// (flex-direction: row-reverse) draws its last child first, so the order of the markup cannot be trusted.
const visualOrder = (children: Element[], rtl: boolean) => {
  const lefts = new Map(children.map((child) => [child, child.getBoundingClientRect().left]))
  const sign = rtl ? -1 : 1

  return [...children].sort((a, b) => sign * ((lefts.get(a) ?? 0) - (lefts.get(b) ?? 0)))
}

export const trailingOf = (rows: Element[]): Element[] =>
  rows.flatMap((row) => {
    const children = visualOrder(composedChildren(row).filter(hasArea), isRtl(row))
    const last = children.at(-1)
    const previous = children.at(-2)

    if (last === undefined || previous === undefined || !isTrailing(last, previous, row)) return []

    if (isWrappedText(last)) return []


    return [last]
  })

const iconSample = (item: Item): Sample => {
  const frame = iconFrame(item.el)

  return { axis: 'icon-x', el: item.el, value: midX(frame), region: item.region, box: frame }
}

const CENTER_TOLERANCE = 1

type Span = { l: number; r: number }

const contentSpan = (el: Element): Span => {
  const style = getComputedStyle(el)
  const rect = el.getBoundingClientRect()

  return {
    l: rect.left + Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.borderLeftWidth),
    r: rect.right - Number.parseFloat(style.paddingRight) - Number.parseFloat(style.borderRightWidth),
  }
}

// What a trailing box draws at its end: a wrapper with no box of its own shows only what it holds, so a badge pushed
// in by its margin is off the line though its wrapper is on it. Something to press keeps its own edge: that is its area.
const PRESSABLE = 'a, button, input, select, [role="button"], [role="link"]'
const WRAPPER_DEPTH = 3

const isDrawnWhole = (el: Element) => hasVisibleBox(getComputedStyle(el)) || hasOwnText(el) || isIcon(el) || el.matches(PRESSABLE)

const gapToEmpty = (parent: Element) => (emptyChildOf(parent) === null ? 0 : (readPx(getComputedStyle(parent).columnGap) ?? 0))

// Only a child laid out against the end, its margin included, and the gap an empty child after it still takes: one
// that ends earlier (start-aligned text) is ragged.
const childAtEnd = (parent: Element): Element | undefined => {
  const rtl = isRtl(parent)
  const span = contentSpan(parent)
  const gap = gapToEmpty(parent)
  const ends = composedChildren(parent).filter(hasArea).flatMap((el) => {
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const inset = rtl ? rect.left - span.l : span.r - rect.right
    const margin = Number.parseFloat(rtl ? style.marginLeft : style.marginRight)

    return [margin, margin + gap].some((expected) => Math.abs(inset - expected) <= CENTER_TOLERANCE) ? [{ el, inset }] : []
  })

  return ends.sort((a, b) => a.inset - b.inset)[0]?.el
}

const drawnEndOf = (trailing: Element) => {
  let el = trailing

  for (let depth = 0; depth < WRAPPER_DEPTH && !isDrawnWhole(el); depth += 1) el = childAtEnd(el) ?? el


  return el
}

const trailingSample = (trailing: Element): Sample => {
  const el = drawnEndOf(trailing)
  const rect = el.getBoundingClientRect()

  return { axis: 'trail-x', el, value: isRtl(el) ? rect.left : rect.right, region: regionOf(el), box: toBox(rect) }
}

// A pill or chip with a visible background or border lines up by the box, not by its glyphs: an inline box, or a
// chip in a flex or grid row, which is blockified yet still hugs its text (narrower than the row, one line tall).
// Block boxes such as table cells keep the text edge: their border is a divider, not a frame around the text.
const MAX_CHIP_HEIGHT = 48

const isChipItem = (el: Element) => {
  const parent = el.parentElement

  if (parent === null || !/flex|grid/.test(getComputedStyle(parent).display)) return false


  const style = getComputedStyle(parent)
  const room = parent.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
  const rect = el.getBoundingClientRect()

  return rect.width < room - 1 && rect.height <= MAX_CHIP_HEIGHT
}

const isPill = (el: Element) => {
  const style = getComputedStyle(el)

  if (!hasVisibleBox(style)) return false


  return style.display.startsWith('inline') || isChipItem(el)
}

// Text centered by flex or grid (a button, a tab) reads text-align: start, but its edges move with its length.
// It is centered when its ink sits in the middle of a content box wider than the ink.
// The content sits in the middle of a wider box.
const isCenteredIn = (content: Span, box: Span) => {
  const isNarrower = content.r - content.l < box.r - box.l - 2 * CENTER_TOLERANCE

  return isNarrower && Math.abs((content.l + content.r) / 2 - (box.l + box.r) / 2) <= CENTER_TOLERANCE
}

// A label wrapped in its own element (<a class="button"><span>Save</span></a>) hugs its words, so its own box
// says nothing: the flex or grid parent centers it, alone or with an icon beside it, when everything the parent
// holds sits in the middle of the parent's content box.
const isCenteredByParent = (el: Element) => {
  const parent = composedParent(el)

  if (parent === null || !/flex|grid/.test(getComputedStyle(parent).display)) return false


  const boxes = composedChildren(parent).filter(hasArea).map((child) => toBox(child.getBoundingClientRect()))
  const content = unionBox(boxes)

  return content !== null && isCenteredIn(content, contentSpan(parent))
}

const isCenteredInBox = (el: Element, ink: Span) => isCenteredIn(ink, contentSpan(el)) || isCenteredByParent(el)

// Which edge the text hangs from: start and end follow the writing direction.
const isEndAligned = (align: string, rtl: boolean) => {
  if (align === 'right' || align === '-webkit-right') return true

  if (align === 'left' || align === '-webkit-left') return false


  return align === 'end' ? !rtl : rtl
}

// A link or a bold word inside a sentence starts wherever the words before it end: it is not a label.
const isRunInText = (el: Element) => {
  const parent = el.parentElement

  return getComputedStyle(el).display === 'inline' && parent !== null && hasOwnText(parent)
}

// Text after other text in a flex row (a breadcrumb, a run of tabs) starts where its neighbor ends: not a column.
// The initials of an avatar hold a width of their own, as an icon does, so the names beside them are a column.
// "Before" is where the eye reads first (left in LTR, right in RTL), not the order of the markup: a reversed row
// draws its later children first.
const isTextBefore = (sibling: Element, rect: DOMRect, rtl: boolean) => {
  if (sibling.textContent.trim() === '' || isLetterTile(sibling)) return false


  const before = sibling.getBoundingClientRect()
  const isSameLine = before.top < rect.bottom && rect.top < before.bottom

  return isSameLine && (rtl ? before.left >= rect.right : before.right <= rect.left)
}

const isAfterText = (el: Element) => {
  const parent = el.parentElement

  if (parent === null) return false


  const style = getComputedStyle(parent)
  const rect = el.getBoundingClientRect()
  const siblings = childrenIn(parent).filter((sibling) => sibling !== el)

  return style.display.endsWith('flex') && style.flexDirection.startsWith('row') && siblings.some((sibling) => isTextBefore(sibling, rect, isRtl(parent)))
}

const textBoxOf = (el: Element, ink: { l: number; r: number; capTop: number; baseline: number }) => {
  if (isPill(el)) return toBox(el.getBoundingClientRect())


  const space = spaceAfterInk(el)
  const rtl = isRtl(el)

  return { l: rtl ? ink.l + space : ink.l, t: ink.capTop, r: rtl ? ink.r : ink.r - space, b: ink.baseline }
}

const textSample = (item: Item): Sample | null => {
  if (isRunInText(item.el) || isAfterText(item.el)) return null


  const ink = textInk(item.el)

  if (ink === null || ink.align === 'center' || ink.align === '-webkit-center' || isCenteredInBox(item.el, ink)) return null


  const box = textBoxOf(item.el, ink)

  if (isEndAligned(ink.align, isRtl(item.el))) return { axis: 'label-end', el: item.el, value: box.r, region: item.region, box }


  return { axis: 'label-x', el: item.el, value: box.l, region: item.region, box }
}

const isInsideAny = (el: Element, set: Set<Element>) => nearestAncestors(el, 4).some((ancestor) => set.has(ancestor))

export const columnSamples = (items: Item[], trailing: Element[]): Sample[] => {
  const trailingSet = new Set(trailing)
  const fromItems = items.flatMap((item) => {
    if (isInsideAny(item.el, trailingSet)) return []

    if (item.kind === 'icon') return [iconSample(item)]


    const sample = textSample(item)

    return sample === null ? [] : [sample]
  })

  for (const el of trailing) fromItems.push(trailingSample(el))


  return fromItems
}

// Signatures of an element and its first ancestors, nearest first.
const REFERENCE_DEPTH = 4

// Lineages are remembered for one measurement: every deviant of a group compares against the same members.
type Lineages = Map<Element, string[]>
type ColumnRun = { context: CheckContext; output: CheckOutput; lineages: Lineages }

const lineage = (el: Element, lineages: Lineages) => {
  const known = lineages.get(el)

  if (known !== undefined) return known


  const line = nearestAncestors(el, REFERENCE_DEPTH).map(signature)

  lineages.set(el, line)

  return line
}

// The first value with the highest score, each score computed once: what a stable sort, best first, puts first.
export const firstBest = <T>(values: T[], score: (value: T) => number): T | undefined => {
  const best = { index: -1, score: Number.NEGATIVE_INFINITY }

  values.forEach((value, index) => {
    const current = score(value)

    if (best.index !== -1 && current <= best.score) return

    best.index = index
    best.score = current
  })

  return values[best.index]
}

// The aligned member most like the deviant: the most matching signatures, level by level, from the element up.
const chooseReference = (deviant: Sample, members: Sample[], lineages: Lineages) => {
  const target = lineage(deviant.el, lineages)

  return firstBest(members, (member) => {
    const line = lineage(member.el, lineages)
    const firstMismatch = target.findIndex((sig, index) => line[index] !== sig)

    return firstMismatch === -1 ? target.length : firstMismatch
  })
}

const addGuide = (group: Sample[], truth: number, output: CheckOutput) => {
  const boxes = group.map((sample) => sample.box)

  output.guides.push({ x1: truth, y1: Math.min(...boxes.map((box) => box.t)), x2: truth, y2: Math.max(...boxes.map((box) => box.b)) })
}

const isExplained = (culprit: Culprit | null) => culprit !== null && culprit.cause.partial !== true

const checkGroup = (group: Sample[], run: ColumnRun) => {
  const { context, output } = run
  const { subpixel, miss } = context.options
  const truth = pickTruth(group.map((sample) => sample.value), subpixel)

  if (truth === null) {
    output.ambiguous += 1

    return
  }

  const members = group.filter((sample) => isWithin(sample.value - truth, subpixel))
  const memberSet = new Set(members)

  output.ok += members.length
  members.forEach((sample) => output.marks.push({ box: sample.box, tone: 'ok', key: null }))
  addGuide(group, truth, output)

  for (const deviant of group.filter((sample) => !memberSet.has(sample))) {
    const delta = deviant.value - truth
    const sev = classify(delta, subpixel, miss)
    const reference = chooseReference(deviant, members, run.lineages)

    if (sev === null || reference === undefined) continue


    const culprit = findCause(deviant.el, reference.el, { axis: deviant.axis, delta }, context.scale.base)

    output.findings.push(makeFinding({ axis: deviant.axis, sev, delta, el: deviant.el, size: group.length, culprit, hint: isExplained(culprit) ? null : emptyHint(deviant.el) }, context))
    output.marks.push({ box: deviant.box, tone: sev, key: context.keyOf(deviant.el) })
  }
}

// Cells of one table column are meant to share their edges: a header padded apart from its cells is a miss,
// not another column. The wider window still leaves out deliberate indents, such as nested rows.
const TABLE_WINDOW = 12

const addTo = <T>(buckets: Map<string, T[]>, key: string, value: T) => {
  const bucket = buckets.get(key)

  if (bucket === undefined) {
    buckets.set(key, [value])

    return
  }

  bucket.push(value)
}

const regionKey = (region: Element | null, context: CheckContext) => String(region === null ? 0 : context.keyOf(region))

// Every sample of a region, whatever its axis, is the content a line may cross.
const withContent = (buckets: Map<string, Sample[]>, content: Map<string, Box[]> | null): Map<string, Bucket> =>
  new Map(
    [...buckets].map(([key, samples]) => {
      const region = key.slice(key.indexOf('|') + 1)

      return [key, { samples, content: content === null ? null : (content.get(region) ?? []) }]
    }),
  )

type Bucket = { samples: Sample[]; content: Box[] | null }

const checkBuckets = (buckets: Map<string, Bucket>, window: number, run: ColumnRun) => {
  for (const { samples, content } of buckets.values()) {
    for (const group of lineGroups(samples, window, run.context.options.subpixel)) {
      const runs = content === null ? [group] : linkedRuns(group, content)

      runs.filter((members) => members.length >= MIN_GROUP).forEach((members) => checkGroup(members, run))
    }
  }
}

// surfaces: cards, panels and media, which a line can cross though they hold no sample of their own.
export const runColumnChecks = (samples: Sample[], context: CheckContext, output: CheckOutput, surfaces: Element[] = []) => {
  const buckets = new Map<string, Sample[]>()
  const tableBuckets = new Map<string, Sample[]>()
  const content = new Map<string, Box[]>()
  const tables: Tables = new Map()

  for (const surface of surfaces) addTo(content, regionKey(regionOf(surface), context), toBox(surface.getBoundingClientRect()))

  for (const sample of samples) {
    const column = sample.axis === 'trail-x' ? null : tableColumnOf(sample, context, tables)

    addTo(content, regionKey(sample.region, context), sample.box)

    if (column !== null) {
      addTo(tableBuckets, column, sample)

      continue
    }

    addTo(buckets, `${sample.axis}|${regionKey(sample.region, context)}`, sample)
  }

  const run: ColumnRun = { context, output, lineages: new Map() }

  // Table columns are one block each: a line never leaves its table, so it is never split.
  checkBuckets(withContent(buckets, content), context.options.window, run)
  checkBuckets(withContent(tableBuckets, null), Math.max(context.options.window, TABLE_WINDOW), run)
}
