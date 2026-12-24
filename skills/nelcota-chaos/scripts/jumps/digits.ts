// Numbers that change while the page is open: a countdown, the amount between "−" and "+". Each gets other digits for
// a moment, and whatever stands beside it must stay where it is.

import { boxOf, elementBox, toPage, widthOf } from '../probe/geometry.ts'
import type { Box } from '../probe/types.ts'
import { MOVE_CONTROLS } from './track.ts'

export type DigitJump = { el: Element; moved: Element; by: number; isStepper: boolean }

const HAS_DIGIT = /\d/
const AMOUNT = /^\d{1,3}$/
const STILL_DIGITS = 0.4
const NEAR = 40

const digitState: { seen: Map<Element, string> } = { seen: new Map() }

const digitElements = () => [...document.body.querySelectorAll('*')].filter((el) => el.childElementCount === 0 && HAS_DIGIT.test(el.textContent) && el.checkVisibility({ visibilityProperty: true }))

export const rememberDigits = () => {
  digitState.seen = new Map(digitElements().map((el) => [el, el.textContent]))
}

const liveDigits = () => [...digitState.seen].filter(([el, text]) => el.isConnected && el.textContent !== text && HAS_DIGIT.test(el.textContent)).map(([el]) => el)

const isButton = (el: Element | null) => el?.matches('button, [role="button"]') === true

const steppers = () => digitElements().filter((el) => AMOUNT.test(el.textContent.trim()) && isButton(el.previousElementSibling) && isButton(el.nextElementSibling))

const textBox = (node: Node): Box => {
  const range = document.createRange()

  range.selectNodeContents(node)

  return toPage(boxOf(range.getBoundingClientRect()))
}

// The block the number is in: what shares its lines can be pushed by it.
const blockOf = (el: Element) => {
  let current = el.parentElement

  while (current !== null && getComputedStyle(current).display.startsWith('inline')) current = current.parentElement

  return current ?? document.body
}

type Placed = { el: Element; box: Box }

// The text and the controls around the number, a few at most.
const around = (number: Element): Placed[] => {
  const walker = document.createTreeWalker(blockOf(number), NodeFilter.SHOW_TEXT)
  const placed: Placed[] = [...blockOf(number).querySelectorAll(MOVE_CONTROLS)].slice(0, NEAR).map((el) => ({ el, box: toPage(elementBox(el)) }))

  while (placed.length < NEAR * 2 && walker.nextNode() !== null) {
    const parent = walker.currentNode.parentElement

    if (parent !== null) placed.push({ el: parent, box: textBox(walker.currentNode) })
  }

  return placed
}

const variantsOf = (text: string, isStepper: boolean) => (isStepper ? ['9', '10', '11'] : [text.replace(/\d/g, '1'), text.replace(/\d/g, '0')])

// A number centred in a box of its own width moves inside it and pushes nobody: between two buttons only they count.
const farthest = (states: readonly Placed[][], ignored: Element | null) => {
  const [base, ...others] = states
  const shifts = (base ?? []).flatMap((item, index) =>
    others.map((state) => {
      const other = state[index]

      return { moved: item.el, by: other === undefined || item.el === ignored || widthOf(item.box) === 0 ? 0 : Math.abs(other.box.l - item.box.l) }
    }),
  )

  return shifts.toSorted((a, b) => b.by - a.by)[0] ?? null
}

const tryDigits = (el: Element, isStepper: boolean): DigitJump[] => {
  const node = el.firstChild

  if (!(node instanceof Text)) return []


  const text = node.data
  const states = variantsOf(text, isStepper).map((variant) => {
    node.data = variant

    return around(el)
  })

  node.data = text

  const worst = farthest(states, isStepper ? el : null)

  return worst === null || worst.by < STILL_DIGITS ? [] : [{ el, moved: worst.moved, by: worst.by, isStepper }]
}

export const digitJumps = () => [...liveDigits().flatMap((el) => tryDigits(el, false)), ...steppers().flatMap((el) => tryDigits(el, true))]
