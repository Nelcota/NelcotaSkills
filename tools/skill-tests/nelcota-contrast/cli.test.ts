import { expect, test } from 'bun:test'

import { parseArgs } from '#skills/nelcota-contrast/scripts/cli/args.ts'
import { causeIn, propsFor } from '#skills/nelcota-contrast/scripts/cli/cause.ts'
import {
  diffReports,
  diffText,
  hasRegression,
} from '#skills/nelcota-contrast/scripts/cli/compare.ts'
import { failureOf, type Finding } from '#skills/nelcota-contrast/scripts/cli/findings.ts'
import { DEFAULT_VIEWPORTS, resolvePlan } from '#skills/nelcota-contrast/scripts/cli/plan.ts'
import {
  buildReport,
  exitCodeOf,
  failedRun,
  sameRun,
  toRunReport,
  toText,
} from '#skills/nelcota-contrast/scripts/cli/report.ts'
import type { Measured } from '#skills/nelcota-contrast/scripts/cli/scan.ts'

test('audit reads its target and flags, in either flag form', () => {
  const parsed = parseArgs([
    'audit',
    'http://localhost:5173',
    '--viewport=1024x768',
    '--scheme',
    'dark',
    '--level',
    'aaa',
    '--max-screens',
    '3',
    '--fail-on',
    'issue',
    '--no-shots',
  ])

  expect(parsed.ok).toBe(true)

  if (!parsed.ok) return

  expect(parsed.value.flags).toMatchObject({
    viewports: ['1024x768'],
    schemes: ['dark'],
    level: 'aaa',
    maxScreens: 3,
    failOn: 'issue',
    shots: false,
  })
})

test('a typo or a bad value stops the run instead of skipping a check', () => {
  expect(parseArgs(['audit', '--scheme', 'sepia']).ok).toBe(false)
  expect(parseArgs(['audit', '--level', 'a']).ok).toBe(false)
  expect(parseArgs(['audit', '--max-screens', '0']).ok).toBe(false)
  expect(parseArgs(['audit', '--fail-on', 'miss']).ok).toBe(false)
  expect(parseArgs(['audit', '--contrast']).ok).toBe(false)
  expect(parseArgs(['lint']).ok).toBe(false)
})

test('with no --scheme the plan audits light, and dark only when the page has one', () => {
  const flags = parseArgs(['audit', 'https://example.test'])

  if (!flags.ok) throw new Error(flags.error)

  const plan = resolvePlan(flags.value.positional, flags.value.flags, process.cwd())

  expect(plan).toMatchObject({
    ok: true,
    value: { schemes: ['light', 'dark'], autoDark: true, viewports: DEFAULT_VIEWPORTS },
  })

  const dark = parseArgs([
    'audit',
    'https://example.test',
    '--scheme',
    'dark',
    '--scheme',
    'dark',
  ])

  if (!dark.ok) throw new Error(dark.error)

  expect(resolvePlan(dark.value.positional, dark.value.flags, process.cwd())).toMatchObject({
    ok: true,
    value: { schemes: ['dark'], autoDark: false },
  })
})

test('a state to open needs to say what shows it, and flags given twice add up in order', () => {
  const planOf = (...args: string[]) => {
    const flags = parseArgs(['audit', 'https://example.test', ...args])

    if (!flags.ok) throw new Error(flags.error)

    return resolvePlan(flags.value.positional, flags.value.flags, process.cwd())
  }

  expect(planOf('--open', '#menu-button').ok).toBe(false)
  expect(planOf('--open', '#a', '--open', '#b', '--expect', '#menu')).toMatchObject({
    ok: true,
    value: { open: ['#a', '#b'], expect: '#menu' },
  })
})

const style = (properties: Array<[string, string]>, important = false) => ({
  cssProperties: properties.map(([name, value]) => ({ name, value, important })),
  styleSheetId: 'sheet-1',
  range: { startLine: 9 },
})

const cssRule = (
  selector: string,
  properties: Array<[string, string]>,
  origin = 'regular',
) => ({
  rule: { selectorList: { text: selector }, origin, style: style(properties) },
})

const sheets = new Map([
  ['sheet-1', { name: 'app.css', offset: 0 }],
  ['inline-1', { name: 'inline <style>', offset: 6 }],
])

test('the cause is the declaration that wins the cascade, with its token and its place', () => {
  const matched = {
    matchedCSSRules: [
      cssRule('p', [['color', '#111111']]),
      cssRule('.card p', [['color', 'var(--text-muted)']]),
    ],
    inherited: [],
  }

  expect(causeIn(matched, propsFor('text', null, false), sheets)).toEqual({
    decl: 'color: var(--text-muted)',
    where: '.card p in app.css:10',
    token: '--text-muted',
  })
})

