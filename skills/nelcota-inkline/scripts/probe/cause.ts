// The likely culprit of a deviation: the computed style that differs from an aligned peer by the same amount.

import { readPx } from './geometry.ts'
import { isIcon, isLetterTile } from './items.ts'
import { isOnScale } from './scale.ts'
import { classesOf, describe, signature, stableClasses } from './selector.ts'
import type { Axis, Cause, Fix } from './types.ts'
import { ancestorsOf, commonAncestor } from './walk.ts'

// own: the element itself; parent: the box it sits in; up: every ancestor above; side: the siblings before it.
type Props = { own: string[]; parent: string[]; up: string[]; side: string[] }
type Pair = { dev: Element; ref: Element; props: string[]; signed: boolean }
type Matched = { dev: Element; ref: Element; depth: number }
// signed: the difference moves the element in a known direction (see directionOf); false for a sibling's size.
type Candidate = { el: Element; prop: string; is: string; peers: string; diff: number; signed?: boolean }

const LEFT = ['padding-left', 'border-left-width', 'margin-left', 'left', 'column-gap']
const RIGHT = ['padding-right', 'border-right-width', 'margin-right', 'right']
const VERTICAL = ['padding-top', 'padding-bottom', 'margin-top', 'margin-bottom', 'height', 'line-height', 'top', 'align-items', 'align-self', 'vertical-align']

// The element's own width never moves its left edge, only its center; an icon is centered in its parent's width.
const AXIS_PROPS: Record<Axis, Props> = {
  'icon-x': { own: ['width', 'margin-left', 'margin-right', 'left'], parent: [...LEFT, 'width', 'padding-right', 'justify-content'], up: LEFT, side: ['width', 'margin-left', 'margin-right'] },
  'label-x': { own: ['margin-left', 'padding-left', 'border-left-width', 'text-indent', 'left'], parent: LEFT, up: LEFT, side: ['width', 'margin-left', 'margin-right'] },
  'label-end': { own: ['margin-right', 'padding-right', 'border-right-width', 'right'], parent: RIGHT, up: RIGHT, side: [] },
  'trail-x': { own: ['margin-right', 'right'], parent: RIGHT, up: RIGHT, side: [] },
  'center-y': { own: VERTICAL, parent: VERTICAL, up: VERTICAL, side: [] },
  'box-center': { own: VERTICAL, parent: VERTICAL, up: VERTICAL, side: [] },
}

const MATCH_TOLERANCE = 0.75

const valueOf = (el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop)

// The deviant chain and the reference chain, paired by signature from the element up, never crossing:
// a match is only looked for above the previous one. depth is the deviant's level (0 is the element itself).
const pairChains = (dev: Element[], ref: Element[]) => {
  const pairs: Matched[] = []
  const leftovers: Element[] = []
  const cursor = { next: 0 }

  dev.forEach((el, depth) => {
    const offset = ref.slice(cursor.next).findIndex((candidate) => signature(candidate) === signature(el))

    if (offset === -1) {
      leftovers.push(el)

      return
    }

    const index = cursor.next + offset
    const match = ref[index]

    cursor.next = index + 1

    if (match !== undefined) pairs.push({ dev: el, ref: match, depth })
  })

  const used = new Set(pairs.map((pair) => pair.ref))

  return { pairs, leftDev: leftovers, leftRef: ref.filter((el) => !used.has(el)) }
}

// A sibling only pushes an element sideways when it sits before it on the same line, not above it.
const isBeside = (sibling: Element, el: Element, rtl: boolean) => {
  const a = sibling.getBoundingClientRect()
  const b = el.getBoundingClientRect()
  const sameLine = a.top < b.bottom && b.top < a.bottom

  return sameLine && (rtl ? a.left > b.left : a.left < b.left)
}

// Two icons or avatars stand in the same place of their rows even when their classes tell them apart
// (.avatar against .avatar.company): their widths are compared.
const isSameSlot = (a: Element, b: Element) => signature(a) === signature(b) || [a, b].every((el) => isIcon(el) || isLetterTile(el))

