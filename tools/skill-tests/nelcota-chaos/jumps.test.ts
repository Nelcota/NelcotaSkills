// The "jumps" scenario in a real Chromium: a cart with every jump planted, then the same cart with each one fixed.
// Skipped on machines without a browser.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport, type Report } from '#skills/nelcota-chaos/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-chaos/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-chaos/scripts/chaos.ts', import.meta.url),
)
const FIXTURES = fileURLToPath(new URL('fixtures/', import.meta.url))
const BROWSER_TIMEOUT = 120_000

const work = mkdtempSync(join(tmpdir(), 'jumps-test-'))

afterAll(async () => {
  await removeDir(work)
})

const auditPage = (page: string, ...args: string[]) => {
  const { promise, resolve } = Promise.withResolvers<Report>()
  const flags = ['--scenarios', 'jumps', '--no-shots', '--out', `out-${page}`, ...args]
  const child = spawn(process.execPath, [CLI, 'audit', page, ...flags], {
    cwd: work,
    stdio: 'ignore',
  })

  child.on('close', () => {
    const report: unknown = JSON.parse(
      readFileSync(join(work, `out-${page}`, 'report.json'), 'utf8'),
    )

    if (!isReport(report)) throw new Error(`${page}: not a nelcota-chaos report`)

    resolve(report)
  })

  return promise
}

const jumpsOf = (report: Report | null) =>
  (report?.groups ?? []).filter((group) => group.runs.some((run) => run.startsWith('jumps@')))

// What an agent would fix, one per planted jump.
const PLANTED: [string, RegExp][] = [
  ['unreserved-space', /#notice/],
  ['unreserved-space', /#items/],
  ['unsized-media', /img/],
  ['state-size', /article\.item/],
  ['digit-size', /span\.qty/],
  ['digit-size', /#time/],
  ['late-message', /p\.error|#zip-error/],
  ['content-collapse', /#items/],
  ['label-size', /#send/],
  ['state-size', /button\.tab/],
  ['scroll-lock', /body/],
]

const reports: Record<'planted' | 'fixed' | 'phone' | 'writes', Report | null> = {
  planted: null,
  fixed: null,
  phone: null,
  writes: null,
}

const auditAll = async () => {
  cpSync(FIXTURES, work, { recursive: true })

  const page = readFileSync(join(work, 'jumps.html'), 'utf8')

  for (const name of ['fixed', 'phone']) {
    writeFileSync(join(work, `${name}.html`), page.replace('class="planted"', 'class="fixed"'))
  }

  writeFileSync(join(work, 'writes.html'), page)

  const [planted, fixed, phone, writes] = await Promise.all([
    auditPage('jumps.html', '--viewports', '1280'),
    auditPage('fixed.html', '--viewports', '1280'),
    auditPage('phone.html', '--viewports', '375'),
    auditPage('writes.html', '--viewports', '1280', '--allow-writes'),
  ])

  Object.assign(reports, { planted, fixed, phone, writes })
}

const findsEveryPlantedJump = () => {
  const found = jumpsOf(reports.planted).map(({ cause }) => ({
    kind: cause.kind,
    at: `${cause.el} ${cause.sig}`,
  }))

  for (const [kind, at] of PLANTED) {
    expect(
      found.some((cause) => cause.kind === kind && at.test(cause.at)),
      `${kind} ${String(at)} in ${JSON.stringify(found)}`,
    ).toBe(true)
  }
}

const isQuietOnTheFixedPage = () => {
  expect(jumpsOf(reports.fixed)).toEqual([])
  expect(jumpsOf(reports.phone)).toEqual([])
  expect(reports.fixed?.runs.find((run) => run.run === 'jumps@1280')?.error).toBeUndefined()
}

const needsTheWriteGuard = () => {
  expect(reports.writes?.runs.find((run) => run.run === 'jumps@1280')?.skipped).toContain(
    'write guard',
  )
}

describe.skipIf(findBrowser(null) === null)('jumps scenario', () => {
  beforeAll(auditAll, BROWSER_TIMEOUT)

  test('names the cause of every planted jump', findsEveryPlantedJump)

  test(
    'reports nothing once each one is fixed, on a desktop and on a phone',
    isQuietOnTheFixedPage,
  )

  test('does not press buttons when writes reach the server', needsTheWriteGuard)
})
