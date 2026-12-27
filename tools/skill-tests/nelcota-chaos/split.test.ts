// End to end, in a real Chromium: words cut in half ("R$" drawn as "R" over "$") are reported by the CSS that
// allows it, and the breaks a page has a right to are not. Skipped on machines without a browser.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport } from '#skills/nelcota-chaos/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-chaos/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-chaos/scripts/chaos.ts', import.meta.url),
)
const PAGE = fileURLToPath(new URL('fixtures/split.html', import.meta.url))
const BROWSER_TIMEOUT = 240_000

const work = mkdtempSync(join(tmpdir(), 'chaos-split-'))

afterAll(async () => {
  await removeDir(work)
})

const EXPECTED = [
  ['#bad-break-all', 'breakable-word', 'word-break'],
  ['#bad-prefix', 'breakable-word', 'overflow-wrap'],
  ['#bad-space', 'squeezed-affix', 'white-space'],
  ['#bad-squeezed', 'breakable-word', 'overflow-wrap'],
  ['#bad-suffix', 'breakable-word', 'overflow-wrap'],
]

const reportsOnlyTheBrokenWords = () => {
  const args = ['--scenarios', 'viewport', '--viewports', '1280', '--out', work, '--no-shots']
  const { stderr } = spawnSync(process.execPath, [CLI, 'audit', PAGE, ...args], {
    encoding: 'utf8',
    timeout: BROWSER_TIMEOUT,
  })
  const report: unknown = JSON.parse(readFileSync(join(work, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`not a nelcota-chaos report: ${stderr}`)

  const found = report.groups.flatMap((group) =>
    group.els.map((el) => [el, group.cause.kind, group.cause.prop ?? '']),
  )

  expect(found.toSorted((a, b) => a.join().localeCompare(b.join()))).toEqual(EXPECTED)
}

describe.skipIf(findBrowser(null) === null)('split words in a real Chromium', () => {
  test(
    'reports a prefix, suffix or word cut in half, and no break the page has a right to',
    reportsOnlyTheBrokenWords,
    BROWSER_TIMEOUT,
  )
})
