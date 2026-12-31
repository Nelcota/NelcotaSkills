import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { findBrowser } from '#skills/nelcota-sidebar/scripts/kit/browser.ts'
import { launch, loadSnippets } from '#skills/nelcota-sidebar/scripts/measure-browser.ts'
import {
  answerOf,
  runFolds,
  type Reading,
} from '#skills/nelcota-sidebar/scripts/measure-folds.ts'
import { readOptions } from '#skills/nelcota-sidebar/scripts/measure-options.ts'

const EXAMPLE = readFileSync(
  fileURLToPath(new URL('../../../skills/nelcota-sidebar/examples/app.html', import.meta.url)),
  'utf8',
)
const TIMEOUT = 60_000
const folder = mkdtempSync(join(tmpdir(), 'nelcota-sidebar-folds-'))

afterAll(() => rmSync(folder, { recursive: true, force: true }))

const without = (piece: string) => {
  expect(EXAMPLE).toContain(piece)

  return EXAMPLE.replace(piece, '')
}

const judge = async (name: string, html: string) => {
  const file = join(folder, `${name}.html`)
  const { options, error } = readOptions(
    [pathToFileURL(file).href, '--toggle', '#collapse-toggle'],
    {
      isFile: () => false,
      absolute: (path) => path,
    },
  )

  writeFileSync(file, html)

  if (options === null) throw new Error(error)

  const { browser, error: launchError } = await launch(null)

  if (browser === null) throw new Error(launchError)

  const failures: string[] = []

  try {
    const line = await runFolds(
      { browser, options, source: loadSnippets(), errors: [] },
      failures,
    )

    return { line, failures }
  } finally {
    await browser.close()
  }
}

describe.skipIf(findBrowser(null) === null)(
  'rows with a list, clicked in a real browser',
  () => {
    test(
      'the example folds every list, and its row with a page opens it first',
      async () => {
        expect(await judge('right', EXAMPLE)).toEqual({
          line: 'rows with a list ✓ (3 fold on a click, "Reports" opens its page first)',
          failures: [],
        })
      },
      TIMEOUT,
    )

    test(
      'a row that only leads to the page it is already in is a dead click',
      async () => {
        const { failures } = await judge(
          'dead',
          without('          link.nextElementSibling.click()\n'),
        )

        expect(failures).toHaveLength(1)
        expect(failures[0]).toContain('"Reports" has a list and a page of its own')
      },
      TIMEOUT,
    )

    test(
      'a heading that says it folds and folds nothing is reported',
      async () => {
        const { failures } = await judge(
          'stuck',
          EXAMPLE.replaceAll(
            '[aria-controls$="-fold"]\')) {',
            '[aria-controls$="-fold"]:not(.section-heading)\')) {',
          ),
        )

        expect(failures).toEqual([
          '"Workspace" says it has a list (aria-expanded), and a click on it does not fold or open it',
        ])
      },
      TIMEOUT,
    )
  },
)

const reading = (url: string, seen: string, expanded: string): Reading => ({
  url,
  seen,
  rows: [{ key: 'a', name: 'Reports', kind: 'fold', expanded, isHere: false }],
})

test('an address that changed counts as opened, even when the list moved too', () => {
  expect(answerOf(reading('/a', 'x', 'true'), reading('/b', 'y', 'false'), 'a')).toBe('opened')
})

test('a list that changed, or a state that did, counts as folded', () => {
  expect(answerOf(reading('/a', 'x|y', 'true'), reading('/a', 'x', 'true'), 'a')).toBe('folded')
  expect(answerOf(reading('/a', 'x', 'true'), reading('/a', 'x', 'false'), 'a')).toBe('folded')
  expect(answerOf(reading('/a', 'x', 'true'), reading('/a', 'x', 'true'), 'a')).toBe('nothing')
})
