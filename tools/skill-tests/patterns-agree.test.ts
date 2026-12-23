// The code a skill tells people to copy has to pass the other skills' checks: pages from nelcota-lists must survive
// Back, a deletion from nelcota-complete must keep the focus, and the phone menu must close on Back. The pages are
// built from the code blocks themselves, so an edit there is tested here. Skipped without a browser.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#kit/browser.ts'

import { removeDir } from './remove-dir.ts'

const SKILLS = fileURLToPath(new URL('../../skills/', import.meta.url))
const TIMEOUT = 90_000

const work = mkdtempSync(join(tmpdir(), 'patterns-'))

// The first code block of a section.
const codeOf = (skill: string, title: string) => {
  const text = readFileSync(join(SKILLS, skill, 'references', 'patterns.md'), 'utf8')
  const section = text.split(`\n## ${title}\n`)[1]?.split('\n## ')[0] ?? ''
  const code = section.split('```js\n')[1]?.split('```')[0]

  if (code === undefined) throw new Error(`${skill} has no code under "${title}"`)

  return code
}

const pageOf = (name: string, body: string, script: string) => {
  const file = join(work, `${name}.html`)

  writeFileSync(
    file,
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>${name}</title><body>${body}<script type="module">${script}</script></body></html>`,
  )

  return file
}

const LIST_BODY = `<label>Search <input id="searchInput"></label>
  <label><input type="checkbox" id="selectAll"> Select all</label>
  <p id="count" role="status"></p><table><tbody id="list"></tbody></table>
  <button id="previous">Previous</button> <span id="place"></span> <button id="next">Next</button>`

const listsPage = () =>
  pageOf(
    'lists',
    LIST_BODY,
    `const [searchInput, selectAll, count, list, previous, next, place] =
      ['searchInput', 'selectAll', 'count', 'list', 'previous', 'next', 'place'].map((id) => document.getElementById(id))
    ${codeOf('nelcota-lists', 'Table with pages')}
    const orders = Array.from({ length: 250 }, (_, at) => ({ id: at + 1, clientId: at % 2, total: 10 + at }))
    prepare(orders, [{ id: 0, name: 'Ana' }, { id: 1, name: 'Bruno' }])
    start()`,
  )

const removalPage = () =>
  pageOf(
    'removal',
    `<h1 id="title" tabindex="-1">Orders</h1><table><tbody id="list"></tbody></table><p id="notice" role="status"></p>`,
    `const [title, list, notice] = ['title', 'list', 'notice'].map((id) => document.getElementById(id))
    const saved = sessionStorage.getItem('items')
    const items = saved === null ? Array.from({ length: 8 }, (_, at) => ({ id: String(at), name: 'Order ' + at })) : JSON.parse(saved)
    const save = () => sessionStorage.setItem('items', JSON.stringify(items))
    const drawRow = ({ id, name }) => '<tr data-id="' + id + '"><td>' + name + '</td><td><button class="delete" aria-label="Delete ' + name + '">Delete</button></td></tr>'
    const draw = () => { list.innerHTML = items.map(drawRow).join('') }
    const notify = (text, { label, run }) => {
      const button = document.createElement('button')
      button.id = 'undo'
      button.textContent = label
      button.addEventListener('click', () => { run(); notice.replaceChildren() })
      notice.replaceChildren(text, button)
    }
    ${codeOf('nelcota-complete', 'Undo instead of a question')}
    list.addEventListener('click', (event) => {
      if (event.target.matches('.delete')) remove(event.target.closest('tr').dataset.id)
    })
    draw()`,
  )

const run = (script: string, args: string[]) =>
  new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = spawn(process.execPath, [join(SKILLS, script), ...args])
    let output = ''

    const read = (chunk: Buffer) => {
      output += chunk.toString()
    }

    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.once('close', (code) => resolve({ code, output }))
  })

const TRIPS = 'nelcota-back/scripts/trips.ts'
const HANDS = 'nelcota-complete/scripts/hands.ts'
const FOCUS = 'nelcota-focus/scripts/focus.ts'

afterAll(() => removeDir(work))

describe.skipIf(findBrowser(null) === null)(
  'the code one skill gives passes the others',
  () => {
    test.concurrent(
      'pages from nelcota-lists keep the search and the page on reload and in a link',
      async () => {
        const { code, output } = await run(TRIPS, [
          listsPage(),
          '--do',
          'type:#searchInput=ana',
          '--do',
          'click:#next',
        ])

        expect(output).toContain('PASS    reload keeps the state')
        expect(output).not.toContain('FAIL')
        expect(code).toBe(0)
      },
      TIMEOUT,
    )

    test.concurrent(
      'select all from nelcota-lists follows the rows',
      async () => {
        const { code, output } = await run(HANDS, [
          listsPage(),
          '--rows',
          '#list tr',
          '--all',
          '#selectAll',
          '--count',
          '#count',
          '--search',
          '#searchInput',
        ])

        expect(output).toContain('PASS    select all')
        expect(output).not.toContain('FAIL')
        expect(code).toBe(0)
      },
      TIMEOUT,
    )
  },
)

describe.skipIf(findBrowser(null) === null)(
  'the code one skill gives keeps the focus and Back',
  () => {
    test.concurrent(
      'deleting with the code of nelcota-complete keeps the focus and can be undone',
      async () => {
        const page = removalPage()
        const [focus, hands] = await Promise.all([
          run(FOCUS, [
            'audit',
            page,
            '--remove',
            '.delete',
            '--viewport',
            '1280x800',
            '--no-shots',
            '--out',
            mkdtempSync(join(work, 'out-')),
            '--fail-on',
            'warn',
            '--format',
            'text',
          ]),
          run(HANDS, [page, '--rows', '#list tr', '--remove', '.delete', '--undo', '#undo']),
        ])

        expect(focus.output).not.toContain('removal-lost')
        expect(focus.code).toBe(0)
        expect(hands.output).toContain('PASS    deleting')
        expect(hands.code).toBe(0)
      },
      TIMEOUT,
    )

    test.concurrent(
      'Back closes the phone menu of nelcota-sidebar',
      async () => {
        const { code, output } = await run(TRIPS, [
          join(SKILLS, 'nelcota-sidebar/examples/app.html'),
          '--overlay',
          '#menu-button -> #drawer -> #drawer-close',
        ])

        expect(output).toContain('PASS    phone: Back closes only #drawer')
        expect(output).not.toContain('FAIL')
        expect(code).toBe(0)
      },
      TIMEOUT,
    )
  },
)
