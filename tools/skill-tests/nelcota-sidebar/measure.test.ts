import { expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#skills/nelcota-sidebar/scripts/kit/browser.ts'

const SCRIPT = fileURLToPath(
  new URL('../../../skills/nelcota-sidebar/scripts/measure.ts', import.meta.url),
)
const EXAMPLE = fileURLToPath(
  new URL('../../../skills/nelcota-sidebar/examples/app.html', import.meta.url),
)
const HAS_CHROME = findBrowser(null) !== null

const runCli = (args: string[]) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: 'utf8',
    timeout: 60_000,
  })

  return { status, stdout, stderr }
}

test.skipIf(!HAS_CHROME)(
  'passes all desktop, collapse, reload, shortcut, phone and shot checks on examples/app.html',
  () => {
    const shots = mkdtempSync(join(tmpdir(), 'nelcota-sidebar-shots-'))

    try {
      const result = runCli([
        EXAMPLE,
        '--toggle',
        '#collapse-toggle',
        '--menu',
        '#menu-button',
        '--shortcut',
        'ControlOrMeta+B',
        '--shots',
        shots,
      ])

      // Compared with the output, so a failed check on CI shows which one and why.
      expect(result).toMatchObject({ status: 0 })
      expect(result.stdout).toContain('PASS')
      expect(existsSync(join(shots, 'open.png'))).toBe(true)
      expect(existsSync(join(shots, 'closed.png'))).toBe(true)
      expect(existsSync(join(shots, 'phone.png'))).toBe(true)
      expect(existsSync(join(shots, 'phone-drawer.png'))).toBe(true)
    } finally {
      rmSync(shots, { recursive: true, force: true })
    }
  },
  60_000,
)

test.skipIf(!HAS_CHROME)(
  'passes in RTL mode and maps knobs accurately on examples/app.html',
  () => {
    const rtl = runCli([
      EXAMPLE,
      '--toggle',
      '#collapse-toggle',
      '--menu',
      '#menu-button',
      '--shortcut',
      'ControlOrMeta+B',
      '--rtl',
    ])

    expect(rtl).toMatchObject({ status: 0 })
    expect(rtl.stdout).toContain('PASS')

    const mapped = runCli([EXAMPLE, '--map'])

    expect(mapped).toMatchObject({ status: 0 })
    expect(mapped.stdout).toContain('--sb-row: 2rem;')
    expect(mapped.stdout).toContain('--sb-pad: 0.5rem;')
  },
  60_000,
)
