// End to end, in a real Chromium: an audit of the user's own tab leaves their draft alone and says yes to nothing.
// Skipped on machines without a browser.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#kit/browser.ts'

import { removeDir } from './remove-dir.ts'

const pathOf = (path: string) => fileURLToPath(new URL(path, import.meta.url))

const BROWSER_TIMEOUT = 240_000

const work = mkdtempSync(join(tmpdir(), 'user-tab-'))

afterAll(async () => {
  await removeDir(work)
})

const keepsTheDraft = () => {
  const args = [pathOf('../../skills'), pathOf('fixtures/draft.html'), work]
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [pathOf('user-tab-runner.ts'), ...args],
    { encoding: 'utf8', timeout: BROWSER_TIMEOUT },
  )
  const kept = { code: 3, saysWhy: true, note: 'a draft' }

  expect(stderr).toBe('')
  expect(JSON.parse(stdout)).toEqual({
    drafts: { inkline: kept, focus: kept, contrast: kept },
    answers: ['no'],
  })
}

describe.skipIf(findBrowser(null) === null)("the user's own tab", () => {
  test('keeps its draft and has no question answered for it', keepsTheDraft, BROWSER_TIMEOUT)
})
