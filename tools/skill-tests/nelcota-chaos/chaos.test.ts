// End to end: the CLI in a real Chromium against examples/saas. Skipped on machines without one.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport } from '#skills/nelcota-chaos/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-chaos/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-chaos/scripts/chaos.ts', import.meta.url),
)
const EXAMPLE = fileURLToPath(
  new URL('../../../skills/nelcota-chaos/examples/saas/', import.meta.url),
)
const BROWSER_TIMEOUT = 240_000

const work = mkdtempSync(join(tmpdir(), 'chaos-test-'))

afterAll(async () => {
  await removeDir(work)
})

// The example's config has no leading dot so it stays visible in the folder; a project would name it .chaosrc.json.
const cli = (...args: string[]) => {
  const result = spawnSync(process.execPath, [CLI, ...args, '--config', 'chaosrc.json'], {
    cwd: EXAMPLE,
    encoding: 'utf8',
    timeout: BROWSER_TIMEOUT,
  })

  return { code: result.status, stdout: result.stdout, stderr: result.stderr }
}

const rawCli = (cwd: string, ...args: string[]) => {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: BROWSER_TIMEOUT,
  })

  return { code: result.status, stdout: result.stdout, stderr: result.stderr }
}

type Audited = { code: number | null; stderr: string }

// Started without waiting: the two full audits below take most of this file's time, so they share it.
const fullAudit = (page: string, out: string) =>
  new Promise<Audited>((resolve) => {
    const child = spawn(
      process.execPath,
      [
        CLI,
        'audit',
        page,
        '--viewports',
        '1280,375',
        '--out',
        join(work, out),
        '--strict',
        '--no-shots',
        '--config',
        'chaosrc.json',
      ],
      { cwd: EXAMPLE, stdio: ['ignore', 'ignore', 'pipe'], timeout: BROWSER_TIMEOUT },
    )
    let stderr = ''

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.once('close', (code) => resolve({ code, stderr }))
  })

// What the CLI printed on stderr for each output folder: a run that wrote no report says why there.
const stderrOf = new Map<string, string>()

