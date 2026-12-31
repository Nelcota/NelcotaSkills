// Rows that own a list: every click on one must do something. A row that only folds its list folds it and brings it
// back. A row that also has a page opens the page, and once in that page it has nowhere to lead, so it folds its list.

import { clickToggle, settle, withPage, type Page, type Session } from './measure-browser.ts'
import { isRecord } from './kit/result.ts'
import { pageText } from './measure-untrusted.ts'

const COLUMNS = '.sidebar, .rail, .panel'
// The first click may open a page, which a development server can take seconds to build.
const OPENS_MS = 6000
const FOLDS_MS = 1500
const POLL_MS = 100
const CALM_MS = 3000
const CALM_STEP_MS = 300
const NAME_LIMIT = 40

// page: the row is a link with its own small button for the list. fold: the row, or that button, only folds.
// isHere: the page it leads to is the one on the screen.
export type FoldRow = { key: string; name: string; kind: 'fold' | 'page'; expanded: string | null; isHere: boolean }
export type Reading = { url: string; seen: string; rows: FoldRow[] }
type Wanted = { columns: string; toggle: string | null }

const probeFolds = ({ columns, toggle }: Wanted): Reading => {
  const isOutside = (el: Element) => el.closest('dialog:not([open])') === null

  const roots = [...document.querySelectorAll(columns)].filter((el) => isOutside(el) && el.checkVisibility())

  // A folded list keeps its links: they are out of sight in a box with no height, inert, or see-through.
  const isShown = (el: Element, root: Element) => {
    if (el.closest('[inert]') !== null || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false

    for (let node: Element | null = el; node !== null && node !== root; node = node.parentElement) {
      if (node.getBoundingClientRect().height < 1) return false
    }

    return true
  }

  const nameOf = (el: Element) => (el.getAttribute('aria-label') ?? (el instanceof HTMLElement ? el.innerText : el.textContent)).replace(/\s+/g, ' ').trim()

  const foldsList = (el: Element) => {
    const controlled = document.getElementById(el.getAttribute('aria-controls') ?? '')
    const popup = el.getAttribute('aria-haspopup') ?? 'false'
    const isToggle = (toggle !== null && el.matches(toggle)) || roots.some((root) => controlled?.contains(root) === true)

    return popup === 'false' && !isToggle
  }

  // The link on the same line as the small button, in the box they share. A heading is wider than the "+" beside it, so that one is no row.
  const pageBeside = (button: Element, root: Element) => {
    const box = button.getBoundingClientRect()
    const middle = box.top + box.height / 2

    return [...root.querySelectorAll('a[href]')].find((link) => {
      const row = link.getBoundingClientRect()

      return isShown(link, root) && row.top < middle && row.bottom > middle && row.width > box.width
    })
  }

  // A mark stays with its row: many libraries drop aria-controls, or change the label, once the list is closed.
  const mark = (el: Element, id: string, row: Omit<FoldRow, 'key'>): FoldRow => {
    const key = el.getAttribute('data-sb-fold') ?? id.replace(/[^\w-]+/g, '_')

    el.setAttribute('data-sb-fold', key)

    return { ...row, key }
  }

  const rowsOf = (root: Element) =>
    [...root.querySelectorAll('[aria-expanded]')].filter((el) => foldsList(el) && isShown(el, root)).flatMap((button) => {
      const link = pageBeside(button, root)
      const expanded = button.getAttribute('aria-expanded')
      const fold = mark(button, `fold-${nameOf(button)}`, { name: nameOf(button), kind: 'fold', expanded, isHere: false })
      const leaves = !(link instanceof HTMLAnchorElement) || link.origin !== location.origin || (link.target !== '' && link.target !== '_self')

      if (leaves) return [fold]

      const isHere = link.href.replace(/#$/, '') === location.href.replace(/#$/, '')

      return [fold, mark(link, `page-${link.getAttribute('href') ?? ''}`, { name: nameOf(link), kind: 'page', expanded, isHere })]
    })

  const seen = roots.flatMap((root) => [...root.querySelectorAll('a, button')].filter((el) => isShown(el, root)).map(nameOf))

  return { url: location.href, seen: seen.join('|'), rows: roots.flatMap(rowsOf) }
}

const isRow = (value: unknown): value is FoldRow => isRecord(value) && typeof value['key'] === 'string' && typeof value['name'] === 'string'

const isReading = (value: unknown): value is Reading =>
  isRecord(value) && typeof value['url'] === 'string' && typeof value['seen'] === 'string' && Array.isArray(value['rows']) && value['rows'].every(isRow)

// Null while a new page takes the place of the old one: there is nothing to read in between.
const read = async (page: Page, wanted: Wanted): Promise<Reading | null> => {
  const raw = await page.evaluate(probeFolds, wanted).catch(() => null)

  return isReading(raw) ? raw : null
}

// The page a click opened may still be arriving, and the menu open a list for it: read until nothing changes.
const calm = async (page: Page, wanted: Wanted): Promise<Reading | null> => {
  let last = await read(page, wanted)

  for (let waited = 0; waited < CALM_MS; waited += CALM_STEP_MS) {
    await page.waitForTimeout(CALM_STEP_MS)
    const next = await read(page, wanted)

    if (next !== null && last !== null && next.url === last.url && next.seen === last.seen) return next

    last = next
  }

  return last
}

const expandedOf = (reading: Reading, key: string) => reading.rows.find((row) => row.key === key)?.expanded ?? null

type Answer = 'opened' | 'folded' | 'nothing'

export const answerOf = (before: Reading, after: Reading, key: string): Answer => {
  if (before.url !== after.url) return 'opened'

  return before.seen !== after.seen || expandedOf(before, key) !== expandedOf(after, key) ? 'folded' : 'nothing'
}

type Click = { page: Page; wanted: Wanted; key: string }
type Hope = { limit: number; hopes: (answer: Answer) => boolean }
type Outcome = { answer: Answer; reading: Reading } | { problem: string }

const isAnswered = (outcome: Outcome): outcome is { answer: Answer; reading: Reading } => 'answer' in outcome

const ANYTHING: Hope = { limit: FOLDS_MS, hopes: (answer) => answer !== 'nothing' }
// The list may open at once and the page a while later.
const A_PAGE: Hope = { limit: OPENS_MS, hopes: (answer) => answer === 'opened' }

// Clicks the row like a person and says what came of it, giving up after a while.
const click = async ({ page, wanted, key }: Click, { limit, hopes }: Hope): Promise<Outcome> => {
  const before = await read(page, wanted)

  if (before === null || !before.rows.some((row) => row.key === key)) return { problem: 'it is no longer there' }

  const clickError = await clickToggle(page, `[data-sb-fold="${key}"]`)

  if (clickError !== null) return { problem: clickError.replace('the toggle could not', 'it could not') }

  const deadline = Date.now() + limit
  let after = before

  while (Date.now() < deadline) {
    await page.waitForTimeout(POLL_MS)
    after = (await read(page, wanted)) ?? after

    if (hopes(answerOf(before, after, key))) break
  }

  await settle(page).catch(() => undefined)
  const reading = (await calm(page, wanted)) ?? after

  return { answer: answerOf(before, reading, key), reading }
}

const named = (row: FoldRow) => pageText(row.name.slice(0, NAME_LIMIT))

const tryFold = async (target: Click, row: FoldRow): Promise<string | null> => {
  const first = await click(target, ANYTHING)

  if (!isAnswered(first)) return `${named(row)}: ${first.problem}`

  if (first.answer !== 'folded') return `${named(row)} says it has a list (aria-expanded), and a click on it does not fold or open it`

  const second = await click(target, ANYTHING)
  const isBack = isAnswered(second) && second.answer === 'folded'

  return isBack ? null : `${named(row)}: a second click does not undo the first`
}

const DEAD = 'has a list and a page of its own: in its page, a click on the row does nothing. Have it fold the list there (regions.md, "A row with children and a page of its own")'

const tryPage = async (target: Click, row: FoldRow): Promise<string | null> => {
  const first = await click(target, row.isHere ? ANYTHING : A_PAGE)

  if (!isAnswered(first)) return `${named(row)}: ${first.problem}`

  if (first.answer !== 'opened') return first.answer === 'folded' ? null : `${named(row)} ${DEAD}`

  // The page it opened may not have the menu: a page of an unfinished app, or one outside it.
  const second = await click(target, ANYTHING)
  const isDead = isAnswered(second) && second.answer === 'nothing'

  return isDead ? `${named(row)} ${DEAD}` : null
}

const linesOf = (rows: FoldRow[], failed: number) => {
  if (rows.length === 0) return 'rows with a list: none'

  const opening = rows.filter((row) => row.kind === 'page').map(named)
  const folding = `${String(rows.length - opening.length)} fold on a click`

  return `rows with a list ${failed === 0 ? '✓' : '✗'} (${[folding, ...opening.map((name) => `${name} opens its page first`)].join(', ')})`
}

export const runFolds = async (session: Session, failures: string[]) => {
  const { toggle, selectors } = session.options
  const wanted = { columns: selectors['columns'] ?? COLUMNS, toggle }
  // The pages these rows open are not the one being measured: their console errors stay out of the report.
  const visit = <T>(run: (page: Page) => Promise<T>) => withPage({ ...session, errors: [] }, { row: null, settings: {} }, run)

  const rows = await visit(async (page) => (await read(page, wanted))?.rows ?? [])
  const found: string[] = []

  for (const row of rows) {
    const failure = await visit((page) => (row.kind === 'page' ? tryPage : tryFold)({ page, wanted, key: row.key }, row))

    if (failure !== null) found.push(failure)
  }

  failures.push(...found)

  return linesOf(rows, found.length)
}
