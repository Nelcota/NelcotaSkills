// What the eye saw and the probe did not: names beside avatars, badges inside a wrapper, letter-spacing, buttons
// beside fields, the words of a card around its table, and empty elements that still take a gap. Each one has a
// quiet twin, a page that only looks like it. One browser runs every case. Skipped without a Chromium.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#skills/nelcota-inkline/scripts/kit/browser.ts'
import { isRecord } from '#skills/nelcota-inkline/scripts/kit/result.ts'
import type { ProbeResult } from '#skills/nelcota-inkline/scripts/probe/types.ts'

import { removeDir } from '../../remove-dir.ts'
import type { PageCase } from './page-runner.ts'

const RUNNER = fileURLToPath(new URL('page-runner.ts', import.meta.url))
const TIMEOUT = 120_000

const page = (name: string, body: string, head: string, dir = 'ltr'): PageCase => ({
  name,
  html: `<!doctype html><html dir="${dir}"><head><style>body{margin:0;font:14px/20px sans-serif}${head}</style></head><body><main style="width:500px">${body}</main></body></html>`,
  width: 1000,
  height: 800,
  action: 'probe',
})

const PEOPLE = ['Ana', 'Bruno', 'Carla', 'Davi', 'Elisa']

const rows = (row: (name: string, index: number) => string) =>
  PEOPLE.map((name, index) => row(name, index)).join('')

const LIST = '.r{display:flex;align-items:center;gap:12px;padding:8px}'
const AVATAR = `${LIST}.a{display:grid;place-items:center;flex:none;width:40px;height:40px;background:#ddd}.a.co{width:36px}`
const PILL = `${LIST}.p{padding:2px 8px;background:#ddd}`
const END = `${LIST}.end{margin-left:auto;display:flex;gap:4px}.b{padding:2px 8px;background:#ddd}`

const badgeRow = (push: string) =>
  rows(
    (name, index) =>
      `<div class="r"><span>${name}</span><span class="end"><span class="b"${index === 2 ? ` style="${push}"` : ''}>Sales</span></span></div>`,
  )

const amounts = (spacing: string) =>
  rows(
    (_, index) =>
      `<p style="margin:0"><span class="n"${index === 1 ? ` style="letter-spacing:${spacing}"` : ''}>${String(index)}40</span></p>`,
  )

const FORM =
  '.f{display:flex;align-items:flex-end;gap:8px}.w{display:grid;gap:4px}input,button,textarea{box-sizing:border-box;height:40px;border:1px solid #888;background:#fff;margin:0}'

const form = (button: string, after = '') =>
  `<div class="f"><div class="w"><label for="q">Search</label><input id="q" type="search">${after}</div><button type="button" style="${button}">Go</button></div>`

const CARD =
  '.c{border:1px solid #ccc;background:#fff}table{width:100%;border-collapse:collapse}td{padding:8px 16px}'

const card = (inset: number, around = '') =>
  `<div class="c" style="${around}"><table><tbody>${rows((name) => `<tr><td>${name}</td><td>10</td></tr>`)}</tbody></table><p style="margin:0;padding:8px ${String(inset)}px">Five people</p></div>`

const CASES: PageCase[] = [
  page(
    'avatar',
    rows(
      (name, index) =>
        `<div class="r"><span class="a${index === 1 ? ' co' : ''}">${name.slice(0, 2)}</span><a href="#">${name}</a></div>`,
    ),
    AVATAR,
  ),
  page(
    'hugging-pill',
    rows(
      (name, index) =>
        `<div class="r"><span class="p">${['New', 'Pro', 'VIP', 'Old', 'Fix'][index] ?? ''}</span><a href="#">${name}</a></div>`,
    ),
    PILL,
  ),
  page('badge', badgeRow('margin-right:3px'), END),
  page(
    'badge-rtl',
    badgeRow('margin-left:3px'),
    END.replace('margin-left', 'margin-right'),
    'rtl',
  ),
  page(
    'ragged-wrapper',
    rows(
      (name) =>
        `<div class="r"><span>${name}</span><span class="end" style="width:90px"><span>${name.repeat(2)}</span></span></div>`,
    ),
    END,
  ),
  page(
    'empty-after-badge',
    rows(
      (name, index) =>
        `<div class="r"><span>${name}</span><span class="end"><span class="b">Sales</span>${index === 2 ? '<span class="dot"></span>' : ''}</span></div>`,
    ),
    END,
  ),
  page('spaced', amounts('2px'), 'p{text-align:right}'),
  page('spaced-rtl', amounts('2px'), 'p{text-align:left}', 'rtl'),
  page('button-lower', form('margin-bottom:-4px'), FORM),
  page('button-shorter', form('height:34px'), FORM),
  page('button-far', form('margin-bottom:-12px'), FORM),
  page(
    'button-textarea',
    form('margin-bottom:-4px').replace(
      '<input id="q" type="search">',
      '<textarea id="q"></textarea>',
    ),
    FORM,
  ),
  page('empty-error', form('', '<p class="error" style="margin:0"></p>'), FORM),
  page('card-footer', card(12), CARD),
  page('card-padded', card(12, 'padding:8px'), CARD),
]

