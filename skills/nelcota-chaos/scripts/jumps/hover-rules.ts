// The :hover rules of the page that can push something, and the element each one waits for the pointer on.

type Styled = { selector: string; style: CSSStyleDeclaration }

// Only a rule that changes one of these on hover can push anything.
const PUSHES = /^(?:border|padding|margin|font|letter-spacing|width|height|min-|max-|inline-size|block-size|gap|line-height|display)/

const nested = (selector: string, parent: string) => {
  if (parent === '') return selector


  return selector.includes('&') ? selector.replaceAll('&', `:is(${parent})`) : `:is(${parent}) ${selector}`
}

const isStyled = (rule: CSSRule): rule is CSSRule & { style: CSSStyleDeclaration } => 'style' in rule && rule.style instanceof CSSStyleDeclaration

const innerRules = (rule: CSSRule) => ('cssRules' in rule && rule.cssRules instanceof CSSRuleList ? [...rule.cssRules] : [])

// Tailwind and hand-written CSS nest: the declarations may sit two levels under the selector.
const styledRules = (rules: readonly CSSRule[], parent: string): Styled[] =>
  rules.flatMap((rule) => {
    const selector = rule instanceof CSSStyleRule ? nested(rule.selectorText, parent) : parent
    const own = isStyled(rule) && selector !== '' ? [{ selector, style: rule.style }] : []

    return [...own, ...styledRules(innerRules(rule), selector)]
  })

// A stylesheet from another site cannot be read.
const rulesOf = (sheet: CSSStyleSheet) => {
  try {
    return styledRules([...sheet.cssRules], '')
  } catch {
    return []
  }
}

const isPushing = (rule: Styled) => rule.selector.includes(':hover') && [...rule.style].some((name) => PUSHES.test(name))

// ".card:hover .title" waits for the pointer on .card.
const hoverTarget = (selector: string) => selector.slice(0, selector.indexOf(':hover')).trim()

export const hoverSelectors = () => {
  const parts = [...document.styleSheets, ...document.adoptedStyleSheets].flatMap(rulesOf).filter(isPushing).flatMap((rule) => rule.selector.split(','))

  return [...new Set(parts.filter((part) => part.includes(':hover')).map(hoverTarget))].filter((selector) => selector !== '')
}
