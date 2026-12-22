// Controls under stress: a button, tab, nav link or badge whose label breaks onto a second line, and touch
// targets too small to hit. WCAG 2.5.8 (AA) asks 24×24px or 24px of spacing.

import { centerOf, countLines, createGrid, distanceTo, elementBox, heightOf, nearby, widthOf, type Grid } from './geometry.ts'
import type { Finding } from './group.ts'
import { keepOutermost, pushTo } from './memo.ts'
import { idIn } from './selector.ts'
import type { Box } from './types.ts'
import { composedChildren, composedParent, rectsOf, styleOf, visibleMatching, type PageModel } from './walk.ts'

const CONTROLS = 'button, [role="button"], [role="tab"], [role="menuitem"], nav a, [role="navigation"] a, [role="tablist"] a, [class*="badge"], [class*="chip"], [class*="pill"], [data-badge]'
const TARGETS = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="checkbox"], [role="switch"], [role="radio"], [tabindex]:not([tabindex="-1"])'

const MIN_TARGET = 24

// A control laid out as a block (a card-like button with a title and a description) wraps on purpose.
const isMultiBlock = (el: Element, model: PageModel) =>
  [...el.querySelectorAll('*')].some((child) => {
    const style = styleOf(model, child)

    return style.display === 'block' || style.display === 'grid' || style.display === 'list-item' || style.flexDirection.startsWith('column')
  })

// The row a control lives in: the nearest flex or grid container with more than one item.
const rowOf = (el: Element, model: PageModel) => {
  let current = composedParent(el)

  for (let level = 0; level < 3 && current !== null && current !== document.body; level += 1) {
    const style = styleOf(model, current)

    if ((style.display.includes('flex') || style.display.includes('grid')) && composedChildren(current).length > 1) return current

    current = composedParent(current)
  }

  return composedParent(el) ?? el
}

// The text inside each control, from one climb per text node: every control above it gets it, nested ones too.
const textsByControl = (model: PageModel, controls: ReadonlySet<Element>) => {
  const texts = new Map<Element, Text[]>()

  for (const node of model.texts) {
    for (let current: Element | null = node.parentElement; current !== null; current = composedParent(current)) {
      if (controls.has(current)) pushTo(texts, current, node)
    }
  }

  return texts
}

// A visible hard break is intentional, but either line may still wrap under stress.
const intendedLines = (el: Element) => 1 + [...el.querySelectorAll('br')].filter((br) => br.getClientRects().length > 0).length

const wrapFinding = (el: Element, texts: readonly Text[], model: PageModel): Finding | null => {
  const rects = texts.flatMap((node) => rectsOf(model, node))
  const lines = countLines(rects)

  if (lines < 2 || lines <= intendedLines(el) || isMultiBlock(el, model)) return null


  const row = rowOf(el, model)
  const rowStyle = styleOf(model, row)
  const isFlex = rowStyle.display.includes('flex')
  const cause = isFlex
    ? { kind: 'wrapping-control' as const, el: row, prop: 'flex-wrap', is: rowStyle.flexWrap }
    : { kind: 'wrapping-control' as const, el: row, prop: 'width', is: rowStyle.width }

  return { kind: 'wrapped-control', sev: 'major', el, box: elementBox(el), cause, metric: lines, note: `${String(lines)} lines` }
}

export const findWrappedControls = (model: PageModel): Finding[] => {
  const controls = visibleMatching(model, CONTROLS)
  const texts = textsByControl(model, new Set(controls))

  return controls.flatMap((el) => wrapFinding(el, texts.get(el) ?? [], model) ?? [])
}

// A link inside a sentence is exempt: its size comes from the line of text around it.
const isInlineLink = (el: Element, model: PageModel) =>
  el.localName === 'a' &&
  styleOf(model, el).display === 'inline' &&
  [...(el.parentElement?.childNodes ?? [])].some((node) => node instanceof Text && node.data.trim() !== '')

const CHOICE = 'input[type="checkbox"], input[type="radio"]'

// The ids that a <label for> points at, read once per measurement.
const labelledIds = () => new Set([...document.querySelectorAll('label[for]')].map((label) => label.getAttribute('for') ?? ''))

const isLabelled = (el: Element, ids: ReadonlySet<string>) => el.matches(CHOICE) && (el.closest('label') !== null || ids.has(idIn(el)))

const isDisabled = (el: Element) => el.matches(':disabled') || el.closest('[aria-disabled="true"], [inert]') !== null

type Target = { el: Element; box: Box }

const targetsOf = (model: PageModel): Target[] => {
  const matching = visibleMatching(model, TARGETS)
  const ids = matching.some((el) => el.matches(CHOICE)) ? labelledIds() : new Set<string>()
  const candidates = matching.filter((el) => !isDisabled(el) && !isInlineLink(el, model) && !isLabelled(el, ids))
  // The outermost target counts: a button inside a link is one thing to hit.
  const outer = keepOutermost(candidates, (el) => el.parentElement)

  return outer.map((el) => ({ el, box: elementBox(el) })).filter((target) => widthOf(target.box) > 0 && heightOf(target.box) > 0)
}

const isUndersized = (box: Box, size: number) => widthOf(box) < size || heightOf(box) < size

type Targets = { list: readonly Target[]; grid: Grid }

// Only targets within 24px of the centre can break the spacing exception: the grid hands those over.
const neighboursOf = (target: Target, targets: Targets) => {
  const center = centerOf(target.box)
  const area = { l: center.x - MIN_TARGET, t: center.y - MIN_TARGET, r: center.x + MIN_TARGET, b: center.y + MIN_TARGET }

  return nearby(targets.grid, area).flatMap((index) => targets.list[index] ?? [])
}

// The spacing exception: a 24px circle centred on the target touches no other target and no other small target's circle.
const hasSpacing = (target: Target, targets: Targets) =>
  neighboursOf(target, targets).every((other) => {
    if (other === target) return true


    const center = centerOf(target.box)

    if (distanceTo(center, other.box) < MIN_TARGET / 2) return false


    const otherCenter = centerOf(other.box)

    return !isUndersized(other.box, MIN_TARGET) || Math.hypot(center.x - otherCenter.x, center.y - otherCenter.y) >= MIN_TARGET
  })

// Only WCAG 2.5.8 (AA) fails: a 40px button is fine, and flagging everything under 44px buries the real misses.
const targetFinding = (target: Target, targets: Targets): Finding | null => {
  if (!isUndersized(target.box, MIN_TARGET) || hasSpacing(target, targets)) return null


  const [width, height] = [widthOf(target.box), heightOf(target.box)]
  const size = `${String(Math.round(width))}×${String(Math.round(height))}`

  return { kind: 'small-target', sev: 'major', el: target.el, box: target.box, cause: { kind: 'small-target', el: target.el, prop: width < MIN_TARGET ? 'width' : 'height', is: size }, metric: Math.min(width, height) }
}

export const findSmallTargets = (model: PageModel): Finding[] => {
  const list = targetsOf(model)
  const targets = { list, grid: createGrid(list.map((target) => target.box)) }

  return list.flatMap((target) => targetFinding(target, targets) ?? [])
}
