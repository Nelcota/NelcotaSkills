// Five skills on screens that work, where every control steps aside the first time it is pressed: what a list that
// arrives late does to a button. The click has to be tried again, or the skill reports what is not there. In a real
// Chromium; skipped without a browser.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#kit/browser.ts'

import { removeDir } from './remove-dir.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const TIMEOUT = 120_000

const work = mkdtempSync(join(tmpdir(), 'moving-page-'))

afterAll(() => removeDir(work))

const STEPS_ASIDE = `<script>
const moved = new WeakSet()
addEventListener('pointerdown', (event) => {
  const el = event.target.closest('button, a, select, input')
  if (el === null || moved.has(el)) return
  moved.add(el)
  el.style.translate = '0 calc(100% + 8px)'
  el.style.zIndex = '9'
  el.addEventListener('click', () => { el.style.translate = '' }, { once: true })
}, true)
</script>`

const pageFrom = (file: string) => {
  const target = join(work, file.replaceAll('/', '-'))

  writeFileSync(target, `${readFileSync(join(ROOT, file), 'utf8')}\n${STEPS_ASIDE}`)

  return target
}

const run = (script: string, args: string[]) =>
  new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = spawn(process.execPath, [join(ROOT, 'skills', script), ...args], {
      cwd: work,
    })
    let output = ''

    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk: Buffer) => {
        output += chunk.toString()
      })
    }

    child.once('close', (code) => resolve({ code, output }))
  })

const failures = (output: string) =>
  output.split('\n').filter((line) => line.startsWith('FAIL'))

const comesBack = async () => {
  const page = pageFrom('tools/skill-tests/nelcota-back/fixtures/keeps.html')
  const { code, output } = await run('nelcota-back/scripts/trips.ts', [
    page,
    '--do',
    'type:#search=chair',
    '--more',
    '#more',
    '--open',
    '#orders a',
    '--overlay',
    '#filters -> #panel -> #close',
  ])

  expect(failures(output)).toEqual([])
  expect(code).toBe(0)
}

const removesAndTicks = async () => {
  const page = pageFrom('tools/skill-tests/nelcota-complete/fixtures/works.html')
  const { code, output } = await run('nelcota-complete/scripts/hands.ts', [
    page,
    '--rows',
    '#list tr',
    '--remove',
    '.delete',
    '--all',
    '#all',
    '--count',
    '#count',
    '--bulk',
    '#archive',
    '--form',
    '#new -> #editor -> #cancel',
  ])

  expect(failures(output)).toEqual([])
  expect(code).toBe(0)
}

const readsTheMenu = async () => {
  const page = pageFrom('tools/skill-tests/nelcota-contrast/fixtures/menu.html')
  const { output } = await run('nelcota-contrast/scripts/contrast.ts', [
    'audit',
    page,
    '--out',
    'contrast',
    '--scheme',
    'light',
    '--no-shots',
    '--viewport',
    '1280x800',
    '--open',
    '#toggle',
    '--expect',
    '#menu',
  ])

  expect(output).not.toContain('not on screen')
  expect(readFileSync(join(work, 'contrast', 'report.json'), 'utf8')).toContain('#menu > a')
}

const opensTheDrawer = async () => {
  const page = pageFrom('skills/nelcota-sidebar/examples/app.html')
  const { code, output } = await run('nelcota-sidebar/scripts/measure.ts', [
    page,
    '--toggle',
    '#collapse-toggle',
    '--menu',
    '#menu-button',
  ])

  expect(output).toContain('PASS')
  expect(code).toBe(0)
}

const measuresTheOpenMenu = async () => {
  const page = pageFrom('tools/skill-tests/nelcota-contrast/fixtures/menu.html')
  const steps = [{ click: '#toggle' }, { waitFor: '.menu.open' }]

  writeFileSync(
    join(work, 'inkline.json'),
    JSON.stringify({ scenarios: [{ name: 'menu', steps }] }),
  )

  const { output } = await run('nelcota-inkline/scripts/inkline.ts', [
    'audit',
    page,
    '--config',
    'inkline.json',
    '--out',
    'inkline',
  ])

  expect(output).not.toContain('did not appear')
}

describe.skipIf(findBrowser(null) === null)('a page that moves what is pressed', () => {
  test.concurrent('nelcota-back takes its trips', comesBack, TIMEOUT)
  test.concurrent('nelcota-complete uses every button', removesAndTicks, TIMEOUT)
  test.concurrent('nelcota-contrast reads the menu it opened', readsTheMenu, TIMEOUT)
  test.concurrent(
    'nelcota-sidebar folds the menu and opens the drawer',
    opensTheDrawer,
    TIMEOUT,
  )
  test.concurrent(
    'nelcota-inkline opens the menu, on a phone too',
    measuresTheOpenMenu,
    TIMEOUT,
  )
})
