// End to end: the CLI in a real Chromium against examples/. Skipped on machines without one.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { fromJson } from '#skills/nelcota-inkline/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-inkline/scripts/kit/browser.ts'
import type { Cluster } from '#skills/nelcota-inkline/scripts/probe/types.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-inkline/scripts/inkline.ts', import.meta.url),
)
const EXAMPLES = fileURLToPath(
  new URL('../../../skills/nelcota-inkline/examples/', import.meta.url),
)
const BROWSER_TIMEOUT = 90_000

const work = mkdtempSync(join(tmpdir(), 'inkline-test-'))

const cli = (...args: string[]) => {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: work,
    encoding: 'utf8',
    timeout: BROWSER_TIMEOUT,
  })

  return { code: result.status, stdout: result.stdout, stderr: result.stderr }
}

const audit = (example: string, out: string, ...flags: string[]) => {
  const result = cli('audit', join(EXAMPLES, example), '--out', out, ...flags)
  const report = fromJson(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (report === null) throw new Error(`${out}/report.json is not an inkline report`)

  return { ...result, report, clusters: report.runs[0]?.clusters ?? [] }
}

const causeOf = (cluster: Cluster) =>
  `${cluster.cause?.sig ?? '?'} ${cluster.cause?.prop ?? '?'}`

const findsEveryPlantedError = () => {
  const { code, clusters } = audit('saas.html', 'broken', '--fail-on-miss')
  const causes = clusters.filter((cluster) => cluster.sev === 'miss').map(causeOf)

  expect(code).toBe(1)
  expect(causes.sort()).toEqual(
    [
      'a.nav-item border-left-width',
      'div.sidebar-footer padding-left',
      'div.user align-items',
      'span.badge margin-right',
      'span.nav-icon width',
      'th padding-left',
    ].sort(),
  )
}

const tracesCulpritsToRules = () => {
  const { clusters } = audit('saas.html', 'traced', '--no-shots')
  const active = clusters.find((cluster) => cluster.cause?.prop === 'border-left-width')
  const header = clusters.find((cluster) => cluster.cause?.sig === 'th')

  expect(active?.cause).toMatchObject({
    rule: '.nav-item.is-active',
    css: 'border-left: 3px solid var(--accent)',
    offScale: true,
  })
  expect(active?.cause?.at).toMatch(/saas\.html:\d+$/)
  expect(active?.fix).toBe('component')
  expect(header?.cause).toMatchObject({ is: '12px', peers: '16px', token: '--space-3' })
  expect(header?.n).toBe(3)
}

const touches = (cluster: Cluster, text: string) => cluster.els.some((el) => el.includes(text))

const keepsControlsClean = () => {
  const { clusters } = audit('saas.html', 'controls', '--no-shots')

  expect(clusters.some((cluster) => touches(cluster, 'setting'))).toBe(false)
  expect(clusters.find((cluster) => touches(cluster, 'button.play'))?.sev).toBe('optical')
}

const fixedScreenPasses = () => {
  const fixed = audit('saas-fixed.html', 'fixed', '--strict')

  expect(fixed.code).toBe(0)
  expect(fixed.report.total).toMatchObject({ miss: 0, warn: 0 })

  audit('saas.html', 'before')

  const compared = cli('compare', 'before', 'fixed')

  expect(compared.code).toBe(0)
  expect(compared.stdout).toContain('desktop: miss 12 → 0 · warn 1 → 0')
  expect(existsSync(join(work, 'fixed', 'compare-desktop.png'))).toBe(true)
}

const runsEveryBreakpointAndScenario = () => {
  const config = {
    breakpoints: { desktop: 1440, mobile: 390 },
    scenarios: [{ name: 'hover', steps: [{ hover: "a[href='#tasks']" }] }],
  }

  writeFileSync(join(work, 'multi.json'), JSON.stringify(config))

  const { code, report } = audit(
    'saas-fixed.html',
    'multi',
    '--config',
    'multi.json',
    '--no-shots',
  )

  expect(code).toBe(0)
  expect(report.runs.map((entry) => entry.run)).toEqual([
    'desktop',
    'hover@desktop',
    'mobile',
    'hover@mobile',
  ])
}

describe.skipIf(findBrowser(null) === null)('inkline in a real browser', () => {
  test(
    'finds every planted error as one cluster with its culprit style, and exits 1 with --fail-on-miss',
    findsEveryPlantedError,
    BROWSER_TIMEOUT,
  )

  test('traces culprits to their CSS rule and file', tracesCulpritsToRules, BROWSER_TIMEOUT)

  test(
    'keeps the controls clean: the settings list passes and the play icon is optical, not a miss',
    keepsControlsClean,
    BROWSER_TIMEOUT,
  )

  test(
    'the fixed screen has no miss and no warn, exits 0, and compare shows the drop',
    fixedScreenPasses,
    BROWSER_TIMEOUT,
  )

  test(
    'every configured breakpoint and scenario runs',
    runsEveryBreakpointAndScenario,
    BROWSER_TIMEOUT,
  )
})

test('usage and config errors exit 2 without opening a browser', () => {
  writeFileSync(join(work, 'bad.json'), '{ "breakpoints": 5 }')

  const badConfig = cli('audit', join(EXAMPLES, 'saas.html'), '--config', 'bad.json')

  expect(cli('audit', '--bogus').code).toBe(2)
  expect(cli('audit', 'missing-file.html').code).toBe(2)
  expect(badConfig.code).toBe(2)
  expect(badConfig.stderr).toContain('breakpoints must be an object')
})

afterAll(async () => {
  await removeDir(work)
})
