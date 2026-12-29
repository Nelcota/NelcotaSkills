// End to end in a real browser, with little for the skill to try: a form alone, a page with no data, a blank one.

import { describe, expect, test } from 'bun:test'

import { findBrowser } from '#skills/nelcota-slow/scripts/kit/browser.ts'

import { fixture, run, SAVE, those, TIMEOUT } from './run-slow.ts'

describe.skipIf(findBrowser(null) === null)('nelcota-slow with less to try', () => {
  test.concurrent(
    'tries a form with no list, and sees the typed text go',
    async () => {
      const { code, lines } = await run(fixture('form-only.html'), SAVE)

      expect(code).toBe(1)
      expect(those(lines, 'FAIL').join('\n')).toContain(
        'the save failed and what was typed is gone',
      )
      expect(those(lines, 'skipped')).toHaveLength(5)
    },
    TIMEOUT,
  )

  test.concurrent(
    'says when a page asks the server for nothing, and when it cannot be opened',
    async () => {
      const [still, blank] = await Promise.all([
        run('<!doctype html><title>Still</title><h1>Opening hours</h1>', []),
        run('<!doctype html><title>Nothing</title>', []),
      ])

      expect(still.code).toBe(0)
      expect(those(still.lines, 'skipped').join('\n')).toContain('asked the server for no data')
      expect(blank.code).toBe(3)
      expect(blank.lines.join('\n')).toContain('the page is blank')
    },
    TIMEOUT,
  )
})
