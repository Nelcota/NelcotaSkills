// Turns the command line into a plan: the page, the viewports and color schemes, where the report goes.

import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { allOk, fail, ok, type Result } from '../kit/result.ts'
import type { Level } from '../color/color.ts'
import type { FailOn, Flags } from './args.ts'
import type { Scheme } from './page.ts'

export type Viewport = { name: string; width: number; height: number }

export type Plan = {
  target: string | null
  label: string
  viewports: Viewport[]
  schemes: Scheme[]
  // With no --scheme, dark is audited only when the page changes in it.
  autoDark: boolean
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
  // Clicked in order on every load, and what must then be on screen.
  open: string[]
  expect: string | null
}

// A wide screen and a phone: hero images crop differently, so text over them meets other pixels.
export const DEFAULT_VIEWPORTS: Viewport[] = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'narrow', width: 390, height: 844 },
]

const MIN_SIDE = 200
const MAX_SIDE = 4000

export const parseViewport = (text: string): Result<Viewport> => {
  const match = /^(\d+)x(\d+)$/.exec(text.trim())
  const width = Number(match?.[1])
  const height = Number(match?.[2])

  if (match === null || width < MIN_SIDE || height < MIN_SIDE || width > MAX_SIDE || height > MAX_SIDE) return fail(`--viewport is WxH between ${String(MIN_SIDE)} and ${String(MAX_SIDE)}, got "${text}"`)


  return ok({ name: `${String(width)}x${String(height)}`, width, height })
}

// A path on disk becomes a file:// URL; anything else must already be a URL.
export const targetOf = (given: string, cwd: string): Result<string> => {
  const path = resolve(cwd, given)

  if (existsSync(path)) return ok(pathToFileURL(path).href)

  if (URL.canParse(given)) return ok(given)


  return fail(`"${given}" is neither a file nor a URL`)
}

const resolveTarget = (positional: string[], flags: Flags, cwd: string): Result<string | null> => {
  const [given] = positional

  if (positional.length > 1) return fail('audit takes one page')

  if (given !== undefined) return targetOf(given, cwd)

  if (flags.cdp !== null) return ok(null)


  return fail('audit needs a URL or a file, or --cdp to audit a tab already open')
}

const resolveViewports = (given: string[]) => (given.length === 0 ? ok(DEFAULT_VIEWPORTS) : allOk(given.map(parseViewport)))

const labelOf = (positional: string[], flags: Flags) => positional[0] ?? flags.tab ?? flags.cdp ?? ''

export const resolvePlan = (positional: string[], flags: Flags, cwd: string): Result<Plan> => {
  const target = resolveTarget(positional, flags, cwd)

  if (!target.ok) return fail(target.error)


  const viewports = resolveViewports(flags.viewports)

  if (!viewports.ok) return fail(viewports.error)

  if (flags.open.length > 0 && flags.expect === null) return fail('--open needs --expect <selector>: what the click shows, checked while it is measured')


  const { viewports: _given, schemes, ...rest } = flags
  const autoDark = schemes.length === 0

  return ok({
    ...rest,
    target: target.value,
    label: labelOf(positional, flags),
    viewports: viewports.value,
    schemes: autoDark ? ['light', 'dark'] : [...new Set(schemes)],
    autoDark,
    out: resolve(cwd, flags.out),
  })
}
