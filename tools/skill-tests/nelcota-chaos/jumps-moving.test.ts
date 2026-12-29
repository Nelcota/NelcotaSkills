// The "jumps" scenario in a real Chromium, on a page that moves the button under the pointer: what the button does
// must still be seen. Skipped on machines without a browser.

import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport } from '#skills/nelcota-chaos/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-chaos/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-chaos/scripts/chaos.ts', import.meta.url),
)
const BROWSER_TIMEOUT = 120_000

const work = mkdtempSync(join(tmpdir(), 'jumps-moving-'))

afterAll(() => removeDir(work))

const PAGE = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Terms</title>
<main><h1>Your order</h1><button id="terms" type="button">Read the terms</button><div style="height:3000px"></div></main>
<script>
addEventListener('pointerdown', () => {
  document.body.insertAdjacentHTML('afterbegin', '<div style="height:80px"></div>')
}, { capture: true, once: true })
document.getElementById('terms').addEventListener('click', () => { document.body.style.overflow = 'hidden' })
</script></html>`

const kindsFound = async () => {
  writeFileSync(join(work, 'page.html'), PAGE)

  const flags = ['--scenarios', 'jumps', '--no-shots', '--viewports', '1280', '--out', 'out']
  const child = Bun.spawn([process.execPath, CLI, 'audit', 'page.html', ...flags], {
    cwd: work,
    stdout: 'ignore',
    stderr: 'ignore',
  })

  await child.exited

  const report: unknown = JSON.parse(readFileSync(join(work, 'out', 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error('not a nelcota-chaos report')

  return report.groups.map(({ cause }) => cause.kind)
}

describe.skipIf(findBrowser(null) === null)('jumps scenario on a page that moves', () => {
  test(
    'aims again, and sees what the button does',
    async () => {
      expect(await kindsFound()).toContain('scroll-lock')
    },
    BROWSER_TIMEOUT,
  )
})
