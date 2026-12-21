// The phone run: the page at 390 × 844 with touch, where the sidebar has to be a drawer (mobile.md).

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { clickToggle, measure, settle, withPage, type Page, type Session } from './measure-browser.ts'
import { findBugs } from './measure-bugs.ts'
import { isRecord } from './kit/result.ts'
import { shoot } from './measure-states.ts'

const PHONE = { width: 390, height: 844 }
const SETTINGS = { viewport: PHONE, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }
// Only a drawer on screen counts: a closed modal kept in the page (hidden) is not the open drawer.
const DRAWER = 'dialog[open], [role="dialog"][aria-modal="true"]'
const TAP = 43.5

export type DrawerState = { isModal: boolean; hasFocus: boolean; expanded: string | null; smallest: number | null; focusable: number }

// skipped are checks that could not run, shots is the --shots folder, and taken what the screenshots report.
type Phone = { page: Page; menu: string; isRtl: boolean; found: string[]; skipped: string[]; shots: string | null; taken: string[] }

// Defined in the page by the snippets of measure.md and by watchTab; they exist only there.
declare global {
  var SELECTORS: Record<string, string>
  var __sbReadTab: () => boolean
  var __sbPrevFocus: HTMLElement | null | undefined
}

const isDrawerState = (value: unknown): value is DrawerState =>
  isRecord(value) &&
  typeof value['isModal'] === 'boolean' &&
  typeof value['hasFocus'] === 'boolean' &&
  typeof value['focusable'] === 'number'

const isEdges = (value: unknown): value is { left: number; right: number } =>
  isRecord(value) && typeof value['left'] === 'number' && typeof value['right'] === 'number'

// The width the columns still take beside the content, outside any drawer.
const readInline = async (page: Page): Promise<number> => {
  const raw = await page.evaluate(
    (drawer) => {
      const selectors = globalThis.SELECTORS
      const columns = [...document.querySelectorAll(selectors['columns'] ?? '.sidebar')].filter((el) => el.closest(drawer) === null && el.checkVisibility())

      // Only the part on screen counts: a column moved off-canvas takes no room from the content.
      const onScreen = (el: Element) => {
        const box = el.getBoundingClientRect()

        return Math.max(0, Math.min(box.right, innerWidth) - Math.max(box.left, 0))
      }

      return columns.reduce((sum, el) => sum + onScreen(el), 0)
    },
    DRAWER,
  )

  return typeof raw === 'number' ? raw : 0
}

const readDrawer = async (page: Page, menu: string): Promise<DrawerState | null> => {
  const raw = await page.evaluate(
    ({ drawer, button }): DrawerState | null => {
      const dialog = [...document.querySelectorAll(drawer)].find((el) => el.checkVisibility())

      if (dialog === undefined) return null

      const readSmallest = (root: Element, targetSel: string) => {
        const heights = [...root.querySelectorAll(targetSel)]
          .filter((el) => el.checkVisibility() && el.getBoundingClientRect().width > 0)
          .map((el) => Math.round(el.getBoundingClientRect().height * 10) / 10)

        return heights.length > 0 ? Math.min(...heights) : null
      }

      const active = document.activeElement
      const focusable =
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"]):not(:disabled)'
      const menuEl = [...document.querySelectorAll(button)].find((el) => el.checkVisibility()) ?? document.querySelector(button)

      return {
        isModal: dialog.matches(':modal') || dialog.getAttribute('aria-modal') === 'true',
        hasFocus: active !== null && dialog.contains(active),
        expanded: menuEl?.getAttribute('aria-expanded') ?? null,
        smallest: readSmallest(dialog, globalThis.SELECTORS['targets'] ?? 'a, button'),
        focusable: dialog.querySelectorAll(focusable).length,
      }
    },
    { drawer: DRAWER, button: menu },
  )

  return isDrawerState(raw) ? raw : null
}

const drawerExpandedIssue = (expanded: string | null) => {
  if (expanded === null) return ['the menu button has no aria-expanded attribute (expected "true" with the drawer open)']

  if (expanded !== 'true') return [`the menu button still says aria-expanded="${expanded}" with the drawer open`]

  return []
}

