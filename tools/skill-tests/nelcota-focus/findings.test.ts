import { expect, test } from 'bun:test'

import {
  diffReports,
  hasFailedRun,
  hasRegression,
} from '#skills/nelcota-focus/scripts/cli/compare.ts'
import { groupFindings } from '#skills/nelcota-focus/scripts/cli/findings.ts'
import {
  backwardPairs,
  stopObservations,
  walkObservations,
} from '#skills/nelcota-focus/scripts/cli/observe.ts'
import {
  buildReport,
  exitCodeOf,
  failedRun,
  toRunReport,
} from '#skills/nelcota-focus/scripts/cli/report.ts'
import type { Stop } from '#skills/nelcota-focus/scripts/cli/walk.ts'
import { isReadBefore } from '#skills/nelcota-focus/scripts/probe/geometry.ts'

const ASKED = { scope: 'body', maxStops: 200, openers: true, opener: [], activate: true }

const stop = (n: number, x: number, y: number, extra: Partial<Stop> = {}): Stop => {
  const box = { x, y, w: 80, h: 30 }

  return {
    key: n,
    n,
    sel: `#s${String(n)}`,
    tag: 'button',
    tabindex: 0,
    box,
    mark: box,
    clip: box,
    vis: 'shown',
    cover: null,
    side: null,
    ringClip: null,
    ring: 'shown',
    name: `Stop ${String(n)}`,
    role: 'button',
    ...extra,
  }
}

test('a box is read before another when it is to its left on the line, or above it', () => {
  const here = { x: 200, y: 100, w: 80, h: 30 }

  expect(isReadBefore(here, { x: 50, y: 105, w: 80, h: 30 })).toBe(true)
  expect(isReadBefore(here, { x: 400, y: 105, w: 80, h: 30 })).toBe(false)
  expect(isReadBefore(here, { x: 900, y: 10, w: 80, h: 30 })).toBe(true)
  expect(isReadBefore(here, { x: 0, y: 300, w: 80, h: 30 })).toBe(false)
})

test('only visible stops form backward pairs: a jump into a hidden drawer is reported as hidden, not as order', () => {
  const stops = [
    stop(1, 300, 10),
    stop(2, 100, 10),
    stop(3, -280, 10, { vis: 'offscreen' }),
    stop(4, 400, 200),
  ]

  expect(backwardPairs(stops).map((pair) => [pair.from.n, pair.to.n])).toEqual([[1, 2]])
})

test('a stop becomes the observations its state calls for', () => {
  expect(stopObservations(stop(1, 0, 0, { ring: 'none' }), ':focus { outline: none }')).toEqual(
    [{ rule: 'no-ring', sel: '#s1', cause: ':focus { outline: none }' }],
  )
  expect(
    stopObservations(stop(1, 0, 0, { vis: 'covered', ring: 'none', cover: '.bar' }), null).map(
      (seen) => seen.rule,
    ),
  ).toEqual(['obscured'])
  expect(stopObservations(stop(1, 0, 0, { vis: 'partly', cover: '.bar' }), null)).toEqual([
    { rule: 'obscured', sel: '#s1', cause: '.bar', sev: 'warn' },
  ])
  expect(stopObservations(stop(1, 0, 0, { vis: 'hidden', ring: 'shown' }), null)).toEqual([])
  expect(
    stopObservations(stop(1, 0, 0, { vis: 'hidden', ring: 'none' }), null).map(
      (seen) => seen.rule,
    ),
  ).toEqual(['hidden-focus'])
  expect(stopObservations(stop(1, 0, 0, { name: '' }), null).map((seen) => seen.rule)).toEqual([
    'no-name',
  ])
  expect(stopObservations(stop(1, 0, 0, { name: '', role: 'presentation' }), null)).toEqual([])
})

test('a walk that cycles among a few stops is a trap on each of them', () => {
  const walk = {
    stops: [stop(1, 0, 0), stop(2, 100, 0), stop(3, 200, 0)],
    ending: 'trap' as const,
    loopFrom: 1,
  }
  const rules = walkObservations(walk, new Map(), [], new Map()).map(
    (seen) => `${seen.rule} ${seen.sel}`,
  )

  expect(rules).toEqual(['trap #s2', 'trap #s3'])
})

