// The command line: the page, its list, and the controls a person uses on it.

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { allOk, fail, ok, type Result } from '../kit/result.ts'

export type Step = { kind: 'type' | 'select'; selector: string; value: string } | { kind: 'click'; selector: string }

export type Plan = {
  url: string | null
  local: string | null
  steps: Step[]
  rows: string | null
  search: string | null
  open: string | null
  panel: string | null
  refresh: string | null
  fill: Step[]
  save: string | null
  made: string | null
  presses: string[]
  start: string | null
  browser: string | null
}

export const USAGE = `node scripts/slow.ts <url or html file> [options]

Uses the page on a weak connection, in a real browser: answers that take seconds, come out of order, never come,
or get lost after the server saved. Names what a person would see go wrong.

  --rows <selector>      the rows of the list that comes from the server
  --search <selector>    the search field: types on while the first answer is still on its way
  --open <selector>      what opens an item, inside a row ("." when it is the row itself); needs --panel
  --panel <selector>     where the opened item is shown
  --refresh <selector>   the button that loads the list again
  --fill "<step>"        what a save needs first, such as "type:#note=Gate closed" (repeatable, a step as in --do)
  --save <selector>      the button that saves it; needs --made. Saves FOR REAL
  --made <selector>      what one save adds one of, such as "#notes li": counted after a reload
  --press <selector>     a button that changes something at once, such as "mark as done" (repeatable). FOR REAL
  --do "<step>"          done after every load, to get to the screen: "click:<selector>", "type:<selector>=<text>" or
                         "select:<selector>=<value>" (repeatable, in order)
  --start "<command>"    starts the app for this run, with PORT set to the port of the URL, and stops it after:
                         "node server.js"
  --browser <path>       a Chromium, when none is found

With --open, the first row is opened before --fill, --save and --press.
--save and --press write to the data behind the page: only on localhost or a file, on a copy of the data.
Quote every selector. Takes about a minute.
Exit: 0 nothing failed, 1 something did, 2 bad usage, 3 the page or the browser failed.`

const FLAGS = new Set(['rows', 'search', 'open', 'panel', 'refresh', 'fill', 'save', 'made', 'press', 'do', 'start', 'browser'])
const WRITING = ['save', 'press']
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/

// What an option cannot work without, and why.
const NEEDS = [
  ['search', 'rows', 'the selector of the rows'],
  ['open', 'rows', 'the selector of the rows'],
  ['open', 'panel', 'where the opened item is shown'],
  ['refresh', 'rows', 'the selector of the rows'],
  ['fill', 'save', 'the button that saves'],
  ['save', 'made', 'the selector of what a save adds, or two saves would pass for one'],
] as const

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

// The last "=" splits, so an attribute selector such as [name=q] keeps its own.
export const parseStep = (text: string): Result<Step> => {
  const [, kind, rest] = /^(type|select|click):(.+)$/s.exec(text) ?? []

  if (rest === undefined) return fail(`a step is type:, select: or click:, got "${text}"`)

  if (kind === 'click') return ok({ kind, selector: rest })

  const at = rest.lastIndexOf('=')

  if (at <= 0 || (kind !== 'type' && kind !== 'select')) return fail(`step ${text}: write <selector>=<value>`)


  return ok({ kind, selector: rest.slice(0, at), value: rest.slice(at + 1) })
}

const targetOf = (given: string | undefined, cwd: string): Result<{ url: string | null; local: string | null }> => {
  if (given === undefined) return fail('no page given')

  const path = resolve(cwd, given)

  if (existsSync(path)) return ok({ url: null, local: path })

  if (/^https?:\/\//.test(given) && URL.canParse(given)) return ok({ url: given, local: null })


  return fail(`"${given}" is neither a file nor a web URL`)
}

const isLocal = (url: string | null) => url === null || LOCAL_HOST.test(new URL(url).hostname)

const problemOf = (flags: Flags, url: string | null) => {
  const orphan = NEEDS.find(([name, needed]) => flags.has(name) && !flags.has(needed))

  if (orphan !== undefined) return `--${orphan[0]} needs --${orphan[1]}, ${orphan[2]}`

  if (flags.has('start') && (url === null || !isLocal(url))) return '--start needs the localhost URL where the app will answer, such as http://localhost:4599'

  if (WRITING.some((name) => flags.has(name)) && !isLocal(url)) return '--save and --press change real data: run them on localhost, on a copy of the data'


  return null
}

const planOf = (flags: Flags, target: { url: string | null; local: string | null }): Result<Plan> => {
  const steps = allOk((flags.get('do') ?? []).map(parseStep))
  const fill = allOk((flags.get('fill') ?? []).map(parseStep))

  if (!steps.ok) return steps

  if (!fill.ok) return fill

  const last = (name: string) => flags.get(name)?.at(-1) ?? null

  return ok({
    ...target,
    steps: steps.value,
    fill: fill.value,
    rows: last('rows'),
    search: last('search'),
    open: last('open'),
    panel: last('panel'),
    refresh: last('refresh'),
    save: last('save'),
    made: last('made'),
    presses: flags.get('press') ?? [],
    start: last('start'),
    browser: last('browser'),
  })
}

export const parseArgs = (args: string[], cwd: string): Result<Plan> => {
  const raw = readRaw(args)

  if (!raw.ok) return raw

  const { positional, flags } = raw.value

  if (positional.length > 1) return fail(`one page at a time, got ${positional.join(' ')}: quote every selector`)

  const target = targetOf(positional[0], cwd)

  if (!target.ok) return target

  const problem = problemOf(flags, target.value.url)


  return problem === null ? planOf(flags, target.value) : fail(problem)
}
