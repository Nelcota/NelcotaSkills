import { expect, test } from 'bun:test'

import { buildReport as chaosReport } from '#skills/nelcota-chaos/scripts/cli/merge.ts'
import { isReport as isChaos } from '#skills/nelcota-chaos/scripts/cli/report.ts'
import {
  buildReport as contrastReport,
  failedRun as contrastRun,
  isReport as isContrast,
} from '#skills/nelcota-contrast/scripts/cli/report.ts'
import {
  buildReport as focusReport,
  failedRun as focusRun,
  isReport as isFocus,
} from '#skills/nelcota-focus/scripts/cli/report.ts'
import {
  buildReport as formsReport,
  failedRun as formsRun,
  isReport as isForms,
} from '#skills/nelcota-forms/scripts/cli/report.ts'
import {
  buildReport as inklineReport,
  failedRun as inklineRun,
  isReport as isInkline,
} from '#skills/nelcota-inkline/scripts/cli/report.ts'
import {
  buildReport as typesReport,
  isReport as isTypes,
} from '#skills/nelcota-types/scripts/cli/report.ts'

const vp = '1280x800'
const run = 'desktop'
const error = 'page unavailable'
const target = 'index.html'
const checks = [isChaos, isContrast, isFocus, isForms, isInkline, isTypes]
const reports = [
  chaosReport(
    [
      {
        name: 'baseline@1280',
        scenario: 'baseline',
        place: '@1280',
        vp,
        groups: [],
        shot: null,
        capped: false,
        error,
        skipped: null,
        snapshot: null,
      },
    ],
    new Map(),
    { target, routes: [''], viewports: ['1280'], scenarios: ['baseline'], seed: 1, ignore: [] },
    target,
  ),
  contrastReport(
    target,
    { level: 'aa', scope: 'body', maxScreens: 4, open: [], expect: null },
    [contrastRun({ run, vp, scheme: 'light' }, error)],
  ),
  focusReport(
    target,
    { scope: 'body', maxStops: 80, openers: true, opener: [], activate: true },
    [focusRun(run, vp, error)],
  ),
  formsReport(target, [formsRun(run, vp, error)]),
  inklineReport(target, [inklineRun(run, vp, error)]),
  typesReport({
    typescript: { api: 'native', version: '7.0.2' },
    tsconfig: 'tsconfig.json',
    files: 1,
    skipped: { tests: 0, generated: 0 },
    errors: 0,
    missingFlags: [],
    findings: [],
    dependencies: [],
  }),
]

for (const [index, report] of reports.entries()) {
  test(`${report.tool} reports are recognized only by their own reader`, () => {
    expect(checks.map((check) => check(report))).toEqual(
      checks.map((_, position) => position === index),
    )
    expect(checks.some((check) => check({ ...report, runs: [null], findings: [null] }))).toBe(
      false,
    )
  })
}
