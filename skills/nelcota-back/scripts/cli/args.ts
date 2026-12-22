// The command line: the page, what a person changes on it, the item they open and the overlays they close with Back.

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { allOk, fail, ok, type Result } from '../kit/result.ts'

export type Step = { kind: 'type' | 'select'; selector: string; value: string } | { kind: 'click'; selector: string }

export type Overlay = { opener: string; panel: string; closer: string }

export type Plan = {
  url: string | null
  local: string | null
  steps: Step[]
  more: string | null
  open: string | null
  overlays: Overlay[]
  browser: string | null
}

export const USAGE = `node scripts/trips.ts <url or html file> [options]

Takes the trips people take, in a real browser, and names the ones the page does not survive.

  --do "type:<selector>=<text>"        types it, one key at a time
  --do "select:<selector>=<value>"     picks that option value
  --do "click:<selector>"              clicks a filter, a tab, a page number
  --more <selector>                    "load more": clicked twice before the item is opened
  --open <selector>                    links to the detail page: the last one on screen is opened, then Back
  --overlay "<opener> -> <panel> -> <closer>"   opened on a phone, closed with Back and with its closer
  --browser <path>                     a Chromium, when none is found

--do and --overlay repeat. Quote every selector. Run it again on the detail page's own URL for its tabs.
Exit: 0 every trip taken passed, 1 a trip failed, 2 bad usage, 3 the page or the browser failed.`

const VALUE_FLAGS = new Set(['do', 'more', 'open', 'overlay', 'browser'])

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

  if (rest === undefined) return fail(`--do takes type:, select: or click:, got "${text}"`)

  if (kind === 'click') return ok({ kind, selector: rest })

  const at = rest.lastIndexOf('=')

  if (at <= 0 || (kind !== 'type' && kind !== 'select')) return fail(`--do ${text}: write <selector>=<value>`)


  return ok({ kind, selector: rest.slice(0, at), value: rest.slice(at + 1) })
}

export const parseOverlay = (text: string): Result<Overlay> => {
  const parts = text.split('->').map((part) => part.trim())
  const [opener, panel, closer] = parts

  if (opener === undefined || panel === undefined || closer === undefined || parts.length > 3 || parts.includes('')) return fail(`--overlay takes "<opener> -> <panel> -> <closer>", got "${text}"`)


  return ok({ opener, panel, closer })
}

const targetOf = (given: string | undefined, cwd: string): Result<{ url: string | null; local: string | null }> => {
  if (given === undefined) return fail('no page given')

  const path = resolve(cwd, given)

  if (existsSync(path)) return ok({ url: null, local: path })

  if (/^https?:\/\//.test(given) && URL.canParse(given)) return ok({ url: given, local: null })


  return fail(`"${given}" is neither a file nor a web URL`)
}

export const parseArgs = (args: string[], cwd: string): Result<Plan> => {
  const raw = readRaw(args)

  if (!raw.ok) return raw

  const { positional, flags } = raw.value

  if (positional.length > 1) return fail(`one page at a time, got ${positional.join(' ')}: quote every selector`)

  const target = targetOf(positional[0], cwd)

  if (!target.ok) return target

  const steps = allOk((flags.get('do') ?? []).map(parseStep))

  if (!steps.ok) return steps

  const overlays = allOk((flags.get('overlay') ?? []).map(parseOverlay))

  if (!overlays.ok) return overlays

  const last = (name: string) => flags.get(name)?.at(-1) ?? null

  return ok({ ...target.value, steps: steps.value, overlays: overlays.value, more: last('more'), open: last('open'), browser: last('browser') })
}
