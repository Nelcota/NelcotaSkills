// The runs outside the three densities: reduced motion, a reload, the shortcut and the screenshots.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { clickToggle, settle, waitForShell, withPage, type Page, type Session } from './measure-browser.ts'
import { describeWidths, findPresent, pickChanged, readWidths } from './measure-widths.ts'

const SAME = 0.5
const NO_COLUMN = 'no column to follow'
// Chromium carries a localStorage write and a reload to the browser process over separate channels, so a reload
// sent the same instant as the click can overtake the write. A person never reloads that fast, so the check
// waits a beat first. A busy machine can still lose that race, so a forgotten state is tried once more with a
// longer wait; a page that saves later than that, or never, still fails.
const SAVE_GRACE_MS = 300
const SAVE_RETRY_MS = 1500
const FORGOTTEN = 'the state is forgotten'

// The curve covers about a third one frame into the transition. Under 15% there means it idles first.
// The time is the transition's own, not the time since the click. A reading earlier than one frame
// says nothing yet, and one later than two frames (dropped frames, a cold start) says too little.
const FIRST_FRAME_MS = 12
const LAST_FRAME_MS = 34

export const startsSlowly = (progress: string) => {
  const match = /^(-?\d+)% at (\d+)ms$/.exec(progress)

  if (match === null) return false

  const ms = Number(match[2])

  if (ms < FIRST_FRAME_MS || ms > LAST_FRAME_MS) return false

  return Number(match[1]) < 15
}

type Motion = { error: string | null; present: string[]; before: number[]; early: number[]; final: number[] }

// Click under reduced motion and read every column before, two frames after, and at the end.
const readMotion = async (page: Page, toggle: string, columns: string[]): Promise<Motion> => {
  const present = await findPresent(page, columns)
  const empty = { present, before: [], early: [], final: [] }

  if (present.length === 0) return { error: NO_COLUMN, ...empty }

  const before = await readWidths(page, present)
  const clickError = await clickToggle(page, toggle)

  if (clickError !== null) return { error: clickError, ...empty }

  const early = await readWidths(page, present, true)
  await settle(page)

  return { error: null, present, before, early, final: await readWidths(page, present) }
}

// With reduced motion the toggle lands in its final state at once: two frames after
// the click the width of the column it moves must already be the one it ends on.
export const runReducedMotion = async (session: Session, failures: string[]) => {
  const { toggle, columns } = session.options

  if (toggle === null) return 'reduced motion: skipped (no --toggle)'

  const result = await withPage(session, { row: null, settings: { reducedMotion: 'reduce' } }, (page) => readMotion(page, toggle, columns))

  if (result.error !== null) {
    failures.push(`reduced motion: ${result.error}`)

    return 'reduced motion ✗'
  }

  const moved = pickChanged(result.before, result.final)

  // Start and end equal would pass the check below while proving nothing.
  if (moved === null) {
    failures.push(`reduced motion: the toggle did not change any column (${describeWidths(result.present, result.before)})`)

    return 'reduced motion ✗'
  }

  const isInstant = Math.abs((result.early[moved] ?? 0) - (result.final[moved] ?? 0)) <= SAME

  if (!isInstant) failures.push('reduced motion: the column still animates (two frames after the click it had not reached its final width)')

  return `reduced motion ${isInstant ? '✓' : '✗'}`
}

// Records the column's width on every frame from the very start of the next load.
const recordWidths = (column: string) => {
  const widths: number[] = []
  Object.assign(globalThis, { __sbWidths: widths })

  const sample = () => {
    const matches = [...document.querySelectorAll(column)].filter((el) => el.closest('dialog:not([open])') === null)
    const el = matches.find((node) => node.checkVisibility()) ?? matches[0] ?? null

    if (el !== null) widths.push(Math.round(el.getBoundingClientRect().width * 10) / 10)

    if (widths.length < 30 && performance.now() < 5000) requestAnimationFrame(sample)
  }

  requestAnimationFrame(sample)
}

// Defined in the page by recordWidths; exists only there.
declare global {
  var __sbWidths: number[] | undefined
}

const isNumberList = (value: unknown): value is number[] => Array.isArray(value) && value.every((item) => typeof item === 'number')

const collectWidths = async (page: Page, expectAbsent: boolean): Promise<number[]> => {
  const raw = await page.evaluate(
    (allowEmpty) =>
      new Promise<number[]>((done) => {
        const widths = globalThis.__sbWidths ?? []
        let frames = 0

        const wait = () => {
          frames += 1

          if (widths.length >= 30 || (allowEmpty && frames >= 30) || performance.now() > 5000) {
            done(widths)

            return
          }

          requestAnimationFrame(wait)
        }

        wait()
      }),
    expectAbsent,
  )

  return isNumberList(raw) ? raw : []
}

// What a reload did to a column that was closed before it.
export const judgeReload = (closed: number, widths: number[]) => {
  const final = widths.at(-1)

  // A column removed from the page on close is 0 wide, and staying absent after the reload keeps that state.
  if (final === undefined) return closed <= SAME ? null : 'the column did not come back within 5s'

  if (Math.abs(final - closed) > SAME) return `${FORGOTTEN}: ${final}px instead of ${closed}px (collapse.md, "Remembering the state"; --no-persist if that is on purpose)`

  const moved = widths.find((width) => Math.abs(width - final) > SAME)

  if (moved !== undefined) return `the first frames show ${moved}px, then it moves to ${final}px: apply the saved state before the first paint`

  return null
}

