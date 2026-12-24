// The CLI without a browser: flags, config, the scenario plan and its execution order, the network patterns of each
// mode, bounded concurrency and the in-page snippet.

import { expect, test } from 'bun:test'
import { Script } from 'node:vm'

import { parseArgs } from '#skills/nelcota-chaos/scripts/cli/args.ts'
import { parseConfig } from '#skills/nelcota-chaos/scripts/cli/config.ts'
import { patternsFor } from '#skills/nelcota-chaos/scripts/cli/network.ts'
import {
  parseViewport,
  resolvePlan,
  viewportName,
} from '#skills/nelcota-chaos/scripts/cli/plan.ts'
import { forEachLimited } from '#skills/nelcota-chaos/scripts/cli/rules.ts'
import {
  executionOrder,
  expandScenarios,
  SCENARIOS,
} from '#skills/nelcota-chaos/scripts/cli/scenarios.ts'
import { buildSnippet } from '#skills/nelcota-chaos/scripts/cli/snippet.ts'

const flagsOf = (...args: string[]) => {
  const parsed = parseArgs(['audit', ...args])

  if (!parsed.ok) throw new Error(parsed.error)

  return parsed.value
}

const parsesFlags = () => {
  const { positional, flags } = flagsOf(
    'http://localhost:3000',
    '--viewports',
    '1280,375',
    '--strict',
    '--seed=7',
    '--ignore',
    '.chart',
    '--no-shots',
  )

  expect(positional).toEqual(['http://localhost:3000'])
  expect(flags).toMatchObject({
    viewports: ['1280', '375'],
    failOn: 'major',
    seed: 7,
    ignore: ['.chart'],
    shots: false,
  })
  expect(parseArgs(['audit', '--fail-on', 'everything']).ok).toBe(false)
  expect(parseArgs(['audit', '--viewports']).ok).toBe(false)
  expect(parseArgs(['audit', '--nope']).ok).toBe(false)
  expect(parseArgs(['launch']).ok).toBe(false)
}

const seedIsDigitsOnly = () => {
  expect(flagsOf('--seed=0').flags.seed).toBe(0)
  expect(parseArgs(['audit', '--seed=']).ok).toBe(false)
  expect(parseArgs(['audit', '--seed', ' ']).ok).toBe(false)
  expect(parseArgs(['audit', '--seed=1e3']).ok).toBe(false)
  expect(parseArgs(['audit', '--seed=-1']).ok).toBe(false)
  expect(parseArgs(['audit', '--seed=99999999999999999999']).ok).toBe(false)
}

const validatesConfig = () => {
  const config = parseConfig(
    {
      $schema: './x.json',
      url: 'http://localhost:5173',
      viewports: [1280, '375x812'],
      clicks: ['#save'],
      steps: [{ click: '#menu' }, { wait: 300 }],
    },
    '/app',
  )

  expect(config.ok && config.value).toMatchObject({
    viewports: ['1280', '375x812'],
    clicks: ['#save'],
    steps: [{ click: '#menu' }, { wait: 300 }],
    dir: '/app',
  })
  expect(parseConfig({ viewport: [1280] }, '/app').ok).toBe(false)
  expect(parseConfig({ steps: [{ click: '#a', wait: 2 }] }, '/app').ok).toBe(false)
  expect(parseConfig({ steps: [{ wait: '2s' }] }, '/app').ok).toBe(false)
}

const plansScenarios = () => {
  expect(expandScenarios([], false)).toEqual({
    ok: true,
    value: [
      'baseline',
      'strings',
      'i18n',
      'media',
      'density',
      'empty',
      'empty-fields',
      'slow',
      'error',
      'offline',
      'zoom',
      'overlays',
      'jumps',
    ],
  })
  expect(expandScenarios(['network'], true)).toEqual({
    ok: true,
    value: ['baseline', 'empty', 'empty-fields', 'slow', 'error', 'offline', 'double-click'],
  })
  expect(expandScenarios(['zoom'], false)).toEqual({ ok: true, value: ['baseline', 'zoom'] })
  expect(expandScenarios(['chaos-monkey'], false).ok).toBe(false)
}

const plansViewports = () => {
  expect(parseViewport('375')).toEqual({ ok: true, value: { width: 375, height: 740 } })
  expect(parseViewport('1280x720')).toEqual({ ok: true, value: { width: 1280, height: 720 } })
  expect(parseViewport('wide').ok).toBe(false)
  expect(parseViewport('4096x4096').ok).toBe(true)
  expect(parseViewport('1280x0').ok).toBe(false)
  expect(parseViewport('1280x150').ok).toBe(false)
  expect(parseViewport('1280x5000').ok).toBe(false)
  expect(parseViewport('5000').ok).toBe(false)
  expect(viewportName({ width: 1280, height: 800 })).toBe('1280')
  expect(viewportName({ width: 1280, height: 720 })).toBe('1280x720')
}

