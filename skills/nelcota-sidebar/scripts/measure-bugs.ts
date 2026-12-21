// Behavior checks beyond the geometry in measure.md, run after loading, closing and reopening.

type Evaluator = { evaluate: <A>(fn: (arg: A) => unknown, arg: A) => Promise<unknown> }

export type ToggleState = 'loaded' | 'closed' | 'reopened'

type BugCheck = { toggle: string; columns: string; state: ToggleState }

const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string')

const evaluateToggleBugs = ({ toggle, state }: { toggle: string; state: ToggleState }): string[] => {
  const root = document.scrollingElement
  const sideways = root === null || root.scrollWidth <= root.clientWidth + 1 ? [] : ['the page scrolls sideways']

  if (state === 'loaded') return sideways

  // The visible match, as clicked: a selector may also match the copy in a closed drawer.
  const button = toggle === '' ? null : ([...document.querySelectorAll(toggle)].find((el) => el.checkVisibility()) ?? null)

  const staleToggle = () => {
    if (button === null) return []

    const expanded = button.getAttribute('aria-expanded')
    const wanted = state === 'closed' ? 'false' : 'true'

    if (expanded === wanted) return []

    return [expanded === null ? `the toggle has no aria-expanded attribute, expected "${wanted}"` : `the toggle says aria-expanded="${expanded}", expected "${wanted}"`]
  }

  // After a click the toggle keeps focus. A re-rendered button drops it to the page.
  const lostFocus = () => {
    const active = document.activeElement

    if (button === null || (active !== null && button.contains(active))) return []

    return ['the toggle lost focus after the click (was it re-rendered?)']
  }

  return [...staleToggle(), ...lostFocus(), ...sideways]
}

// A closed panel keeps its controls unless marked inert; a collapsed rail's faded controls
// (brand row, header actions, section headings) stay Tab-reachable unless visibility: hidden or inert.
const evaluateClosedControls = (columns: string): string[] => {
  const focusable =
    'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"]):not(:disabled)'

  const isFadedReachable = (el: Element, column: Element) => {
    if (el.closest('[inert]') !== null || getComputedStyle(el).visibility === 'hidden') return false

    for (let node: Element | null = el; node !== null && node !== column; node = node.parentElement) {
      const style = getComputedStyle(node)

      if (style.visibility === 'hidden' || style.display === 'none') return false

      if (style.opacity === '0') return true
    }

    return false
  }

  const isCollapsedRail = (column: Element, width: number) => {
    if (column.getAttribute('data-collapsed') === 'true' || column.getAttribute('data-state') === 'collapsed') return true

    if (document.documentElement.getAttribute('data-sidebar') === 'collapsed') return true

    if (getComputedStyle(column).getPropertyValue('--sb-rail').trim() === '') return width <= 64

    const probe = document.createElement('div')
    probe.style.cssText = 'position:absolute;visibility:hidden;width:var(--sb-rail)'
    column.append(probe)
    const rail = Number.parseFloat(getComputedStyle(probe).width)
    probe.remove()

    return Number.isFinite(rail) && rail > 0 ? width < 2 * rail : width <= 64
  }

  const matched = columns === '' ? [] : [...document.querySelectorAll(columns)].filter((el) => el.closest('dialog:not([open])') === null)
  const closed = matched.filter((column) => column.getBoundingClientRect().width < 1)
  const closedControls = closed.flatMap((column) =>
    [...column.querySelectorAll(focusable)].filter((el) => el.closest('[inert]') === null && el.checkVisibility({ visibilityProperty: true })),
  )
  const collapsed = matched.filter((column) => {
    const width = column.getBoundingClientRect().width

    return width >= 1 && isCollapsedRail(column, width)
  })
  const fadedControls = collapsed.flatMap((column) => [...column.querySelectorAll(focusable)].filter((el) => isFadedReachable(el, column)))
  const found: string[] = []

  if (closedControls.length > 0) found.push(`${closedControls.length} controls in a closed panel can still be reached with Tab (mark the panel inert)`)

  if (fadedControls.length > 0) found.push(`${fadedControls.length} faded controls in a collapsed sidebar can still be reached with Tab (set visibility: hidden or inert)`)

  return found
}

export const findBugs = async (page: Evaluator, check: BugCheck): Promise<string[]> => {
  const primary = await page.evaluate(evaluateToggleBugs, { toggle: check.toggle, state: check.state })
  const found = isStringList(primary) ? primary : []

  if (check.state !== 'closed') return found

  const closed = await page.evaluate(evaluateClosedControls, check.columns)

  return [...found, ...(isStringList(closed) ? closed : [])]
}
