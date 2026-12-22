// Screens without data. The baseline remembers each repeated collection (rows, cards, list items) and the text
// around it; when the API answers an empty list or fails, the same place must show something new: an empty state,
// an error, a retry. A section that only loses its rows, or a page with no text at all, fails.

import { elementBox } from './geometry.ts'
import type { Finding } from './group.ts'
import { cached, countBy, keepOutermost, largestCount } from './memo.ts'
import { childrenIn, describe, signature } from './selector.ts'
import type { Collection, Snapshot } from './types.ts'
import { containsComposed, type PageModel } from './walk.ts'

const MAX_COLLECTIONS = 8
// Texts longer than this are remembered by length and hash: the snapshot stays small, and every text is in it.
const MAX_KEPT_TEXT = 64
const MIN_REPEAT = 2
const SECTION = 'section, article, main, aside, dialog, [role="region"], [role="main"], [class*="card"], [class*="panel"]'
const LOADING_TEXT = /^(?:(?:loading|fetching|saving|processing|carregando|cargando|chargement|aguarde|please wait|wird geladen)\b|(?:\.{3}|…)$)/i

export const isLoadingText = (text: string) => {
  const value = text.trim()

  return value.length <= 40 && LOADING_TEXT.test(value)
}

export const textsIn = (model: PageModel, scope: Element, skip: Element | null) =>
  model.texts.filter((node) => containsComposed(scope, node) && (skip === null || !containsComposed(skip, node))).map((node) => node.data.trim())

// FNV-1a, 32 bits, as hex.
const hashText = (text: string) => {
  let hash = 0x81_1c_9d_c5

  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01_00_01_93) >>> 0

  return hash.toString(16)
}

// How a text is remembered: short ones as they are, long ones by length and hash. A text left out of the snapshot
// would look new in every later run and pass for the feedback an empty or failed screen must show.
export const textKey = (text: string) => (text.length <= MAX_KEPT_TEXT ? text : `#${String(text.length)}:${hashText(text)}`)

export const knownTexts = (texts: readonly string[]) => [...new Set(texts.map(textKey))]

// Signatures and per-parent counts, each computed once while one page model is read.
type RepeatMemo = { signatures: Map<Element, string>; counts: Map<Element, Map<string, number>> }

export const createRepeatMemo = (): RepeatMemo => ({ signatures: new Map(), counts: new Map() })

const signatureIn = (memo: RepeatMemo, el: Element) => cached(memo.signatures, el, signature)

// How many children of a container share each component signature.
const childCounts = (memo: RepeatMemo, container: Element) => cached(memo.counts, container, () => countBy(childrenIn(container), (child) => signatureIn(memo, child)))

// The children sharing the most common component signature: the rows of a table, the cards of a grid.
export const repeatedCount = (container: Element, memo = createRepeatMemo()) => largestCount(childCounts(memo, container))

// One of the repeated items of its parent (a card in a grid, a row in a table): its own children are its fields.
const isItem = (el: Element, memo: RepeatMemo) => {
  const parent = el.parentElement

  return parent !== null && (childCounts(memo, parent).get(signatureIn(memo, el)) ?? 0) >= MIN_REPEAT
}

const NOT_LISTS = 'nav, header, footer, [role="navigation"], [role="menubar"], [role="tablist"]'

export const isCollection = (el: Element, model: PageModel, memo = createRepeatMemo()) => {
  if (!model.visible.has(el) || el.closest(NOT_LISTS) !== null || el.matches('thead, tfoot, tr') || isItem(el, memo)) return false


  const repeated = repeatedCount(el, memo)

  return repeated >= MIN_REPEAT && repeated / el.childElementCount >= 0.6 && el.textContent.trim() !== ''
}

// The nearest section around a collection, or its grandparent: where an empty state would appear.
const isDocumentLevel = (el: Element | null) => el === null || el === document.body || el === document.documentElement

const sectionOf = (el: Element) => {
  const parent = el.parentElement
  const section = parent?.closest(SECTION) ?? parent?.parentElement ?? null

  if (section === null || isDocumentLevel(section)) return parent ?? el


  return section
}

// The elements no other one contains, from one climb each: a parent chain, as Node.contains() follows it.
export const outermost = (elements: readonly Element[]) => keepOutermost(elements, (el) => el.parentElement)

export const takeSnapshot = (model: PageModel): Snapshot => {
  const memo = createRepeatMemo()
  // Nested ones count too: a grid of cards holds the data lists that go empty.
  const found = model.elements.filter((el) => isCollection(el, model, memo)).map((el) => ({ el, count: repeatedCount(el, memo) }))
  const largest = found.sort((a, b) => b.count - a.count).slice(0, MAX_COLLECTIONS).map((entry) => entry.el)
  const collections: Collection[] = largest.map((el) => {
    const section = sectionOf(el)

    return { sel: describe(el), section: describe(section), texts: knownTexts(textsIn(model, section, el)) }
  })

  return { texts: knownTexts(model.texts.map((node) => node.data.trim())), collections }
}

const query = (selector: string) => {
  if (selector.includes('>>')) return null


  try {
    return document.querySelector(selector)
  } catch {
    return null
  }
}

// Text that was not there before and is not a loading message: the feedback the screen gives. known holds the
// snapshot's keys (textKey), not the texts themselves.
export const newTexts = (texts: readonly string[], known: ReadonlySet<string>) => texts.filter((text) => !known.has(textKey(text)) && !isLoadingText(text))

export const mainScope = (model: PageModel) => {
  const main = document.querySelector('main, [role="main"]')

  return main !== null && model.visible.has(main) ? main : document.body
}

const unmountedEmpty = (model: PageModel, baseline: Snapshot): Finding | null => {
  const scope = mainScope(model)
  const added = newTexts(textsIn(model, scope, null), new Set(baseline.texts))

  if (added.length > 0) return null


  return { kind: 'blank-empty-state', sev: 'major', el: scope, box: elementBox(scope), cause: { kind: 'no-empty-state', el: scope } }
}

const emptyFinding = (collection: Collection, model: PageModel, baseline: Snapshot): Finding | null => {
  const container = query(collection.sel)
  const section = query(collection.section)

  if (section === null) return unmountedEmpty(model, baseline)

  if (container !== null && repeatedCount(container) >= MIN_REPEAT) return null


  const known = new Set([...baseline.texts, ...collection.texts])
  const added = newTexts(textsIn(model, section, null), known)

  if (added.length > 0) return null


  const el = container ?? section

  return { kind: 'blank-empty-state', sev: 'major', el, box: elementBox(section), cause: { kind: 'no-empty-state', el } }
}

export const findBlankEmptyStates = (model: PageModel, baseline: Snapshot) => baseline.collections.flatMap((collection) => emptyFinding(collection, model, baseline) ?? [])

// No visible text in the page, or in its main region: a white screen, whatever the cause.
export const findWhiteScreen = (model: PageModel): Finding[] => {
  const scope = mainScope(model)
  const hasText = model.texts.some((node) => containsComposed(scope, node) && elementBox(node.parentElement ?? scope).r > 0)

  if (hasText) return []


  return [{ kind: 'white-screen', sev: 'critical', el: scope, box: elementBox(scope), cause: { kind: 'blank-screen', el: scope } }]
}
