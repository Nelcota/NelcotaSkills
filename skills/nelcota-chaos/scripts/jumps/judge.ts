// From what moved to what is worth reporting. The same move is a defect or not by when it comes: a panel that opens
// under the tab pressed is what the person asked for; the tab beside it stepping aside is not.

import type { CauseRef } from '../probe/cause.ts'
import { elementBox, heightOf, round, widthOf } from '../probe/geometry.ts'
import type { Finding } from '../probe/group.ts'
import { describe } from '../probe/selector.ts'
import type { Box, CauseKind, Severity } from '../probe/types.ts'
import { culpritOf, outermostChange, type Culprit } from './culprit.ts'
import type { DigitJump } from './digits.ts'
import { isFontSwap, MOVE_CONTROLS, shiftOf, sizeOn, type Axis, type Move, type Recording, type Step } from './track.ts'

// Less than this is a nudge: noticed on hover and on a tab, not while a page loads.
const FAR = 8
const MOVING_MEDIA = 'img, video, iframe, picture, canvas, svg'

export const isControlEl = (el: Element) => el.matches(MOVE_CONTROLS)

// A click aimed at the middle of the control lands outside it now.
export const isMisclick = (move: Move) => isControlEl(move.el) && Math.abs(move.by) >= (move.axis === 'x' ? widthOf(move.from) : heightOf(move.from)) / 2

const WORDS: Record<Culprit['change'], string> = { appeared: 'appears', left: 'goes away', resized: 'changes size', self: 'changes border or padding' }

export const connected = (el: Element) => {
  for (let current: Element | null = el; current !== null; current = current.parentElement) {
    if (current.isConnected) return current
  }

  return document.body
}

export type Jump = { move: Move; culprit: Culprit; kind: CauseKind; sev: Severity; prop?: string }

export const toFinding = ({ move, culprit, kind, sev, prop }: Jump): Finding => {
  const el = culprit.el.isConnected ? culprit.el : connected(culprit.home ?? document.body)
  const cause: CauseRef = { kind, el, is: `${WORDS[culprit.change]} (${String(round(culprit.by))}px)`, ...(prop === undefined ? {} : { prop }) }
  const by = round(Math.abs(move.by))

  return { kind: 'jump', sev, el: connected(move.el), box: elementBox(connected(move.el)), page: move.from, cause, metric: by, note: `moves ${describe(connected(move.el))} ${String(by)}px` }
}

// One jump per culprit: the control moved farthest speaks for it.
const weight = (move: Move) => (isMisclick(move) ? 1_000_000 : 0) + (isControlEl(move.el) ? 10_000 : 0) + Math.abs(move.by)

const heaviest = (moves: readonly Move[]) => moves.toSorted((a, b) => weight(b) - weight(a))

const jumpsIn = (step: Step, wanted: (move: Move) => boolean) => {
  const found = new Map<Element, { move: Move; culprit: Culprit }>()

  for (const move of heaviest(step.moves.filter(wanted))) {
    const culprit = culpritOf(step, move)

    if (culprit !== null && !found.has(culprit.el)) found.set(culprit.el, { move, culprit })
  }

  return [...found.values()]
}

const isOnScreen = (box: Box) => box.t < window.scrollY + window.innerHeight && box.b > window.scrollY

const sevOf = (move: Move): Severity => (isMisclick(move) ? 'major' : 'warning')

// Text that changed size as a font arrived did not change what it says.
const isRefitted = (step: Step, culprit: Culprit) => isFontSwap(step) && culprit.change === 'resized' && culprit.el.childElementCount === 0

const loadCause = (step: Step, move: Move, culprit: Culprit): Pick<Jump, 'culprit' | 'kind' | 'prop'> => {
  if (culprit.el.matches(MOVING_MEDIA)) return { culprit, kind: 'unsized-media', prop: 'height' }

  if (isRefitted(step, culprit)) return { culprit: { ...culprit, el: document.body }, kind: 'font-swap', prop: 'font-family' }


  // The rows that arrive set the columns: the table is what can hold them.
  const table = move.axis === 'x' ? culprit.el.closest('table') : null

  return { culprit: table === null ? outermostChange(step, culprit, move.axis) : { ...culprit, el: table }, kind: 'unreserved-space' }
}