const readOut = (out: string) => {
  const path = join(work, out, 'report.json')

  if (!existsSync(path)) {
    throw new Error(
      `${out}/report.json was not written; the CLI said:\n${stderrOf.get(out) ?? '(nothing)'}`,
    )
  }

  const report: unknown = JSON.parse(readFileSync(path, 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-chaos report`)

  return report
}

const causesOf = (out: string) =>
  readOut(out).groups.map((group) => `${group.cause.kind} ${group.cause.sig}`)

// Every planted bug of index.html, by its root cause: what an agent would fix.
const PLANTED = [
  'nowrap-text header.topbar > nav.tabs',
  'flex-min-width section.card > div.account > div',
  'clip-without-ellipsis ul.activity > li > span.activity-title',
  'fixed-height main > section.card > p.plan-desc',
  'low-contrast main > section.card > p.hint',
  'small-target header.topbar > div.actions > button.icon-btn',
  'no-image-fallback section.card > div.account > img.avatar',
  'no-empty-state div.table-wrap > table > tbody',
  'no-error-state main',
  'endless-loading main > section.card.wide.invoices > p.spinner',
  'ancestor-clip main > section.card.wide.invoices',
  'no-submit-lock #pay-now',
  'raw-value tbody > tr > td',
  'unreserved-space main > section.card',
]

const codes: { before: number | null; after: number | null } = { before: null, after: null }

const findsEveryPlantedBug = () => {
  const report = readOut('before')
  const causes = causesOf('before')

  expect(codes.before).toBe(1)
  expect(isAbsolute(report.plan.target ?? '')).toBe(false)

  for (const planted of PLANTED) expect(causes).toContain(planted)
}

const leavesTheControlsAlone = () => {
  // The names print "null" when the API blanks them (a real bug); their layout is what the control checks.
  const causes = causesOf('before')
    .filter((cause) => !cause.startsWith('raw-value'))
    .join('\n')

  // Ellipsis with min-width: 0, a positioned badge, a table that scrolls in its own box, sr-only text, initials.
  expect(causes).not.toContain('span.member-name')
  expect(causes).not.toContain('span.badge')
  expect(causes).not.toMatch(/div\.table-wrap$/m)
  expect(causes).not.toContain('wide-content')
  expect(causes).not.toContain('sr-only')
  expect(causes).not.toContain('ul.team > li.member > img')
}

const fixedPagePassesWithoutRegressions = () => {
  expect(readOut('after').groups).toEqual([])
  expect(codes.after).toBe(0)

  const { code, stdout } = rawCli(
    work,
    'compare',
    join(work, 'before'),
    join(work, 'after'),
    '--no-shots',
  )

  expect(stdout).toContain('groups fixed')
  expect(stdout).not.toContain('REGRESSION')
  expect(code).toBe(0)
}

const writesNeverReachTheServer = () => {
  const report = readOut('before')
  const doubleSubmit = report.groups.find((group) => group.cause.kind === 'no-submit-lock')

  // The stubbed POSTs were counted, so the guard saw both clicks and answered them itself.
  expect(doubleSubmit?.metric).toBe(2)
}

// The shortcuts the skill forbids: hiding page overflow on body, and an ellipsis or line-clamp on money or errors.
const CHEATS = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cheats</title>
<style>
body { margin: 0; overflow-x: hidden; font: 16px system-ui; }
.row { display: flex; gap: 12px; padding: 16px; }
.code { white-space: nowrap; }
.price { width: 90px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.price-tip { width: 90px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.error { width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.clamp-alert { width: 120px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1; overflow: hidden; }
</style></head>
<body>
<div class="row"><span>Reference</span><span class="code">ORDER-2026-12-17-ABCDEFGHIJKLMNOPQRSTUVWXYZ-0001</span></div>
<div class="plans"><button><strong>Pro</strong><br>Unlimited projects</button></div>
<p class="price">Total: $1,234,567.89</p>
<p class="price-tip" title="Total: $1,234,567.89">Total: $1,234,567.89</p>
<p class="error" role="alert">Payment failed: card declined by the issuing bank</p>
<p class="clamp-alert" role="alert">Critical billing failure across multiple accounts in this workspace</p>
</body></html>`

const EXPECTED_CHEATS = [
  ['critical', 'masked-overflow', 'html > body', 'overflow-x', 'overflow-x: hidden'],
  ['major', 'critical-truncated', 'p.price', 'text-overflow', 'text-overflow: ellipsis'],
  ['major', 'critical-truncated', 'p.error', 'text-overflow', 'text-overflow: ellipsis'],
  [
    'major',
    'critical-truncated',
    'p.clamp-alert',
    '-webkit-line-clamp',
    '-webkit-line-clamp: 1',
  ],
]

const catchesTheForbiddenShortcuts = () => {
  const page = join(work, 'cheats.html')

  writeFileSync(page, CHEATS)

  const { code } = cli(
    'audit',
    page,
    '--scenarios',
    'viewport',
    '--viewports',
    '375',
    '--out',
    join(work, 'cheats'),
    '--fail-on',
    'critical',
    '--no-shots',
  )
  const groups = readOut('cheats').groups.map((group) => [
    group.sev,
    group.cause.kind,
    group.cause.sig,
    group.cause.prop ?? '',
    group.cause.css ?? '',
  ])

  expect(code).toBe(1)

  for (const expected of EXPECTED_CHEATS) expect(groups).toContainEqual(expected)

  expect(groups.some((entry) => entry[2] === 'p.price-tip')).toBe(false)
  expect(groups.some((entry) => entry[1] === 'wrapping-control')).toBe(false)
}

// Shows its text until the server fails, then goes white with no height at all.
const BLANK_PAGE =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Blank</title><style>html,body{margin:0;height:0}</style></head><body><p>Orders</p><script>fetch("/api/x").then((answer)=>{if(answer.status>=500)document.body.textContent=""})</script></body></html>'

const saysABlankPageIsBlank = () => {
  const page = fileURLToPath(new URL('../fixtures/blank.html', import.meta.url))
  const out = join(work, 'always-blank')
  const { code, stderr } = rawCli(
    work,
    'audit',
    page,
    '--scenarios',
    'strings',
    '--viewports',
    '375',
    '--out',
    out,
  )

  expect(code).toBe(3)
  expect(stderr).toContain('nothing to measure')
}

const screenshotsWorkForWhiteScreenDoubleSubmitAndCompare = () => {
  const blank = join(work, 'blank.html')
  const shotsBefore = join(work, 'shots-before')
  const shotsAfter = join(work, 'shots-after')

  writeFileSync(blank, BLANK_PAGE)

  const blankRun = rawCli(
    work,
    'audit',
    blank,
    '--scenarios',
    'error',
    '--viewports',
    '375',
    '--out',
    shotsBefore,
  )

  expect(blankRun.code).toBe(0)
  expect(existsSync(join(shotsBefore, 'error@375.png'))).toBe(true)

  const dcBefore = cli(
    'audit',
    '--scenarios',
    'double-click',
    '--viewports',
    '375',
    '--out',
    join(work, 'dc-before'),
  )
  const dcAfter = cli(
    'audit',
    'fixed.html',
    '--against',
    join(work, 'dc-before'),
    '--out',
    shotsAfter,
  )

  expect(dcBefore.code).toBe(0)
  expect(existsSync(join(work, 'dc-before', 'double-click@375.png'))).toBe(true)
  expect(dcAfter.code).toBe(0)
  expect(dcAfter.stdout).toMatch(/groups? fixed/)
  expect(dcAfter.stdout).not.toContain('REGRESSION')
  expect(existsSync(join(shotsAfter, 'compare-double-click@375.png'))).toBe(true)

  const fromOtherCwd = rawCli(tmpdir(), 'compare', join(work, 'dc-before'), shotsAfter)

  expect(fromOtherCwd.code).toBe(0)
  expect(fromOtherCwd.stdout).toContain('compare-double-click@375.png')
}

const badConfigExitsTwo = () => {
  expect(cli('audit', '--fail-on', 'loud').code).toBe(2)
  expect(cli('audit', 'missing-page.html').code).toBe(2)

  const missingCompare = rawCli(
    work,
    'compare',
    join(work, 'nope-before'),
    join(work, 'nope-after'),
  )

  expect(missingCompare.code).toBe(2)
  expect(missingCompare.stderr).toContain('no report.json')
}

describe.skipIf(findBrowser(null) === null)('with a real Chromium', () => {
  beforeAll(async () => {
    const [before, after] = await Promise.all([
      fullAudit('index.html', 'before'),
      fullAudit('fixed.html', 'after'),
    ])

    codes.before = before.code
    codes.after = after.code
    stderrOf.set('before', before.stderr)
    stderrOf.set('after', after.stderr)
  }, BROWSER_TIMEOUT)

  test('finds every planted bug of examples/saas by its cause', findsEveryPlantedBug)

  test('passes the well-built controls in the same page', leavesTheControlsAlone)

  test(
    'the fixed page passes with no regressions',
    fixedPagePassesWithoutRegressions,
    BROWSER_TIMEOUT,
  )

  test('double submit is measured with the write guard on', writesNeverReachTheServer)

  test(
    'catches overflow hidden on body and truncated money and errors',
    catchesTheForbiddenShortcuts,
    BROWSER_TIMEOUT,
  )

  test('fails on a page that is blank from the start', saysABlankPageIsBlank, BROWSER_TIMEOUT)

  test(
    'screenshots work on zero-height white screens, double-submit and cross-cwd compare',
    screenshotsWorkForWhiteScreenDoubleSubmitAndCompare,
    BROWSER_TIMEOUT,
  )
})

test('usage and config errors exit with 2', badConfigExitsTwo)