test('a rule in an inline <style> is placed by its line in the file, not in the tag', () => {
  const inline = cssRule('.meta', [['color', '#999999']])
  const matched = {
    matchedCSSRules: [
      { rule: { ...inline.rule, style: { ...inline.rule.style, styleSheetId: 'inline-1' } } },
    ],
  }

  expect(causeIn(matched, propsFor('text', null, false), sheets)?.where).toBe(
    '.meta in inline <style>:16',
  )
})

test('an inherited color is found on the ancestor that sets it, and browser defaults are named', () => {
  const inherited = {
    matchedCSSRules: [],
    inherited: [{ matchedCSSRules: [cssRule('footer', [['color', 'var(--muted)']])] }],
  }
  const fromBrowser = {
    matchedCSSRules: [
      cssRule('input', [['border-bottom-color', 'rgb(118, 118, 118)']], 'user-agent'),
    ],
  }

  expect(causeIn(inherited, propsFor('text', null, false), sheets)?.where).toBe(
    'footer in app.css:10',
  )
  expect(causeIn(fromBrowser, propsFor('field', 'bottom', false), sheets)?.where).toBe(
    'the browser default style',
  )
})

test('a border shorthand with a token wins over the browser default longhand', () => {
  const matched = {
    matchedCSSRules: [
      cssRule('input', [['border-top-color', 'rgb(118, 118, 118)']], 'user-agent'),
      cssRule('.field', [['border', '1px solid var(--line)']]),
    ],
  }

  expect(causeIn(matched, propsFor('field', 'top', false), sheets)).toMatchObject({
    decl: 'border: 1px solid var(--line)',
    token: '--line',
  })
})

test('gradient text is caused by its background, not by its transparent color', () => {
  const matched = {
    matchedCSSRules: [
      cssRule('.title', [
        ['color', 'transparent'],
        ['background-image', 'linear-gradient(#eee, #ddd)'],
      ]),
    ],
  }

  expect(causeIn(matched, propsFor('text', null, true), sheets)?.decl).toStartWith(
    'background-image',
  )
})

const white = { r: 255, g: 255, b: 255 }

const measuredText = (worst: number, median: number, varied: boolean): Measured => ({
  key: 1,
  kind: 'text',
  sel: 'p',
  need: 4.5,
  aa: 4.5,
  paint: { r: 119, g: 119, b: 119, a: 1 },
  fade: null,
  samples: { ratios: [worst], backgrounds: [white], inks: [] },
  text: {
    worst,
    low: worst - 1,
    median,
    below: varied ? 0.05 : 1,
    varied,
    background: white,
    darkest: white,
    lightest: white,
    ink: white,
  },
  edge: null,
})

test('a failing flat text is an issue, a few letters on a light patch of an image a warning', () => {
  expect(failureOf(measuredText(4.47, 4.47, false))).toMatchObject({
    rule: 'text',
    sev: 'issue',
  })
  expect(failureOf(measuredText(4.6, 4.6, false))).toBeNull()
  expect(failureOf(measuredText(5, 9, true))).toMatchObject({
    rule: 'text-on-image',
    sev: 'warn',
    ratio: 4,
  })
})

const ASKED = { level: 'aa' as const, scope: 'body', maxScreens: 8, open: [], expect: null }

const finding = (rule: Finding['rule'], cause: string): Finding => ({
  id: 'F1',
  rule,
  sev: 'issue',
  wcag: '1.4.3',
  n: 1,
  els: ['p'],
  ratio: 2.5,
  need: 4.5,
  fg: '#aaaaaa',
  bg: ['#ffffff'],
  cause,
  fix: 'fix it',
})

const run = (findings: Finding[]) =>
  toRunReport(
    { run: 'desktop', vp: '1280x800', scheme: 'light' },
    { checked: 10, unseen: 0, screens: 1 },
    findings,
  )

test('compare counts per run and names any finding the fix created', () => {
  const before = buildReport('page', ASKED, [
    run([finding('text', 'color: var(--muted) in p')]),
  ])
  const after = buildReport('page', ASKED, [
    run([finding('icon', 'color: var(--icon) in .button')]),
  ])
  const diffs = diffReports(before, after)

  expect(diffText(diffs)).toBe('desktop: issue 1 → 1 · warn 0 → 0\n  new issue icon: p')
  expect(hasRegression(diffs)).toBe(true)
  expect(hasRegression(diffReports(before, before))).toBe(false)
})

test('a failed run is exit 3 whatever was found, and a skipped dark run says so', () => {
  const name = { run: 'desktop-dark', vp: '1280x800', scheme: 'dark' as const }
  const failed = buildReport('page', ASKED, [failedRun(name, 'boom')])
  const same = buildReport('page', ASKED, [run([]), sameRun(name)])

  expect(exitCodeOf(failed, null)).toBe(3)
  expect(exitCodeOf(same, 'warn')).toBe(0)
  expect(exitCodeOf(buildReport('page', ASKED, [run([finding('text', 'x')])]), 'issue')).toBe(1)
  expect(toText(same)).toContain('desktop-dark 1280x800: looks the same as light, skipped')
})
