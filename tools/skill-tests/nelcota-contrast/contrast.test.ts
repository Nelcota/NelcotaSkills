// End to end: the CLI in a real Chromium against examples/ and the edge fixture. Skipped on machines without one.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Finding } from '#skills/nelcota-contrast/scripts/cli/findings.ts'
import { isReport } from '#skills/nelcota-contrast/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-contrast/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-contrast/scripts/contrast.ts', import.meta.url),
)
const EXAMPLES = fileURLToPath(
  new URL('../../../skills/nelcota-contrast/examples/', import.meta.url),
)
const EDGE = fileURLToPath(new URL('fixtures/edge.html', import.meta.url))
const BROWSER_TIMEOUT = 120_000

const work = mkdtempSync(join(tmpdir(), 'contrast-test-'))

const cli = (...args: string[]) => {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: work,
    encoding: 'utf8',
    timeout: BROWSER_TIMEOUT,
  })

  return { code: result.status, stdout: result.stdout }
}

const audit = (page: string, out: string, ...flags: string[]) => {
  const result = cli('audit', page, '--out', out, '--viewport', '1280x800', ...flags)
  const report: unknown = JSON.parse(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-contrast report`)

  return { ...result, report }
}

// The value, or a failed test that names what was missing.
const present = <T>(value: T | undefined, what: string): T => {
  if (value === undefined) throw new Error(`missing ${what}`)

  return value
}

const byRule = (findings: Finding[], rule: Finding['rule']) =>
  present(
    findings.find((finding) => finding.rule === rule),
    rule,
  )

const findsEveryPlantedFailure = () => {
  const { code, report } = audit(join(EXAMPLES, 'broken.html'), 'before', '--fail-on', 'issue')
  const [light, dark] = report.runs
  const findings = present(light, 'the light run').findings
  const muted = present(
    findings.find((finding) => finding.cause?.includes('--text-muted') === true),
    'the --text-muted finding',
  )

  expect(code).toBe(1)
  expect(findings.map((finding) => `${finding.sev} ${finding.rule}`)).toEqual([
    'issue text',
    'issue text',
    'issue text',
    'issue text',
    'issue text-on-image',
    'issue text-on-image',
    'issue placeholder',
    'issue icon',
    'issue field-edge',
  ])
  expect(muted.n).toBe(5)
  expect(muted.fix).toStartWith('--text-muted #a1a1aa → #')
  expect(present(findings[0], 'F1').cause).toBe('opacity: 0.45 in p.note')
  expect(byRule(findings, 'placeholder').cause).toContain('.search::placeholder')
  expect(byRule(findings, 'field-edge').cause).toContain('var(--line)')
  expect(byRule(findings, 'text-on-image').fix).toContain('scrim')
  expect(present(dark, 'the dark run')).toMatchObject({ run: '1280x800-dark' })
  expect(existsSync(join(work, 'before', '1280x800.png'))).toBe(true)
}

const fixedPagePasses = () => {
  const fixed = audit(join(EXAMPLES, 'fixed.html'), 'after', '--fail-on', 'warn', '--no-shots')

  expect(fixed.code).toBe(0)
  expect(fixed.report.total).toMatchObject({ issue: 0, warn: 0, errors: 0 })

  const compared = cli('compare', 'before', 'after')

  expect(compared.code).toBe(0)
  expect(compared.stdout).toContain('1280x800: issue 9 → 0 · warn 0 → 0')
}

const readsTheHardCases = () => {
  const { report } = audit(EDGE, 'edge')
  const [run, dark] = report.runs
  const light = present(run, 'the light run')
  const byElement = new Map(
    light.findings.flatMap((finding) => finding.els.map((el) => [el, finding] as const)),
  )

  const at = (el: string) => present(byElement.get(el), el)

  expect(at('#over-photo').rule).toBe('text-on-image')
  expect(at('#glass').ratio).toBe(3.45)
  expect(at('#gradient-text').cause).toStartWith('background-image')
  expect(at('html > body > select').rule).toBe('field-text')
  expect(at('html > body > button.icon-font:nth-of-type(1)').rule).toBe('icon')
  expect([...byElement.keys()]).not.toContainAnyValues(['#pass', '#large-pass'])
  expect([...byElement.keys()].filter((el) => /sr-only|disabled/.test(el))).toEqual([])
  expect(light.unseen).toBe(1)
  expect(present(dark, 'the dark run').same).toBe(true)
}

const PAGES = fileURLToPath(new URL('../fixtures/', import.meta.url))

const saysABlankPageIsBlank = () => {
  const { code, report } = audit(join(PAGES, 'blank.html'), 'blank', '--no-shots')

  expect(code).toBe(3)
  expect(report.runs[0]?.error).toContain('nothing to read')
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

describe.skipIf(findBrowser(null) === null)('nelcota-contrast in a real browser', () => {
  test(
    'finds every planted failure with its cause and a value, in light and dark',
    findsEveryPlantedFailure,
    BROWSER_TIMEOUT,
  )

  test(
    'passes the same page fixed at its tokens, and compare shows the drop',
    fixedPagePasses,
    BROWSER_TIMEOUT,
  )

  test(
    'reads photos, glass, gradient text, selects and icon fonts, and skips what WCAG exempts',
    readsTheHardCases,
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
