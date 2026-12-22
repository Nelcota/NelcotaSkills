// Row axis for forms: a button, or another field, against the field it stands beside.

import { culpritOf, type Culprit } from './cause.ts'
import { emptyHint } from './empty.ts'
import { makeFinding } from './finding.ts'
import { readPx, toBox, type Box } from './geometry.ts'
import { hasVisibleBox } from './items.ts'
import { classify, isWithin } from './truth.ts'
import type { CheckContext, CheckOutput } from './types.ts'
import { ancestorsOf, composedChildren, composedParent, hasArea, isHidden, nearestAncestors } from './walk.ts'

type Control = { el: Element; box: Box; isField: boolean }
type Row = { row: Element; controls: Control[] }

// A field and its button share a row a few levels up: the field sits in a wrapper with its label.
const ROW_DEPTH = 4
const CONTROLS = 'input, select, button, a, [role="button"]'
const NOT_LINED_UP = new Set(['checkbox', 'radio', 'range', 'color', 'file', 'image', 'hidden'])
const PRESSED_INPUTS = new Set(['submit', 'button', 'reset'])

// A one-line field. A textarea grows, and a checkbox lines up with its label instead.
export const isField = (el: Element) => {
  if (el.localName === 'select') return true

  if (!(el instanceof HTMLInputElement)) return false


  return !NOT_LINED_UP.has(el.type) && !PRESSED_INPUTS.has(el.type)
}

const isControl = (el: Element) => {
  if (!el.matches(CONTROLS) || !hasArea(el)) return false

  if (el instanceof HTMLInputElement && NOT_LINED_UP.has(el.type)) return false


  const style = getComputedStyle(el)

  return hasVisibleBox(style) && !isHidden(el, style)
}

// The control of one row child: itself, or the only one inside it. A child with several (a toolbar) has no single line.
const controlIn = (unit: Element): Control | null => {
  const found = isControl(unit) ? [unit] : [...unit.querySelectorAll(CONTROLS)].filter(isControl)
  const [el] = found

  if (el === undefined || found.length > 1) return null


  return { el, box: toBox(el.getBoundingClientRect()), isField: isField(el) }
}

const isRow = (el: Element) => {
  const style = getComputedStyle(el)

  return (style.display.endsWith('flex') && style.flexDirection.startsWith('row')) || style.display.endsWith('grid')
}

const isBesideBox = (a: Box, b: Box) => a.t < b.b && b.t < a.b && (a.r <= b.l || b.r <= a.l)

// The nearest row above a field that holds another control on the same line.
const rowOf = (field: Element): Row | null => {
  const box = toBox(field.getBoundingClientRect())

  for (const row of nearestAncestors(field, ROW_DEPTH + 1).slice(1)) {
    if (!isRow(row)) continue


    const controls = composedChildren(row).map(controlIn).filter((control) => control !== null)
    const hasSelf = controls.some((control) => control.el === field)
    const inLine = controls.filter((control) => control.el === field || isBesideBox(control.box, box))

    if (hasSelf && inLine.length > 1) return { row, controls: inLine }
  }

  return null
}

// Controls of different heights line up by their tops, their middles or their bottoms: the closest of the three.
const offsetOf = (a: Box, b: Box) => {
  const offsets = [a.t - b.t, (a.t + a.b - b.t - b.b) / 2, a.b - b.b]

  return offsets.reduce((least, offset) => (Math.abs(offset) < Math.abs(least) ? offset : least))
}

// The control most of the others agree with; in a tie, a field before a button.
const referenceOf = (controls: Control[], subpixel: number): Control | undefined => {
  const votes = (control: Control) => controls.filter((other) => isWithin(offsetOf(other.box, control.box), subpixel)).length + (control.isField ? 0.5 : 0)

  return [...controls].sort((a, b) => votes(b) - votes(a))[0]
}

const NUDGES = ['margin-bottom', 'margin-top', 'top', 'bottom', 'padding-bottom', 'padding-top']
const MATCH = 0.75

// A nudge moves a control by its whole size, or by half of it in a centered row.
const isNudge = (el: Element, prop: string, delta: number) => {
  const size = Math.abs(readPx(getComputedStyle(el).getPropertyValue(prop)) ?? 0)

  return size > 0 && [size, size / 2].some((moved) => Math.abs(moved - Math.abs(delta)) <= MATCH)
}

// The box of the control itself says nothing about where it sits, so its own padding is never the cause.
const nudgeOn = (el: Element, control: Element, delta: number) => NUDGES.find((prop) => !(el === control && prop.startsWith('padding')) && isNudge(el, prop, delta))

const controlCause = (row: Element, pair: { dev: Element; ref: Element; delta: number }, base: number | null): Culprit | null => {
  for (const control of [pair.dev, pair.ref]) {
    for (const el of ancestorsOf(control, row)) {
      const prop = nudgeOn(el, control, pair.delta)

      if (prop !== undefined) return culpritOf(el, prop, '0px', base)
    }
  }

  return null
}

const checkRow = ({ row, controls }: Row, context: CheckContext, output: CheckOutput) => {
  const { subpixel, miss, window } = context.options
  const reference = referenceOf(controls, subpixel)

  if (reference === undefined) return


  for (const control of controls.filter((other) => other !== reference)) {
    const delta = offsetOf(control.box, reference.box)
    const sev = classify(delta, subpixel, miss)

    if (sev === null) output.ok += 1

    // Further apart than the window is a layout of its own, such as a button under the hint of its field.
    if (sev === null || Math.abs(delta) >= window) continue


    const culprit = controlCause(row, { dev: control.el, ref: reference.el, delta }, context.scale.base)

    const hint = culprit === null ? (emptyHint(reference.el) ?? emptyHint(control.el)) : null

    output.findings.push(makeFinding({ axis: 'center-y', sev, delta, el: control.el, size: controls.length, culprit, hint }, context))
    output.marks.push({ box: control.box, tone: sev, key: context.keyOf(control.el) })
  }
}

export const runControlChecks = (fields: Element[], context: CheckContext, output: CheckOutput) => {
  const seen = new Set<Element>()

  for (const field of fields) {
    const found = composedParent(field) === null ? null : rowOf(field)

    if (found === null || seen.has(found.row)) continue


    seen.add(found.row)
    checkRow(found, context, output)
  }
}