const siblingPairs = (pairs: Matched[], props: string[], rtl: boolean): Pair[] =>
  pairs.flatMap(({ dev, ref }) => {
    const devSibling = dev.previousElementSibling
    const refSibling = ref.previousElementSibling

    if (devSibling === null || refSibling === null || !isSameSlot(devSibling, refSibling)) return []

    if (!isBeside(devSibling, dev, rtl)) return []


    return [{ dev: devSibling, ref: refSibling, props, signed: false }]
  })

// The boxes drawn before an element's own text, such as the icon of <a><svg>Label</a>.
const leadingChildren = (el: Element) => {
  const firstText = [...el.childNodes].findIndex((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '')
  const before = firstText === -1 ? [] : [...el.childNodes].slice(0, firstText)

  return before.filter((node): node is Element => node instanceof Element)
}

const LEADING = ['width', 'margin-left', 'margin-right']

// A label starts after what comes before it in its own box: an icon of another width, or another gap.
// The two sides are paired by position, so a logo and an icon in the same slot are compared too.
const leadingPairs = (dev: Element, ref: Element, axis: Axis, rtl: boolean): Pair[] => {
  if (axis !== 'label-x' && !(axis === 'label-end' && rtl)) return []


  const devKids = leadingChildren(dev)
  const refKids = leadingChildren(ref)

  if (devKids.length === 0 || devKids.length !== refKids.length) return []


  const kids = devKids.flatMap((kid, index) => {
    const peer = refKids[index]

    return peer === undefined ? [] : [{ dev: kid, ref: peer, props: LEADING, signed: false }]
  })

  return [...kids, { dev, ref, props: ['column-gap'], signed: true }]
}

// An offset of auto moves nothing, like 0px: left: auto on one row and left: 0 on another is no difference.
const INSETS = new Set(['left', 'right', 'top', 'bottom'])

// Keywords that place an element by themselves: a difference in one moves it whatever the lengths say.
const ALIGNMENT_PROPS = new Set(['align-items', 'align-self', 'justify-content', 'vertical-align'])

const isNothing = (prop: string, value: string) => (value === 'auto' && INSETS.has(prop)) || (value === 'normal' && prop === 'letter-spacing')

const readLength = (prop: string, value: string) => (isNothing(prop, value) ? 0 : readPx(value))

const compare = (pair: Pair): Candidate[] =>
  pair.props.flatMap((prop) => {
    const is = valueOf(pair.dev, prop)
    const peers = valueOf(pair.ref, prop)
    const a = readLength(prop, is)
    const b = readLength(prop, peers)

    if (is === peers || (a !== null && a === b)) return []


    return [{ el: pair.dev, prop, is, peers, diff: a === null || b === null ? Number.NaN : a - b, signed: pair.signed }]
  })

const sumOf = (els: Element[], prop: string) => els.reduce((total, el) => total + (readPx(valueOf(el, prop)) ?? 0), 0)

// Values both sides share cancel out; what is left on each side holds the difference.
const unmatched = (leftDev: Element[], leftRef: Element[], prop: string) => {
  const refValues = leftRef.map((el) => valueOf(el, prop))
  const devOnly = leftDev.filter((el) => {
    const index = refValues.indexOf(valueOf(el, prop))

    if (index === -1) return true

    refValues.splice(index, 1)

    return false
  })

  const largest = (values: string[]) => [...values].sort((a, b) => (readPx(b) ?? 0) - (readPx(a) ?? 0))[0]

  return { culprit: [...devOnly].sort((a, b) => sumOf([b], prop) - sumOf([a], prop))[0], peers: largest(refValues) ?? '0px' }
}

// Different wrappers on each side (a footer against a nav list): their offsets are compared as totals.
const leftoverCandidates = (leftDev: Element[], leftRef: Element[], props: string[]): Candidate[] =>
  props.flatMap((prop) => {
    const diff = sumOf(leftDev, prop) - sumOf(leftRef, prop)
    const { culprit, peers } = unmatched(leftDev, leftRef, prop)

    if (Math.abs(diff) < 0.25 || culprit === undefined) return []


    return [{ el: culprit, prop, is: valueOf(culprit, prop), peers, diff, signed: true }]
  })

// Which way a larger value moves the element: +1 right or down, -1 left or up, 0 either (a size, a keyword).
// A larger padding-left pushes content right; a larger margin-right pulls a right-aligned edge left.
const directionOf = (prop: string, rtl: boolean) => {
  if (prop === 'column-gap' || prop === 'text-indent') return rtl ? -1 : 1

  // The space after the last letter holds the ink off the end of its line.
  if (prop === 'letter-spacing') return rtl ? 1 : -1

  if (/(?:^|-)(?:left|top)(?:-|$)/.test(prop)) return 1

  if (/(?:^|-)(?:right|bottom)(?:-|$)/.test(prop)) return -1


  return 0
}

// Centered things move by half a difference: an icon centered in a wider box, a row taller on one side.
const CENTERED_AXES = new Set<Axis>(['icon-x', 'center-y', 'box-center'])

const isHalfAllowed = (prop: string, axis: Axis) => CENTERED_AXES.has(axis) || prop === 'width' || prop === 'height'

const pointsTheRightWay = (candidate: Candidate, delta: number, rtl: boolean) => {
  const direction = candidate.signed === true ? directionOf(candidate.prop, rtl) : 0

  return direction === 0 || Math.sign(candidate.diff) * direction === Math.sign(delta)
}

// A candidate explains the deviation when it moves the element the same way by the same amount (or half, when centered).
const explains = (candidate: Candidate, delta: number, axis: Axis, rtl: boolean) => {
  if (Number.isNaN(candidate.diff) || !pointsTheRightWay(candidate, delta, rtl)) return false


  const size = Math.abs(delta)
  const diff = Math.abs(candidate.diff)

  if (Math.abs(diff - size) <= MATCH_TOLERANCE) return true


  return isHalfAllowed(candidate.prop, axis) && Math.abs(diff / 2 - size) <= MATCH_TOLERANCE
}

const MIRRORED: Record<string, string> = { left: 'right', right: 'left' }

const mirror = (props: string[]) => props.map((prop) => prop.replace(/left|right/, (side) => MIRRORED[side] ?? side))

// In right-to-left layouts, icons and trailing items swap sides and label-end acts as the start edge.
const propsFor = (axis: Axis, rtl: boolean): Props => {
  const props = AXIS_PROPS[axis]

  if (!rtl) return props

  if (axis === 'trail-x' || axis === 'icon-x') {
    return { own: mirror(props.own), parent: mirror(props.parent), up: mirror(props.up), side: props.side }
  }

  if (axis === 'label-end') {
    return { own: [...props.own, 'text-indent'], parent: [...props.parent, 'column-gap'], up: props.up, side: LEADING }
  }


  return props
}

// The letters of the two labels themselves, whatever their classes: only the edge the text ends on carries the space
// after its last letter (the right one, or the left one in right-to-left text).
const letterPairs = (dev: Element, ref: Element, axis: Axis, rtl: boolean): Pair[] =>
  axis === (rtl ? 'label-x' : 'label-end') ? [{ dev, ref, props: ['letter-spacing'], signed: true }] : []

const candidatesFor = (dev: Element, ref: Element, axis: Axis, rtl: boolean) => {
  const stop = commonAncestor(dev, ref)
  const props = propsFor(axis, rtl)
  const { pairs, leftDev, leftRef } = pairChains(ancestorsOf(dev, stop), ancestorsOf(ref, stop))
  const levels = [props.own, props.parent]
  const chain = pairs.map((pair): Pair => ({ dev: pair.dev, ref: pair.ref, props: levels[pair.depth] ?? props.up, signed: true }))
  const paired = [...chain.slice(0, 1), ...letterPairs(dev, ref, axis, rtl), ...leadingPairs(dev, ref, axis, rtl), ...siblingPairs(pairs, props.side, rtl), ...chain.slice(1)].flatMap(compare)

  return [...paired, ...leftoverCandidates(leftDev, leftRef, props.up)]
}

export const toCause = (candidate: Candidate, base: number | null, partial: boolean): Cause => {
  const cause: Cause = { el: describe(candidate.el), sig: signature(candidate.el), prop: candidate.prop, is: candidate.is, peers: candidate.peers }
  const px = readPx(candidate.is)

  if (partial) cause.partial = true

  if (base !== null && px !== null && px !== 0 && !isOnScale(px, base)) cause.offScale = true


  return cause
}

export type Culprit = { cause: Cause; el: Element }

// A style of one element named as the cause outright, with the value it should have.
export const culpritOf = (el: Element, prop: string, peers: string, base: number | null): Culprit => ({
  cause: toCause({ el, prop, is: valueOf(el, prop), peers, diff: Number.NaN }, base, false),
  el,
})

// The first difference that accounts for the delta, nearest the element first. Else the largest one, marked partial.
export const findCause = (dev: Element, ref: Element, shift: { axis: Axis; delta: number }, base: number | null): Culprit | null => {
  const { axis, delta } = shift
  const rtl = getComputedStyle(dev).direction === 'rtl'
  const candidates = candidatesFor(dev, ref, axis, rtl)
  const exact = candidates.find((candidate) => explains(candidate, delta, axis, rtl))

  if (exact !== undefined) return { cause: toCause(exact, base, false), el: exact.el }


  // No single difference explains it: an alignment keyword (align-items: flex-start), which moves the element by
  // an amount no length says, first; else the largest length that pushes the right way; else any other keyword.
  const keywords = candidates.filter((candidate) => Number.isNaN(candidate.diff))
  const alignment = keywords.find((candidate) => ALIGNMENT_PROPS.has(candidate.prop))
  const towards = candidates.filter((candidate) => !Number.isNaN(candidate.diff) && pointsTheRightWay(candidate, delta, rtl))
  const fallback = alignment ?? [...towards].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0] ?? keywords[0]

  return fallback === undefined ? null : { cause: toCause(fallback, base, true), el: fallback.el }
}

