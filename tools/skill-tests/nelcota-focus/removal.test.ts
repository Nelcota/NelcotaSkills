// Removing an item from the keyboard, in a real Chromium: focus kept, lost with the place, or never measured.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { parseArgs } from '#skills/nelcota-focus/scripts/cli/args.ts'
import { diffReports, hasFailedRun } from '#skills/nelcota-focus/scripts/cli/compare.ts'
import { resolvePlan } from '#skills/nelcota-focus/scripts/cli/plan.ts'
import { isSentBack } from '#skills/nelcota-focus/scripts/cli/removal.ts'
import {
  askedOf,
  buildReport,
  exitCodeOf,
  isReport,
  toJson,
  toRunReport,
  toText,
} from '#skills/nelcota-focus/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-focus/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-focus/scripts/focus.ts', import.meta.url),
)
const PAGE = fileURLToPath(new URL('fixtures/removal.html', import.meta.url))
const BROWSER_TIMEOUT = 120_000

const work = mkdtempSync(join(tmpdir(), 'focus-removal-'))

const auditPage = async (out: string, ...flags: string[]) => {
  const args = [CLI, 'audit', PAGE, '--out', out, '--viewport', '1280x800', '--no-shots']
  const child = spawn(process.execPath, [...args, '--no-openers', '--no-activate', ...flags], {
    cwd: work,
    stdio: 'ignore',
  })
  const code = await new Promise<number | null>((exited) => child.once('exit', exited))
  const report: unknown = JSON.parse(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-focus report`)

  const [run] = report.runs
  const lost = (run?.findings ?? []).filter((finding) => finding.rule === 'removal-lost')

  return { code, run, lost }
}

const seesWhatWasLost = async () => {
  const [plain, redrawn, kept] = await Promise.all([
    auditPage('plain', '--remove', '#plain button'),
    auditPage('redrawn', '--remove', '#redrawn button'),
    auditPage('kept', '--remove', '#kept button', '--remove', '#slow button'),
  ])

  // The last item, then three from the top.
  expect(plain.lost.map(({ sev, n }) => [sev, n])).toEqual([['warn', 4]])
  expect(redrawn.lost[0]).toMatchObject({ sev: 'issue', wcag: '2.4.3' })
  expect(redrawn.lost[0]?.cause).toContain('goes back to #redrawn')
  expect(kept.lost).toEqual([])
  expect([plain.code, redrawn.code, kept.code]).toEqual([0, 0, 0])
}

const reachesItems = async () => {
  const [added, asks] = await Promise.all([
    auditPage('added', '--setup', '#add', '--remove', '#added button'),
    auditPage('asks', '--remove', '#asks button', '--confirm', '#yes'),
  ])

  expect([added.run?.unproven, added.lost, added.code]).toEqual([undefined, [], 0])
  expect([asks.run?.unproven, asks.lost, asks.code]).toEqual([undefined, [], 0])
}

const saysWhatItCouldNotTry = async () => {
  const [missing, stays, unasked] = await Promise.all([
    auditPage('missing', '--remove', '#added button'),
    auditPage('stays', '--remove', '#stays button'),
    auditPage('unasked'),
  ])

  expect(missing.code).toBe(3)
  expect(missing.run?.unproven?.[0]).toContain('matches nothing on screen')
  expect(stays.code).toBe(3)
  expect(stays.run?.unproven?.[0]).toContain('removed nothing')

  // Nobody asked: the controls are named, nothing is pressed.
  expect(unasked.code).toBe(0)
  expect(unasked.run?.removers?.n).toBe(26)
}

describe.skipIf(findBrowser(null) === null)('nelcota-focus, items that leave', () => {
  test(
    'tells a lost ring from a lost place, and passes a list that moves focus',
    seesWhatWasLost,
    BROWSER_TIMEOUT,
  )

  test('brings items with --setup and answers a confirmation', reachesItems, BROWSER_TIMEOUT)

  test(
    'a removal that could not be made is inconclusive, not a pass',
    saysWhatItCouldNotTry,
    BROWSER_TIMEOUT,
  )
})

test('going on from the place of the removed item is not being sent back', () => {
  const before = { index: 10, count: 30 }

  // One row of two controls left: the next row starts one stop earlier.
  expect(isSentBack(before, { index: -1, count: 28 }, { index: 9, count: 28 })).toBe(false)
  expect(isSentBack(before, { index: -1, count: 28 }, { index: 11, count: 28 })).toBe(false)
  expect(isSentBack(before, { index: -1, count: 28 }, { index: 2, count: 28 })).toBe(true)

  // Focus left the page's own stops: nothing to compare.
  expect(isSentBack(before, { index: -1, count: 28 }, { index: -1, count: 28 })).toBe(false)
})

const planOf = (...args: string[]) => {
  const parsed = parseArgs(['audit', 'https://example.test/', ...args])

  if (!parsed.ok) throw new Error(parsed.error)

  return resolvePlan(parsed.value.positional, parsed.value.flags, process.cwd())
}

test('--setup and --confirm mean nothing without --remove', () => {
  expect(planOf('--setup', '#add').ok).toBe(false)
  expect(planOf('--confirm', '#yes').ok).toBe(false)
  expect(planOf('--setup', '#add', '--remove', '.x').ok).toBe(true)
})

test('an unproven removal fails the run and the compare, and is written down', () => {
  const plan = planOf('--remove', '.x')

  if (!plan.ok) throw new Error(plan.error)

  const run = toRunReport(
    'desktop',
    '1280x800',
    { stops: 1, ending: 'complete', unproven: ['--remove .x matches nothing on screen'] },
    [],
  )
  const report = buildReport('page', askedOf(plan.value), [run])

  expect(isReport(JSON.parse(toJson(report)))).toBe(true)
  expect(report.asked?.removal).toEqual({ remove: ['.x'], setup: [], confirm: [] })
  expect(exitCodeOf(report, 'issue')).toBe(3)
  expect(toText(report)).toContain('not proven: --remove .x')
  expect(hasFailedRun(diffReports(report, report))).toBe(true)
})

afterAll(() => removeDir(work))
