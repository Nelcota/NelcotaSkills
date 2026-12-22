// Reads the command line of measure.ts. A mistyped flag stops the run: silently ignoring
// --togle would skip every toggle check and still print PASS.

import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

import { findChordError } from './measure-keys.ts'

export type Options = {
  url: string
  toggle: string | null
  menu: string | null
  shortcut: string | null
  columns: string[]
  hasOwnColumns: boolean
  selectors: Record<string, string>
  viewport: { width: number; height: number }
  wait: number
  shots: string | null
  browser: string | null
  isRtl: boolean
  isMap: boolean
  shouldPersist: boolean
  hasMobile: boolean
}

export const USAGE = `Usage: node scripts/measure.ts <page> [options]   (or bun scripts/measure.ts)

<page>                 a URL (http://localhost:5173/inbox) or an HTML file
--toggle <selector>    the collapse button, or the button that closes the panel
--menu <selector>      the button that opens the drawer on a phone
--shortcut <keys>      the collapse shortcut, e.g. ControlOrMeta+B (modifiers: Control,
                       Meta, Alt, Shift, ControlOrMeta)
--column <selector>    a column to watch while toggling; repeat it for a rail
                       and its panel (default: .sidebar, .rail and .panel, those found)
--set <key>=<selector> override one selector of measure.md (repeatable),
                       e.g. --set "icons=.nav-item > svg"; keys: the SELECTORS of measure.md
--selectors <file>     a JSON file with selector overrides
--rtl                  measure the page right-to-left (sets dir="rtl")
--map                  read a sidebar without tokens and suggest the knobs, nothing else
--no-persist           the app does not remember the collapsed state on purpose
--no-mobile            the app never runs on a phone
--viewport <w>x<h>     default 1280x800
--wait <ms>            extra wait after load, only for pages that keep changing (default 0)
--shots <folder>       save open.png and closed.png at 2x and, with --menu, the phone shots at 3x
--browser <path>       a Chromium executable to use (overrides CHROME_PATH and auto-detection)

Errors in the page's console fail the run too: a sidebar that throws is not done.
Exit code: 0 when everything passes, 1 when something fails, 2 when it could not run.`

const DEFAULT_COLUMNS = ['.sidebar', '.rail', '.panel']
const VALUE_FLAGS = new Set(['toggle', 'menu', 'shortcut', 'column', 'set', 'selectors', 'viewport', 'wait', 'shots', 'browser'])
const SWITCHES = new Set(['rtl', 'map', 'no-persist', 'no-mobile'])

type Flags = Map<string, string[]>
type Parsed = { options: Options; error: null } | { options: null; error: string }
export type Files = { isFile: (path: string) => boolean; absolute: (path: string) => string }

const fail = (error: string): Parsed => ({ options: null, error })

const pushFlag = (flags: Flags, name: string, value: string) => {
  flags.set(name, [...(flags.get(name) ?? []), value])
}

type Scan = { depth: number; quote: string }

const DEPTH_DELTA: Record<string, number> = { '[': 1, '(': 1, ']': -1, ')': -1 }

const advanceScan = (scan: Scan, ch: string, prev: string) => {
  if (scan.quote !== '') {
    if (ch === scan.quote && prev !== '\\') scan.quote = ''

    return false
  }

  if (ch === '"' || ch === "'") {
    scan.quote = ch

    return false
  }

  scan.depth = Math.max(0, scan.depth + (DEPTH_DELTA[ch] ?? 0))

  return ch === ',' && scan.depth === 0
}

// Splits a CSS selector list on top-level commas (outside [...] and (...) and quotes).
export const splitSelectors = (selector: string): string[] => {
  const parts: string[] = []
  const scan: Scan = { depth: 0, quote: '' }
  let start = 0

  for (let index = 0; index < selector.length; index += 1) {
    if (!advanceScan(scan, selector[index] ?? '', selector[index - 1] ?? '')) continue

    parts.push(selector.slice(start, index).trim())
    start = index + 1
  }

  parts.push(selector.slice(start).trim())

  return parts.filter((part) => part !== '')
}

