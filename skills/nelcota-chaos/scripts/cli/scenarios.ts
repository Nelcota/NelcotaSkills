// The scenario catalog: what each one changes (network mode, DOM mutation or interaction) and what it checks.

import type { Check } from '../probe/types.ts'
import { fail, ok, type Result } from '../kit/result.ts'

export type NetMode = 'none' | 'empty' | 'empty-fields' | 'slow' | 'error' | 'offline' | 'media' | 'late' | 'late-data'
export type Action = 'overlays' | 'double-click' | 'jumps' | null

export type Scenario = {
  name: string
  net: NetMode
  mutate: string | null
  action: Action
  checks: Check[]
  // After the network settles: a loader still on screen this long after a failure is stuck.
  wait: number
}

const STUCK_WAIT = 3000

const scenario = (name: string, checks: Check[], extra: Partial<Scenario> = {}): Scenario => ({ name, net: 'none', mutate: null, action: null, checks, wait: 0, ...extra })

const BASELINE = scenario('baseline', ['layout', 'images', 'contrast', 'targets', 'shift'])

export const SCENARIOS: readonly Scenario[] = [
  BASELINE,
  scenario('strings', ['layout'], { mutate: 'strings' }),
  scenario('i18n', ['layout'], { mutate: 'i18n' }),
  scenario('media', ['layout', 'images'], { net: 'media' }),
  scenario('density', ['layout'], { mutate: 'density' }),
  scenario('empty', ['layout', 'empty'], { net: 'empty' }),
  scenario('empty-fields', ['layout', 'images'], { net: 'empty-fields' }),
  scenario('slow', ['layout', 'shift'], { net: 'slow' }),
  scenario('error', ['layout', 'error', 'stuck'], { net: 'error', wait: STUCK_WAIT }),
  scenario('offline', ['layout', 'error', 'stuck'], { net: 'offline', wait: STUCK_WAIT }),
  scenario('zoom', ['layout'], { mutate: 'zoom' }),
  scenario('overlays', ['layout'], { action: 'overlays' }),
  scenario('double-click', [], { action: 'double-click' }),
  scenario('jumps', [], { net: 'late', action: 'jumps' }),
]

// double-click needs the selectors to click ("clicks" in the config), so a group adds it only when they exist.
const GROUPS: Record<string, readonly string[]> = {
  viewport: ['baseline'],
  content: ['strings', 'i18n', 'media', 'density'],
  network: ['empty', 'empty-fields', 'slow', 'error', 'offline', 'double-click'],
  a11y: ['zoom', 'overlays'],
  interaction: ['jumps'],
}

const ALL_GROUPS = Object.keys(GROUPS)

const byName = new Map(SCENARIOS.map((item) => [item.name, item]))

export const scenarioOf = (name: string) => byName.get(name) ?? BASELINE

// A scenario that leaves the network alone can run on the page the previous run left, without loading it again.
export const canReusePage = (item: Scenario) => item.net === 'none' && item.name !== 'baseline'

// Its changes are all undone by undoAll() (text, attributes, clones, font sizes), so the page is clean after it.
export const isUndoable = (item: Scenario) => item.mutate !== null

// The order runs execute in: the baseline loads the page, the undoable scenarios reuse it one after another, then
// the scenarios that change it for good or need their own load. The report still lists runs in catalog order.
const executionRank = (item: Scenario) => {
  if (item.name === 'baseline') return 0

  if (isUndoable(item) && canReusePage(item)) return 1


  return canReusePage(item) ? 2 : 3
}

export const executionOrder = (names: readonly string[]) => names.toSorted((a, b) => executionRank(scenarioOf(a)) - executionRank(scenarioOf(b)))

// Groups and names to scenario names, in catalog order, baseline first: every other run is compared with it.
const namesOf = (name: string) => GROUPS[name] ?? (byName.has(name) ? [name] : null)

export const expandScenarios = (names: readonly string[], hasClicks: boolean): Result<string[]> => {
  const requested = names.length === 0 ? ALL_GROUPS : names
  const unknown = requested.find((name) => namesOf(name) === null)

  if (unknown !== undefined) return fail(`unknown scenario "${unknown}": use ${[...ALL_GROUPS, ...byName.keys()].join(', ')}`)


  const wanted = new Set(['baseline', ...requested.flatMap((name) => namesOf(name) ?? [])])

  if (!hasClicks && !names.includes('double-click')) wanted.delete('double-click')


  return ok(SCENARIOS.map((item) => item.name).filter((name) => wanted.has(name)))
}
