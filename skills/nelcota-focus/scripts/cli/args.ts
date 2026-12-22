// Command-line flags. Unknown or malformed flags stop the run: a typo must never skip a check silently.

import { fail, ok, type Result } from '../kit/result.ts'

export type Command = 'audit' | 'compare' | 'help'
export type FailOn = 'none' | 'issue' | 'warn'

export type Flags = {
  viewports: string[]
  cdp: string | null
  tab: string | null
  browser: string | null
  out: string
  shots: boolean
  openers: boolean
  opener: string[]
  activate: boolean
  remove: string[]
  setup: string[]
  confirm: string[]
  failOn: FailOn | null
  format: 'json' | 'text'
  scope: string
  maxStops: number
}

export type Parsed = { command: Command; positional: string[]; flags: Flags }

export const USAGE = `nelcota-focus: keyboard and focus audit for web pages, with real key presses

Usage:
  node scripts/focus.ts audit [url|file] [options]
  node scripts/focus.ts compare <before-dir> <after-dir>

Audit options:
  --viewport <WxH>       a viewport to audit (repeatable; default 1280x800 and 390x844)
  --cdp <http://host:port>  audit a tab of a running Chrome instead of launching one
  --tab <text>           with --cdp: the tab whose URL contains this text
  --browser <path>       Chromium executable to launch
  --out <dir>            report and screenshots (default: .focus)
  --no-shots             skip the screenshots with the tab order drawn
  --opener <selector>    also open this control from the keyboard (repeatable)
  --no-openers           skip opening dialogs, menus and popovers
  --no-activate          skip pressing Enter and Space on hand-made controls
  --remove <selector>    press this control and see where focus goes once its item is gone; deletes for real (repeatable)
  --setup <selector>     with --remove: press this first, to bring an item to the page (repeatable, in order)
  --confirm <selector>   with --remove: press this after it, when the page asks first (repeatable, in order)
  --scope <selector>     only look for unreachable controls inside this element (default: body)
  --max-stops <n>        Tab presses to follow at most (default: 200)
  --fail-on <none|issue|warn>  exit 1 when findings reach this level
  --format <json|text>   stdout format (default: json; --json is a shortcut)

Exit codes: 0 pass, 1 findings over the limit, 2 usage error, 3 browser or page error,
or a compare of audits that did not cover the same runs.`

const VALUE_FLAGS = new Set(['viewport', 'cdp', 'tab', 'browser', 'out', 'opener', 'remove', 'setup', 'confirm', 'scope', 'max-stops', 'fail-on', 'format'])
const COMMANDS: Command[] = ['audit', 'compare', 'help']
const DEFAULT_MAX_STOPS = 200

const defaultFlags = (): Flags => ({
  viewports: [],
  cdp: null,
  tab: null,
  browser: null,
  out: '.focus',
  shots: true,
  openers: true,
  opener: [],
  activate: true,
  remove: [],
  setup: [],
  confirm: [],
  failOn: null,
  format: 'json',
  scope: 'body',
  maxStops: DEFAULT_MAX_STOPS,
})

const SWITCHES: Record<string, Partial<Flags>> = {
  'no-shots': { shots: false },
  'no-openers': { openers: false },
  'no-activate': { activate: false },
  json: { format: 'json' },
}

const readCount = (value: string): Result<number> => {
  const number = value.trim() === '' ? Number.NaN : Number(value)

  return Number.isInteger(number) && number > 0 ? ok(number) : fail(`--max-stops needs a whole number above 0, got "${value}"`)
}

const applyEnum = (flags: Flags, name: string, value: string): Result<Flags> => {
  if (name === 'format') return value === 'json' || value === 'text' ? ok({ ...flags, format: value }) : fail(`--format is json or text, got "${value}"`)


  return value === 'none' || value === 'issue' || value === 'warn' ? ok({ ...flags, failOn: value }) : fail(`--fail-on is none, issue or warn, got "${value}"`)
}

// Flags that can be given more than once, kept in order.
type ListFlag = 'opener' | 'remove' | 'setup' | 'confirm'

const isListFlag = (name: string): name is ListFlag => name === 'opener' || name === 'remove' || name === 'setup' || name === 'confirm'

const applyValue = (flags: Flags, name: string, value: string): Result<Flags> => {
  if (name === 'format' || name === 'fail-on') return applyEnum(flags, name, value)

  if (name === 'viewport') return ok({ ...flags, viewports: [...flags.viewports, value] })

  if (isListFlag(name)) return ok({ ...flags, [name]: [...flags[name], value] })

  if (name !== 'max-stops') return ok({ ...flags, [name]: value })


  const count = readCount(value)

  return count.ok ? ok({ ...flags, maxStops: count.value }) : fail(count.error)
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
