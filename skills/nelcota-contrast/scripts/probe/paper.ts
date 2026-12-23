// What the text looks like on paper. Browsers leave backgrounds out of a print and, so white words do not vanish,
// darken light text by a fixed amount: a dark theme that reaches the paper comes out pale grey.

import { paintOf, parentAcross } from './paint.ts'
import { selectorOf } from './selector.ts'
import type { Paint, Printed } from './types.ts'

const WHITE_PAPER: Paint = { r: 255, g: 255, b: 255, a: 1 }
const FULL = 255
// Chrome's own numbers: colors nearer to white than this are darkened, by this share of their brightest channel.
const NEAR_WHITE = FULL * FULL
const DARKEN = 0.33

const keepsColors = (el: Element) => getComputedStyle(el).printColorAdjust === 'exact'

const darkened = (color: Paint): Paint => {
  const distance = (FULL - color.r) ** 2 + (FULL - color.g) ** 2 + (FULL - color.b) ** 2

  if (distance > NEAR_WHITE) return color


  const brightest = Math.max(color.r, color.g, color.b) / FULL
  const share = Math.max(0, (brightest - DARKEN) / brightest)

  return { r: color.r * share, g: color.g * share, b: color.b * share, a: color.a }
}

// The nearest background that is printed, or the paper. null when it is an image.
const paperUnder = (el: Element): Paint | null => {
  for (let current: Element | null = el; current !== null; current = parentAcross(current)) {
    if (!keepsColors(current)) continue

    const style = getComputedStyle(current)
    const fill = paintOf(style.backgroundColor)

    if (style.backgroundImage !== 'none') return null

    if (fill !== null && fill.a > 0) return fill
  }

  return WHITE_PAPER
}

const holdsPrint = (rules: CSSRuleList): boolean =>
  [...rules].some((rule) => (rule instanceof CSSMediaRule && /\bprint\b/.test(rule.media.mediaText)) || (rule instanceof CSSGroupingRule && holdsPrint(rule.cssRules)))

// A stylesheet of another origin cannot be read.
const rulesOf = (sheet: CSSStyleSheet) => {
  try {
    return sheet.cssRules
  } catch {
    return null
  }
}

const isForPrint = (sheet: CSSStyleSheet) => {
  const rules = rulesOf(sheet)

  return /\bprint\b/.test(sheet.media.mediaText) || (rules !== null && holdsPrint(rules))
}

// Only a page that thinks of paper is judged on paper: it has print styles, or a button that prints.
export const isPrintable = () => [...document.styleSheets].some(isForPrint) || document.querySelector('[onclick*="print("]') !== null

// Buttons and menus are for the screen: pale on paper, nobody misses them.
const SCREEN_ONLY = 'button, nav, [role="button"], [role="navigation"], [role="tablist"]'

export const printedText = (key: number, el: Element): Printed | null => {
  if (el.closest(SCREEN_ONLY) !== null) return null


  const style = getComputedStyle(el)
  const color = paintOf(style.webkitTextFillColor)
  const paper = paperUnder(el)

  if (color === null || paper === null || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return null


  return { key, sel: selectorOf(el), color: keepsColors(el) ? color : darkened(color), paper, size: Number.parseFloat(style.fontSize), weight: Number(style.fontWeight) }
}
