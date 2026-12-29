import { expect, test } from 'bun:test'

import { parseArgs } from '#skills/nelcota-clicks/scripts/cli/args.ts'
import { inTurns } from '#skills/nelcota-clicks/scripts/cli/run.ts'
import type { Thing } from '#skills/nelcota-clicks/scripts/probe/types.ts'

const parse = (...args: string[]) => parseArgs(args, '/work')

const PAGE = 'http://localhost:3000/'

test('reads the steps in order, keeping what a selector and a value may hold', () => {
  const plan = parse(
    PAGE,
    '--do',
    'click:a[href="/a=b"]',
    '--do',
    'type:input[name=code]=Ana=1=',
  )

  expect(plan).toMatchObject({
    ok: true,
    value: {
      url: PAGE,
      width: 1280,
      limit: 80,
      steps: [
        { kind: 'click', selector: 'a[href="/a=b"]' },
        { kind: 'type', selector: 'input[name=code]', value: 'Ana=1=' },
      ],
    },
  })
})

test.each([
  [[]],
  [[PAGE, 'nav', 'a']],
  [[PAGE, '--limit', '0']],
  [[PAGE, '--width', 'phone']],
  [[PAGE, '--do', 'press:#a']],
  [[PAGE, '--unknown', 'x']],
  [[PAGE, '--scope']],
])('refuses %p', (args) => {
  expect(parse(...args).ok).toBe(false)
})

const thing = (group: string, name: string): Thing => ({
  key: 0,
  id: name,
  kind: 'control',
  name,
  where: group,
  group,
  href: null,
  rawHref: null,
  hasList: false,
  isSelected: false,
})

test('a long list does not take the turn of the rest', () => {
  const things = [
    thing('row', 'r1'),
    thing('row', 'r2'),
    thing('row', 'r3'),
    thing('menu', 'm1'),
  ]

  expect(inTurns(things).map(({ name }) => name)).toEqual(['r1', 'm1', 'r2', 'r3'])
})
