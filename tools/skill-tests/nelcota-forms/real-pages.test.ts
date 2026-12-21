// End to end, in a real Chromium, against pages that are right but busy the way real ones are: a search form in the
// header, a ticking clock, analytics on every click, read-only and disabled fields, a honeypot, an API on another
// origin and a service worker. The audit must find nothing on them, still find a silent form behind the same noise,
// and never let a write reach the server.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport } from '#skills/nelcota-forms/scripts/cli/report.ts'
import { findFullBrowser } from '#skills/nelcota-forms/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-forms/scripts/forms.ts', import.meta.url),
)
const BROWSER_TIMEOUT = 180_000

const work = mkdtempSync(join(tmpdir(), 'forms-real-'))
const writes: string[] = []

// Answers the page's error the way most pages do: a 500 shows a message, a network error is swallowed. A CORS
// failure would then look like a silent form.
const formScript = (api: string, onFailure: string) => `<script>
const form = document.getElementById('cadastro')
const button = form.querySelector('button')
const notice = document.getElementById('aviso')
let pending = false
setInterval(() => { document.getElementById('relogio').textContent = new Date().toLocaleTimeString() }, 250)
form.addEventListener('submit', async (event) => {
  event.preventDefault()
  navigator.sendBeacon('/collect', 'submit')
  fetch('/analytics', { method: 'POST', body: 'event=submit', keepalive: true }).catch(() => {})
  if (pending) return
  pending = true
  button.setAttribute('aria-disabled', 'true')
  notice.textContent = ''
  const response = await fetch('${api}', { method: 'POST', body: new FormData(form) }).catch(() => null)
  pending = false
  button.removeAttribute('aria-disabled')
  if (response === null) return
  if (!response.ok) { ${onFailure}; return }
  form.reset()
})
</script>`

const page = (api: string, onFailure: string, extra = '') => `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Cadastro</title>
<style>body{font:16px/1.5 sans-serif;margin:24px}input,select,button{font:inherit}label{display:block;margin-top:8px}.hp{position:absolute;left:-9999px}</style></head>
<body>
<header><form action="/busca" role="search"><label for="q">Buscar produtos</label><input id="q" name="q" type="search"><button>Buscar</button></form><span id="relogio"></span><div><label>Filtro <input type="search"></label><button type="button">Conta</button></div></header>
<main>
<form id="cadastro" action="${api}" method="post">
  <label for="nome">Nome completo</label><input id="nome" name="nome" autocomplete="name" required>
  <label for="mae">Nome da mãe</label><input id="mae" name="nome_mae" required>
  <label for="contato">E-mail ou telefone</label><input id="contato" name="contato" required>
  <label for="email">E-mail</label><input id="email" name="email" type="email" autocomplete="email" required>
  <label for="cep">CEP</label><input id="cep" name="cep" inputmode="numeric" autocomplete="postal-code" required>
  <label for="rua">Rua</label><input id="rua" name="rua" autocomplete="address-line1" required>
  <label for="num">Número</label><input id="num" name="num" required>
  <label for="cidade">Cidade</label><input id="cidade" name="cidade" autocomplete="address-level2" readonly>
  <fieldset disabled><label for="uf">UF</label><input id="uf" name="uf" autocomplete="address-level1"></fieldset>
  <label for="validade">Data de validade do cupom</label><input id="validade" name="validade">
  <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
  <p id="aviso" role="alert"></p>
  <button type="submit">Enviar</button>
</form>
</main>
${formScript(api, onFailure)}
${extra}
</body></html>`

const SHOW_ERROR =
  "notice.textContent = 'Não conseguimos enviar agora. Seus dados continuam aqui.'"

const WORKER = `self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => event.respondWith(fetch(event.request)))`

const REGISTER = "<script>navigator.serviceWorker.register('/sw.js')</script>"

const server: { port: number; stop: () => void } = { port: 0, stop: () => undefined }

