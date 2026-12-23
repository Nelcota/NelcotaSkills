// The command line: the page, its list, and the controls a person would use on it.

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { allOk, fail, ok, type Result } from '../kit/result.ts'

export type Step = { kind: 'type' | 'select'; selector: string; value: string } | { kind: 'click'; selector: string }

export type Form = { opener: string; panel: string; closer: string }

export type Plan = {
  url: string | null
  local: string | null
  seed: Step[]
  steps: Step[]
  rows: string | null
  all: string | null
  count: string | null
  search: string | null
  remove: string[]
  edit: Form | null
  bulk: string | null
  pick: Step[]
  confirm: string | null
  refuse: string | null
  undo: string | null
  forms: Form[]
  browser: string | null
}

export const USAGE = `node scripts/hands.ts <url or html file> [options]

Uses the screen in a real browser and names what does not do what it promises.

  --rows <selector>      the rows of the list; every option below but --form needs it
  --all <selector>       "select all": every row ticked, none ticked, and one unticked by hand
  --count <selector>     with --all: where the page says how many are ticked
  --search <selector>    the search field: a word nobody has, then cleared
  --form "<opener> -> <form> -> <cancel>"   opened, filled, cancelled and opened again (repeatable)
  --edit "<opener> -> <form> -> <save>"     the opener is inside a row: saved untouched, then with one field changed, FOR REAL
  --remove <selector>    the delete button of a row: deletes one FOR REAL. When it is inside the item's panel,
                         "<what opens the item, in the row> -> <delete button>"
  --bulk <selector>      the action on the ticked rows: two are ticked and it is used FOR REAL
  --pick "<step>"        with --bulk: what the action needs first, such as "type:#tag=Urgent" (a step as in --do)
  --confirm <selector>   with --remove or --bulk: the button that says yes, when the page asks in its own dialog
  --refuse <selector>    with --remove: the button that says no in that dialog
  --undo <selector>      with --remove: the "undo" shown afterwards, when the page does not ask first
  --do "<step>"          done after every load, to get to the list: "click:<selector>", "type:<selector>=<text>" or
                         "select:<selector>=<value>" (repeatable, in order)
  --seed "<step>"        the same steps, done once: adds rows to an app that starts empty and saves in the browser
  --browser <path>       a Chromium, when none is found

--edit, --remove and --bulk write to the data behind the page: only on localhost or a file, on a copy of the data.
Quote every selector. Browser dialogs (confirm) are answered by the script.
Exit: 0 everything used worked, 1 something did not, 2 bad usage, 3 the page or the browser failed.`

const VALUE_FLAGS = new Set(['rows', 'all', 'count', 'search', 'form', 'edit', 'remove', 'bulk', 'pick', 'confirm', 'refuse', 'undo', 'do', 'seed', 'browser'])
const NEED_ROWS = ['all', 'search', 'edit', 'remove', 'bulk']
const WRITING = ['edit', 'remove', 'bulk']
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\]|.+\.localhost|.+\.test)$/

type Raw = { positional: string[]; flags: Map<string, string[]> }

const readRaw = (args: string[]): Result<Raw> => {
  const raw: Raw = { positional: [], flags: new Map() }
  const rest = [...args]

  while (rest.length > 0) {
    const arg = rest.shift() ?? ''

    if (!arg.startsWith('--')) {
      raw.positional.push(arg)

      continue
    }

    const name = arg.slice(2)
    const value = rest.shift()

    if (!VALUE_FLAGS.has(name)) return fail(`unknown option ${arg}`)

    if (value === undefined || value.trim() === '') return fail(`${arg} needs a value`)

    raw.flags.set(name, [...(raw.flags.get(name) ?? []), value.trim()])
  }

  return ok(raw)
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

const partsOf = (text: string) => text.split('->').map((part) => part.trim())

export const parseForm = (text: string): Result<Form> => {
  const parts = partsOf(text)
  const [opener, panel, closer] = parts

  if (opener === undefined || panel === undefined || closer === undefined || parts.length > 3 || parts.includes('')) return fail(`--form and --edit take "<opener> -> <form> -> <button>", got "${text}"`)


  return ok({ opener, panel, closer })
}

const targetOf = (given: string | undefined, cwd: string): Result<{ url: string | null; local: string | null }> => {
  if (given === undefined) return fail('no page given')

  const path = resolve(cwd, given)

  if (existsSync(path)) return ok({ url: null, local: path })

  if (/^https?:\/\//.test(given) && URL.canParse(given)) return ok({ url: given, local: null })


  return fail(`"${given}" is neither a file nor a web URL`)
}

// Deleting on somebody's live site cannot be taken back.
const isLocal = (url: string | null) => url === null || LOCAL_HOST.test(new URL(url).hostname)

const problemOf = (flags: Map<string, string[]>, url: string | null) => {
  const orphan = NEED_ROWS.find((name) => flags.has(name) && !flags.has('rows'))

  if (orphan !== undefined) return `--${orphan} needs --rows, the selector of the rows`

  if (WRITING.some((name) => flags.has(name)) && !isLocal(url)) return '--edit, --remove and --bulk change real data: run them on localhost, on a copy of the data'


  return null
}

const manyOf = (flags: Map<string, string[]>, name: string) => flags.get(name) ?? []

// The options written with their own small syntax.
const readSyntax = (flags: Map<string, string[]>): Result<Pick<Plan, 'seed' | 'steps' | 'pick' | 'forms' | 'edit'>> => {
  const [seed, steps, pick] = [allOk(manyOf(flags, 'seed').map(parseStep)), allOk(manyOf(flags, 'do').map(parseStep)), allOk(manyOf(flags, 'pick').map(parseStep))]
  const forms = allOk(manyOf(flags, 'form').map(parseForm))
  const edits = allOk(manyOf(flags, 'edit').map(parseForm))

  if (!seed.ok) return seed

  if (!steps.ok) return steps

  if (!pick.ok) return pick

  if (!forms.ok) return forms

  if (!edits.ok) return edits


  return ok({ seed: seed.value, steps: steps.value, pick: pick.value, forms: forms.value, edit: edits.value.at(-1) ?? null })
}

const planOf = (flags: Map<string, string[]>, target: { url: string | null; local: string | null }): Result<Plan> => {
  const syntax = readSyntax(flags)

  if (!syntax.ok) return syntax

  const last = (name: string) => flags.get(name)?.at(-1) ?? null

  return ok({
    ...target,
    ...syntax.value,
    rows: last('rows'),
    all: last('all'),
    count: last('count'),
    search: last('search'),
    remove: partsOf(flags.get('remove')?.at(-1) ?? '').filter((part) => part !== ''),
    bulk: last('bulk'),
    confirm: last('confirm'),
    refuse: last('refuse'),
    undo: last('undo'),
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
