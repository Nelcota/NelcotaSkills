// A page audited from a file path: its modules run and its files in the folder above load, as on a server. Opened as
// file:// the browser blocks modules, and an audit would call clean a page it never saw. Skipped without a browser.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { findFullBrowser } from '#kit/browser.ts'

import { removeDir } from './remove-dir.ts'

const SKILLS = fileURLToPath(new URL('../../skills/', import.meta.url))
const TIMEOUT = 90_000

const site = mkdtempSync(join(tmpdir(), 'local-files-'))
const page = join(site, 'pages', 'home.html')

for (const folder of ['pages', 'js', 'css']) mkdirSync(join(site, folder))

writeFileSync(
  page,
  '<!doctype html><html lang="en"><meta charset="utf-8"><title>Home</title><link rel="stylesheet" href="../css/base.css"><body><script type="module" src="../js/draw.js"></script></body></html>',
)
writeFileSync(join(site, 'css', 'base.css'), 'body{background:#fff}#pale{color:#bbb}')
writeFileSync(
  join(site, 'js', 'draw.js'),
  'document.body.innerHTML = `<nav class="sidebar"><a href="#one">One</a><a href="#two">Two</a></nav><p id="pale">Pale text</p><div id="fake" style="cursor:pointer">Open</div>`; document.querySelector("#fake").onclick = () => {}',
)

const run = (tool: string, script: string, args: string[]) =>
  new Promise<string>((resolve) => {
    const child = spawn(process.execPath, [
      join(SKILLS, `nelcota-${tool}`, 'scripts', script),
      ...args,
    ])
    let output = ''

    const read = (chunk: Buffer) => {
      output += chunk.toString()
    }

    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.once('close', () => resolve(output))
  })

const audit = (tool: string, target: string) =>
  run(tool, `${tool}.ts`, [
    'audit',
    target,
    '--viewport',
    '1280x800',
    '--no-shots',
    '--out',
    mkdtempSync(join(site, 'out-')),
  ])

afterAll(() => removeDir(site))

describe.skipIf(findFullBrowser(null) === null)('a page given as a file', () => {
  test.concurrent(
    'contrast reads what a module drew, with the stylesheet of the folder above',
    async () => {
      expect(await audit('contrast', page)).toContain('#pale')
      expect(await audit('contrast', pathToFileURL(page).href)).toContain('#pale')
    },
    TIMEOUT,
  )

  test.concurrent(
    'focus reads what a module drew',
    async () => {
      expect(await audit('focus', page)).toContain('#fake')
    },
    TIMEOUT,
  )

  test.concurrent(
    'inkline measures what a module drew',
    async () => {
      const output = await audit('inkline', page)

      expect(output).toContain('"errors":0')
      expect(output).not.toContain('nothing to measure')
    },
    TIMEOUT,
  )

  test.concurrent(
    'the sidebar meter finds a sidebar a module drew',
    async () => {
      expect(
        await run('sidebar', 'measure.ts', [page, '--map', '--column', '.sidebar']),
      ).toContain('.sidebar (')
    },
    TIMEOUT,
  )
})
