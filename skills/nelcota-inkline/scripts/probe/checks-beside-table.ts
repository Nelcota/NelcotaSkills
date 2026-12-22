// The words of a card against the table that fills it: a title or a footer inset by another padding than the cells.

import { findCause } from './cause.ts'
import { makeFinding } from './finding.ts'
import { hasVisibleBox } from './items.ts'
import { tableColumnOf, type Tables } from './table.ts'
import { classify, isWithin, pickTruth } from './truth.ts'
import type { CheckContext, CheckOutput, Sample } from './types.ts'
import { nearestAncestors } from './walk.ts'

const CARD_DEPTH = 4
const FLUSH = 1

// The card a table fills from edge to edge: only then is the padding of its cells the inset of the card. A table set
// inside the card's own padding has an inset of its own, and its cells may well start further in than the title.
const cardOf = (table: Element): Element | null => {
  const card = nearestAncestors(table, CARD_DEPTH).slice(1).find((el) => hasVisibleBox(getComputedStyle(el)))

  if (card === undefined || card === document.body) return null


  const edge = card.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(card).borderLeftWidth)

  return Math.abs(table.getBoundingClientRect().left - edge) <= FLUSH ? card : null
}

const tableOf = (sample: Sample) => sample.el.closest('table')

const isInFirstColumn = (sample: Sample, context: CheckContext, tables: Tables) => tableColumnOf(sample, context, tables)?.endsWith('|0') === true

const checkTable = (table: Element, labels: Sample[], context: CheckContext, output: CheckOutput) => {
  const { subpixel, miss, window } = context.options
  const tables: Tables = new Map()
  const card = cardOf(table)
  const column = labels.filter((sample) => tableOf(sample) === table && isInFirstColumn(sample, context, tables))
  const truth = pickTruth(column.map((sample) => sample.value), subpixel)
  const reference = column.find((sample) => truth !== null && isWithin(sample.value - truth, subpixel))

  if (card === null || truth === null || reference === undefined) return


  for (const sample of labels.filter((label) => tableOf(label) === null && card.contains(label.el))) {
    const delta = sample.value - truth
    const sev = classify(delta, subpixel, miss)

    if (sev === null || Math.abs(delta) >= window) continue


    const culprit = findCause(sample.el, reference.el, { axis: 'label-x', delta }, context.scale.base)

    output.findings.push(makeFinding({ axis: 'label-x', sev, delta, el: sample.el, size: column.length + 1, culprit, hint: null }, context))
    output.marks.push({ box: sample.box, tone: sev, key: context.keyOf(sample.el) })
  }
}

export const runTableTextChecks = (samples: Sample[], context: CheckContext, output: CheckOutput) => {
  const labels = samples.filter((sample) => sample.axis === 'label-x')
  const tables = new Set(labels.map(tableOf).filter((table) => table !== null))

  for (const table of tables) checkTable(table, labels, context, output)
}