const pages = (port: number): Record<string, string> => {
  const otherOrigin = `http://localhost:${String(port)}/api/cadastro`

  return {
    '/quiet.html': page(otherOrigin, SHOW_ERROR),
    '/silent.html': page('/api/cadastro', 'void 0'),
    '/worker.html': page('/api/cadastro', SHOW_ERROR, REGISTER),
  }
}

// node:http, not Bun.serve: the test DOM replaces the global Response that Bun.serve needs.
const respond = (request: IncomingMessage, response: ServerResponse) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  const method = request.method ?? 'GET'

  const isWrite = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS'

  if (isWrite) writes.push(`${method} ${url.pathname}`)

  if (url.pathname === '/sw.js') {
    response.writeHead(200, { 'content-type': 'text/javascript' }).end(WORKER)

    return
  }

  const html = pages(server.port)[url.pathname]

  if (html === undefined) {
    response.writeHead(200, { 'content-type': 'application/json' }).end('{}')

    return
  }

  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html)
}

beforeAll(async () => {
  const running = createServer(respond)

  await new Promise<void>((resolve) => {
    running.listen(0, '127.0.0.1', resolve)
  })

  const address = running.address()

  server.port =
    typeof address === 'object' && address !== null ? (address satisfies AddressInfo).port : 0
  server.stop = () => {
    running.closeAllConnections()
    running.close()
  }
})

afterAll(async () => {
  server.stop()
  await removeDir(work)
})

// The server runs in this process: the CLI must run beside it, never block it.
const run = async (...args: string[]) => {
  const child = Bun.spawn([process.execPath, CLI, ...args], {
    cwd: work,
    stdout: 'ignore',
    stderr: 'ignore',
  })

  return child.exited
}

const audit = async (path: string, out: string) => {
  const code = await run(
    'audit',
    `http://127.0.0.1:${String(server.port)}${path}`,
    '--out',
    out,
    '--viewport',
    '390x844',
    '--no-shots',
  )
  const report: unknown = JSON.parse(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-forms report`)

  const first = report.runs[0]

  return {
    code,
    findings: first?.findings ?? [],
    notes: first?.notes ?? [],
    error: first?.error,
  }
}

const busyPagePasses = async () => {
  const { findings, notes, error } = await audit('/quiet.html', 'quiet')

  expect(error).toBeUndefined()
  expect(findings.map((finding) => `${finding.rule}: ${finding.cause}`)).toEqual([])
  // The search form posts as a page load: what its answer says is the server's, so it is a note, not a finding.
  expect(notes.some((note) => note.includes('posts as a page load'))).toBe(true)
  expect(notes.some((note) => note.includes('standalone search'))).toBe(true)
}

const silentFormIsFound = async () => {
  const rules = (await audit('/silent.html', 'silent')).findings.map((finding) => finding.rule)

  expect(rules).toContain('error-silent')
  expect(rules).not.toContain('double-submit')
}

const noWriteReachesTheServer = async () => {
  writes.length = 0

  const { error } = await audit('/worker.html', 'worker')

  expect(error).toBeUndefined()
  expect(writes).toEqual([])
}

const samePageTwiceIsNoRegression = async () => {
  await audit('/silent.html', 'again')

  expect(await run('compare', 'silent', 'again')).toBe(0)
}

describe.skipIf(findFullBrowser(null) === null)('nelcota-forms on real, busy pages', () => {
  test(
    'a right form among a search box, a clock, analytics, read-only fields and a honeypot has no finding',
    busyPagePasses,
    BROWSER_TIMEOUT,
  )

  test(
    'a form that swallows the error is still silent behind the same noise',
    silentFormIsFound,
    BROWSER_TIMEOUT,
  )

  test(
    'with a service worker on the page, no write reaches the server',
    noWriteReachesTheServer,
    BROWSER_TIMEOUT,
  )

  test(
    'the same page audited twice compares as no regression',
    samePageTwiceIsNoRegression,
    BROWSER_TIMEOUT,
  )
})
