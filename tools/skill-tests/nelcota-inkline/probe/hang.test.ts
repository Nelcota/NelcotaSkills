// The chosen tab or filter whose words sit on the line while its fill starts before it, and its quiet twins: pages
// where a fill wider than its words is on purpose. One browser runs every case. Skipped without a Chromium.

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

const HEAD = `*{box-sizing:border-box}body{margin:0;font:16px/24px sans-serif}main{width:600px;padding:32px}h1,p{margin:0 0 16px}
input{display:block;width:100%;height:48px;padding:0 16px;border:1px solid #888}
.tabs{display:flex;flex-wrap:wrap;gap:4px;margin:16px -16px}.tab{position:relative;padding:10px 16px;border:0;background:none;font:inherit}
.on{background:#222;color:#fff}.card{padding:16px;margin-bottom:16px;border:1px solid #888}`

const page = (name: string, body: string, head = '', dir = 'ltr'): PageCase => ({
  name,
  html: `<!doctype html><html dir="${dir}"><head><style>${HEAD}${head}</style></head><body><main>${body}</main></body></html>`,
  width: 1000,
  height: 800,
  action: 'probe',
})

const TOP = '<h1>Cases</h1><p>Find a case</p><input type="search">'

const tabs = (chosen = 'on', inside = '') =>
  `<div class="tabs"><button class="tab ${chosen}">${inside}All 10</button><button class="tab">Failed 2</button><button class="tab">Passed 6</button></div>`

const FOUND = '<p>10 cases</p>'
const LAYER = '<span style="position:absolute;inset:0;z-index:-1;background:#ccc"></span>'

const row = (name: string, chosen = '') => `<li><a class="tab ${chosen}">${name}</a></li>`

const MENU =
  'ul{list-style:none;margin:0 -16px;padding:0}li a{display:block;width:200px}.promo{width:180px}'

const GRADIENT = '.dim{background:linear-gradient(#333,#111);color:#fff}'
const WHITE = 'body{background:#fff}.white{background:#fff}'

// The row in a shadow root, inside a card of the page around it.
const COMPONENT = `<div class="card">${TOP}<x-tabs></x-tabs>${FOUND}</div><script>customElements.define('x-tabs', class extends HTMLElement {
  constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = \`<style>${HEAD}</style>${tabs()}\` }
})</script>`

// Thousands of badges: each one is a filled box, and the page is measured once for all of them.
const MANY = Array.from(
  { length: 1200 },
  (_, index) =>
    `<div style="display:flex;gap:12px"><span>Person ${String(index)}</span><span class="on">Sales</span><span class="on">Open</span></div>`,
).join('')

const LOUD: Record<string, PageCase> = {
  'a filter': page('filter', TOP + tabs() + FOUND),
  'a filter over a card on the line of its fill': page(
    'card',
    `${TOP}${tabs()}${FOUND}<div class="card" style="margin:40px -16px">A case</div>`,
  ),
  'a fill drawn by a layer': page('layer', TOP + tabs('', LAYER) + FOUND),
  'a fill drawn by a pseudo-element': page(
    'pseudo',
    TOP + tabs('via') + FOUND,
    '.via::before{content:"";position:absolute;inset:0;z-index:-1;background:#ccc}',
  ),
  'tabs that wrap': page('wrap', TOP + tabs() + FOUND, 'main{width:260px}'),
  'the last tab, alone on the second line': page(
    'last',
    `${TOP}<div class="tabs"><button class="tab">All 10</button><button class="tab">Failed 2</button><button class="tab on">Passed 6</button></div>${FOUND}`,
    'main{width:260px}',
  ),
  'one button alone': page(
    'alone',
    `${TOP}<button class="tab on" style="display:block;margin:16px -16px">New case</button>${FOUND}`,
  ),
  'a fill drawn by a gradient': page('gradient', TOP + tabs('dim') + FOUND, GRADIENT),
  'a fill of the color of the page with a shadow': page(
    'raised',
    TOP + tabs('white') + FOUND,
    `${WHITE}.white{box-shadow:0 1px 3px rgb(0 0 0/.4)}`,
  ),
  'tabs in a shadow root': page('component', COMPONENT),
  'right to left': page('rtl', TOP + tabs() + FOUND, '', 'rtl'),
}

