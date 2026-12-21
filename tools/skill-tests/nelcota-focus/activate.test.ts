// Regressions in a real Chromium: controls Tab reaches that no key works, and hand cursors that promise nothing.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport } from '#skills/nelcota-focus/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-focus/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-focus/scripts/focus.ts', import.meta.url),
)
const KEYS = fileURLToPath(new URL('fixtures/keys.html', import.meta.url))
const BROWSER_TIMEOUT = 120_000

const work = mkdtempSync(join(tmpdir(), 'focus-keys-'))

const auditPage = async (page: string, out: string, ...flags: string[]) => {
  const args = [CLI, 'audit', page, '--out', out, '--viewport', '1280x800', '--no-shots']
  const child = spawn(process.execPath, [...args, ...flags], { cwd: work, stdio: 'ignore' })

  await new Promise((exited) => child.once('exit', exited))

  const report: unknown = JSON.parse(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-focus report`)

  return report.runs.flatMap((run) =>
    run.findings.flatMap(({ sev, rule, els }) => els.map((el) => `${sev} ${rule} ${el}`)),
  )
}

const CURSORS = ['issue unreachable #clickable', 'issue unreachable #outer']

const pressesHandMadeControls = async () => {
  const [pressed, skipped] = await Promise.all([
    auditPage(KEYS, 'keys'),
    auditPage(KEYS, 'skip', '--no-activate'),
  ])

  expect(pressed).toEqual([
    ...CURSORS,
    'issue no-key-action #mute',
    'issue no-key-action #roleless',
    'warn unreachable #maybe',
    'warn no-key-action #own-keys',
    'warn no-key-action #delegated',
  ])
  expect(skipped).toEqual([...CURSORS, 'warn unreachable #maybe'])
}

describe.skipIf(findBrowser(null) === null)('nelcota-focus, keys on hand-made controls', () => {
  test(
    'distinguishes clipped outlines and shadow rings from missing rings',
    async () => {
      const page = fileURLToPath(new URL('fixtures/clip.html', import.meta.url))
      const findings = await auditPage(page, 'clip')

      expect(findings).toContain('issue clipped-ring #outline')
      expect(findings.some((entry) => entry.endsWith('clipped-ring #shadow'))).toBe(true)
    },
    BROWSER_TIMEOUT,
  )

  test(
    'tells a silent control from a working one, and a clickable box from a hand cursor',
    pressesHandMadeControls,
    BROWSER_TIMEOUT,
  )
})

afterAll(() => removeDir(work))
