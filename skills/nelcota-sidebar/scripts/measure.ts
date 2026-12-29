// Measures a sidebar, an app rail or a panel in a real Chromium over CDP (zero dependencies).
// Usage: node scripts/measure.ts <page> [options]   (or: bun scripts/measure.ts ...)
// The checks are the snippets in references/measure.md, so the two never disagree.

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { applyRow, clickToggle, firstLine, launch, loadSnippets, measure, readSelectorKeys, settle, withPage, type Measure, type Page, type Session } from './measure-browser.ts'
import { findBugs, type ToggleState } from './measure-bugs.ts'
import { runFolds } from './measure-folds.ts'
import { isRecord } from './kit/result.ts'
import { servePage } from './kit/serve.ts'
import { runMap } from './measure-map.ts'
import { runMobile } from './measure-mobile.ts'
import { readOptions, USAGE } from './measure-options.ts'
import { runPersist, runReducedMotion, runShortcut, runShots, startsSlowly } from './measure-states.ts'

type Track = { maxDrift: number; maxJump: number; progressAfterOneFrame: string; changed?: boolean; error?: string }

// Defined in the page by the snippets of measure.md; they exist only there.
declare global {
  var armCollapseTracker: (toggle?: string, column?: string) => void
  var collapseTracker: Promise<Track>
}

const DENSITIES = ['1.75rem', '2rem', '2.5rem']
const COLUMNS = '.sidebar, .rail, .panel'

const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string')

const toTrack = (raw: unknown): Track => {
  if (!isRecord(raw)) return { maxDrift: 0, maxJump: 0, progressAfterOneFrame: '', error: 'collapseTracker returned nothing' }

  const out: Track = {
    maxDrift: typeof raw['maxDrift'] === 'number' ? raw['maxDrift'] : 0,
    maxJump: typeof raw['maxJump'] === 'number' ? raw['maxJump'] : 0,
    progressAfterOneFrame: typeof raw['progressAfterOneFrame'] === 'string' ? raw['progressAfterOneFrame'] : '',
  }

  if (typeof raw['changed'] === 'boolean') out.changed = raw['changed']

  if (typeof raw['error'] === 'string') out.error = raw['error']

  return out
}

// Arm the tracker in the page, click like a user, then collect what the tracker saw.
const track = async (page: Page, toggle: string, column: string): Promise<Track> => {
  await page.evaluate(([t, c]) => globalThis.armCollapseTracker(t, c), [toggle, column])
  const clickError = await clickToggle(page, toggle)

  if (clickError !== null) return { maxDrift: 0, maxJump: 0, progressAfterOneFrame: '', error: clickError }

  const result = toTrack(await page.evaluate(() => globalThis.collapseTracker, null))
  await settle(page)

  return result
}

const report = (label: string, result: Measure, failures: string[]) => {
  if (result.error !== undefined) {
    failures.push(`${label}: ${result.error}`)

    return `${label} ✗`
  }

  for (const failure of result.failures ?? []) failures.push(`${label}: ${failure}`)

  return `${label} ${result.pass === true ? '✓' : '✗'}`
}

const reportTrack = (label: string, result: Track, failures: string[]) => {
  if (result.error !== undefined) {
    failures.push(`${label}: ${result.error}`)

    return `${label} ✗`
  }

  const moved = result.maxDrift > 0.5 || result.maxJump > 0.5
  const slow = startsSlowly(result.progressAfterOneFrame)

  if (moved) failures.push(`${label}: icons moved during the animation (sideways ${result.maxDrift}px, up or down ${result.maxJump}px)`)

  if (slow) failures.push(`${label}: the width starts slowly (${result.progressAfterOneFrame}): an ease-in or ease-in-out instead of the curve in collapse.md`)

  // A column that keeps its width (a rail beside its panel) is not a failure on its own: runToggles judges that.
  const mark = result.changed === false ? '–' : '✓'

  return `${label} ${moved || slow ? '✗' : mark} (${result.progressAfterOneFrame})`
}

