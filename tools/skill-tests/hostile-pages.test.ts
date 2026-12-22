// The audits on pages real sites have and tidy examples do not: content inside a panel that scrolls, a zoomed page,
// fields in a web component, an element replaced while it is read, content in an iframe. Skipped without a browser.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findFullBrowser } from '#kit/browser.ts'

import { removeDir } from './remove-dir.ts'

const SKILLS = fileURLToPath(new URL('../../skills/', import.meta.url))
const TIMEOUT = 90_000

const work = mkdtempSync(join(tmpdir(), 'hostile-'))

const pageOf = (name: string, body: string, css = '') => {
  const file = join(work, `${name}.html`)

  writeFileSync(
    file,
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>${name}</title><style>body{margin:0;background:#fff;color:#111;font:16px sans-serif}${css}</style><body>${body}</body></html>`,
  )

  return file
}

const audit = (tool: string, page: string) =>
  new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = spawn(process.execPath, [
      join(SKILLS, `nelcota-${tool}`, 'scripts', `${tool}.ts`),
      'audit',
      page,
      '--viewport',
      '1280x800',
      '--no-shots',
      '--out',
      mkdtempSync(join(work, 'out-')),
    ])
    let output = ''

    const read = (chunk: Buffer) => {
      output += chunk.toString()
    }

    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.once('close', (code) => resolve({ code, output }))
  })

const ROWS = '<p>Readable line</p>'.repeat(200)
const GRAY = '<p id="gray" style="color:#bbb">Too light to read</p>'
const PANELS = 'main{display:flex;height:100vh}nav,section{overflow:auto;flex:1}'

const panels = pageOf(
  'panels',
  `<main><nav>${ROWS.repeat(3)}</nav><section>${ROWS.slice(0, ROWS.length / 4)}${GRAY}</section></main>`,
  PANELS,
)
const zoomed = pageOf(
  'zoomed',
  '<label for="city">City</label><input id="city" style="border:1px solid #767676;background:#fff">',
  'body{zoom:1.5}',
)
const FIELD = '<label>Name <input name="name"></label><input id="bare" name="phone">'
const component = pageOf(
  'component',
  `<x-form></x-form><script>customElements.define('x-form', class extends HTMLElement {
    connectedCallback() { this.attachShadow({ mode: 'open' }).innerHTML = '<form>${FIELD}<button>Send</button></form>' }
  })</script>`,
)
const edited = pageOf(
  'edited',
  `<form class="edit"><input type="hidden" name="id"><select name="children" aria-label="Children"><option>0</option></select><p style="color:#bbb">Too light to read</p><button>Save</button></form>`,
)
const chart = pageOf(
  'chart',
  '<svg viewBox="0 0 400 200" width="800" height="400"><rect width="400" height="200" fill="#fff"/><text id="pale" x="20" y="40">January</text><text id="dark" x="20" y="90">February</text><text id="onbar" x="20" y="140" fill="#fff"><tspan>March</tspan></text></svg>',
  'text{fill:#bbb;font-size:9px}#dark{fill:#222}#onbar{fill:#fff}',
)
const redrawn = pageOf(
  'redrawn',
  `<div id="app"></div><script>
    const draw = () => { app.innerHTML = '<button>Save</button><button>Cancel</button>' }
    draw(); setInterval(draw, 40)
  </script>`,
)
const framed = pageOf(
  'framed',
  '<h1>Payment</h1><label>Name <input name="name"></label><button>Pay</button><iframe title="Card" srcdoc="<input>" width="300" height="100"></iframe>',
)

describe.skipIf(findFullBrowser(null) === null)(
  'contrast on pages that are hard to read',
  () => {
    test.concurrent(
      'contrast reads the second panel to its end, however long the first one is',
      async () => {
        expect((await audit('contrast', panels)).output).toContain('#gray')
      },
      TIMEOUT,
    )

    test.concurrent(
      'a field named id or children does not hide the form that holds it',
      async () => {
        const { output } = await audit('contrast', edited)

        expect(output).toContain('form.edit > p')
        expect(output).not.toContain('object')
      },
      TIMEOUT,
    )

    test.concurrent(
      'contrast reads the labels of a chart by their fill',
      async () => {
        const { output } = await audit('contrast', chart)

        expect(output).toContain('#pale')
        expect(output).toContain('fill #bbbbbb → #')
        expect(output).not.toContain('#dark')
      },
      TIMEOUT,
    )

    test.concurrent(
      'contrast sees the edge of a field on a zoomed page',
      async () => {
        expect((await audit('contrast', zoomed)).output).not.toContain('field-edge')
      },
      TIMEOUT,
    )
  },
)

describe.skipIf(findFullBrowser(null) === null)('pages that are hard to read', () => {
  test.concurrent(
    'forms reads the fields inside a web component',
    async () => {
      const { output } = await audit('forms', component)

      expect(output).toContain('no-label')
      expect(output).toContain('#bare')
    },
    TIMEOUT,
  )

  test.concurrent(
    'focus blames nothing on an element the page replaced',
    async () => {
      const { output } = await audit('focus', redrawn)

      expect(output).not.toContain('no-name')
      expect(output).not.toContain('no-ring')
    },
    TIMEOUT,
  )

  test.concurrent.each(['contrast', 'focus', 'inkline', 'forms'])(
    '%s says an iframe was not read',
    async (tool) => {
      expect((await audit(tool, framed)).output).toContain('1 iframe was not read')
    },
    TIMEOUT,
  )
})

afterAll(() => removeDir(work))
