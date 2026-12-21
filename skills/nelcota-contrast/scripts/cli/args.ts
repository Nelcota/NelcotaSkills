// Command-line flags. Unknown or malformed flags stop the run: a typo must never skip a check silently.

import { fail, ok, type Result } from '../kit/result.ts'
import type { Level } from '../color/color.ts'
import type { Scheme } from './page.ts'

export type Command = 'audit' | 'compare' | 'help'
export type FailOn = 'none' | 'issue' | 'warn'

export type Flags = {
  viewports: string[]
  schemes: Scheme[]
  level: Level
  cdp: string | null
  tab: string | null
  browser: string | null
  out: string
  shots: boolean
  failOn: FailOn | null
  format: 'json' | 'text'
  scope: string
  maxScreens: number
  open: string[]
  expect: string | null
}

export type Parsed = { command: Command; positional: string[]; flags: Flags }

export const USAGE = `nelcota-contrast: contrast audit for web pages, read from the pixels on screen

Usage:
  node scripts/contrast.ts audit [url|file] [options]
  node scripts/contrast.ts compare <before-dir> <after-dir>

Audit options:
  --viewport <WxH>       a viewport to audit (repeatable; default 1280x800 and 390x844)
  --scheme <light|dark>  a color scheme to audit (repeatable; default light, and dark when the page has one)
  --level <aa|aaa>       WCAG level for text (default: aa, 4.5:1 and 3:1 for large text)
  --cdp <http://host:port>  audit a tab of a running Chrome instead of launching one
  --tab <text>           with --cdp: the tab whose URL contains this text
  --browser <path>       Chromium executable to launch
  --out <dir>            report and screenshots (default: .contrast)
  --no-shots             skip the screenshots with the findings drawn
  --scope <selector>     only audit inside this element (default: body)
  --open <selector>      click this before measuring, on every load (repeatable, in order; needs --expect)
  --expect <selector>    what must be on screen while it is measured, such as the menu --open shows
  --max-screens <n>      screens to scroll through at most (default: 8)
  --fail-on <none|issue|warn>  exit 1 when findings reach this level
  --format <json|text>   stdout format (default: json; --json is a shortcut)

Exit codes: 0 pass, 1 findings over the limit, 2 usage error, 3 browser or page error,
or a compare of audits that did not cover the same runs.`

const VALUE_FLAGS = new Set(['viewport', 'scheme', 'level', 'cdp', 'tab', 'browser', 'out', 'scope', 'open', 'expect', 'max-screens', 'fail-on', 'format'])
const COMMANDS: Command[] = ['audit', 'compare', 'help']
const DEFAULT_MAX_SCREENS = 8

const defaultFlags = (): Flags => ({
  viewports: [],
  schemes: [],
  level: 'aa',
  cdp: null,
  tab: null,
  browser: null,
  out: '.contrast',
  shots: true,
  failOn: null,
  format: 'json',
  scope: 'body',
  maxScreens: DEFAULT_MAX_SCREENS,
  open: [],
  expect: null,
})

const SWITCHES: Record<string, Partial<Flags>> = {
  'no-shots': { shots: false },
  json: { format: 'json' },
}

const readCount = (value: string): Result<number> => {
  const number = value.trim() === '' ? Number.NaN : Number(value)

  return Number.isInteger(number) && number > 0 ? ok(number) : fail(`--max-screens needs a whole number above 0, got "${value}"`)
}

const oneOf = <T extends string>(choices: readonly T[], value: string): value is T => choices.some((choice) => choice === value)

const FORMATS = ['json', 'text'] as const
const LEVELS = ['aa', 'aaa'] as const
const SCHEMES = ['light', 'dark'] as const
const FAIL_ON = ['none', 'issue', 'warn'] as const

type EnumFlag = (flags: Flags, value: string) => Flags | null

// Each flag with fixed choices: the flags with the value applied, or null when the value is not one of them.
const ENUMS: Record<string, { choices: readonly string[]; apply: EnumFlag }> = {
  format: { choices: FORMATS, apply: (flags, value) => (oneOf(FORMATS, value) ? { ...flags, format: value } : null) },
  level: { choices: LEVELS, apply: (flags, value) => (oneOf(LEVELS, value) ? { ...flags, level: value } : null) },
  scheme: { choices: SCHEMES, apply: (flags, value) => (oneOf(SCHEMES, value) ? { ...flags, schemes: [...flags.schemes, value] } : null) },
  'fail-on': { choices: FAIL_ON, apply: (flags, value) => (oneOf(FAIL_ON, value) ? { ...flags, failOn: value } : null) },
}

// Flags given more than once add up.
const LISTS: Record<string, (flags: Flags, value: string) => Flags> = {
  viewport: (flags, value) => ({ ...flags, viewports: [...flags.viewports, value] }),
  open: (flags, value) => ({ ...flags, open: [...flags.open, value] }),
}

const applyValue = (flags: Flags, name: string, value: string): Result<Flags> => {
  const choice = ENUMS[name]
  const chosen = choice?.apply(flags, value) ?? null

  if (chosen !== null) return ok(chosen)

  if (choice !== undefined) return fail(`--${name} is ${choice.choices.join(' or ')}, got "${value}"`)

  const list = LISTS[name]

  if (list !== undefined) return ok(list(flags, value))

  if (name !== 'max-screens') return ok({ ...flags, [name]: value })


  const count = readCount(value)

  return count.ok ? ok({ ...flags, maxScreens: count.value }) : fail(count.error)
}

const splitFlag = (arg: string) => {
  const body = arg.slice(2)
  const equals = body.indexOf('=')

  return equals === -1 ? { name: body, inline: null } : { name: body.slice(0, equals), inline: body.slice(equals + 1) }
}

type Read = Result<{ flags: Flags; next: number }>

const readValue = (flags: Flags, name: string, given: { value: string | undefined; next: number }): Read => {
  const { value, next } = given

  if (value === undefined || value === '' || value.startsWith('--')) return fail(`--${name} needs a value`)


  const applied = applyValue(flags, name, value)

  return applied.ok ? ok({ flags: applied.value, next }) : fail(applied.error)
}

const readFlag = (flags: Flags, args: string[], index: number): Read => {
  const { name, inline } = splitFlag(args[index] ?? '')
  const toggle = SWITCHES[name]

  if (toggle !== undefined && inline === null) return ok({ flags: { ...flags, ...toggle }, next: index + 1 })

  if (!VALUE_FLAGS.has(name)) return fail(`unknown flag --${name}`)


  return readValue(flags, name, inline === null ? { value: args[index + 1], next: index + 2 } : { value: inline, next: index + 1 })
}

const commandOf = (first: string | undefined): Command | null => {
  if (first === undefined || first === '--help' || first === '-h') return 'help'


  return COMMANDS.find((name) => name === first) ?? null
}

export const parseArgs = (args: string[]): Result<Parsed> => {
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