// Only a forgotten state can be the race above; every other problem stands on the first try.
export const isForgotten = (problem: string | null) => problem?.startsWith(FORGOTTEN) === true

// Close, wait for the save, reload, and watch the width from the first frame of the new load, on a fresh page.
const checkReload = (session: Session, toggle: string, graceMs: number) => {
  const { columns, selectors } = session.options

  return withPage(session, { row: null, settings: {} }, async (page) => {
    const present = await findPresent(page, columns)

    if (present.length === 0) return NO_COLUMN

    const open = await readWidths(page, present)
    const clickError = await clickToggle(page, toggle)

    if (clickError !== null) return clickError

    await settle(page)
    const widths = await readWidths(page, present)
    const moved = pickChanged(open, widths)
    const target = moved === null ? undefined : present[moved]

    if (moved === null || target === undefined) return `the toggle did not change any column (${describeWidths(present, open)}), so a reload proves nothing`

    const closed = widths[moved] ?? 0

    await new Promise((resolve) => setTimeout(resolve, graceMs))
    await page.addInitScript(recordWidths, target)
    await page.reload({ waitUntil: 'load' })
    await waitForShell(page, selectors)

    return judgeReload(closed, await collectWidths(page, closed <= SAME))
  })
}

export const runPersist = async (session: Session, failures: string[]) => {
  const { toggle, shouldPersist } = session.options

  if (toggle === null) return 'reload: skipped (no --toggle)'

  if (!shouldPersist) return 'reload: skipped (--no-persist)'

  const first = await checkReload(session, toggle, SAVE_GRACE_MS)
  const problem = isForgotten(first) ? await checkReload(session, toggle, SAVE_RETRY_MS) : first

  if (problem !== null) failures.push(`reload: ${problem}`)

  return `reload ${problem === null ? '✓' : '✗'}`
}

const pressAndRead = async (page: Page, keys: string, columns: string[]) => {
  await page.keyboard.press(keys)
  await settle(page)

  return readWidths(page, columns)
}

const readExpanded = async (page: Page, toggle: string | null): Promise<string | null> => {
  const raw = await page.evaluate(
    (selector) => (selector === null ? null : ([...document.querySelectorAll(selector)].find((el) => el.checkVisibility())?.getAttribute('aria-expanded') ?? null)),
    toggle,
  )

  return typeof raw === 'string' ? raw : null
}

const shortcutExpandedProblem = (toggle: string | null, expanded: string | null, shortcut: string) => {
  if (toggle !== null && expanded === null) return [`after ${shortcut} the toggle has no aria-expanded attribute (expected "false")`]

  if (expanded === 'true') return [`after ${shortcut} the toggle still says aria-expanded="true"`]

  return []
}

// The shortcut toggles the same state as the button, and a second press undoes it.
export const runShortcut = async (session: Session, failures: string[]) => {
  const { shortcut, columns, toggle } = session.options

  if (shortcut === null) return null

  const problems = await withPage(session, { row: null, settings: {} }, async (page) => {
    const present = await findPresent(page, columns)

    if (present.length === 0) return [NO_COLUMN]

    const before = await readWidths(page, present)
    const moved = pickChanged(before, await pressAndRead(page, shortcut, present))

    if (moved === null) return [`${shortcut} did not change any column (${describeWidths(present, before)})`]

    const expanded = await readExpanded(page, toggle)
    const back = (await pressAndRead(page, shortcut, present))[moved] ?? 0
    const start = before[moved] ?? 0
    const found = shortcutExpandedProblem(toggle, expanded, shortcut)

    if (Math.abs(back - start) > SAME) found.push(`a second ${shortcut} left ${present[moved] ?? 'the column'} at ${String(back)}px instead of ${String(start)}px`)

    return found
  })

  for (const problem of problems) failures.push(`shortcut: ${problem}`)

  return `shortcut ${problems.length === 0 ? '✓' : '✗'}`
}

// The pointer goes to the main view's bottom corner (the left one right-to-left) and focus is
// dropped, so no hover, tooltip or focus ring ends up in the picture. animations: 'disabled'
// finishes what is left.
export const shoot = async (page: Page, path: string, view: { width: number; height: number; isRtl: boolean }) => {
  await page.mouse.move(view.isRtl ? 0 : view.width - 1, view.height - 1)
  await page.evaluate(() => {
    const active = document.activeElement

    if (active instanceof HTMLElement) active.blur()
  }, null)
  await settle(page)
  await page.screenshot({ path, animations: 'disabled', caret: 'hide' })
}

export const runShots = async (session: Session) => {
  const { shots, toggle, viewport, isRtl } = session.options

  if (shots === null) return []

  mkdirSync(shots, { recursive: true })

  return withPage(session, { row: null, settings: { deviceScaleFactor: 2 } }, async (page) => {
    await shoot(page, join(shots, 'open.png'), { ...viewport, isRtl })

    if (toggle === null) return [`shots: ${join(shots, 'open.png')}`]

    const clickError = await clickToggle(page, toggle)

    if (clickError !== null) return [`shots: closed state skipped, ${clickError}`]

    await shoot(page, join(shots, 'closed.png'), { ...viewport, isRtl })

    return [`shots: ${join(shots, 'open.png')}, ${join(shots, 'closed.png')}`]
  })
}
