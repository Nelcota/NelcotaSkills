// The steps of the "jumps" scenario inside the page. The CLI moves the real pointer and types the real keys between
// a start and an end; findings wait here until it takes them.

import type { Finding } from '../probe/group.ts'
import { elementBox, round, widthOf } from '../probe/geometry.ts'
import { describe } from '../probe/selector.ts'
import { aimAt, aimedElement, listAims, missedAim, watchClick } from './aim.ts'
import { digitJumps, rememberDigits } from './digits.ts'
import { fillForms, setField } from './fill.ts'
import { digitFinding, judgeField, judgeHover, judgeLoad, judgePress, toFinding, type Jump, type Press } from './judge.ts'
import { beforeLock, lockedElement } from './scroll-lock.ts'
import { listenToFonts, startWatch, stopWatch, type Recording } from './track.ts'

type Pressed = Press & { texts: Set<string>; widths: number[] }

const jumpState: { findings: Finding[]; pressed: Pressed | null } = { findings: [], pressed: null }

const keep = (jumps: readonly Jump[]) => {
  jumpState.findings.push(...jumps.map(toFinding))

  return jumps.length
}

const endWith = (judge: (recording: Recording) => Jump[]) => {
  const recording = stopWatch()

  return recording === null ? 0 : keep(judge(recording))
}

// From the first paint: the script runs before the page has a body.
const watchLoad = () => {
  if (document.querySelector('body') === null) {
    requestAnimationFrame(watchLoad)

    return
  }

  listenToFonts()
  startWatch()
}

// The label while it sends lasts a moment: every frame is read.
const readPressed = () => {
  const { pressed } = jumpState

  if (pressed === null || !pressed.el.isConnected) return


  pressed.texts.add(pressed.el.textContent.trim())
  pressed.widths.push(widthOf(elementBox(pressed.el)))
  requestAnimationFrame(readPressed)
}

const startPress = (name: string) => {
  const el = aimedElement(name)

  if (el === null) return

  jumpState.pressed = { el, text: el.textContent.trim(), texts: new Set(), widths: [] }
  watchClick(el)
  beforeLock()
  startWatch()
  readPressed()
}

// With nobody beside it the button still jumps under the pointer: worth less than pushing a neighbour.
const ownLabel = ({ el, texts, widths }: Pressed): Finding[] => {
  const by = Math.max(...widths) - Math.min(...widths)

  if (texts.size < 2 || by < 2) return []


  return [{ kind: 'jump', sev: 'warning', el, box: elementBox(el), cause: { kind: 'label-size', el, prop: 'min-width', is: `${String(texts.size)} labels` }, metric: round(by), note: `its own width changes ${String(round(by))}px` }]
}

const lockFinding = (): Finding[] => {
  const el = lockedElement()

  return el === null ? [] : [{ kind: 'jump', sev: 'major', el, box: elementBox(el), cause: { kind: 'scroll-lock', el, prop: 'overflow', is: 'hidden, with no space kept for the scrollbar' }, note: `the page behind ${describe(el)} moves by the width of the scrollbar` }]
}

const endPress = () => {
  const { pressed } = jumpState

  jumpState.pressed = null

  if (pressed === null) return 0


  const found = endWith((recording) => judgePress(recording, pressed))

  jumpState.findings.push(...ownLabel(pressed), ...lockFinding())

  return found
}

const clearField = (name: string, value: string) => {
  const el = aimedElement(name)

  if (el !== null) setField(el, value)
}

const blurField = () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

const readDigits = () => {
  jumpState.findings.push(...digitJumps().map(digitFinding))
}

export const takeJumpFindings = () => {
  const { findings } = jumpState

  jumpState.findings = []

  return findings
}

export const jumpActions = {
  watchLoad,
  endLoad: () => endWith(judgeLoad),
  watch: startWatch,
  endHover: (name: string) => endWith((recording) => judgeHover(recording, aimedElement(name))),
  endField: () => endWith(judgeField),
  startPress,
  endPress,
  list: listAims,
  aim: aimAt,
  missed: missedAim,
  clearField,
  blurField,
  fillForms,
  rememberDigits,
  readDigits,
}
