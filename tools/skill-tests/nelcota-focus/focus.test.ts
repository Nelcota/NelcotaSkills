// End to end: the CLI in a real Chromium against examples/. Skipped on machines without one.

import { afterAll, describe, expect, test } from 'bun:test'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { isReport } from '#skills/nelcota-focus/scripts/cli/report.ts'
import { findBrowser } from '#skills/nelcota-focus/scripts/kit/browser.ts'

import { removeDir } from '../remove-dir.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-focus/scripts/focus.ts', import.meta.url),
)
const EXAMPLES = fileURLToPath(
  new URL('../../../skills/nelcota-focus/examples/', import.meta.url),
)
const STRICT_CSP = fileURLToPath(new URL('fixtures/strict-csp/', import.meta.url))
const BROWSER_TIMEOUT = 120_000

const work = mkdtempSync(join(tmpdir(), 'focus-test-'))

const cli = (...args: string[]) => {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: work,
    encoding: 'utf8',
    timeout: BROWSER_TIMEOUT,
  })

  return { code: result.status, stdout: result.stdout }
}

const audit = (example: string, out: string, ...flags: string[]) => {
  const result = cli(
    'audit',
    resolve(EXAMPLES, example),
    '--out',
    out,
    '--viewport',
    '1280x800',
    ...flags,
  )
  const report: unknown = JSON.parse(readFileSync(join(work, out, 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error(`${out}/report.json is not a nelcota-focus report`)

  return { ...result, report, findings: report.runs[0]?.findings ?? [] }
}

const findsEveryPlantedFailure = () => {
  const { code, findings } = audit('broken.html', 'before', '--fail-on', 'issue')
  const seen = findings.map((finding) => `${finding.sev} ${finding.rule}`)

  expect(code).toBe(1)
  expect(seen).toEqual([
    'issue no-ring',
    'issue hidden-focus',
    'issue hidden-focus',
    'issue obscured',
    'issue obscured',
    'issue unreachable',
    'issue no-key-action',
    'issue no-name',
    'issue no-focus-in',
    'issue no-focus-in',
    'issue trap-leak',
    'issue no-escape',
    'warn order',
    'warn no-arrows',
    'warn handmade-modal',
  ])
  expect(findings.find((finding) => finding.rule === 'no-ring')?.cause).toBe(
    ':focus { outline: none } in inline <style>',
  )
  expect(findings.find((finding) => finding.rule === 'hidden-focus')?.cause).toContain(
    'nav.drawer',
  )
  expect(findings.findLast((finding) => finding.rule === 'hidden-focus')?.cause).toContain(
    'div.answer (overflow: hidden, 0px tall)',
  )
  expect(findings.find((finding) => finding.rule === 'obscured')?.cause).toContain(
    'div.cookies',
  )
  expect(findings.find((finding) => finding.rule === 'order')?.cause).toContain(
    'flex-direction: row-reverse',
  )
  expect(findings.find((finding) => finding.rule === 'unreachable')?.n).toBe(3)
  expect(existsSync(join(work, 'before', '1280x800.png'))).toBe(true)
}

const fixedPagePasses = () => {
  const fixed = audit('fixed.html', 'after', '--fail-on', 'warn', '--no-shots')

  expect(fixed.code).toBe(0)
  expect(fixed.report.total).toMatchObject({ issue: 0, warn: 0, errors: 0 })

  const compared = cli('compare', 'before', 'after')

  expect(compared.code).toBe(0)
  expect(compared.stdout).toContain('1280x800: issue 12 → 0 · warn 3 → 0')
}

// The page sets html { scroll-behavior: smooth } and allows only its own stylesheets. If the injected freeze is
// blocked, focus glides to each link and the link reads as out of view: hidden-focus on a page with none.
const TYPES: Record<string, string> = { '.html': 'text/html', '.css': 'text/css' }

const serveStrict = async () => {
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname
    const file = join(STRICT_CSP, path === '/' ? 'index.html' : path.slice(1))

    if (!existsSync(file)) {
      response.writeHead(404).end()

      return
    }

    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'text/plain',
      'content-security-policy': "default-src 'self'; style-src 'self'",
    })
    response.end(readFileSync(file))
  })

  await new Promise<void>((listening) => server.listen(0, '127.0.0.1', listening))

  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0

  return { url: `http://127.0.0.1:${String(port)}/`, close: () => server.close() }
}

const passesUnderAStrictCsp = async () => {
  const server = await serveStrict()
  const child = spawn(
    process.execPath,
    [CLI, 'audit', server.url, '--out', 'csp', '--viewport', '1280x800', '--no-openers'],
    { cwd: work, stdio: 'ignore' },
  )
  const code = await new Promise<number | null>((exited) => child.once('exit', exited))

  server.close()

  const report: unknown = JSON.parse(readFileSync(join(work, 'csp', 'report.json'), 'utf8'))

  if (!isReport(report)) throw new Error('csp/report.json is not a nelcota-focus report')

  expect(code).toBe(0)
  expect(report.runs[0]?.findings).toEqual([])
}

const PAGES = fileURLToPath(new URL('../fixtures/', import.meta.url))

const saysABlankPageIsBlank = () => {
  const { code, report } = audit(join(PAGES, 'blank.html'), 'blank', '--no-shots')

  expect(code).toBe(3)
  expect(report.runs[0]?.error).toContain('nothing to press')
}

const readsAPageMadeOfWebComponents = () => {
  const { code, report } = audit(join(PAGES, 'shadow.html'), 'shadow', '--no-shots')

  expect(report.runs.map((run) => run.error)).toEqual(report.runs.map(() => undefined))
  expect(code).toBe(0)
}

// Two sizes, one wait of 45 s: a second one would tell nothing new.
const stopsAtAFrozenPage = () => {
  const { code, report } = audit(
    join(PAGES, 'frozen.html'),
    'frozen',
    '--no-shots',
    '--viewport',
    '390x844',
  )

  expect(code).toBe(3)
  expect(report.runs).toHaveLength(1)
  expect(report.runs[0]?.error).toContain('no answer from the browser')
}

describe.skipIf(findBrowser(null) === null)('nelcota-focus in a real browser', () => {
  test(
    'finds every planted keyboard failure, each with its cause, and exits 1 with --fail-on issue',
    findsEveryPlantedFailure,
    BROWSER_TIMEOUT,
  )

  test(
    'passes the same page fixed with native features, and compare shows the drop',
    fixedPagePasses,
    BROWSER_TIMEOUT,
  )

  test(
    'reads a page with a strict style-src as it is, freeze included',
    passesUnderAStrictCsp,
    BROWSER_TIMEOUT,
  )

  test(
    'fails on a blank page instead of calling it clean',
    saysABlankPageIsBlank,
    BROWSER_TIMEOUT,
  )

  test(
    'does not call a page made of web components blank',
    readsAPageMadeOfWebComponents,
    BROWSER_TIMEOUT,
  )

  test('gives up on a frozen page after one wait', stopsAtAFrozenPage, BROWSER_TIMEOUT)
})

test('a page that does not exist is a usage error, not a pass', () => {
  expect(cli('audit', 'no-such-page.html').code).toBe(2)
})

afterAll(() => removeDir(work))
