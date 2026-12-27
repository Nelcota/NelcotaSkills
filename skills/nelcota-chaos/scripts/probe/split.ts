// Words cut in half: "R$" beside a field drawn as "R" over "$". overflow-wrap: anywhere lets a flex item shrink to
// one letter, and nothing overflows, clips or collides, so no other check sees it.

import { isFlexRow, LONG_WORD, originOf, type CauseRef } from './cause.ts'
import { countLines, elementBox, heightOf, intersectionOf, textRects, widthOf } from './geometry.ts'
import type { Finding } from './group.ts'
import type { Box } from './types.ts'
import { ancestorsOf, composedChildren, composedParent, isVisuallyHidden, rectsOf, styleOf, visibleMatching, type PageModel } from './walk.ts'

// "R$", "US$", "kg", "100%": no box is so narrow that breaking one of these is right.
const SHORT_WORD = 4

// A prefix or suffix of a field, spaces left out: "R $", "/ mês".
const AFFIX_LENGTH = 6

const CODE = 'code, pre, kbd, samp'
const TYPED_FIELDS = 'input:not([type="hidden"], [type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="image"], [type="file"], [type="color"]), textarea, select'

// Characters no browser breaks between on its own. Hyphens, slashes, soft hyphens and scripts written without
// spaces (Chinese, Japanese, Thai) are out: a line may end there.
const UNBROKEN = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Hebrew}\p{N}\p{Sc}\p{M}.,%°]+/gu

type Word = { text: string; start: number }

export const splitWords = (text: string): Word[] => [...text.matchAll(/\S+/g)].map((match) => ({ text: match[0], start: match.index }))

export const unbrokenParts = (word: Word): Word[] => [...word.text.matchAll(UNBROKEN)].map((match) => ({ text: match[0], start: word.start + match.index }))

// The property that allows a break inside a word, or null when only the language's own breaks are possible.
const breakingProp = (style: CSSStyleDeclaration) => {
  if (style.wordBreak === 'break-all' || style.wordBreak === 'break-word') return 'word-break'

  if (style.overflowWrap !== 'normal') return 'overflow-wrap'


  return null
}

const wordRects = (node: Text, word: Word) => textRects(node, word.start, word.start + word.text.length)

const contentWidth = (el: Element, style: CSSStyleDeclaration) => el.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)

const isInline = (style: CSSStyleDeclaration) => style.display === 'inline' || style.display === 'contents'

const NEAR_LEVELS = 3

// What a flex row would give each item if it were shared evenly, less the item's own padding. A word that fits in
// it was squeezed by a neighbour; one that does not fit has a right to break.
const fairShare = (model: PageModel, block: Element) => {
  const own = contentWidth(block, styleOf(model, block))

  for (const item of ancestorsOf(block, document.body).slice(0, NEAR_LEVELS)) {
    const row = composedParent(item)

    if (row === null || !isFlexRow(styleOf(model, row))) continue


    const items = composedChildren(row).filter((child) => model.visible.has(child)).length

    return contentWidth(row, styleOf(model, row)) / Math.max(items, 1) - (widthOf(elementBox(item)) - own)
  }

  return own
}

const roomFor = (model: PageModel, el: Element) => {
  const block = ancestorsOf(el, null).find((current) => !isInline(styleOf(model, current)))

  return block === undefined ? 0 : Math.max(contentWidth(block, styleOf(model, block)), fairShare(model, block))
}

const isGlued = (text: string | null | undefined, edge: 'start' | 'end') => {
  if (text === null || text === undefined) return false


  return edge === 'end' ? /\S$/.test(text) : /^\S/.test(text)
}

const siblingText = (model: PageModel, node: Text, el: Element, side: 'previousSibling' | 'nextSibling') => {
  const sibling = node[side] ?? (isInline(styleOf(model, el)) ? el[side] : null)

  return sibling instanceof Element && !isInline(styleOf(model, sibling)) ? null : sibling?.textContent
}

