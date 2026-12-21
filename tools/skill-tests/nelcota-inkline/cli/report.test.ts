import { expect, test } from 'bun:test'

import {
  diffReports,
  diffText,
  hasFailedRun,
  hasRegression,
} from '#skills/nelcota-inkline/scripts/cli/compare.ts'
import {
  buildReport,
  exitCodeOf,
  failedRun,
  fromJson,
  toJson,
  toText,
  type RunReport,
} from '#skills/nelcota-inkline/scripts/cli/report.ts'
import {
  findDeclaration,
  splitValues,
  tokenOf,
  winningDeclaration,
} from '#skills/nelcota-inkline/scripts/cli/rules.ts'
import type { Cluster, Summary } from '#skills/nelcota-inkline/scripts/probe/types.ts'

const summary = (miss: number, warn: number): Summary => ({
  miss,
  warn,
  optical: 0,
  ok: 10,
  ambiguous: 0,
  clusters: miss + warn,
})

const cluster = (sev: Cluster['sev'], prop: string): Cluster => ({
  id: 'C1',
  sev,
  axes: ['label-x'],
  delta: 2,
  n: 1,
  of: 6,
  region: 'aside',
  els: ['span'],
  cause: { el: 'div.footer', sig: 'div.footer', prop, is: '2px', peers: '0px' },
  fix: 'container',
  src: null,
  hint: null,
  key: 4,
})

const run = (miss: number, warn: number, clusters: Cluster[] = []): RunReport => ({
  run: 'desktop',
  vp: '1440x900',
  scale: { base: 4, src: 'tokens' },
  sum: summary(miss, warn),
  clusters,
})

test('the exit code follows the chosen failure level', () => {
  const report = buildReport('page', [run(0, 2)])

  expect(exitCodeOf(report, 'none')).toBe(0)
  expect(exitCodeOf(report, 'miss')).toBe(0)
  expect(exitCodeOf(report, 'warn')).toBe(1)
  expect(exitCodeOf(buildReport('page', [run(1, 0)]), 'miss')).toBe(1)
})

test('a run that could not be audited fails with 3, whatever the level', () => {
  expect(
    exitCodeOf(
      buildReport('page', [failedRun('desktop', '1440x900', 'net::ERR_CONNECTION_REFUSED')]),
      'none',
    ),
  ).toBe(3)
})

test('the JSON for the agent drops internal keys and empty fields', () => {
  const json = toJson(buildReport('page', [run(1, 0, [cluster('miss', 'padding-left')])]))

  expect(json).not.toContain('"key"')
  expect(json).not.toContain('null')
  expect(json).not.toContain('\n')
})

test('a report read back from disk can be compared even when a cluster has no cause', () => {
  const uncaused: Cluster = { ...cluster('miss', 'padding-left'), cause: null }
  const saved = fromJson(toJson(buildReport('page', [run(1, 0, [uncaused])])))
  const after = fromJson(toJson(buildReport('page', [run(1, 0, [uncaused])])))

  expect(saved?.runs[0]?.clusters[0]?.cause).toBeNull()

  if (saved === null || after === null) return

  expect(diffReports(saved, after)[0]?.added).toHaveLength(0)
  expect(fromJson('{"tool":"other"}')).toBeNull()
})

test('compare reports fixed counts and flags a new miss as a regression', () => {
  const before = buildReport('page', [run(2, 0, [cluster('miss', 'padding-left')])])
  const fixed = buildReport('page', [run(0, 0)])
  const traded = buildReport('page', [run(1, 0, [cluster('miss', 'margin-left')])])

  expect(hasRegression(diffReports(before, fixed))).toBe(false)
  expect(diffReports(before, traded)[0]?.added).toHaveLength(1)
  expect(hasRegression(diffReports(before, traded))).toBe(true)
})

test('the token behind a side comes from its slot in the shorthand', () => {
  const padding = { name: 'padding', value: '10px var(--space-4) 10px var(--space-3)' }

  expect(tokenOf(padding, 'padding-left')).toBe('--space-3')
  expect(tokenOf(padding, 'padding-right')).toBe('--space-4')
  expect(
    tokenOf({ name: 'padding', value: 'var(--space-2) var(--space-3)' }, 'padding-left'),
  ).toBe('--space-3')
  expect(tokenOf({ name: 'gap', value: 'var(--space-2)' }, 'column-gap')).toBe('--space-2')
  expect(
    tokenOf({ name: 'border-left', value: '3px solid var(--accent)' }, 'border-left-width'),
  ).toBeNull()
})

test('column-gap reads the second value of gap, and mixed shorthands give no width token', () => {
  expect(tokenOf({ name: 'gap', value: 'var(--space-4) var(--space-2)' }, 'column-gap')).toBe(
    '--space-2',
  )
  expect(
    tokenOf(
      { name: 'border-inline-start', value: '3px solid var(--accent)' },
      'border-left-width',
    ),
  ).toBeNull()
  expect(
    tokenOf({ name: 'padding-inline-start', value: 'var(--space-3)' }, 'padding-left'),
  ).toBe('--space-3')
})

test('values split on spaces but keep functions whole', () => {
  expect(splitValues('calc(var(--spacing) * 3)  8px')).toEqual([
    'calc(var(--spacing) * 3)',
    '8px',
  ])
  expect(splitValues('10px var(--space-4)')).toEqual(['10px', 'var(--space-4)'])
})

