// Regression tests for edge cases across rules, on both TypeScript APIs.

import { afterAll, expect, test } from 'bun:test'

import { removeDir } from '../remove-dir.ts'
import { audit, summaryOf, TYPESCRIPTS, writeProject } from './project.ts'

const TIMEOUT = 60_000
const made: string[] = []

const project = (
  files: Record<string, string>,
  options: Parameters<typeof writeProject>[1] = {},
) => {
  const dir = writeProject(files, options)

  made.push(dir)

  return dir
}

afterAll(async () => {
  await Promise.all(made.map((dir) => removeDir(dir)))
})

const ANY_EXTRA = `type Order = { id: string }

export const assigned = (text: string) => {
  let order: Order
  order = JSON.parse(text)

  return order
}

export const assignedNullish = (text: string, current: Order | undefined) => {
  let order = current
  order ??= JSON.parse(text)

  return order
}

export const inObject = (text: string) => {
  const box: { order: Order } = { order: JSON.parse(text) }

  return box
}

export const inObjectInferred = (text: string) => {
  const box = { order: JSON.parse(text) }

  return box
}

export const inObjectUnknown = (text: string) => {
  const box: { order: unknown } = { order: JSON.parse(text) }

  return box
}

export const inArray = (text: string) => {
  const list: Order[] = [JSON.parse(text)]

  return list
}

export const inArrayUnknown = (text: string) => {
  const list: unknown[] = [JSON.parse(text)]

  return list
}

export const withSatisfies = (text: string) => JSON.parse(text) satisfies Order
export const withSatisfiesUnknown = (text: string) => JSON.parse(text) satisfies unknown

export const withDefault = (text: string, order: Order = JSON.parse(text)) => order

export class Holder {
  order: Order = JSON.parse('{}')
}

export const honestPromise = (res: Response) => {
  const body: Promise<unknown> = res.json()

  return body
}
`

const ANY_BRANCHES = `type View = { mode: 'day' | 'week' }
type Save = (view: View) => void

const base: View = { mode: 'day' }
declare const isView: (value: unknown) => value is View
declare const parseView: (value: unknown) => View

export const ternary = (text: string | null): View => (text ? JSON.parse(text) : base)
export const orElse = (text: string): View => JSON.parse(text) || base
export const nullish = (text: string): View => JSON.parse(text) ?? base
export const last = (text: string): View | '' => text && JSON.parse(text)
export const nested = (text: string | null): View => (text === null ? base : (JSON.parse(text) ?? base))
export const awaited = async (res: Response): Promise<View> => (res.ok ? await res.json() : base)
export const blocked = (text: string | null): View => {
  return text ? JSON.parse(text) : { mode: 'day' }
}
export const passed = (save: Save, text: string) => save(JSON.parse(text) ?? base)
export const both = (first: string, second: string): View =>
  first ? JSON.parse(first)
    : JSON.parse(second)
export const inferred = (text: string | null) => {
  const view = text ? JSON.parse(text) : null

  return view
}

export const cast = (text: string | null): View => (text ? (JSON.parse(text) as View) : base)
export const unknownKept = (text: string | null) => {
  const view: unknown = text ? JSON.parse(text) : null

  return isView(view) ? view : base
}
export const checked = (text: string | null): View => (text ? parseView(JSON.parse(text)) : base)
export const onlyAsked = (text: string): View => (JSON.parse(text) ? base : base)
`

const CASTS_EXTRA = `type Order = { id: string; total: number }

export const promiseCast = (res: Response) => res.json() as Promise<Order>
export const promiseUnknown = (res: Response) => res.json() as Promise<unknown>
export const widenedAny = (text: string) => (JSON.parse(text) as Order) as { id: string }
export const widenedNarrow = (event: Event) => (event.target as HTMLInputElement) as HTMLElement
export const widenedDouble = (row: Record<string, unknown>) =>
  (row as unknown as Order) as { id: string }
`

const SWITCHES_EXTRA = `type Status = 'open' | 'paid' | 'shipped'

export const wideCase = (status: Status, dynamic: string) => {
  switch (status) {
    case dynamic:
      return 1
    case 'paid':
      return 2
  }

  return 0
}

export const wideCaseDefault = (status: Status, dynamic: string) => {
  switch (status) {
    case dynamic:
      return 1
    default:
      return 0
  }
}

export const unionCase = (status: Status, partial: 'open' | 'paid') => {
  switch (status) {
    case partial:
      return 1
    case 'shipped':
      return 2
  }

  return 0
}
`