type PeerValues = { count: number; values: Set<string> }

// The instances of a component and their values of one property, remembered per selector for one measurement:
// many findings share a culprit component, and each would query the whole document and read every style again.
const peerMemo = { byRoot: new WeakMap<Node, Map<string, PeerValues>>() }

export const resetPeers = () => {
  peerMemo.byRoot = new WeakMap()
}

const peerValues = (el: Element, prop: string): PeerValues => {
  const root = el.getRootNode()

  if (!(root instanceof Document || root instanceof ShadowRoot)) return { count: 1, values: new Set([valueOf(el, prop)]) }


  const selector = [el.localName, ...stableClasses(el).map((name) => `.${CSS.escape(name)}`)].join('')
  const key = `${selector}|${prop}`
  const memo = peerMemo.byRoot.get(root) ?? new Map<string, PeerValues>()
  const known = memo.get(key)

  if (known !== undefined) return known


  const peers = [...root.querySelectorAll(selector)]
  const found = { count: peers.length, values: new Set(peers.map((peer) => valueOf(peer, prop))) }

  memo.set(key, found)
  peerMemo.byRoot.set(root, memo)

  return found
}

// Token when the value comes from a variable (the CLI knows), container for a one-off wrapper,
// component when the variant or every instance carries it, local for a single hand-tuned instance.
export const fixLevel = (el: Element, prop: string): Fix => {
  const peers = peerValues(el, prop)

  if (peers.count <= 1) return 'container'

  if (classesOf(el).length > stableClasses(el).length || el.hasAttribute('aria-current')) return 'component'


  // The element is one of its peers, so every peer shares its value when the peers hold that one value only.
  const value = valueOf(el, prop)

  return peers.values.size === 1 && peers.values.has(value) ? 'component' : 'local'
}
