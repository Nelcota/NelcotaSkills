// End to end: the trips in a real Chromium, on a page that forgets and on one that keeps. Skipped without a browser.

import { describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#skills/nelcota-back/scripts/kit/browser.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-back/scripts/trips.ts', import.meta.url),
)
const FIXTURES = fileURLToPath(new URL('fixtures/', import.meta.url))
const BROWSER_TIMEOUT = 120_000

const OPTIONS = [
  '--do',
  'type:#search=chair',
  '--do',
  'select:#status=paid',
  '--more',
  '#more',
  '--open',
  '#orders a',
  '--overlay',
  '#filters -> #panel -> #close',
]

const run = (page: string, options: string[]) =>
  new Promise<{ code: number | null; lines: string[] }>((resolve) => {
    const child = spawn(process.execPath, [CLI, join(FIXTURES, page), ...options])
    let output = ''

    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.once('close', (code) => resolve({ code, lines: output.trim().split('\n') }))
  })

const failed = (lines: string[]) =>
  lines.filter((line) => line.startsWith('FAIL')).map((line) => line.slice(8).split(':')[0])

describe.skipIf(findBrowser(null) === null)('nelcota-back in a real browser', () => {
  test.concurrent(
    'names every trip a forgetful page does not survive',
    async () => {
      const { code, lines } = await run('forgets.html', OPTIONS)

      expect(code).toBe(1)
      expect(failed(lines)).toEqual([
        'reload keeps the state',
        'the link opens the same state in a clean tab',
        'Back from an item keeps the state, the items and the place',
        'Back from an item keeps the changed controls',
        'phone',
      ])
    },
    BROWSER_TIMEOUT,
  )

  test.concurrent(
    'passes a page that keeps its state, an unknown value in the link included',
    async () => {
      const { code, lines } = await run('keeps.html', OPTIONS)

      expect(failed(lines)).toEqual([])
      expect(lines.join('\n')).toContain('an unknown "status" in the link')
      expect(code).toBe(0)
    },
    BROWSER_TIMEOUT,
  )

  test.concurrent(
    'says a script that did not run before anything else',
    async () => {
      const { code, lines } = await run('clash.html', OPTIONS)

      expect(code).toBe(1)
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain("'STATUS' has already been declared")
    },
    BROWSER_TIMEOUT,
  )

  test.concurrent(
    'says which trips were not taken',
    async () => {
      const { code, lines } = await run('keeps.html', [])

      expect(code).toBe(0)
      expect(lines.filter((line) => line.startsWith('skipped'))).toHaveLength(3)
    },
    BROWSER_TIMEOUT,
  )
})