// What is wrong with an open drawer, from what the page reported.
export const judgeDrawer = (drawer: DrawerState | null) => {
  if (drawer === null) return ['the menu button opened no dialog (mobile.md: a <dialog> opened with showModal())']

  const found: string[] = []

  if (!drawer.isModal) found.push('the drawer is not modal: open it with showModal(), so the page behind it is inert')

  if (!drawer.hasFocus) found.push('focus did not move into the drawer')

  found.push(...drawerExpandedIssue(drawer.expanded))

  if (drawer.smallest === null) found.push('no tap targets found in the drawer: pass --set targets=<selector of its rows>')

  if (drawer.smallest !== null && drawer.smallest < TAP) found.push(`tap targets are ${drawer.smallest}px tall: raise --sb-row to 2.75rem on touch screens (mobile.md)`)

  return found
}

// Tab may leave the page for the browser's own controls, but never reach the page behind the drawer.
// Watched in the page, so a press costs no extra round trip: where one press left focus is read
// when the next Tab goes down, and the last one when the watch is read. Once focus is behind the
// drawer, later Tabs are swallowed, so focus stays where it got out, as if the presses had stopped.
export const watchTab = (drawer: string) => {
  let isBehind = false

  const focusBehind = () => {
    const dialog = [...document.querySelectorAll(drawer)].find((el) => el.checkVisibility())
    const active = document.activeElement

    if (dialog === undefined || active === null || active === document.body) return false

    return !dialog.contains(active)
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Tab') return

    if (!isBehind && event.type === 'keydown') isBehind = focusBehind()

    if (!isBehind) return

    event.preventDefault()
    event.stopImmediatePropagation()
  }

  addEventListener('keydown', onKey, true)
  addEventListener('keyup', onKey, true)

  globalThis.__sbReadTab = () => {
    removeEventListener('keydown', onKey, true)
    removeEventListener('keyup', onKey, true)

    return isBehind || focusBehind()
  }
}

const checkTab = async ({ page, found }: Phone, presses: number) => {
  await page.evaluate(watchTab, DRAWER)

  for (let press = 0; press < presses; press += 1) await page.keyboard.press('Tab')

  if ((await page.evaluate(() => globalThis.__sbReadTab(), null)) === true) found.push('Tab moves focus out of the drawer to the page behind it')
}

const readClosed = async (page: Page, menu: string): Promise<{ isOpen: boolean; isMenuFocused: boolean }> => {
  const raw = await page.evaluate(
    ({ drawer, button }) => {
      const menuEl = [...document.querySelectorAll(button)].find((el) => el.checkVisibility()) ?? document.querySelector(button)

      return {
        isOpen: [...document.querySelectorAll(drawer)].some((el) => el.checkVisibility()),
        isMenuFocused: menuEl?.contains(document.activeElement) ?? false,
      }
    },
    { drawer: DRAWER, button: menu },
  )

  if (!isRecord(raw)) return { isOpen: false, isMenuFocused: false }

  return { isOpen: raw['isOpen'] === true, isMenuFocused: raw['isMenuFocused'] === true }
}

const checkEscape = async ({ page, menu, found }: Phone) => {
  await page.keyboard.press('Escape')
  await settle(page)
  const state = await readClosed(page, menu)

  if (state.isOpen) found.push('Esc does not close the drawer')

  if (!state.isOpen && !state.isMenuFocused) found.push('after the drawer closes, focus is not back on the menu button')
}

// Narrower free strips than this are the drawer's own edge, not room to tap beside it.
const MIN_TAP_ROOM = 16

// Where to tap beside the open drawer: the middle of the wider free strip, or null when the drawer
// covers (nearly) the whole width and there is nothing outside it to tap.
export const tapOutsideX = (drawer: { left: number; right: number }, width: number) => {
  const roomLeft = Math.max(0, drawer.left)
  const roomRight = Math.max(0, width - drawer.right)

  if (Math.max(roomLeft, roomRight) < MIN_TAP_ROOM) return null

  return roomRight >= roomLeft ? width - roomRight / 2 : roomLeft / 2
}

const readDrawerEdges = async (page: Page): Promise<{ left: number; right: number } | null> => {
  const raw = await page.evaluate((drawer) => {
    const box = [...document.querySelectorAll(drawer)].find((el) => el.checkVisibility())?.getBoundingClientRect()

    return box === undefined ? null : { left: box.left, right: box.right }
  }, DRAWER)

  return isEdges(raw) ? raw : null
}

const checkTapOutside = async ({ page, menu, found, skipped }: Phone) => {
  let edges = await readDrawerEdges(page)

  if (edges === null) {
    const clickError = await clickToggle(page, menu)

    if (clickError !== null) return

    await settle(page)
    edges = await readDrawerEdges(page)
  }

  if (edges === null) return

  const x = tapOutsideX(edges, PHONE.width)

  if (x === null) {
    skipped.push('tap outside skipped (the drawer covers the whole width)')

    return
  }

  await page.mouse.click(x, PHONE.height / 2)
  await settle(page)

  if ((await readClosed(page, menu)).isOpen) found.push('a tap outside the drawer does not close it')
}