const QUIET: Record<string, PageCase> = {
  'a fill on the line': page('on-line', TOP + tabs() + FOUND, '.tabs{margin:16px 0}'),
  'no tab filled': page('unfilled', TOP + tabs('') + FOUND),
  'a fill with no color': page(
    'clear',
    TOP + tabs('clear') + FOUND,
    '.clear{background:rgb(255 255 255/0);border:0 solid;box-shadow:0 0 #0000}',
  ),
  'a fill of the color of the page': page('same-color', TOP + tabs('white') + FOUND, WHITE),
  'a gradient that waits for the pointer': page(
    'waiting',
    TOP + tabs('dim') + FOUND,
    `${GRADIENT}.dim{background-size:0 2px;background-repeat:no-repeat;color:inherit}`,
  ),
  'a list of 1500 filled rows': page(
    'list',
    `${TOP}<ul>${row('Order', 'on').repeat(1500)}</ul>`,
    MENU,
  ),
  'a page of 2400 badges': page('many', TOP + MANY),
  'a menu beside a card on the line of its words': page(
    'menu',
    `<h1>Shop</h1><p>Pages</p><ul>${row('Home', 'on')}${row('Orders')}${row('Clients')}</ul><div class="card promo">Upgrade</div>`,
    MENU,
  ),
  'a button on the line of the field above it': page(
    'own-line',
    `<h1>Shop</h1><input type="search" style="width:240px;margin:0 -16px 8px"><a class="tab on" style="display:block;width:200px;margin:0 -16px 8px">New order</a><p>Pages</p><div class="card">Upgrade</div>`,
  ),
  'a band wider than the column': page(
    'band',
    `${TOP}<div class="on" style="margin:16px -16px;padding:10px 16px">Saved</div>${FOUND}`,
  ),
  'a field inside a card below': page(
    'inside',
    `<div style="margin-inline:-16px"><button class="tab on">All</button><div class="card"><p>Name</p><p>Cases</p><input></div></div>`,
  ),
  'no box to show where the column starts': page(
    'no-edge',
    `<h1>Cases</h1><p>Find a case</p>${tabs()}${FOUND}`,
  ),
  'a highlight inside a sentence': page(
    'mark',
    `${TOP}${FOUND}<p><mark style="margin:0 -16px;padding:0 16px">Ten</mark> cases</p>`,
  ),
}

const PAGES = [...Object.values(LOUD), ...Object.values(QUIET)]

const isProbe = (value: unknown): value is ProbeResult =>
  isRecord(value) && Array.isArray(value['clusters'])

const work = mkdtempSync(join(tmpdir(), 'inkline-hang-'))
const state: { results: Record<string, unknown> } = { results: {} }

const runAll = () => {
  const file = join(work, 'cases.json')

  writeFileSync(file, JSON.stringify(PAGES))

  const { stdout, stderr } = spawnSync(process.execPath, [RUNNER, file], {
    encoding: 'utf8',
    timeout: TIMEOUT,
  })
  const parsed: unknown = JSON.parse(stdout === '' ? '{}' : stdout)

  if (!isRecord(parsed)) throw new Error(stderr)

  state.results = parsed
}

const clustersOf = ({ name }: PageCase) => {
  const result = state.results[name]

  if (!isProbe(result)) throw new Error(`${name}: no result`)

  return result.clusters
}

afterAll(() => removeDir(work))

describe.skipIf(findBrowser(null) === null)('a fill that starts before the line', () => {
  beforeAll(runAll, TIMEOUT)

  test.each(Object.entries(LOUD))('%s: found', (_, entry) => {
    const isRtl = entry.name === 'rtl'

    expect(clustersOf(entry)).toMatchObject([
      { sev: 'miss', axes: [isRtl ? 'label-end' : 'label-x'], delta: isRtl ? 16 : -16, n: 1 },
    ])
  })

  test('names the negative margin of the row and says what is off', () => {
    const [cluster] = clustersOf(page('filter', ''))

    expect(cluster?.cause).toMatchObject({ prop: 'margin-left', is: '-16px', peers: '0px' })
    expect(cluster?.hint).toContain('its fill starts 16px before it')
  })

  test.each(Object.entries(QUIET))('%s: quiet', (_, entry) => {
    expect(clustersOf(entry)).toEqual([])
  })
})
