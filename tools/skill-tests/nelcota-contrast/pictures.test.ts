// Regressions in a real Chromium: pictures lost in their background, dark themes on paper, and the place of a fix.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { paperFinding } from '#skills/nelcota-contrast/scripts/cli/paper.ts'
import { isReport } from '#skills/nelcota-contrast/scripts/cli/report.ts'
import { isStill } from '#skills/nelcota-contrast/scripts/color/picture.ts'
import type { Image } from '#skills/nelcota-contrast/scripts/color/png.ts'
import { findBrowser } from '#skills/nelcota-contrast/scripts/kit/browser.ts'
import type { Printed } from '#skills/nelcota-contrast/scripts/probe/types.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-contrast/scripts/contrast.ts', import.meta.url),
)
const BROWSER_TIMEOUT = 120_000
const work = mkdtempSync(join(tmpdir(), 'contrast-pictures-'))

const audit = async (page: string, out: string, ...flags: string[]) => {
  const target = fileURLToPath(new URL(`fixtures/${page}`, import.meta.url))
  const child = spawn(
    process.execPath,
    [CLI, 'audit', target, '--out', out, '--no-shots', '--viewport', '1280x800', ...flags],
    { cwd: work, stdio: 'ignore' },
  )

  await new Promise((exited) => child.once('exit', exited))

  const report: unknown = JSON.parse(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-contrast report`)

  return report.runs.flatMap((run) => run.findings)
}

const findsLostPictures = async () => {
  const findings = await audit('pictures.html', 'pictures', '--scheme', 'light')
  const found = findings.flatMap(({ rule, sev, els }) =>
    els.map((el) => `${sev} ${rule} ${el}`),
  )

  expect(found.toSorted()).toEqual([
    'issue picture #bare-svg',
    'issue picture #code',
    'issue picture #dark-logo',
    'issue picture #home-logo',
    'warn picture #gone-decor',
    'warn picture #pale-logo',
  ])
  expect(findings.find((finding) => finding.els.includes('#bare-svg'))?.cause).toStartWith(
    'no fill, so black',
  )
}

const opening = (...ids: string[]) => ids.flatMap((id) => ['--open', id])

const readsThePaper = async () => {
  const [themed, dressed, system] = await Promise.all([
    audit(
      'print.html',
      'themed',
      '--scheme',
      'light',
      ...opening('#theme'),
      '--expect',
      '#total',
    ),
    audit(
      'print.html',
      'dressed',
      '--scheme',
      'light',
      ...opening('#theme', '#dress'),
      '--expect',
      '#total',
    ),
    audit('print.html', 'system', '--scheme', 'dark'),
  ])

  expect(themed).toMatchObject([
    { rule: 'print', sev: 'issue', n: 2, need: 4.5, fg: '#9b9b9e', bg: ['#ffffff'] },
  ])
  expect(themed[0]?.cause).toStartWith('color: var(--text) in body')
  expect(dressed).toEqual([])
  expect(system).toEqual([])
}

const fixesWhereItFails = async () => {
  const findings = await audit('label.html', 'label', '--scheme', 'light')
  const labels = findings.find((finding) => finding.els.includes('#open'))
  const muted = findings.find((finding) => finding.els.includes('#muted'))

  expect(labels?.els).toEqual(['#open', '#done'])
  expect(labels?.fix).toStartWith(
    'Set the text color where their background is set: #open (its',
  )
  expect(labels?.fix).toContain('Leave --text alone: #ececf0 passes on 2 other elements')
  expect(muted?.fix).toStartWith('--muted #74747d → ')
}

describe.skipIf(findBrowser(null) === null)('in a real browser', () => {
  test(
    'a picture nobody can make out is found, and one that shows is left alone',
    findsLostPictures,
    BROWSER_TIMEOUT,
  )

  test(
    'a dark theme that reaches the paper is found, one that follows the system is not',
    readsThePaper,
    BROWSER_TIMEOUT,
  )

  test(
    'a color that fails on one background only is fixed there, not at its token',
    fixesWhereItFails,
    BROWSER_TIMEOUT,
  )
})

const printed = (level: number): Printed => ({
  key: level,
  sel: 'p',
  color: { r: level, g: level, b: level, a: 1 },
  paper: { r: 255, g: 255, b: 255, a: 1 },
  size: 16,
  weight: 400,
})

test('a label or two pale on paper is not a theme that reached it', () => {
  expect(paperFinding([printed(20), printed(30), printed(171)], 'aa')).toBeNull()
  expect(paperFinding([printed(20), printed(171), printed(153)], 'aa')).toMatchObject({
    finding: { rule: 'print', n: 2, ratio: 2.29 },
    key: 171,
  })
  expect(paperFinding([], 'aa')).toBeNull()
})

const flat = (level: number): Image => ({
  width: 4,
  height: 4,
  data: new Uint8Array(4 * 4 * 4).fill(level),
})

test('a picture that moved between two captures is not still', () => {
  const box = { x: 0, y: 0, w: 4, h: 4 }

  expect(isStill(flat(20), flat(22), box)).toBe(true)
  expect(isStill(flat(20), flat(200), box)).toBe(false)
})

afterAll(() => removeDir(work))
