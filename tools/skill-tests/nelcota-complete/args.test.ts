import { expect, test } from 'bun:test'

import { parseArgs, parseForm, parseStep } from '#skills/nelcota-complete/scripts/cli/args.ts'
import { allMiss } from '#skills/nelcota-complete/scripts/cli/uses.ts'
import {
  countMiss,
  missingFrom,
  newLines,
} from '#skills/nelcota-complete/scripts/cli/verdict.ts'

const PAGE = 'http://localhost:5173/products'

const shown = (ticks: Array<boolean | null>, count: string | null = null) => ({
  rows: ticks.map((ticked, index) => ({ text: `Chair ${String(index)}`, ticked })),
  lines: ['Products'],
  count,
  all: null,
})

test('a step and a form are read, and refused with how to write them', () => {
  expect(parseStep('type:[name=q]=chair')).toEqual({
    ok: true,
    value: { kind: 'type', selector: '[name=q]', value: 'chair' },
  })
  expect(parseStep('press:#x')).toMatchObject({ ok: false })
  expect(parseForm('#new -> #form -> #cancel')).toEqual({
    ok: true,
    value: { opener: '#new', panel: '#form', closer: '#cancel' },
  })
  expect(parseForm('#new -> #form')).toMatchObject({ ok: false })
})

test('deleting takes the way to the button, from the row on', () => {
  expect(parseArgs([PAGE, '--rows', 'li', '--remove', '.open -> #delete'], '/')).toMatchObject({
    ok: true,
    value: { remove: ['.open', '#delete'], edit: null },
  })
  expect(parseArgs([PAGE], '/')).toMatchObject({ ok: true, value: { remove: [] } })
})

test('an option that uses the list needs the rows', () => {
  expect(parseArgs([PAGE, '--all', '#all'], '/')).toEqual({
    ok: false,
    error: '--all needs --rows, the selector of the rows',
  })
})

test('what writes never runs on a site somebody uses', () => {
  const site = 'https://shop.example.com/products'

  for (const [option, value] of [
    ['--remove', '.delete'],
    ['--bulk', '#archive'],
    ['--edit', '.edit -> #form -> #save'],
  ] as const) {
    expect(parseArgs([site, '--rows', 'li', option, value], '/')).toMatchObject({ ok: false })
  }

  expect(parseArgs([site, '--rows', 'li', '--all', '#all'], '/')).toMatchObject({ ok: true })
  expect(
    parseArgs(['http://127.0.0.1:3000', '--rows', 'li', '--bulk', '#archive'], '/'),
  ).toMatchObject({ ok: true })
})

test('select all is judged by the ticks and by the number the page shows', () => {
  expect(allMiss(shown([true, false, false]))).toBe('one press ticks 1 of 3 rows')
  expect(allMiss(shown([null, null]))).toBe('no row has a checkbox')
  expect(allMiss(shown([true, true], '2 selected'))).toBeNull()
  expect(allMiss(shown([true, true], '1 selected'))).toBe(
    '2 are ticked and the page says "1 selected"',
  )
  // Ticked on other pages too.
  expect(countMiss(shown([true, true], '45 of 120 selected'))).toBeNull()
})

test('two equal rows are two: one of them gone is a row gone', () => {
  const chair = { text: 'Chair', ticked: false }

  expect(missingFrom([chair, chair], [chair])).toEqual([chair])
  expect(missingFrom([chair], [chair])).toEqual([])
})

test('a row is not a message', () => {
  const before = shown([false])
  const after = { ...shown([false, false]), lines: ['Products', 'Chair 1', 'Nothing found'] }

  expect(newLines(before, after)).toEqual(['Nothing found'])
})