const COMMENTS_EXTRA = [
  "export const single = '// @ts-ignore'",
  'export const dbl = "// @ts-nocheck"',
  'export const blockStr = "/* @ts-ignore */"',
  'export const expectStr = "// @ts-expect-error"',
  'export const tpl = `// @ts-ignore\n/* @ts-expect-error */`',
  'export const re = /\\/\\/\\s*@ts-(ignore|nocheck)/g',
  'export const reClass = /[//]@ts-ignore/',
  'export const div = (a: number, b: number) => a / b // @ts-ignore',
  'export const inTpl = (x: number) => `val: ${/* @ts-ignore */ x} // @ts-ignore`',
  '// @ts-expect-error\r\nexport const crlf: number = 1',
].join('\n')

test.each(TYPESCRIPTS)(
  'any: catches post-declaration assignments, object/array literals, satisfies, fields and default params (TypeScript $name)',
  ({ dir: typescript }) => {
    const report = audit(project({ 'src/any-extra.ts': ANY_EXTRA }), typescript)

    expect(summaryOf(report)).toEqual([
      'unchecked-any src/any-extra.ts:5',
      'unchecked-any src/any-extra.ts:12',
      'unchecked-any src/any-extra.ts:18',
      'unchecked-any src/any-extra.ts:36',
      'unchecked-any src/any-extra.ts:47',
      'unchecked-any src/any-extra.ts:50',
      'unchecked-any src/any-extra.ts:53',
      'any-inferred src/any-extra.ts:24',
    ])
  },
  TIMEOUT,
)

test.each(TYPESCRIPTS)(
  'any: follows the value into the branches of ? :, ||, ?? and && (TypeScript $name)',
  ({ dir: typescript }) => {
    const report = audit(project({ 'src/branches.ts': ANY_BRANCHES }), typescript)

    expect(report.errors).toBe(0)
    expect(summaryOf(report)).toEqual([
      ...[8, 9, 10, 11, 12, 13, 15, 17, 19, 20, 27].map(
        (line) => `unchecked-any src/branches.ts:${String(line)}`,
      ),
      'any-inferred src/branches.ts:22',
    ])
    expect(report.findings[0]?.root).toBe('JSON.parse()')
    expect(report.findings[5]?.root).toBe('res.json()')
  },
  TIMEOUT,
)

test.each(TYPESCRIPTS)(
  'casts: catches Promise<any> casts and unsafe casts wrapped in widening casts (TypeScript $name)',
  ({ dir: typescript }) => {
    const report = audit(project({ 'src/casts-extra.ts': CASTS_EXTRA }), typescript)

    expect(summaryOf(report)).toEqual([
      'double-cast src/casts-extra.ts:8',
      'narrowing-cast src/casts-extra.ts:6',
      'unchecked-any src/casts-extra.ts:3',
      'unchecked-any src/casts-extra.ts:5',
    ])
  },
  TIMEOUT,
)

test.each(TYPESCRIPTS)(
  'switch: wide string or union-typed case expressions do not disable exhaustiveness checks (TypeScript $name)',
  ({ dir: typescript }) => {
    const report = audit(project({ 'src/switch-extra.ts': SWITCHES_EXTRA }), typescript)

    expect(summaryOf(report)).toEqual([
      'non-exhaustive src/switch-extra.ts:4',
      'non-exhaustive src/switch-extra.ts:24',
      'default-swallows src/switch-extra.ts:15',
    ])
    expect(report.findings[0]?.cause).toContain('"open", "shipped"')
    expect(report.findings[1]?.cause).toContain('"open", "paid"')
    expect(report.findings[2]?.cause).toContain('"open", "paid", "shipped"')
  },
  TIMEOUT,
)

test.each(TYPESCRIPTS)(
  'comments: skips strings, templates and regexes, catches real comments and CRLF bare @ts-expect-error (TypeScript $name)',
  ({ dir: typescript }) => {
    const report = audit(project({ 'src/comments-extra.ts': COMMENTS_EXTRA }), typescript)

    expect(summaryOf(report)).toEqual([
      'ts-ignore src/comments-extra.ts:9',
      'ts-ignore src/comments-extra.ts:10',
      'bare-expect-error src/comments-extra.ts:11',
    ])
  },
  TIMEOUT,
)

test.each(TYPESCRIPTS)(
  'style casts allow CSS variables alongside checked ordinary properties (TypeScript $name)',
  ({ dir: typescript }) => {
    const code = `type CSSProperties = { color?: string; display?: 'flex' | 'grid' }
export const style = { '--gap': '4px', color: 'red' } as CSSProperties
export const bad = { '--gap': '4px', display: 'oops' } as CSSProperties
export const other = { '--gap': '4px', color: 'red' } as { id: number }
`
    const report = audit(project({ 'src/style.ts': code }), typescript)

    expect(summaryOf(report)).toEqual([
      'narrowing-cast src/style.ts:3',
      'narrowing-cast src/style.ts:4',
    ])
  },
  TIMEOUT,
)