type RawFlags = { flags: Flags; positional: string[]; badShort: string | null }

const consumeLongFlag = (flags: Flags, arg: string, next: string | undefined) => {
  const eq = arg.indexOf('=')

  if (eq > 2) {
    pushFlag(flags, arg.slice(2, eq), arg.slice(eq + 1))

    return 0
  }

  const name = arg.slice(2)
  const isSwitch = SWITCHES.has(name)

  pushFlag(flags, name, isSwitch ? 'on' : (next ?? ''))

  return isSwitch ? 0 : 1
}

// Supports both "--flag value" and "--flag=value". Unknown single-dash flags are rejected.
const readFlags = (args: string[]): RawFlags => {
  const flags: Flags = new Map()
  const positional: string[] = []
  let badShort: string | null = null

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? ''

    if (arg.startsWith('--')) {
      index += consumeLongFlag(flags, arg, args[index + 1])

      continue
    }

    if (arg.startsWith('-') && arg.length > 1) {
      badShort ??= arg

      continue
    }

    positional.push(arg)
  }

  return { flags, positional, badShort }
}

// The last value given for a flag, or null.
const flagValue = (flags: Flags, name: string) => flags.get(name)?.at(-1) ?? null

type Selectors = { selectors: Record<string, string>; error: null } | { selectors: null; error: string }

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

// Only string values are kept from the JSON file. A file that cannot be read stops the run.
export const readSelectorFile = (file: string | null, read: (path: string) => string = (path) => readFileSync(path, 'utf8')): Selectors => {
  if (file === null) return { selectors: {}, error: null }

  const text = (() => {
    try {
      return read(file)
    } catch {
      return null
    }
  })()

  if (text === null) return { selectors: null, error: `--selectors: cannot read ${file}` }

  const parsed = parseJson(text)

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { selectors: null, error: `--selectors: ${file} is not a JSON object` }

  const pairs = Object.entries(parsed)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([key, selector]) => [key, selector.trim()] as const)
  const empty = pairs.find(([, selector]) => selector === '')

  if (empty !== undefined) return { selectors: null, error: `--selectors: "${empty[0]}" in ${file} needs a selector` }

  return { selectors: Object.fromEntries(pairs), error: null }
}

// Every --set must be key=selector; a missing "=" would otherwise cut the key short.
const readPairs = (flags: Flags) => {
  const pairs = (flags.get('set') ?? []).map((pair) => {
    const at = pair.indexOf('=')

    return at <= 0 ? null : ([pair.slice(0, at).trim(), pair.slice(at + 1).trim()] as const)
  })

  if (pairs.includes(null)) return null

  return pairs.filter((pair) => pair !== null)
}

// An empty selector would make querySelectorAll('') throw in the page, far from the flag that caused it.
const findEmptyPair = (pairs: (readonly [string, string])[]) => pairs.find(([, selector]) => selector === '') ?? null

const readSelectors = (flags: Flags): Selectors => {
  const pairs = readPairs(flags)
  const file = readSelectorFile(flagValue(flags, 'selectors'))

  if (pairs === null) return { selectors: null, error: '--set takes <key>=<selector>, e.g. --set "icons=.nav-item > svg"' }

  const empty = findEmptyPair(pairs)

  if (empty !== null) return { selectors: null, error: `--set ${empty[0]}= needs a selector after "="` }

  if (file.selectors === null) return file

  // Columns named with --column are the ones measured too, unless the columns selector is set by hand.
  const own = flags.get('column') ?? []
  const columns = own.length > 0 ? { columns: own.join(', ') } : {}

  return { selectors: { ...columns, ...file.selectors, ...Object.fromEntries(pairs) }, error: null }
}

export const readViewport = (value: string | null) => {
  if (value === null) return { width: 1280, height: 800 }

  const match = /^(\d+)x(\d+)$/.exec(value)

  if (match === null) return null

  const size = { width: Number(match[1]), height: Number(match[2]) }

  // The browser treats a size of 0 as "no override": the run would measure some other width.
  if (size.width <= 0 || size.height <= 0) return null

  return size
}