const flagsWinOverConfigAndPreviousReport = () => {
  const config = parseConfig(
    { url: 'http://localhost:5173', viewports: [768], seed: 3 },
    process.cwd(),
  )

  if (!config.ok) throw new Error(config.error)

  const previous = {
    plan: {
      target: 'http://old',
      routes: ['/a'],
      viewports: ['320'],
      scenarios: ['zoom'],
      seed: 9,
      ignore: ['.ad'],
    },
    shotRuns: ['zoom@320'],
  }
  const plan = resolvePlan([], flagsOf('--viewports', '1024').flags, config.value, previous)

  expect(plan.ok && plan.value).toMatchObject({
    target: 'http://old',
    viewports: [{ width: 1024, height: 800 }],
    seed: 9,
    routes: ['/a'],
    scenarios: ['baseline', 'zoom'],
    ignore: ['.ad'],
    shotRuns: ['zoom@320'],
  })
  expect(resolvePlan([], flagsOf().flags, { ...config.value, url: null }, null).ok).toBe(false)
}

// The baseline loads the page, the undoable content scenarios reuse it, then the ones that leave it changed or
// need their own load, each group in catalog order.
const runsReusablePagesFirst = () => {
  expect(executionOrder(SCENARIOS.map((item) => item.name))).toEqual([
    'baseline',
    'strings',
    'i18n',
    'density',
    'zoom',
    'overlays',
    'double-click',
    'media',
    'empty',
    'empty-fields',
    'slow',
    'error',
    'offline',
    'jumps',
  ])
  expect(executionOrder(['baseline', 'media', 'zoom'])).toEqual(['baseline', 'zoom', 'media'])
}

const stagesOf = (mode: Parameters<typeof patternsFor>[0], allowWrites: boolean) =>
  patternsFor(mode, allowWrites).map((item) => `${item.requestStage} ${item.resourceType}`)

const pausesOnlyWhatTheModeNeeds = () => {
  const guarded = stagesOf('none', false)

  expect(guarded).toContain('Request Fetch')
  expect(guarded).toContain('Request Document')
  expect(guarded).not.toContain('Request Image')
  expect(guarded.some((stage) => stage.startsWith('Response'))).toBe(false)
  expect(stagesOf('none', true)).toEqual([])
  expect(stagesOf('media', true)).toEqual(['Request Image'])
  expect(stagesOf('empty', true)).toEqual(['Response XHR', 'Response Fetch'])
  expect(stagesOf('offline', true)).toEqual(['Request XHR', 'Request Fetch'])
}

const runsAtMostLimitAtATime = async () => {
  const done: number[] = []
  let running = 0
  let peak = 0

  await forEachLimited([1, 2, 3, 4, 5, 6, 7], 3, async (item) => {
    running += 1
    peak = Math.max(peak, running)
    await new Promise((resolve) => setTimeout(resolve, 5))
    done.push(item)
    running -= 1
  })

  expect(peak).toBe(3)
  expect(done.toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7])
}

const snippetCompiles = () => {
  const snippet = buildSnippet()

  // One scope for every in-page file: a name declared twice would throw here, before any page sees it.
  expect(() => new Script(snippet)).not.toThrow()
  expect(snippet).toContain('globalThis.__chaosProbe = runProbe')
}

test('flags parse into the plan, bad flags fail', parsesFlags)

test('--seed takes digits only: empty, blank or exponent values fail', seedIsDigitsOnly)

test('the config is validated key by key', validatesConfig)

test(
  'groups expand to scenarios with the baseline first; double-click needs clicks',
  plansScenarios,
)

test('viewports are widths or WxH sizes', plansViewports)

test(
  'flags win over the report repeated with --against, which wins over the config',
  flagsWinOverConfigAndPreviousReport,
)

test('the in-page snippet compiles as one script', snippetCompiles)

test(
  'the baseline runs first, then the scenarios that can reuse its page',
  runsReusablePagesFirst,
)

test(
  'each network mode pauses only the requests it changes, plus the write guard',
  pausesOnlyWhatTheModeNeeds,
)

test('tasks run at most limit at a time, every one of them', runsAtMostLimitAtATime)
