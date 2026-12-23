// What reach finds after a change, and what it leaves out.

import { afterAll, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { reportText } from '#skills/nelcota-rigor/scripts/reach/report.ts'
import { parseDiff } from '#skills/nelcota-rigor/scripts/reach/repository.ts'

import { removeDir } from '../remove-dir.ts'
import { CLI, type Files, placesIn, runGit, writeProject } from './project.ts'

const made: string[] = []

const project = (before: Files, change: Files) => {
  const dir = writeProject(before, change)

  made.push(dir)

  return dir
}

const filesFound = (before: Files, change: Files) => [
  ...new Set(placesIn(project(before, change)).map((place) => place.at)),
]

afterAll(async () => {
  await Promise.all(made.map((dir) => removeDir(dir)))
})

test('a number: as a factor, in words, in a pattern and as a list of that many items', () => {
  const found = filesFound(
    {
      'src/card/limit.ts': 'export const MAX_INSTALLMENTS = 10\n',
      'src/card/fees.ts': 'const FEES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 9]\n',
      'src/card/reader.ts': 'const SALE = /^V (\\d+) (0[1-9]|10)X$/\n',
      'src/products/caption.ts':
        'export const caption = (price: number) => `${price * 0.1} in installments`\n',
      'data/store.json': '{ "banner": "up to ten installments on the card" }\n',
      'src/stock/shelf.ts': 'export const SHELVES = 10\n',
      'src/card/total.ts': 'export const cents = (value: number) => value * 1000\n',
    },
    { 'src/card/limit.ts': 'export const MAX_INSTALLMENTS = 12\n' },
  )

  expect(found.toSorted()).toEqual([
    'data/store.json:1',
    'src/card/fees.ts:1',
    'src/card/reader.ts:1',
    'src/products/caption.ts:1',
  ])
})

test('a percentage: 2 is also 1.02 and 2%', () => {
  const found = filesFound(
    {
      'src/billing/late.ts': 'const LATE_FEE = 2\n',
      'src/billing/preview.ts': 'const total = (value: number) => value * 1.02\n',
      'docs/billing.md': 'A late bill pays 2% more.\n',
    },
    { 'src/billing/late.ts': 'const LATE_FEE = 3\n' },
  )

  expect(found.toSorted()).toEqual(['docs/billing.md:1', 'src/billing/preview.ts:1'])
})

test('a renamed field: used, in another case and built from pieces', () => {
  const places = placesIn(
    project(
      {
        'src/order.ts': 'export type Order = {\n  createdAt: string\n}\n',
        'src/list.ts': 'export const when = (order: Order) => order.createdAt\n',
        'src/timeline.ts': 'const date = (order: Order, step: string) => order[`${step}At`]\n',
        'data/columns.csv': 'id;created_at;total\n',
        'src/other.ts': 'export const created = 1\n',
      },
      { 'src/order.ts': 'export type Order = {\n  purchasedAt: string\n}\n' },
    ),
  )

  expect(places.map((place) => place.at).toSorted()).toEqual([
    'data/columns.csv:1',
    'src/list.ts:1',
    'src/timeline.ts:1',
  ])
  expect(places.find((place) => place.at === 'src/timeline.ts:1')?.why).toBe(
    'may be built from pieces here',
  )
})

test('a text: the same digits in another format and a short form', () => {
  const found = filesFound(
    {
      'data/team.json':
        '[\n  { "id": "v2", "role": "manager", "phone": "(11) 97777-0002" },\n  { "id": "v3" }\n]\n',
      'data/alerts.json': '["5511977770002", "5511966660009"]\n',
      'src/turns.ts': 'export const next = (id: number) => `v${(id % 3) + 1}`\n',
      'src/who.ts': 'const BOSSES = /^(owner|man)/\n',
    },
    { 'data/team.json': '[\n  { "id": "v3" }\n]\n' },
  )

  expect(found.toSorted()).toEqual(['data/alerts.json:1', 'src/turns.ts:1', 'src/who.ts:1'])
})

test('a deleted line does not list what its own file still uses', () => {
  const found = filesFound(
    {
      'data/team.json':
        '[\n  { "id": "ana", "role": "seller" },\n  { "id": "teo", "role": "seller" }\n]\n',
      'src/pay.ts': "export const isSeller = (role: string) => role === 'seller'\n",
      'data/badges.json': '{ "5B9E": "teo" }\n',
    },
    { 'data/team.json': '[\n  { "id": "ana", "role": "seller" }\n]\n' },
  )

  expect(found).toEqual(['data/badges.json:1'])
})

test('a new option: the lists of its siblings that do not have it', () => {
  const found = filesFound(
    {
      'src/pay/kinds.ts': "export const KINDS = ['card', 'slip'] as const\n",
      'src/pay/names.ts': "const NAMES = { card: 'Card', slip: 'Bank slip' }\n",
      'src/pay/screen.ts': "const buttons = ['card', 'slip', 'pix']\n",
      'src/pay/card.ts': "export const isCard = (kind: string) => kind === 'card'\n",
    },
    { 'src/pay/kinds.ts': "export const KINDS = ['card', 'slip', 'pix'] as const\n" },
  )

  expect(found.toSorted()).toEqual(['src/pay/card.ts:1', 'src/pay/names.ts:1'])
})

test('a corrected line: the same operation under other names, not every call of the method', () => {
  const found = filesFound(
    {
      'src/orders.ts': 'const cell = (text: string) => `"${text.replace(\'"\', \'""\')}"`\n',
      'src/customers.ts':
        "const quoted = (value: string) => '\"' + value.replace(/\"/, '\"\"') + '\"'\n",
      'src/slug.ts': "const slug = (name: string) => name.replace(' ', '-')\n",
    },
    {
      'src/orders.ts': 'const cell = (text: string) => `"${text.replaceAll(\'"\', \'""\')}"`\n',
    },
  )

  expect(found).toEqual(['src/customers.ts:1'])
})

test('a field read in another way, and the users of the function', () => {
  const places = placesIn(
    project(
      {
        'src/list.ts':
          'export const list = (sales: Sale[]) => sales.toSorted((a, b) => (a.code < b.code ? -1 : 1))\n',
        'src/page.ts':
          'export const page = (sales: Sale[], after: string) => list(sales).filter((sale) => sale.code > after)\n',
        'src/label.ts': 'export const label = (sale: Sale) => `${sale.code}`\n',
        'src/screen.ts':
          "import { list } from './list.ts'\n\nexport const screen = (sales: Sale[]) => list(sales).length\n",
      },
      {
        'src/list.ts':
          'export const list = (sales: Sale[]) => sales.toSorted((a, b) => Number(a.code) - Number(b.code))\n',
      },
    ),
  )

  expect(places).toEqual([
    { at: 'src/page.ts:1', why: 'compares, cuts or converts it' },
    { at: 'src/screen.ts:3', why: 'uses list' },
  ])
})

test('what a changed function fills, and who builds the same record', () => {
  const record = 'id, name: row.name, kind: row.kind, birth: row.birth'
  const places = placesIn(
    project(
      {
        'src/weight.ts':
          'export const readWeight = (text: string) => Number.parseInt(text, 10)\n',
        'src/register.ts': `export const register = (row: Row) => ({ id: 1, ${record}, weightKg: readWeight(row.weight) })\n`,
        'src/import.ts': `export const importRow = (row: Row) => ({ id: 2, ${record} })\n`,
        'src/bracelet.ts': 'export const code = (pet: Pet) => `P${pet.weightKg}`\n',
        'data/visits.json': '{ "day": "2024-01-10" }\n',
      },
      {
        'src/weight.ts':
          'export const readWeight = (text: string) => Number.parseFloat(text)\n',
        'src/register.ts': `export const register = (row: Row) => ({ id: 3, ${record}, weightKg: readWeight(row.weight) })\n`,
      },
    ),
  )

  expect(places).toEqual([
    { at: 'src/import.ts:1', why: 'fills the same fields' },
    { at: 'src/bracelet.ts:1', why: 'has weightKg' },
  ])
})

test('who else reads or writes the same file or table, and the values of a record written in the code', () => {
  const found = filesFound(
    {
      'src/prices.ts':
        "export const setPrice = (list: Price[]) => {\n  save('prices', list)\n}\n",
      'src/raise.ts':
        "export const raise = (rate: number) => save('prices', load('prices').map(up(rate)))\n",
      'data/hours.json':
        '[\n  {\n    "day": 5,\n    "opens": "08:00",\n    "closes": "18:00"\n  }\n]\n',
      'src/night.ts':
        "export const isNight = (hour: string) => hour < '08:00' || hour >= '18:00'\n",
      'src/colors.ts': "export const COLORS = ['prices', 'orders']\n",
    },
    {
      'src/prices.ts':
        "export const setPrice = (list: Price[]) => {\n  save('prices', list)\n  cache.clear()\n}\n",
      'data/hours.json':
        '[\n  {\n    "day": 5,\n    "opens": "08:00",\n    "closes": "18:00"\n  },\n  {\n    "day": 6,\n    "opens": "08:00",\n    "closes": "12:00"\n  }\n]\n',
    },
  )

  expect(found).toContain('src/raise.ts:1')
  expect(found).toContain('src/night.ts:1')
})

test('a function that clears a copy reaches who keeps another copy of the same value', () => {
  const places = placesIn(
    project(
      {
        'src/table.ts':
          'let table: Map<string, number> | null = null\n\nexport const priceOf = (id: string) => (table ??= load()).get(id)\n\nexport const setPrice = (id: string) => {\n  store(id)\n}\n',
        'src/bundle.ts':
          'const totals = new Map<string, number>()\n\nexport const totalOf = (id: string) => totals.get(id) ?? priceOf(id)\n',
        'src/label.ts': 'export const label = (id: string) => String(priceOf(id))\n',
      },
      {
        'src/table.ts':
          'let table: Map<string, number> | null = null\n\nexport const priceOf = (id: string) => (table ??= load()).get(id)\n\nexport const setPrice = (id: string) => {\n  store(id)\n  table = null\n}\n',
      },
    ),
  )

  expect(places).toEqual([
    {
      at: 'src/bundle.ts:3',
      why: 'uses priceOf, and this file keeps values in memory: can they be old?',
    },
    { at: 'src/label.ts:1', why: 'uses priceOf' },
  ])
})

test('the skills installed in the project are not searched', () => {
  const found = filesFound(
    {
      'src/tax.ts': 'export const TAX_RATE = 17\n',
      '.claude/skills/other/SKILL.md': 'A tax rate of 17%.\n',
    },
    { 'src/tax.ts': 'export const TAX_RATE = 18\n' },
  )

  expect(found).toEqual([])
})

test('a file that was deleted and one that is new', () => {
  const dir = project(
    {
      'data/coupon.json': '{ "code": "WELCOME" }\n',
      'src/home.ts': "export const coupon = 'WELCOME'\n",
      'src/a.ts': "export const LIST = ['one', 'two']\n",
    },
    { 'data/coupon.json': null, 'src/b.ts': "export const LIST = ['one', 'two', 'three']\n" },
  )

  runGit(dir, 'add', '-N', 'src/b.ts')

  expect(placesIn(dir).map((place) => place.at)).toEqual(['src/home.ts:1'])
})

test('compares with another commit, so a whole branch can be reviewed', () => {
  const dir = project(
    { 'src/tax.ts': 'export const TAX_RATE = 17\n', 'docs/tax.md': 'The tax rate is 17%.\n' },
    { 'src/tax.ts': 'export const TAX_RATE = 18\n' },
  )

  runGit(dir, 'commit', '-qam', 'after')

  expect(placesIn(dir)).toEqual([])
  expect(placesIn(dir, 'HEAD~1').map((place) => place.at)).toEqual(['docs/tax.md:1'])
})

test('a removed line that looks like a header of the diff stays a line', () => {
  const [hunk] = parseDiff(
    'diff --git a/q.sql b/q.sql\n--- a/q.sql\n+++ b/q.sql\n@@ -3 +3 @@\n--- old note\n+++ new note\n',
  )

  expect(hunk).toEqual({
    file: 'q.sql',
    line: 3,
    removed: ['-- old note'],
    added: ['++ new note'],
    isNew: false,
  })
})

test('the command: the report, an empty diff, a folder outside git and a wrong option', () => {
  const run = (...args: string[]) => spawnSync('node', [CLI, ...args], { encoding: 'utf8' })

  const dir = project(
    { 'src/tax.ts': 'export const TAX_RATE = 17\n', 'docs/tax.md': 'The tax rate is 17%.\n' },
    { 'src/tax.ts': 'export const TAX_RATE = 18\n' },
  )
  const outside = mkdtempSync(join(tmpdir(), 'reach-'))

  made.push(outside)

  expect(run(dir).stdout).toContain('docs/tax.md:1  (the same number)  The tax rate is 17%.')
  expect(JSON.parse(run(dir, '--json').stdout)).toHaveLength(1)
  expect(run(dir, '--base', 'nothing').status).toBe(2)
  expect(run(outside).stderr).toContain('not inside a git repository')
  expect(run('--wrong').status).toBe(2)
  expect(reportText([], 0)).toContain('The diff is empty')
  expect(reportText([], 1)).toContain('Nothing else')
})