test('padding-inline sets left then right in LTR, and swaps in RTL', () => {
  const inline = { name: 'padding-inline', value: 'var(--space-2) var(--space-3)' }

  expect(tokenOf(inline, 'padding-left')).toBe('--space-2')
  expect(tokenOf(inline, 'padding-right')).toBe('--space-3')
  expect(tokenOf(inline, 'padding-left', true)).toBe('--space-3')
  expect(tokenOf(inline, 'padding-right', true)).toBe('--space-2')
  expect(tokenOf({ name: 'padding-inline', value: 'var(--space-2)' }, 'padding-right')).toBe(
    '--space-2',
  )
})

test('calc expressions are not treated as bare tokens, while bare var() with fallback is', () => {
  expect(
    tokenOf({ name: 'padding-left', value: 'calc(var(--spacing) * 2.5)' }, 'padding-left'),
  ).toBeNull()
  expect(
    tokenOf({ name: 'padding', value: '8px calc(var(--spacing) * 3)' }, 'padding-left'),
  ).toBeNull()
  expect(tokenOf({ name: 'padding-left', value: 'var(--space-3, 12px)' }, 'padding-left')).toBe(
    '--space-3',
  )
})

test('declaration order and !important precedence follow the CSS cascade', () => {
  const overridden = findDeclaration(
    [
      { name: 'padding-left', value: '12px' },
      { name: 'padding', value: '16px' },
    ],
    'padding-left',
  )
  const importantRule = {
    selector: '.a',
    origin: 'regular',
    sheetId: null,
    line: 1,
    declarations: [{ name: 'padding-left', value: '12px', important: true }],
  }
  const normalRule = {
    selector: '.b',
    origin: 'regular',
    sheetId: null,
    line: 2,
    declarations: [{ name: 'padding-left', value: '16px' }],
  }
  const wonByRule = winningDeclaration(
    { rules: [importantRule, normalRule], inline: [{ name: 'padding-left', value: '20px' }] },
    'padding-left',
  )
  const wonByInline = winningDeclaration(
    {
      rules: [importantRule],
      inline: [{ name: 'padding-left', value: '20px', important: true }],
    },
    'padding-left',
  )

  expect(overridden).toMatchObject({ name: 'padding', value: '16px' })
  expect(wonByRule?.rule?.selector).toBe('.a')
  expect(wonByInline?.rule).toBeNull()
  expect(wonByInline?.declaration.value).toBe('20px')
})

test('fromJson returns null on corrupted JSON, and toText prints the detected scale', () => {
  expect(fromJson('{broken json')).toBeNull()
  expect(toText(buildReport('page', [run(0, 0)]))).toContain('scale: 4px (tokens)')
})

test('a run that failed or is missing on either side is an error, never a drop to zero', () => {
  const before = buildReport('page', [run(2, 0, [cluster('miss', 'padding-left')])])
  const broken = buildReport('page', [failedRun('desktop', '1440x900', 'answered HTTP 500')])
  const partial = buildReport('page', [])
  const extraAfter = diffReports(partial, before)

  expect(hasFailedRun(diffReports(before, broken))).toBe(true)
  expect(diffText(diffReports(before, broken))).toBe('desktop: error: after: answered HTTP 500')
  expect(diffText(diffReports(before, partial))).toBe('desktop: error: not in the after report')
  expect(hasFailedRun(extraAfter)).toBe(true)
  expect(diffText(extraAfter)).toBe('desktop: error: not in the before report')
})

test('a warn that a fix turns into a miss is a new miss, even when another miss went away', () => {
  const warned = { ...cluster('warn', 'margin-left'), id: 'C2' }
  const before = buildReport('page', [run(1, 1, [cluster('miss', 'padding-left'), warned])])
  const after = buildReport('page', [run(1, 0, [cluster('miss', 'margin-left')])])
  const diffs = diffReports(before, after)

  expect(diffs[0]?.added.map((added) => added.cause?.prop)).toEqual(['margin-left'])
  expect(hasRegression(diffs)).toBe(true)
  expect(diffText(diffs)).toContain('new miss')
})

test('a miss that stays a miss is not new', () => {
  const before = buildReport('page', [run(1, 0, [cluster('miss', 'padding-left')])])

  expect(hasRegression(diffReports(before, before))).toBe(false)
})

test('a width comes from width or inline-size, never from flex-basis', () => {
  const won = winningDeclaration(
    {
      inline: [],
      rules: [
        {
          selector: '.icon',
          origin: 'regular',
          sheetId: null,
          line: 3,
          declarations: [{ name: 'width', value: '18px' }],
        },
        {
          selector: '.nav .icon',
          origin: 'regular',
          sheetId: null,
          line: 9,
          declarations: [{ name: 'flex-basis', value: 'auto' }],
        },
      ],
    },
    'width',
  )

  expect(won?.rule?.selector).toBe('.icon')
  expect(won?.declaration).toEqual({ name: 'width', value: '18px' })
})

test('malformed runs and clusters are rejected before comparison', () => {
  const report = buildReport('test', [failedRun('desktop', '1280x800', 'error')])

  expect(fromJson(JSON.stringify({ ...report, runs: [null] }))).toBeNull()
  expect(
    fromJson(JSON.stringify({ ...report, runs: [{ ...report.runs[0], clusters: [null] }] })),
  ).toBeNull()
})

test('the report explains a warning grouped into a miss', () => {
  const report = buildReport('page', [run(1, 1, [cluster('miss', 'padding')])])

  expect(toText(report)).toContain('Individual warnings')
})
