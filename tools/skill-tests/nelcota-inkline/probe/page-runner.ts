// Runs probe cases in one real Chromium and prints their results as JSON. Spawned by page-cases.test.ts: the test
// runtime replaces fetch with the test DOM's, which cannot reach the browser's DevTools port.
// Usage: bun page-runner.ts <cases.json>, where each case is a page and what to do with it.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { openPage, type Page } from '#skills/nelcota-inkline/scripts/cli/page.ts'
import { restoreTab } from '#skills/nelcota-inkline/scripts/cli/run.ts'
import { buildSnippet } from '#skills/nelcota-inkline/scripts/cli/snippet.ts'
import {
  findBrowser,
  launchBrowser,
  listTargets,
  pickTarget,
} from '#skills/nelcota-inkline/scripts/kit/browser.ts'
import { connectCdp } from '#skills/nelcota-inkline/scripts/kit/cdp.ts'
import { isRecord } from '#skills/nelcota-inkline/scripts/kit/result.ts'
import { PROBE_DEFAULTS } from '#skills/nelcota-inkline/scripts/probe/probe.ts'

export type PageCase = {
  name: string
  html: string
  width: number
  height: number
  // probe: the result of a run; hover: what a hover step does; overlay: where a mark sits after the tab is restored.
  action: 'probe' | 'hover' | 'overlay'
  target?: string
}

const isCase = (value: unknown): value is PageCase =>
  isRecord(value) &&
  typeof value['name'] === 'string' &&
  typeof value['html'] === 'string' &&
  typeof value['action'] === 'string'

const open = async (page: Page, dir: string, entry: PageCase) => {
  const file = join(dir, `${entry.name}.html`)

  writeFileSync(file, entry.html)
  await page.setViewport(entry.width, entry.height)
  await page.setMedia(null)
  await page.navigate(pathToFileURL(file).href)
  await page.evaluate(buildSnippet())
}

const probe = (page: Page) =>
  page.evaluate(`globalThis.__inkline.run(${JSON.stringify(PROBE_DEFAULTS)})`)

const hover = (page: Page, target: string) =>
  page.act({ hover: target }).then(
    () => 'done',
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  )

// The last mark drawn and the element it stands for (the target), both in page coordinates.
const MARK_AND_TARGET = (target: string) => `(() => {
  const marks = [...document.getElementById('inkline-overlay').shadowRoot.querySelectorAll('.mark')]
  const mark = marks.at(-1)
  const el = document.querySelector(${JSON.stringify(target)})
  return { mark: Number.parseFloat(mark.style.left), el: el.getBoundingClientRect().left + scrollX }
})()`

const overlay = async (page: Page, target: string) => {
  await page.evaluate(
    `globalThis.__inkline.run(${JSON.stringify({ ...PROBE_DEFAULTS, overlay: true })})`,
  )
  await restoreTab(page, PROBE_DEFAULTS, true)

  return page.evaluate(MARK_AND_TARGET(target))
}

const runCase = async (page: Page, dir: string, entry: PageCase): Promise<unknown> => {
  await open(page, dir, entry)

  if (entry.action === 'hover') return hover(page, entry.target ?? 'body')

  if (entry.action === 'overlay') return overlay(page, entry.target ?? 'body')

  return probe(page)
}

const main = async (casesFile: string) => {
  const executable = findBrowser(null)
  const raw: unknown = JSON.parse(readFileSync(casesFile, 'utf8'))

  const cases = Array.isArray(raw) ? raw.filter(isCase) : []

  if (executable === null) throw new Error('no Chromium')

  const browser = await launchBrowser(executable, 'nelcota-inkline-')
  const results: Record<string, unknown> = {}

  try {
    const target = pickTarget(await listTargets(browser.http), null, null)

    if (target === null) throw new Error('the browser opened no tab')

    const cdp = await connectCdp(target.webSocketDebuggerUrl)
    const page = await openPage(cdp, 'audit')

    for (const entry of cases) {
      results[entry.name] = await runCase(page, join(casesFile, '..'), entry)
    }

    cdp.close()
  } finally {
    await browser.close()
  }

  console.log(JSON.stringify(results))
}

await main(process.argv[2] ?? '')