const work = mkdtempSync(join(tmpdir(), 'inkline-blind-'))
const results = new Map<string, unknown>()
const hasBrowser = findBrowser(null) !== null

beforeAll(() => {
  if (!hasBrowser) return

  const file = join(work, 'cases.json')

  writeFileSync(file, JSON.stringify(CASES))

  const run = spawnSync(process.execPath, [RUNNER, file], {
    encoding: 'utf8',
    timeout: TIMEOUT,
  })
  const parsed: unknown = JSON.parse(run.stdout === '' ? '{}' : run.stdout)

  if (!isRecord(parsed)) throw new Error(`the runner printed no results: ${run.stderr}`)

  for (const [name, value] of Object.entries(parsed)) results.set(name, value)
}, TIMEOUT)

afterAll(async () => {
  await removeDir(work)
})

const isProbeResult = (value: unknown): value is ProbeResult =>
  isRecord(value) && isRecord(value['sum']) && Array.isArray(value['clusters'])

// Every cluster as "axis delta property", so a test sees the extra ones too.
const findings = (name: string) => {
  const value = results.get(name)

  if (!isProbeResult(value)) throw new Error(`case ${name} returned no probe result`)

  return value.clusters.map(
    (cluster) =>
      `${cluster.axes.join()} ${String(cluster.delta)} ${cluster.cause?.prop ?? cluster.hint ?? '-'}`,
  )
}

describe.skipIf(!hasBrowser)('columns the eye reads', () => {
  test('names after the initials of an avatar are a column, moved by a narrower avatar', () => {
    expect(findings('avatar')).toEqual(['label-x -4 width'])
  })

  test('names after a pill that hugs its text are not a column', () => {
    expect(findings('hugging-pill')).toEqual([])
  })

  test('a badge pushed in by its own margin is caught inside its wrapper, in both directions', () => {
    expect(findings('badge')).toEqual(['trail-x -3 margin-right'])
    expect(findings('badge-rtl')).toEqual(['trail-x 3 margin-left'])
  })

  test('start-aligned text in a trailing wrapper of a fixed width keeps the wrapper edge', () => {
    expect(findings('ragged-wrapper')).toEqual([])
  })

  test('the space after the last letter is not ink, in both directions', () => {
    expect(findings('spaced')).toEqual(['label-end -2 letter-spacing'])
    expect(findings('spaced-rtl')).toEqual(['label-x 2 letter-spacing'])
  })

  test('the footer of a card is compared with the table that fills it, not with one set inside its padding', () => {
    expect(findings('card-footer')).toEqual(['label-x -4 padding-left'])
    expect(findings('card-padded')).toEqual([])
  })
})

describe.skipIf(!hasBrowser)('a button beside a field', () => {
  test('is a miss when it sits a few pixels lower, blamed on its margin', () => {
    expect(findings('button-lower')).toEqual(['center-y 4 margin-bottom'])
  })

  test('is fine when it shares the bottom edge, stands far apart or sits beside a textarea', () => {
    expect(findings('button-shorter')).toEqual([])
    expect(findings('button-far')).toEqual([])
    expect(findings('button-textarea')).toEqual([])
  })
})

describe.skipIf(!hasBrowser)('an empty element that still takes a gap', () => {
  test('is named when it lifts a field off its button or a badge off the edge', () => {
    expect(findings('empty-error').join('|')).toMatch(
      /^center-y 4 [^|]*p\.error is empty[^|]*$/,
    )
    expect(findings('empty-after-badge').join('|')).toMatch(
      /^trail-x -4 [^|]*span\.dot is empty[^|]*$/,
    )
  })
})
