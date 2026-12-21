// Regressions in a real Chromium: elements that share their area, and states behind a click.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { isReport } from '#skills/nelcota-contrast/scripts/cli/report.ts'
import { findBrowser, launchBrowser } from '#skills/nelcota-contrast/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-contrast/scripts/contrast.ts', import.meta.url),
)
const FOCUS_FIXED = fileURLToPath(
  new URL('../../../skills/nelcota-focus/examples/fixed.html', import.meta.url),
)

const fixture = (name: string) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url))

const RUNNER = fileURLToPath(new URL('open-by-hand-runner.ts', import.meta.url))
const MENU = fixture('menu.html')
const BROWSER_TIMEOUT = 120_000
const DESKTOP = ['--viewport', '1280x800']

const work = mkdtempSync(join(tmpdir(), 'contrast-states-'))

const textsOf = (run: { findings: Array<{ rule: string; els: string[] }> }) =>
  run.findings.flatMap((finding) => finding.els.map((el) => `${finding.rule} ${el}`))

const audit = async (page: string, out: string, ...flags: string[]) => {
  const child = spawn(
    process.execPath,
    [CLI, 'audit', page, '--out', out, '--scheme', 'light', '--no-shots', ...flags],
    { cwd: work, stdio: 'ignore' },
  )
  const code = await new Promise<number | null>((exited) => child.once('exit', exited))
  const report: unknown = JSON.parse(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-contrast report`)

  return { code, runs: report.runs, els: report.runs.flatMap(textsOf) }
}

const judgesEachByItsOwnInk = async () => {
  const { runs, els } = await audit(fixture('owner.html'), 'owner', ...DESKTOP)

  expect(els.toSorted()).toEqual([
    'icon #bell-icon',
    'icon #large-play',
    'text #card-pale',
    'text #ghost-pale',
    'text #half-pale',
  ])
  expect(runs[0]?.unseen).toBe(3)
  expect(runs[0]?.findings.map((finding) => finding.ratio).toSorted()).toEqual([1.16, 2])
}

// The page of the review: the words of its cookie bar were read as the paragraph under it, at 1:1.
const ignoresTheCookieBar = async () => {
  const { runs, els } = await audit(FOCUS_FIXED, 'cookies')

  expect(runs).toHaveLength(2)
  expect(els).toEqual([])
}

const opensOnEveryRun = async () => {
  const [closed, open] = await Promise.all([
    audit(MENU, 'closed'),
    audit(MENU, 'open', '--open', '#toggle', '--expect', '#menu'),
  ])

  expect(closed.els).toEqual([])
  expect(open.runs.map((run) => run.error)).toEqual([undefined, undefined])
  expect(open.els).toEqual(['text #menu > a', 'text #menu > a'])
}

// What the review did: open the page, click the menu open, then audit the tab.
const openMenuByHand = async (http: string) => {
  const child = spawn(process.execPath, [RUNNER, http, pathToFileURL(MENU).href])
  const code = await new Promise<number | null>((exited) => child.once('exit', exited))

  expect(code).toBe(0)
}

// A tab of a running Chrome is loaded again too, so the menu opened in it by hand is gone.
const opensInARunningChrome = async () => {
  const executable = findBrowser(null)

  if (executable === null) throw new Error('no browser')

  const browser = await launchBrowser(executable, 'contrast-states-')

  try {
    await openMenuByHand(browser.http)

    const attach = ['--cdp', browser.http]
    const lost = await audit(MENU, 'lost', ...attach, '--expect', '#menu')
    const { runs, els } = await audit(
      MENU,
      'attached',
      ...attach,
      '--open',
      '#toggle',
      '--expect',
      '#menu',
    )

    expect(lost.code).toBe(3)
    expect(runs.map((run) => run.error)).toEqual([undefined, undefined])
    expect(els).toEqual(['text #menu > a', 'text #menu > a'])
  } finally {
    await browser.close()
  }
}

const leavesThePageBehindAModal = async () => {
  const { runs, els } = await audit(
    MENU,
    'dialog',
    ...DESKTOP,
    '--open',
    '#open-dialog',
    '--expect',
    '#dialog',
  )

  expect(runs[0]?.error).toBeUndefined()
  expect(runs[0]?.checked).toBe(1)
  expect(els).toEqual([])
}

// Each of these measured the page without the state asked for: none may read as a pass.
const failsWithoutTheState = async () => {
  const fragile = `${pathToFileURL(MENU).href}#fragile`
  const [scrolled, once, closed, missing, left] = await Promise.all([
    audit(fragile, 'scrolled', ...DESKTOP, '--open', '#toggle', '--expect', '#menu'),
    audit(
      fragile,
      'once',
      ...DESKTOP,
      '--open',
      '#toggle',
      '--expect',
      '#menu',
      '--max-screens',
      '1',
    ),
    audit(MENU, 'never', ...DESKTOP, '--expect', '#menu'),
    audit(MENU, 'missing', ...DESKTOP, '--open', '#nothing', '--expect', '#menu'),
    audit(MENU, 'left', ...DESKTOP, '--open', '#leave', '--expect', '#menu'),
  ])

  expect([scrolled.code, closed.code, missing.code, left.code]).toEqual([3, 3, 3, 3])
  expect(scrolled.runs[0]?.error).toContain('it closed while the page was read')
  expect(closed.runs[0]?.error).toContain('not on screen')
  expect(missing.runs[0]?.error).toContain('nothing visible matches')
  expect(left.runs[0]?.error).toBeDefined()
  expect(once.els).toEqual(['text #menu > a'])
}

describe.skipIf(findBrowser(null) === null)('nelcota-contrast, who owns the pixels', () => {
  test(
    'a shadow on a flat background does not call for an image scrim',
    async () => {
      const { runs } = await audit(fixture('shadow.html'), 'shadow', ...DESKTOP)
      const finding = runs[0]?.findings[0]

      expect(finding?.rule).toBe('text-shadow')
      expect(finding?.fix).not.toContain('scrim')
    },
    BROWSER_TIMEOUT,
  )

  test('judges each element by its own ink', judgesEachByItsOwnInk, BROWSER_TIMEOUT)

  test('reads no cookie bar as the text under it', ignoresTheCookieBar, BROWSER_TIMEOUT)
})

describe.skipIf(findBrowser(null) === null)('nelcota-contrast, states behind a click', () => {
  test('opens a menu again on every run', opensOnEveryRun, BROWSER_TIMEOUT)

  test('opens it in a running Chrome too', opensInARunningChrome, BROWSER_TIMEOUT)

  test('does not judge the page behind a modal', leavesThePageBehindAModal, BROWSER_TIMEOUT)

  test('fails when the state is not there', failsWithoutTheState, BROWSER_TIMEOUT)
})

afterAll(() => removeDir(work))