type Cycle = { page: Page; toggle: string; columns: string; failures: string[] }

const reportBugs = async (cycle: Cycle, state: ToggleState) => {
  const bugs = await findBugs(cycle.page, { toggle: cycle.toggle, columns: cycle.columns, state })

  for (const bug of bugs) cycle.failures.push(`${state}: ${bug}`)

  return `${state} behavior ${bugs.length > 0 ? '✗' : '✓'}`
}

// One column: close, measure the closed state (first column only), check behavior, reopen.
const runCycle = async (cycle: Cycle, column: string, isFirst: boolean) => {
  const { page, toggle, failures } = cycle
  const closing = await track(page, toggle, column)
  const parts = [reportTrack(`close ${column}`, closing, failures)]
  const changed = closing.changed === true

  // Nothing closed, so nothing after this would say anything new.
  if (closing.error !== undefined) return { parts, changed }

  if (isFirst) parts.push(report('closed', await measure(page), failures))

  parts.push(await reportBugs(cycle, 'closed'))
  parts.push(reportTrack(`reopen ${column}`, await track(page, toggle, column), failures))
  parts.push(await reportBugs(cycle, 'reopened'))

  return { parts, changed }
}

// The columns to follow that exist on this page (outside closed dialogs). Columns the user named must all exist.
const findColumns = async (session: Session, page: Page, failures: string[]) => {
  const { columns, hasOwnColumns } = session.options
  const raw = await page.evaluate(
    (wanted) => wanted.filter((column) => [...document.querySelectorAll(column)].some((el) => el.closest('dialog:not([open])') === null)),
    columns,
  )
  const found = isStringList(raw) ? raw : []
  const missing = columns.filter((column) => !found.includes(column))

  if (hasOwnColumns && missing.length > 0) failures.push(`column not found: ${missing.join(', ')}`)

  if (found.length === 0) failures.push(`no column to follow while toggling: pass --column <selector>`)

  return found
}

const runToggles = async (session: Session, page: Page, failures: string[]) => {
  const { toggle, selectors } = session.options

  if (toggle === null) return []

  const found = await findColumns(session, page, failures)
  const cycle = { page, toggle, columns: selectors['columns'] ?? COLUMNS, failures }
  const parts: string[] = []
  let hasChanged = false

  for (const [index, column] of found.entries()) {
    const result = await runCycle(cycle, column, index === 0)
    parts.push(...result.parts)
    hasChanged = hasChanged || result.changed
  }

  // A rail keeps its width while its panel closes, but some column has to move.
  if (found.length > 0 && !hasChanged) failures.push(`the toggle changed no column's width (${found.join(', ')}): check --toggle and the closed rule`)

  return parts
}

// The page has to use the skill's tokens before anything can be measured against them.
const findTokenProblem = async (session: Session, page: Page): Promise<string | null> => {
  const raw = await page.evaluate((shellSelector) => {
    const shell = document.querySelector(shellSelector)

    if (shell === null) return `no element matches the shell selector "${shellSelector}" (pass --set shell=<selector>, or run --map on a sidebar without tokens)`

    if (getComputedStyle(shell).getPropertyValue('--sb-row').trim() === '') {
      return 'the shell has no --sb-row token: run --map, then apply the tokens from SKILL.md (workflow step 2)'
    }

    return null
  }, session.options.selectors['shell'] ?? '.app-shell')

  return typeof raw === 'string' ? raw : null
}

type Density = { line: string; tokenProblem: string | null }