// Half of a longer word continued in another element, such as a highlighted search match.
const isPartOfWord = (model: PageModel, node: Text, el: Element, word: Word) => {
  if (word.start === 0 && isGlued(siblingText(model, node, el, 'previousSibling'), 'end')) return true


  return word.start + word.text.length === node.data.length && isGlued(siblingText(model, node, el, 'nextSibling'), 'start')
}

type Broken = { word: Word; rects: Box[] }

const brokenWords = (node: Text, longest: number): Broken[] =>
  splitWords(node.data)
    .filter((word) => word.text.length > 1 && word.text.length <= longest)
    .map((word) => ({ word, rects: wordRects(node, word) }))
    .filter(({ word, rects }) => countLines(rects) > 1 && unbrokenParts(word).some((part) => countLines(wordRects(node, part)) > 1))

const splitWordIn = (model: PageModel, node: Text, el: Element): Word | null => {
  // A browser that hyphenates may end a line inside a word, with its hyphen, but never inside one this short.
  const longest = styleOf(model, el).hyphens === 'auto' ? SHORT_WORD : LONG_WORD - 1
  const broken = brokenWords(node, longest).filter(({ word }) => !isPartOfWord(model, node, el, word))

  if (broken.length === 0) return null


  const room = roomFor(model, el)
  const wrong = broken.find(({ word, rects }) => word.text.length <= SHORT_WORD || rects.reduce((sum, rect) => sum + widthOf(rect), 0) <= room)

  return wrong?.word ?? null
}

const findingOf = (el: Element, cause: CauseRef, text: string): Finding => ({ kind: 'split-word', sev: 'major', el, box: elementBox(el), cause, note: `"${text}" on more than one line` })

const wordFinding = (model: PageModel, node: Text, el: Element): Finding | null => {
  const style = styleOf(model, el)
  const prop = breakingProp(style)

  if (prop === null || el.closest(CODE) !== null) return null


  const word = splitWordIn(model, node, el)

  if (word === null) return null


  return findingOf(el, { kind: 'breakable-word', el: originOf(el, document.documentElement, prop), prop, is: style.getPropertyValue(prop) }, word.text)
}

// The label above or beside a field is not part of it, unless it wraps the field too.
const isSeparateLabel = (el: Element, field: Element) => el.closest('label')?.contains(field) === false

const isBesideField = (model: PageModel, el: Element) => {
  const near = new Set(ancestorsOf(el, document.body).slice(1, 1 + NEAR_LEVELS))
  const box = elementBox(el)

  return visibleMatching(model, TYPED_FIELDS).some((field) => {
    if (isSeparateLabel(el, field) || !ancestorsOf(field, document.body).slice(1, 1 + NEAR_LEVELS).some((parent) => near.has(parent))) return false


    const fieldBox = elementBox(field)
    const shared = intersectionOf({ ...box, l: 0, r: 1 }, { ...fieldBox, l: 0, r: 1 })

    return shared !== null && heightOf(shared) >= Math.min(heightOf(box), heightOf(fieldBox)) / 2
  })
}

const affixFinding = (model: PageModel, node: Text, el: Element): Finding | null => {
  const text = node.data.replace(/\s+/g, ' ').trim()

  if (text.replaceAll(' ', '').length > AFFIX_LENGTH || !isBesideField(model, el)) return null


  return findingOf(el, { kind: 'squeezed-affix', el, prop: 'white-space', is: styleOf(model, el).whiteSpace }, text)
}

// reported: the controls whose wrapped label is already a finding.
export const findSplitWords = (model: PageModel, reported: readonly Element[]): Finding[] =>
  model.texts.flatMap((node) => {
    const el = node.parentElement

    if (el === null || countLines(rectsOf(model, node)) < 2 || isVisuallyHidden(model, el)) return []

    if (reported.some((control) => control.contains(el))) return []


    return wordFinding(model, node, el) ?? affixFinding(model, node, el) ?? []
  })