const checkGeometry = async ({ page, found }: Phone) => {
  const result = await measure(page)

  if (result.error !== undefined) found.push(result.error)

  for (const failure of result.failures ?? []) found.push(`in the drawer, ${failure}`)
}

// phone.png: the page as loaded, before anything is checked. It drops focus and moves the
// pointer off the content, which nothing measured next depends on.
const shootClosed = async ({ page, isRtl, shots }: Phone) => {
  if (shots === null) return

  mkdirSync(shots, { recursive: true })
  await shoot(page, join(shots, 'phone.png'), { ...PHONE, isRtl })
}

// phone-drawer.png: the drawer just opened, with pointer and focus moved away (focus restored afterward for Tab checks).
const shootDrawer = async ({ page, isRtl, shots, taken }: Phone) => {
  if (shots === null) return

  await page.mouse.move(isRtl ? 0 : PHONE.width - 1, PHONE.height - 1)
  await page.evaluate(() => {
    const active = document.activeElement

    globalThis.__sbPrevFocus = active instanceof HTMLElement ? active : null

    if (active instanceof HTMLElement) active.blur()
  }, null)
  await settle(page)
  await page.screenshot({ path: join(shots, 'phone-drawer.png'), animations: 'disabled', caret: 'hide' })
  await page.evaluate(() => {
    globalThis.__sbPrevFocus?.focus({ preventScroll: true })
    globalThis.__sbPrevFocus = null
  }, null)
  taken.push(`shots: ${join(shots, 'phone.png')}, ${join(shots, 'phone-drawer.png')}`)
}

// Open the drawer and check it as a dialog, as a column, and on the way out.
// The open drawer is photographed after its geometry: moving the pointer off it
// could hide controls that show on hover, and the geometry has to see them as a user would.
const checkDrawer = async (phone: Phone) => {
  const clickError = await clickToggle(phone.page, phone.menu)

  if (clickError !== null) {
    phone.found.push(clickError.replace('the toggle', 'the menu button'))

    if (phone.shots !== null) phone.taken.push(`shots: drawer skipped, ${clickError}`)

    return
  }

  await settle(phone.page)
  const drawer = await readDrawer(phone.page, phone.menu)
  phone.found.push(...judgeDrawer(drawer))

  if (drawer === null) {
    if (phone.shots !== null) phone.taken.push('shots: drawer skipped, no open dialog found')

    return
  }

  await checkGeometry(phone)
  await shootDrawer(phone)
  await checkTab(phone, Math.min(drawer.focusable + 2, 40))
  await checkEscape(phone)
  await checkTapOutside(phone)
}

// The screenshots need the menu button, so without --menu there are none.
const checkPhone = async (page: Page, session: Session) => {
  const { menu, isRtl, shots } = session.options
  const phone: Phone = { page, menu: menu ?? '', isRtl, found: [], skipped: [], shots: menu === null ? null : shots, taken: [] }
  await shootClosed(phone)
  phone.found.push(...(await findBugs(page, { toggle: '', columns: '', state: 'loaded' })))
  const inline = await readInline(page)

  if (inline > 1) phone.found.push(`columns take ${Math.round(inline)}px of a ${PHONE.width}px screen: below 48rem the sidebar becomes a drawer (mobile.md)`)

  if (menu === null && inline <= 1) phone.found.push('no sidebar on a phone and no --menu: pass --menu <the button that opens the drawer>')

  if (menu !== null) await checkDrawer(phone)

  return phone
}

// The phone checks, and with --shots phone.png (drawer closed) and phone-drawer.png (open),
// taken on the same page: same settings, so one load instead of two.
export const runMobile = async (session: Session, failures: string[]) => {
  if (!session.options.hasMobile) return { line: 'phone: skipped (--no-mobile)', shots: [] }

  const { found, skipped, taken } = await withPage(session, { row: null, settings: SETTINGS }, (page) => checkPhone(page, session))

  for (const problem of found) failures.push(`phone: ${problem}`)

  const line = [`phone ${found.length === 0 ? '✓' : '✗'}`, ...skipped.map((note) => `phone: ${note}`)].join('\n')

  return { line, shots: taken }
}
