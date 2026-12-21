// Command-line flags. Unknown or malformed flags stop the run: a typo must never skip a check silently.

import { fail, ok, type Result } from '../kit/result.ts'

export type Command = 'audit' | 'compare' | 'probe' | 'help'
export type FailOn = 'none' | 'critical' | 'major' | 'warning'

export type Flags = {
  config: string | null
  scenarios: string[]
  viewports: string[]
  routes: string[]
  cdp: string | null
  tab: string | null
  browser: string | null
  out: string
  shots: boolean
  failOn: FailOn | null
  format: 'json' | 'text'
  seed: number | null
  ignore: string[]
  allowWrites: boolean
  against: string | null
}

export type Parsed = { command: Command; positional: string[]; flags: Flags }

export const USAGE = `nelcota-chaos: frontend chaos audit (content, network, viewport, accessibility)

Usage:
  node scripts/chaos.ts audit [url|file|dir] [options]
  node scripts/chaos.ts compare <before-dir> <after-dir> [--no-shots]
  node scripts/chaos.ts probe            print the DevTools snippet

Audit options:
  --scenarios <names>    groups (content, network, viewport, a11y) or scenarios, comma separated
  --viewports <widths>   e.g. 1280,768,375,320 or 1280x720
  --routes <paths>       paths on the site, resolved against the URL like links (/users from the site root)
  --config <file>        config file (default: .chaosrc.json when present)
  --cdp <http://host:port>  run in a new tab of a running Chrome (keeps its sign-in)
  --tab <text>           with --cdp and no URL: audit the URL of the tab whose URL contains this text
  --browser <path>       Chromium executable to launch
  --out <dir>            report and screenshots (default: .chaos); not the --against folder
  --against <dir>        repeat that report's exact plan (URL, routes, viewports, scenarios, seed, ignore), over the config, and compare
  --seed <n>             seed for the generated content, 0 to 4294967295 (default: 1)
  --ignore <selector>    skip matching elements (repeatable)
  --no-shots             skip the 2x screenshots
  --fail-on <level>      exit 1 at this severity or worse: critical, major, warning or none
  --strict               same as --fail-on major
  --allow-writes         let POST, PUT, PATCH and DELETE reach the server (local dev only)
  --format <json|text>   stdout format (default: json; shorthand: --json)

Exit codes: 0 pass, 1 findings at --fail-on or a regression, 2 usage or config error, 3 browser or page error or incomplete comparison.`

const VALUE_FLAGS = ['config', 'scenarios', 'viewports', 'routes', 'cdp', 'tab', 'browser', 'out', 'format', 'seed', 'ignore', 'fail-on', 'against']
const COMMANDS: Command[] = ['audit', 'compare', 'probe', 'help']
const FAIL_LEVELS: FailOn[] = ['none', 'critical', 'major', 'warning']

const defaultFlags = (): Flags => ({
  config: null,
  scenarios: [],
  viewports: [],
  routes: [],
  cdp: null,
  tab: null,
  browser: null,
  out: '.chaos',
  shots: true,
  failOn: null,
  format: 'json',
  seed: null,
  ignore: [],
  allowWrites: false,
  against: null,
})

const list = (value: string) =>
  value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '')

const isFailOn = (value: string): value is FailOn => FAIL_LEVELS.some((level) => level === value)

const applyChoice = (flags: Flags, name: string, value: string): Result<Flags> => {
  if (name === 'format') return value === 'json' || value === 'text' ? ok({ ...flags, format: value }) : fail(`--format is json or text, got "${value}"`)

  if (isFailOn(value)) return ok({ ...flags, failOn: value })


  return fail(`--fail-on is critical, major, warning or none, got "${value}"`)
}

// The random source keeps 32 bits of the seed: a larger one would give the same content as a smaller one.
export const MAX_SEED = 4_294_967_295

export const isSeed = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_SEED

// Digits only: Number('') and Number(' ') are 0, and Number('1e3') or '0x10' would pass for a seed nobody typed.
const applySeed = (flags: Flags, value: string): Result<Flags> => {
  const seed = /^\d+$/.test(value.trim()) ? Number(value) : Number.NaN

  return isSeed(seed) ? ok({ ...flags, seed }) : fail(`--seed needs a whole number from 0 to ${String(MAX_SEED)}, got "${value}"`)
}

const LISTS: Record<string, 'scenarios' | 'viewports' | 'routes'> = { scenarios: 'scenarios', viewports: 'viewports', routes: 'routes' }

const applyValue = (flags: Flags, name: string, value: string): Result<Flags> => {
  const listName = LISTS[name]

  if (listName !== undefined) return ok({ ...flags, [listName]: [...flags[listName], ...list(value)] })

  if (name === 'format' || name === 'fail-on') return applyChoice(flags, name, value)

  if (name === 'seed') return applySeed(flags, value)

  if (name === 'ignore') return ok({ ...flags, ignore: [...flags.ignore, value] })


  return ok({ ...flags, [name]: value })
}

const SWITCHES: Record<string, Partial<Flags>> = {
  'no-shots': { shots: false },
  strict: { failOn: 'major' },
  'allow-writes': { allowWrites: true },
  json: { format: 'json' },
}

const splitFlag = (arg: string) => {
  const body = arg.slice(2)
  const equals = body.indexOf('=')

  return equals === -1 ? { name: body, inline: null } : { name: body.slice(0, equals), inline: body.slice(equals + 1) }
}

type Step = { flags: Flags; next: number }

// "--out=dir" or "--out dir"; another flag right after is a missing value, not the value.
const valueAt = (args: readonly string[], index: number, inline: string | null) => {
  const value = inline ?? args[index + 1]

  return value === undefined || value.startsWith('--') ? null : value
}

const readFlag = (flags: Flags, args: readonly string[], index: number): Result<Step> => {
  const { name, inline } = splitFlag(args[index] ?? '')
  const toggle = SWITCHES[name]

  if (toggle !== undefined && inline === null) return ok({ flags: { ...flags, ...toggle }, next: index + 1 })

  if (!VALUE_FLAGS.includes(name)) return fail(`unknown flag --${name}`)


  const value = valueAt(args, index, inline)

  if (value === null) return fail(`--${name} needs a value`)


  const applied = applyValue(flags, name, value)

  return applied.ok ? ok({ flags: applied.value, next: inline === null ? index + 2 : index + 1 }) : fail(applied.error)
}

const commandOf = (first: string | undefined) => {
  if (first === undefined || first === '--help' || first === '-h') return 'help'


  return COMMANDS.find((name) => name === first) ?? null
}

export const parseArgs = (args: readonly string[]): Result<Parsed> => {
  const [first, ...rest] = args
  const command = commandOf(first)

  if (command === null) return fail(`unknown command "${first ?? ''}"`)


  let flags = defaultFlags()
  const positional: string[] = []

  for (let index = 0; index < rest.length; ) {
    const arg = rest[index] ?? ''

    if (!arg.startsWith('--')) {
      positional.push(arg)
      index += 1

      continue
    }

    const read = readFlag(flags, rest, index)

    if (!read.ok) return fail(read.error)

    flags = read.value.flags
    index = read.value.next
  }

  return ok({ command, positional, flags })
}
