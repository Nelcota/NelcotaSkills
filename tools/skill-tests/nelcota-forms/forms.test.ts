// End to end: the CLI in a real, full Chromium against examples/. Skipped on machines without one.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport } from '#skills/nelcota-forms/scripts/cli/report.ts'
import { findFullBrowser } from '#skills/nelcota-forms/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-forms/scripts/forms.ts', import.meta.url),
)
const EXAMPLES = fileURLToPath(
  new URL('../../../skills/nelcota-forms/examples/', import.meta.url),
)
const BROWSER_TIMEOUT = 180_000

const work = mkdtempSync(join(tmpdir(), 'forms-test-'))

const cli = (...args: string[]) => {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: work,
    encoding: 'utf8',
    timeout: BROWSER_TIMEOUT,
  })

  return { code: result.status, stdout: result.stdout }
}

const audit = (example: string, out: string, ...flags: string[]) => {
  const result = cli(
    'audit',
    resolve(EXAMPLES, example),
    '--out',
    out,
    '--viewport',
    '390x844',
    ...flags,
  )
  const report: unknown = JSON.parse(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-forms report`)

  return { ...result, report, findings: report.runs[0]?.findings ?? [] }
}

// Both tests read the broken page's report: it is audited once, by whichever test runs first.
const cached: { broken?: ReturnType<typeof audit> } = {}

const brokenAudit = () =>
  (cached.broken ??= audit('broken.html', 'before', '--fail-on', 'issue'))

const findsEveryPlantedFailure = () => {
  const { code, findings } = brokenAudit()
  const seen = findings.map((finding) => `${finding.sev} ${finding.rule}`)

  expect(code).toBe(1)
  // The exact list on purpose: it also watches Chrome's autofill heuristics, so a Chrome that starts to recognize
  // "Celular" on its own shows up here first.
  expect(seen).toEqual([
    'issue autofill-miss',
    'issue autofill-mangled',
    'issue bad-token',
    'issue mask-breaks',
    'issue number-type',
    'issue wrong-keyboard',
    'issue wrong-keyboard',
    'issue wrong-keyboard',
    'issue placeholder-label',
    'issue no-enter',
    'issue error-silent',
    'issue error-unlinked',
    'issue lost-on-error',
    'issue double-submit',
    'warn autofill-guess',
    'warn zoom-on-focus',
    'warn error-no-focus',
    'warn early-error',
  ])
  expect(findings.find((finding) => finding.rule === 'autofill-miss')?.els).toEqual([
    '#celular',
  ])
  expect(findings.find((finding) => finding.rule === 'mask-breaks')?.cause).toContain(
    'maxlength=11',
  )
  expect(findings.find((finding) => finding.rule === 'lost-on-error')?.n).toBe(9)
  expect(existsSync(join(work, 'before', '390x844.png'))).toBe(true)
}

const fixedPagePasses = () => {
  brokenAudit()

  const fixed = audit('fixed.html', 'after', '--fail-on', 'warn', '--no-shots')

  expect(fixed.code).toBe(0)
  expect(fixed.report.total).toMatchObject({ issue: 0, warn: 0, errors: 0 })
  expect(fixed.report.runs[0]?.notes).toEqual([])

  const compared = cli('compare', 'before', 'after')

  expect(compared.code).toBe(0)
  expect(compared.stdout).toContain('390x844: issue 14 → 0 · warn 4 → 0')
}

const PAGES = fileURLToPath(new URL('../fixtures/', import.meta.url))

const saysABlankPageIsBlank = () => {
  const { code, report } = audit(join(PAGES, 'blank.html'), 'blank', '--no-shots')

  expect(code).toBe(3)
  expect(report.runs[0]?.error).toContain('no form field')
}

// Two sizes, one wait of 45 s: a second one would tell nothing new.
const stopsAtAFrozenPage = () => {
  const { code, report } = audit(
    join(PAGES, 'frozen.html'),
    'frozen',
    '--no-shots',
    '--viewport',
    '390x844',
  )

  expect(code).toBe(3)
  expect(report.runs).toHaveLength(1)
  expect(report.runs[0]?.error).toContain('no answer from the browser')
}

describe.skipIf(findFullBrowser(null) === null)('nelcota-forms in a real browser', () => {
  test(
    'finds every planted form failure, each with its cause, and exits 1 with --fail-on issue',
    findsEveryPlantedFailure,
    BROWSER_TIMEOUT,
  )

  test(
    'passes the same page fixed with native features, and compare shows the drop',
    fixedPagePasses,
    BROWSER_TIMEOUT,
  )

  test(
    'fails on a blank page instead of calling it clean',
    saysABlankPageIsBlank,
    BROWSER_TIMEOUT,
  )

  test('gives up on a frozen page after one wait', stopsAtAFrozenPage, BROWSER_TIMEOUT)
})

test('a page that does not exist is a usage error, not a pass', () => {
  expect(cli('audit', 'no-such-page.html').code).toBe(2)
})

afterAll(() => removeDir(work))
