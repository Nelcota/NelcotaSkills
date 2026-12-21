// The plan with an earlier report, routes, bounds on seed and wait, and the screenshot file names.

import { expect, test } from 'bun:test'

import { parseArgs } from '#skills/nelcota-chaos/scripts/cli/args.ts'
import { parseConfig } from '#skills/nelcota-chaos/scripts/cli/config.ts'
import { fileStem } from '#skills/nelcota-chaos/scripts/cli/names.ts'
import { recordOf, resolvePlan } from '#skills/nelcota-chaos/scripts/cli/plan.ts'

const flagsOf = (...args: string[]) => {
  const parsed = parseArgs(['audit', ...args])

  if (!parsed.ok) throw new Error(parsed.error)

  return parsed.value
}

const configured = () => {
  const config = parseConfig(
    {
      url: 'http://localhost:5173',
      viewports: [1280, 375],
      scenarios: ['content'],
      seed: 1,
      ignore: ['.chart'],
    },
    process.cwd(),
  )

  if (!config.ok) throw new Error(config.error)

  return config.value
}

const EARLIER = {
  plan: {
    target: 'http://localhost:5173',
    routes: [''],
    viewports: ['320'],
    scenarios: ['baseline', 'strings'],
    seed: 7,
    ignore: ['.chart', '.ad'],
  },
  shotRuns: [],
}

// --against repeats the earlier plan even when .chaosrc.json says otherwise: a re-audit must measure the same runs.
const againstRepeatsThePlanOverTheConfig = () => {
  const config = configured()
  const plan = resolvePlan(
    [],
    flagsOf('--against', 'before', '--out', 'after').flags,
    config,
    EARLIER,
  )
  const added = resolvePlan(
    [],
    flagsOf('--against', 'before', '--out', 'after', '--ignore', '.x').flags,
    config,
    EARLIER,
  )
  const first = resolvePlan([], flagsOf('--ignore', '.x').flags, config, null)

  expect(plan.ok && plan.value).toMatchObject({
    viewports: [{ width: 320, height: 740 }],
    scenarios: ['baseline', 'strings'],
    seed: 7,
    ignore: ['.chart', '.ad'],
  })
  expect(added.ok && added.value.ignore).toEqual(['.chart', '.ad', '.x'])
  expect(first.ok && first.value).toMatchObject({
    seed: 1,
    ignore: ['.chart', '.x'],
    viewports: [
      { width: 1280, height: 800 },
      { width: 375, height: 740 },
    ],
  })
}

// Writing the re-audit over the report it compares with would compare the new report with itself.
const againstNeedsAnotherFolder = () => {
  const config = parseConfig({ url: 'http://localhost:5173' }, process.cwd())

  if (!config.ok) throw new Error(config.error)

  const same = resolvePlan([], flagsOf('--against', '.chaos').flags, config.value, null)
  const spelled = resolvePlan(
    [],
    flagsOf('--against', './.chaos/', '--out', '.chaos').flags,
    config.value,
    null,
  )

  expect(same.ok).toBe(false)
  expect(same.ok ? '' : same.error).toContain('--against and --out are the same folder')
  expect(spelled.ok).toBe(false)
  expect(
    resolvePlan(
      [],
      flagsOf('--against', '.chaos', '--out', '.chaos/after').flags,
      config.value,
      null,
    ).ok,
  ).toBe(true)
}

const routesArePaths = () => {
  const config = parseConfig({ url: 'http://localhost:5173/app/' }, process.cwd())

  if (!config.ok) throw new Error(config.error)

  expect(
    resolvePlan([], flagsOf('--routes', '/billing,users').flags, config.value, null).ok,
  ).toBe(true)
  expect(
    resolvePlan([], flagsOf('--routes', 'https://other.example/x').flags, config.value, null)
      .ok,
  ).toBe(false)
  expect(
    resolvePlan([], flagsOf('--routes', '//other.example/x').flags, config.value, null).ok,
  ).toBe(false)
  expect(
    resolvePlan([], flagsOf().flags, { ...config.value, routes: ['javascript:alert(1)'] }, null)
      .ok,
  ).toBe(false)
}

// The content's random source keeps 32 bits: a larger seed would repeat a smaller one. A wait has a sane ceiling.
const seedAndWaitHaveBounds = () => {
  expect(flagsOf('--seed', '4294967295').flags.seed).toBe(4_294_967_295)
  expect(parseArgs(['audit', '--seed', '4294967296']).ok).toBe(false)
  expect(parseConfig({ seed: 4_294_967_296 }, '/app').ok).toBe(false)
  expect(parseConfig({ seed: 4_294_967_295 }, '/app').ok).toBe(true)
  expect(parseConfig({ steps: [{ wait: -5 }] }, '/app').ok).toBe(false)
  expect(parseConfig({ steps: [{ wait: 1e12 }] }, '/app').ok).toBe(false)
  expect(parseConfig({ steps: [{ wait: 60_000 }] }, '/app').ok).toBe(true)
}

const screenshotNamesStayApart = () => {
  const names = [
    'baseline@375 /a/b',
    'baseline@375 /a-b',
    'baseline@375 /users?tab=1',
    'baseline@375 /users#tab=1',
  ]
  const stems = names.map(fileStem)

  expect(new Set(stems).size).toBe(names.length)
  expect(stems.every((stem) => /^[\w@.-]+$/.test(stem))).toBe(true)
  expect(fileStem('baseline@375')).toBe('baseline@375')
  expect(fileStem('strings@1280x720')).toBe('strings@1280x720')
}

test(
  '--against repeats the earlier plan over what the config says now',
  againstRepeatsThePlanOverTheConfig,
)

test('--against and --out must be different folders', againstNeedsAnotherFolder)

test('routes are paths on the audited site, never another site', routesArePaths)

test('the seed fits 32 bits and a wait step has a ceiling', seedAndWaitHaveBounds)

test('runs on different routes never share a screenshot file', screenshotNamesStayApart)

test('a replay cannot silently drop the selectors or steps of the baseline', () => {
  const flags = flagsOf().flags
  const config = configured()
  const first = resolvePlan(
    [],
    flags,
    { ...config, steps: [{ click: '#open' }], clicks: ['#send'], overlays: ['#dialog'] },
    null,
  )

  if (!first.ok) throw new Error(first.error)

  const previous = { plan: recordOf(first.value, 'http://localhost:5173'), shotRuns: [] }
  const replay = resolvePlan([], flags, config, previous)

  expect(replay.ok).toBe(false)

  if (!replay.ok) expect(replay.error).toContain('--config')
})
