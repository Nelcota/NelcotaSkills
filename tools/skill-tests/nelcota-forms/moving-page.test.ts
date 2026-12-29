// End to end, in a real Chromium: right forms on a page that moves the button under the pointer, and on one that is
// slow to say what went wrong. A computer with much to do turns every page into these.

import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport } from '#skills/nelcota-forms/scripts/cli/report.ts'
import { findFullBrowser } from '#skills/nelcota-forms/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-forms/scripts/forms.ts', import.meta.url),
)
const BROWSER_TIMEOUT = 120_000

const work = mkdtempSync(join(tmpdir(), 'forms-moving-'))

afterAll(() => removeDir(work))

const MOVES = `addEventListener('pointerdown', () => {
  document.body.insertAdjacentHTML('afterbegin', '<p style="height:80px">Aviso</p>')
}, { capture: true, once: true })`

const page = (delay: number, extra: string) => `<!doctype html>
<html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Contato</title>
<style>body{font:16px/1.5 sans-serif;margin:24px}input,button{font:inherit;display:block}</style>
<form id="contato">
  <label for="nome">Nome completo</label><input id="nome" name="nome" autocomplete="name" required>
  <p id="aviso" role="alert"></p>
  <button>Enviar</button>
</form>
<script>
let isSending = false
document.getElementById('contato').addEventListener('submit', async (event) => {
  event.preventDefault()
  if (isSending) return
  isSending = true
  const answer = await fetch('/api/contato', { method: 'POST', body: new FormData(event.target) }).catch(() => null)
  setTimeout(() => {
    isSending = false
    if (!answer?.ok) document.getElementById('aviso').textContent = 'Não foi enviado. Tente de novo.'
  }, ${String(delay)})
})
${extra}
</script></html>`

const auditOf = async (name: string, html: string) => {
  writeFileSync(join(work, `${name}.html`), html)

  const child = Bun.spawn([process.execPath, CLI, 'audit', `${name}.html`, '--out', name], {
    cwd: work,
    stdout: 'ignore',
    stderr: 'ignore',
  })

  await child.exited

  const report: unknown = JSON.parse(readFileSync(join(work, name, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error('not a nelcota-forms report')

  return (report.runs[0]?.findings ?? []).map((finding) => `${finding.rule}: ${finding.cause}`)
}

describe.skipIf(findFullBrowser(null) === null)(
  'nelcota-forms on a page that moves or lags',
  () => {
    test(
      'aims again when the page moves the button under the pointer',
      async () => {
        expect(await auditOf('moves', page(0, MOVES))).toEqual([])
      },
      BROWSER_TIMEOUT,
    )

    test(
      'waits for an error that shows two seconds after the answer',
      async () => {
        expect(await auditOf('late', page(2000, ''))).toEqual([])
      },
      BROWSER_TIMEOUT,
    )
  },
)
