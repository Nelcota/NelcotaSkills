// Who pushed it: from an element that moved up to the box that stayed, then across to the neighbour that changed
// size there. With no such neighbour nothing is reported: a move nobody can explain is not a finding.

import { type Axis, type Frame, isBoxed, type Move, sizeOn, startShift } from './track.ts'

// change: how it did it. "self" is the container's own border or padding. home: the box it was in, which is what is
// left to point at once it has gone.
export type Culprit = { el: Element; change: 'appeared' | 'left' | 'resized' | 'self'; by: number; home: Element | null }

const SAME = 1
// A child that explains this much of its parent's growth is where the growth comes from.
const MOST = 0.6

// The highest box that moved along with the element: its parent is the one that stayed. Where several things pushed
// at once, the climb follows the larger share of the move.
const movedBranch = (step: { before: Frame; after: Frame }, move: Move) => {
  let branch = move.el
  let by = move.by

  for (let parent = branch.parentElement; parent !== null; parent = parent.parentElement) {
    const from = step.before.boxes.get(parent)
    const to = step.after.boxes.get(parent)

    if (from === undefined || to === undefined) return null

    const above = startShift(from, to, move.axis)

    if (Math.abs(above - by) > SAME && Math.abs(above) <= Math.abs(by - above)) return { branch, parent }

    branch = parent
    by = above
  }

  return null
}

const isInFlow = (el: Element) => !el.isConnected || !['absolute', 'fixed'].includes(getComputedStyle(el).position)

const changeOf = (step: { before: Frame; after: Frame }, el: Element, axis: Axis): Culprit => {
  const from = step.before.boxes.get(el)
  const to = step.after.boxes.get(el)
  const by = sizeOn(to, axis) - sizeOn(from, axis)
  const home = step.after.parents.get(el) ?? step.before.parents.get(el) ?? null

  if (!isBoxed(from)) return { el, change: 'appeared', by, home }


  return { el, change: isBoxed(to) ? 'resized' : 'left', by, home }
}

const childrenOf = (step: { before: Frame; after: Frame }, parent: Element) => {
  const gone = [...step.before.parents].filter(([el, known]) => known === parent && el.parentElement !== parent).map(([el]) => el)

  return [...parent.children, ...gone]
}

const largest = (changes: readonly Culprit[]) => changes.toSorted((a, b) => Math.abs(b.by) - Math.abs(a.by))[0] ?? null

// From a box that grew to the innermost one that grew as much: the picture inside the card, not the card.
const innermost = (step: { before: Frame; after: Frame }, found: Culprit, axis: Axis): Culprit => {
  if (found.change !== 'resized') return found


  const child = largest(childrenOf(step, found.el).map((el) => changeOf(step, el, axis)))

  if (child === null || Math.abs(child.by) < Math.abs(found.by) * MOST || Math.sign(child.by) !== Math.sign(found.by)) return found


  return innermost(step, child, axis)
}

// Its own border or padding is all that can push the content of a box where no child changed.
const ownEdge = (step: { before: Frame; after: Frame }, parent: Element, move: Move): Culprit | null => {
  const change = changeOf(step, parent, move.axis)

  return Math.abs(change.by) >= Math.abs(move.by) - SAME && change.by !== 0 ? { ...change, change: 'self' } : null
}

// Widths come from outside in: a field that got wider with its row, its card and its column is not the cause, the
// column is. While a page loads only, where the culprit is content that arrived.
export const outermostChange = (step: { before: Frame; after: Frame }, found: Culprit, axis: Axis): Culprit => {
  const parent = found.el.parentElement

  if (axis === 'y' || found.change === 'left' || found.change === 'self' || parent === null || parent === document.body) return found


  const above = changeOf(step, parent, axis)

  return Math.abs(above.by) >= Math.abs(found.by) * MOST && Math.sign(above.by) === Math.sign(found.by) ? outermostChange(step, above, axis) : found
}

export const culpritOf = (step: { before: Frame; after: Frame }, move: Move): Culprit | null => {
  const found = movedBranch(step, move)

  if (found === null) return null


  const siblings = childrenOf(step, found.parent).filter((el) => el !== found.branch && isInFlow(el))
  const pusher = largest(siblings.map((el) => changeOf(step, el, move.axis)).filter((change) => Math.abs(change.by) >= SAME / 2))

  return pusher === null ? ownEdge(step, found.parent, move) : innermost(step, pusher, move.axis)
}