// While it loads: content already on the screen that something later pushed away.
export const judgeLoad = (recording: Recording): Jump[] =>
  recording.steps.flatMap((step) =>
    jumpsIn(step, (move) => Math.abs(move.by) >= FAR && isOnScreen(move.from)).map(({ move, culprit }) => ({ move, sev: sevOf(move), ...loadCause(step, move, culprit) })),
  )

// Leaving a field: a message that appears may not push the button the person is about to press.
export const judgeField = (recording: Recording): Jump[] =>
  recording.steps.flatMap((step) =>
    jumpsIn(step, (move) => move.axis === 'y' && isControlEl(move.el) && Math.abs(move.by) >= FAR)
      .filter(({ culprit }) => culprit.change !== 'self')
      .map(({ move, culprit }) => ({ move, culprit, kind: 'late-message' as const, sev: 'major' as const })),
  )

// A box changes by its border, a label by its weight.
const stateProp = (culprit: Culprit) => (culprit.el.childElementCount > 0 ? 'border-width' : 'font-weight')

// The pointer over an element asks for nothing to move.
export const judgeHover = (recording: Recording, hovered: Element | null): Jump[] => {
  const all = recording.steps.flatMap((step) => jumpsIn(step, () => true).map(({ move, culprit }) => ({ move, culprit, kind: 'state-size' as const, sev: sevOf(move), prop: stateProp(culprit) })))
  const own = all.filter(({ culprit }) => culprit.el === hovered)

  // What its own new border squeezes inside it is the same defect.
  return own.length > 0 ? own : all
}

// A row that changed as much as what is in it was squeezed from outside: a card that lost its hover border.
const isSqueezed = (step: Step, row: Element, culprit: Culprit, axis: Axis) => {
  const by = sizeOn(step.after.boxes.get(row), axis) - sizeOn(step.before.boxes.get(row), axis)

  return Math.abs(by - culprit.by) < 1
}

const isBeside = (step: Step, pressed: Element, { move, culprit }: { move: Move; culprit: Culprit }) => {
  const row = pressed.parentElement

  if (culprit.change !== 'resized' || row === null || !row.contains(culprit.el) || culprit.el === row) return false


  return pressed.contains(culprit.el) || !isSqueezed(step, row, culprit, move.axis)
}

const totalShift = (recording: Recording, el: Element, axis: Axis) => {
  const from = recording.first.boxes.get(el)
  const to = recording.last.boxes.get(el)

  return from === undefined || to === undefined ? Number.POSITIVE_INFINITY : Math.abs(shiftOf(from, to, axis))
}

// Away and back again: a list emptied while it loads its own content once more.
const flickers = (recording: Recording): Jump[] =>
  recording.steps.flatMap((step) =>
    jumpsIn(step, (move) => move.axis === 'y' && Math.abs(move.by) >= FAR && totalShift(recording, move.el, move.axis) <= 2 && isOnScreen(move.from)).map(({ move, culprit }) => ({ move, culprit, kind: 'content-collapse' as const, sev: 'major' as const })),
  )

export type Press = { el: Element; text: string; texts: ReadonlySet<string> }

// The label of the pressed button, or the neighbours in its row.
const inTheRow = (recording: Recording, press: Press): Jump[] =>
  recording.steps.flatMap((step) =>
    jumpsIn(step, (move) => move.el !== press.el && !press.el.contains(move.el))
      .filter((jump) => isBeside(step, press.el, jump))
      .map(({ move, culprit }) => {
        const isLabel = press.texts.size > 1 && press.el.contains(culprit.el)

        return { move, culprit, kind: isLabel ? ('label-size' as const) : ('state-size' as const), sev: isLabel ? ('major' as const) : sevOf(move), prop: isLabel ? 'min-width' : stateProp(culprit) }
      }),
  )

export const judgePress = (recording: Recording, press: Press): Jump[] => [...flickers(recording), ...inTheRow(recording, press)]

export const digitFinding = ({ el, moved, by, isStepper }: DigitJump): Finding => ({
  kind: 'jump',
  sev: 'warning',
  el: moved,
  box: elementBox(moved),
  cause: { kind: 'digit-size', el, prop: isStepper ? 'min-width' : 'font-variant-numeric', is: isStepper ? 'as wide as its digits' : getComputedStyle(el).fontVariantNumeric },
  metric: round(by),
  note: `moves ${describe(moved)} ${String(round(by))}px`,
})