// The first density also checks the tokens, on the page as the app drew it: the forced
// --sb-row would set the token on every element and hide a missing one. So that page
// loads without a density and gets it once the check has passed.
const runDensity = (session: Session, row: string, all: string[], shouldCheckTokens: boolean) =>
  withPage(session, { row: shouldCheckTokens ? null : row, settings: {} }, async (page): Promise<Density> => {
    const tokenProblem = shouldCheckTokens ? await findTokenProblem(session, page) : null

    if (tokenProblem !== null) return { line: '', tokenProblem }

    if (shouldCheckTokens) await applyRow(page, row)

    const failures: string[] = []
    const cycle = { page, toggle: session.options.toggle ?? '', columns: session.options.selectors['columns'] ?? COLUMNS, failures }
    const parts = [report('open', await measure(page), failures), await reportBugs(cycle, 'loaded'), ...(await runToggles(session, page, failures))]

    all.push(...failures.map((failure) => `--sb-row ${row} · ${failure}`))

    return { line: `--sb-row ${row}: ${parts.join('  ')}`, tokenProblem: null }
  })

// One after another: each density times a transition, and a busy browser would slow it.
const runDensities = async (session: Session, failures: string[]) => {
  const lines: string[] = []

  for (const [index, row] of DENSITIES.entries()) {
    const density = await runDensity(session, row, failures, index === 0)

    if (density.tokenProblem !== null) return { lines, tokenProblem: density.tokenProblem }

    lines.push(density.line)
  }

  return { lines, tokenProblem: null }
}

// Every run has the browser to itself, even those that read only end states: a page run beside
// another may be treated as a background tab, with slower timers.
const measureAll = async (session: Session) => {
  const failures: string[] = []
  const densities = await runDensities(session, failures)

  if (densities.tokenProblem !== null) return { lines: [`Cannot measure: ${densities.tokenProblem}`], problems: [densities.tokenProblem], code: 2 }

  const lines = [...densities.lines, await runFolds(session, failures), await runReducedMotion(session, failures), await runPersist(session, failures)]
  lines.push(...[await runShortcut(session, failures)].filter((part) => part !== null))
  const phone = await runMobile(session, failures)
  lines.push(phone.line, ...(await runShots(session)), ...phone.shots)

  const problems = [...new Set([...failures, ...session.errors])]
  lines.push(problems.length === 0 ? 'PASS' : `FAIL\n- ${problems.join('\n- ')}`)

  return { lines, problems, code: problems.length === 0 ? 0 : 1 }
}

const startBrowser = async (browserPath: string | null) => {
  const { browser, error } = await launch(browserPath)

  if (browser === null) {
    return {
      browser: null,
      error: `No Chromium browser could be started (${error}).\nInstall Chrome/Edge/Chromium, run bunx playwright install chromium, or pass --browser <path> / CHROME_PATH.`,
    }
  }

  return { browser, error: null }
}

const main = async (args: string[]) => {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE)

    return 0
  }

  const { options, error } = readOptions(args, { isFile: (file) => existsSync(file), absolute: (file) => resolve(file) })

  if (options === null) {
    console.log(`${error}\n\n${USAGE}`)

    return 2
  }

  const known = readSelectorKeys()
  const unknown = Object.keys(options.selectors).filter((key) => !known.includes(key))

  if (unknown.length > 0) {
    console.log(`unknown selector key: ${unknown.join(', ')} (keys: ${known.join(', ')})`)

    return 2
  }

  const started = await startBrowser(options.browser)

  if (started.browser === null) {
    console.log(started.error)

    return 2
  }

  const served = await servePage(options.url)

  // The browser is closed whatever happens, so a failed run never leaves a Chromium behind.
  try {
    const session = { browser: started.browser, options: { ...options, url: served.url }, source: loadSnippets(), errors: [] }
    const { lines, code } = options.isMap ? await runMap(session) : await measureAll(session)
    console.log([`Measuring ${options.url}`, ...lines].join('\n'))

    return code
  } catch (runError) {
    console.log(`Could not measure ${options.url}: ${firstLine(runError)}\n(Is the dev server running, and does the page load in a browser?)`)

    return 2
  } finally {
    await started.browser.close()
    await served.close()
  }
}

process.exitCode = await main(process.argv.slice(2))