// A file becomes a file:// URL; "localhost:5173" gets the http:// it was missing.
export const toUrl = (target: string, files: Files) => {
  if (files.isFile(target)) return pathToFileURL(files.absolute(target)).href

  if (/^[a-z][a-z\d+.-]*:\/\//i.test(target)) return target

  return `http://${target}`
}

const HOST_FIRST = /^(localhost|\[[\da-f:]+\]|[\w-]+(\.[\w-]+)+)(:\d+)?\//i

// "app/menu.html" that is not on disk is a mistyped path. Opened as http://app/menu.html it would fail as a server down.
const findMissingFile = (target: string, files: Files) => {
  if (files.isFile(target) || !/\.html?$/i.test(target)) return null

  if (/^[a-z][a-z\d+.-]*:\/\//i.test(target) || HOST_FIRST.test(target)) return null

  return `no such file: ${files.absolute(target)}`
}

// Every flag must be known, and every flag that is not a switch must carry a value.
const findFlagError = (flags: Flags, badShort: string | null) => {
  if (badShort !== null) return `unknown flag ${badShort}`

  const unknown = [...flags.keys()].find((name) => !VALUE_FLAGS.has(name) && !SWITCHES.has(name))

  if (unknown !== undefined) return `unknown flag --${unknown}`

  const empty = [...flags.entries()].find(([name, values]) => VALUE_FLAGS.has(name) && values.some((value) => value === '' || value.startsWith('--')))

  if (empty !== undefined) return `--${empty[0]} needs a value`

  return null
}

// A misspelled modifier would press the bare key and blame the app's shortcut.
const findShortcutError = (flags: Flags) => {
  const shortcut = flagValue(flags, 'shortcut')

  return shortcut === null ? null : findChordError(shortcut)
}

const findPageError = (positional: string[], files: Files) => {
  const [page] = positional

  if (page === undefined) return 'no page given'

  if (positional.length > 1) return `one page at a time, got: ${positional.join(' ')}`

  return findMissingFile(page, files)
}

export const readWait = (value: string | null) => {
  const wait = Number(value ?? 0)

  if (!Number.isFinite(wait) || wait < 0) return null

  return wait
}

const resolveColumns = (flags: Flags, selectors: Record<string, string>) => {
  const direct = flags.get('column') ?? []

  if (direct.length > 0) return { columns: direct, hasOwnColumns: true }

  const overridden = selectors['columns']

  if (overridden !== undefined) {
    const split = splitSelectors(overridden)

    if (split.length > 0) return { columns: split, hasOwnColumns: true }
  }

  return { columns: DEFAULT_COLUMNS, hasOwnColumns: false }
}

const buildOptions = (flags: Flags, selectors: Record<string, string>, page: string, files: Files) => ({
  url: toUrl(page, files),
  toggle: flagValue(flags, 'toggle'),
  menu: flagValue(flags, 'menu'),
  shortcut: flagValue(flags, 'shortcut'),
  ...resolveColumns(flags, selectors),
  shots: flagValue(flags, 'shots'),
  browser: flagValue(flags, 'browser'),
  isRtl: flags.has('rtl'),
  isMap: flags.has('map'),
  shouldPersist: !flags.has('no-persist'),
  hasMobile: !flags.has('no-mobile'),
})

export const readOptions = (args: string[], files: Files): Parsed => {
  const { flags, positional, badShort } = readFlags(args)
  const inputError = findFlagError(flags, badShort) ?? findPageError(positional, files) ?? findShortcutError(flags)

  if (inputError !== null) return fail(inputError)

  const viewport = readViewport(flagValue(flags, 'viewport'))
  const wait = readWait(flagValue(flags, 'wait'))

  if (viewport === null) return fail('--viewport takes <width>x<height>, e.g. 1280x800')

  if (wait === null) return fail('--wait takes milliseconds, e.g. 500')

  const { selectors, error } = readSelectors(flags)

  if (selectors === null) return fail(error)

  return { options: { ...buildOptions(flags, selectors, positional[0] ?? '', files), selectors, viewport, wait }, error: null }
}
