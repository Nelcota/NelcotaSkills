// The command line: the page, how to get to the screen, and what to leave alone.

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { allFields, allOk, fail, ok, type Result } from '../kit/result.ts'

export type Step = { kind: 'type' | 'select'; selector: string; value: string } | { kind: 'click'; selector: string }

export type Plan = {
  url: string | null
  local: string | null
  signIn: Step[]
  steps: Step[]
  scope: string | null
  skip: string | null
  width: number
  limit: number
  browser: string | null
}

const WIDTH = 1280
const LIMIT = 80

export const USAGE = `node scripts/clicks.ts <url or html file> [options]

Clicks everything on the page that looks like something to click, one by one, each on a page freshly loaded, and
compares the screen before and after. Names what does nothing, and what only answers the first time.

  --scope <selector>     only what is inside, such as "nav"
  --skip <selector>      never click these, such as "a[href='/logout']"
  --do "<step>"          done after every load, to get to the screen: "click:<selector>", "type:<selector>=<text>" or
                         "select:<selector>=<value>" (repeatable, in order)
  --sign-in "<step>"     done once, before everything, on the page the address leads to (repeatable, a step as in --do).
                         A test account only
  --width <px>           the width of the window (default ${String(WIDTH)}; 390 for a phone)
  --limit <n>            how many things to click at most (default ${String(LIMIT)})
  --browser <path>       a Chromium, when none is found

From each click on, nothing the page tries to save reaches the server: the request is held and counts as an answer.
What --do and --sign-in press is real. Quote every selector. Takes one or two minutes on a large page.
Exit: 0 everything answered, 1 something did not, 2 bad usage, 3 the page or the browser failed.`

const FLAGS = new Set(['scope', 'skip', 'do', 'sign-in', 'width', 'limit', 'browser'])
const SMALLEST_WIDTH = 200

type Flags = Map<string, string[]>

const readRaw = (args: string[]): Result<{ positional: string[]; flags: Flags }> => {
  const positional: string[] = []
  const flags: Flags = new Map()
  const rest = [...args]

  while (rest.length > 0) {
    const arg = rest.shift() ?? ''

    if (!arg.startsWith('--')) {
      positional.push(arg)

      continue
    }

    const name = arg.slice(2)
    const value = rest.shift()

    if (!FLAGS.has(name)) return fail(`unknown option ${arg}`)

    if (value === undefined || value.trim() === '') return fail(`${arg} needs a value`)

    flags.set(name, [...(flags.get(name) ?? []), value.trim()])
  }

  return ok({ positional, flags })
}

// The first "=" out of brackets splits: a selector such as [name=q] keeps its own, and so does a password.
const SPLIT = /^((?:\[[^\]]*\]|[^=[])+)=(.*)$/s

export const parseStep = (text: string): Result<Step> => {
  const [, kind, rest] = /^(type|select|click):(.+)$/s.exec(text) ?? []

  if (rest === undefined) return fail('a step starts with type:, select: or click:')

  if (kind === 'click') return ok({ kind, selector: rest })

  const [, selector, value] = SPLIT.exec(rest) ?? []

  // Without the value: what is typed may be a password.
  if (selector === undefined || value === undefined) return fail('a step that types or selects is written <selector>=<value>')

  return ok({ kind: kind === 'type' ? 'type' : 'select', selector, value })
}

const targetOf = (given: string | undefined, cwd: string): Result<{ url: string | null; local: string | null }> => {
  if (given === undefined) return fail('no page given')

  const path = resolve(cwd, given)

  if (existsSync(path)) return ok({ url: null, local: path })

  if (/^https?:\/\//.test(given) && URL.canParse(given)) return ok({ url: given, local: null })

  return fail(`"${given}" is neither a file nor a web URL`)
}

const numberOf = (flags: Flags, name: string, normal: number, least: number): Result<number> => {
  const given = flags.get(name)?.at(-1)

  if (given === undefined) return ok(normal)

  const value = Number(given)

  return Number.isInteger(value) && value >= least ? ok(value) : fail(`--${name} takes a whole number from ${String(least)}, got "${given}"`)
}

export const parseArgs = (args: string[], cwd: string): Result<Plan> => {
  const raw = readRaw(args)

  if (!raw.ok) return raw

  const { positional, flags } = raw.value

  if (positional.length > 1) return fail(`one page at a time, got ${positional.join(' ')}: quote every selector`)

  const read = allFields({
    target: targetOf(positional[0], cwd),
    steps: allOk((flags.get('do') ?? []).map(parseStep)),
    signIn: allOk((flags.get('sign-in') ?? []).map(parseStep)),
    width: numberOf(flags, 'width', WIDTH, SMALLEST_WIDTH),
    limit: numberOf(flags, 'limit', LIMIT, 1),
  })

  if (!read.ok) return read

  const { target, ...rest } = read.value

  const last = (name: string) => flags.get(name)?.at(-1) ?? null

  return ok({ ...target, ...rest, scope: last('scope'), skip: last('skip'), browser: last('browser') })
}