test('one cause is one finding however many elements it touches, worst first', () => {
  const findings = groupFindings([
    { rule: 'order', sel: '#a → #b', cause: '.row { order: 2 }' },
    { rule: 'no-ring', sel: '#a', cause: ':focus { outline: none }' },
    { rule: 'no-ring', sel: '#b', cause: ':focus { outline: none }' },
    { rule: 'no-name', sel: '#c', cause: null },
    { rule: 'no-name', sel: '#d', cause: null },
  ])

  expect(
    findings.map((finding) => `${finding.id} ${finding.rule} ${String(finding.n)}`),
  ).toEqual(['F1 no-ring 2', 'F2 no-name 1', 'F3 no-name 1', 'F4 order 1'])
  expect(findings[0]?.wcag).toBe('2.4.7')
})

test('exit codes: a failed run is 3, findings over --fail-on are 1', () => {
  const findings = groupFindings([{ rule: 'order', sel: '#a → #b', cause: null }])
  const report = buildReport('page', ASKED, [
    toRunReport('desktop', '1280x800', { stops: 4, ending: 'complete' }, findings),
  ])

  expect(exitCodeOf(report, null)).toBe(0)
  expect(exitCodeOf(report, 'issue')).toBe(0)
  expect(exitCodeOf(report, 'warn')).toBe(1)
  expect(
    exitCodeOf(buildReport('page', ASKED, [failedRun('desktop', '1280x800', 'boom')]), 'none'),
  ).toBe(3)
})

test('compare flags a finding the fix created and a run that failed', () => {
  const before = buildReport('page', ASKED, [
    toRunReport(
      'desktop',
      '1280x800',
      { stops: 4, ending: 'complete' },
      groupFindings([{ rule: 'no-name', sel: '#c', cause: null }]),
    ),
  ])
  const after = buildReport('page', ASKED, [
    toRunReport(
      'desktop',
      '1280x800',
      { stops: 4, ending: 'complete' },
      groupFindings([{ rule: 'no-ring', sel: '#c', cause: null }]),
    ),
  ])
  const diffs = diffReports(before, after)

  expect(hasRegression(diffs)).toBe(true)
  expect(hasRegression(diffReports(after, after))).toBe(false)
  expect(
    hasFailedRun(
      diffReports(
        before,
        buildReport('page', ASKED, [failedRun('desktop', '1280x800', 'boom')]),
      ),
    ),
  ).toBe(true)
})

test('the page scrolled sideways and an outline cut by its container are their own findings', () => {
  const rules = (extra: Partial<Stop>) =>
    stopObservations(stop(1, 0, 0, extra), null).map((seen) => seen.rule)

  expect(rules({ side: 'main reaches 420px in a 390px viewport' })).toEqual(['sideways'])
  expect(rules({ ringClip: 'div.seg (overflow: hidden) cuts the outline' })).toEqual([
    'clipped-ring',
  ])
  expect(
    rules({ ring: 'none', ringClip: 'div.seg (overflow: hidden) cuts the outline' }),
  ).toEqual(['clipped-ring'])
})

test('a stop a sticky header covers only on the way back is obscured, once', () => {
  const walk = {
    stops: [stop(1, 0, 0), stop(2, 0, 100), stop(3, 0, 200, { vis: 'partly', cover: '.top' })],
    ending: 'complete' as const,
    loopFrom: -1,
  }
  const back = new Map([
    [
      2,
      stop(2, 0, 100, { vis: 'covered', cover: 'header.top (position: sticky, 129px tall)' }),
    ],
    [3, stop(3, 0, 200, { vis: 'covered', cover: '.top' })],
  ])
  const obscured = walkObservations(walk, new Map(), [], back).filter(
    (seen) => seen.rule === 'obscured',
  )

  expect(obscured).toEqual([
    {
      rule: 'obscured',
      sel: '#s2',
      cause: 'header.top (position: sticky, 129px tall), going back with Shift+Tab',
    },
    { rule: 'obscured', sel: '#s3', cause: '.top', sev: 'warn' },
  ])
})

test('the same cause on sibling copies is one finding that counts every element', () => {
  const findings = groupFindings([
    {
      rule: 'hidden-focus',
      sel: 'div.answer > p > a',
      cause: 'div.q:nth-of-type(1) > div.answer (overflow: hidden, 0px tall)',
    },
    {
      rule: 'hidden-focus',
      sel: 'div.answer > p > a',
      cause: 'div.q:nth-of-type(2) > div.answer (overflow: hidden, 0px tall)',
    },
    {
      rule: 'hidden-focus',
      sel: 'div.answer > p > a',
      cause: 'div.q:nth-of-type(3) > div.answer (overflow: hidden, 0px tall)',
    },
  ])

  expect(findings.map((finding) => [finding.n, finding.cause])).toEqual([
    [3, 'div.q > div.answer (overflow: hidden, 0px tall)'],
  ])
})
