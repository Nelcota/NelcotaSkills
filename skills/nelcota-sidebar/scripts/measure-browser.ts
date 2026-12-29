// Launches Chromium over CDP, opens isolated pages, clicks with real actionability checks and injects the snippets of measure.md.

import { readFileSync } from 'node:fs'

import { isRecord } from './kit/result.ts'
import { findBrowser } from './kit/browser.ts'
import type { Options } from './measure-options.ts'
import { openBrowser, type Browser, type ContextSettings, type Page } from './measure-page.ts'
import { pageText } from './measure-untrusted.ts'

export type { Browser, ContextSettings, Page }
export type Session = { browser: Browser; options: Options; source: string; errors: string[] }
export type Measure = { pass?: boolean; failures?: string[]; error?: string }

// Defined in the page by the snippets of measure.md; they exist only there.
declare global {
  var measureSidebar: () => Measure
}

const isStringList = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string')

const toMeasure = (raw: unknown): Measure => {
  if (!isRecord(raw)) return { error: 'measureSidebar returned nothing' }

  const out: Measure = {}

  if (typeof raw['pass'] === 'boolean') out.pass = raw['pass']

  if (isStringList(raw['failures'])) out.failures = raw['failures']

  if (typeof raw['error'] === 'string') out.error = raw['error']

  return out
}

// Runs measureSidebar from measure.md in the page.
export const measure = async (page: Page): Promise<Measure> => toMeasure(await page.evaluate(() => globalThis.measureSidebar(), null))

// The first line of an error, which is the part a person needs.
export const firstLine = (error: unknown) => (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? ''

// The js blocks of measure.md, with the selectors open to overrides and the functions made global.
// Each block is found by what it defines, so new examples in the file never shift them.
// Line endings are normalized: an editor on Windows may save the file with CRLF.
const readMeasureDoc = () => readFileSync(new URL('../references/measure.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n')

// The keys --set and --selectors may override: those of the SELECTORS object in measure.md.
export const readSelectorKeys = () => {
  const block = /const SELECTORS = \{([\s\S]*?)\n\}/.exec(readMeasureDoc())?.[1] ?? ''

  return [...block.matchAll(/^\s+(\w+):/gm)].map((match) => match[1] ?? '')
}

export const loadSnippets = () => {
  const markdown = readMeasureDoc()
  const blocks = [...markdown.matchAll(/```js\n([\s\S]*?)```/g)].map((match) => match[1] ?? '')

  const find = (name: string) => blocks.find((block) => block.includes(`const ${name} = `))

  const [snippet, tracker, map] = [find('measureSidebar'), find('armCollapseTracker'), find('mapSidebar')]

  if (snippet === undefined || tracker === undefined || map === undefined) throw new Error('measure.md has lost one of its js blocks')

  const selectors = /const SELECTORS = (\{[\s\S]*?\n\})/

  if (!selectors.test(snippet)) throw new Error('measure.md has lost its SELECTORS object')

  const open = snippet
    .replace(selectors, 'const SELECTORS = Object.assign($1, globalThis.__sbSelectors ?? {})')
    .replace(/measureSidebar\(\)\s*$/, '')
  const globals = ['SELECTORS', 'measureSidebar', 'readProgress', 'armCollapseTracker', 'trackCollapse', 'mapSidebar'].map((name) => `globalThis.${name} = ${name}`)

  return `(() => {\n${[open, tracker, map, ...globals].join('\n')}\n})()`
}

export const launch = async (executablePath: string | null) => {
  const executable = findBrowser(executablePath)

  if (executable === null) {
    const named = executablePath ?? process.env['CHROME_PATH'] ?? ''
    const detail = named === '' ? 'no Chrome, Edge or Chromium found' : `browser not found at ${named}`

    return { browser: null, error: detail }
  }

  try {
    return { browser: await openBrowser(executable), error: null }
  } catch (error) {
    return { browser: null, error: firstLine(error) }
  }
}

// Waits for fonts, for finite animations already running, and for two frames:
// a condition, never a fixed delay. Infinite animations (spinners) are ignored.
export const settle = async (page: Page) => {
  await page.evaluate(async () => {
    const limit = new Promise((done) => setTimeout(done, 3000))

    // Held back while anything on the page still loads, an image that never answers included.
    if (document.readyState === 'complete' || document.fonts.status === 'loading') await Promise.race([document.fonts.ready, limit])

    const running = document.getAnimations().filter((animation) => {
      const iterations = animation.effect?.getTiming().iterations ?? 1

      return animation.playState === 'running' && iterations !== Infinity
    })
    await Promise.race([Promise.allSettled(running.map((animation) => animation.finished)), limit])
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
  }, null)
}

type HitCheck = { ok: true; x: number; y: number } | { ok: false; reason: string }

const isHitCheck = (value: unknown): value is HitCheck => {
  if (!isRecord(value) || typeof value['ok'] !== 'boolean') return false

  if (value['ok']) return typeof value['x'] === 'number' && typeof value['y'] === 'number'

  return typeof value['reason'] === 'string'
}

const probeActionable = (selector: string): HitCheck => {
  const isControlDisabled = (node: Element) => {
    if (node.getAttribute('aria-disabled') === 'true') return true

    return 'disabled' in node && node.disabled === true
  }

  const describeBlocker = (hit: Element | null) => {
    if (hit === null) return 'nothing intercepts pointer events'

    // The id comes from the page: only the characters an id needs.
    const id = hit.id.replace(/[^\w-]/g, '').slice(0, 40)
    const suffix = id === '' ? '' : `#${id}`

    return `<${hit.tagName.toLowerCase()}${suffix}> intercepts pointer events`
  }

  const checkHit = (el: Element): HitCheck => {
    const box = el.getBoundingClientRect()

    if (box.width === 0 || box.height === 0) return { ok: false, reason: 'element is not visible' }

    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    const hit = document.elementFromPoint(x, y)

    if (hit === null || !el.contains(hit)) return { ok: false, reason: describeBlocker(hit) }

    globalThis.__aimed = el

    return { ok: true, x, y }
  }

  const matches = [...document.querySelectorAll(selector)]

  if (matches.length === 0) return { ok: false, reason: `no element matches "${selector}"` }

  const el = matches.find((node) => node.checkVisibility())

  if (el === undefined) return { ok: false, reason: 'element is not visible' }

  if (isControlDisabled(el)) return { ok: false, reason: 'element is not enabled' }

  if (el.closest('[inert]') !== null) return { ok: false, reason: 'element is inert' }

  return checkHit(el)
}

const CLICK_TIMEOUT = 5000
const POLL_STEP = 50

// A real click: waits until the toggle is visible, enabled, not inert, and is the element under the
// pointer. A toggle covered by another element fails here instead of being clicked anyway.
const aimAtToggle = async (page: Page, toggle: string): Promise<HitCheck> => {
  const deadline = Date.now() + CLICK_TIMEOUT
  let lastReason = 'element is not visible'

  while (Date.now() <= deadline) {
    const raw = await page.evaluate(probeActionable, toggle)
    const check = isHitCheck(raw) ? raw : { ok: false as const, reason: 'could not inspect toggle' }

    if (check.ok) return check

    lastReason = check.reason
    await page.waitForTimeout(POLL_STEP)
  }

  return { ok: false, reason: `the toggle could not be clicked: ${lastReason}` }
}

// null when it was clicked, or why it could not be.
export const clickToggle = async (page: Page, toggle: string) => {
  const problem: { reason: string | null } = { reason: null }

  await page.mouse.press(async () => {
    const found = await aimAtToggle(page, toggle)

    problem.reason = found.ok ? null : found.reason

    return found.ok ? found : null
  })


  return problem.reason
}

type PageSetup = { row: string | null; settings: Partial<ContextSettings> }

// Client-rendered apps draw the shell after load: wait for it, and let findTokenProblem report a missing one.
export const waitForShell = async (page: Page, selectors: Record<string, string>) => {
  const shell = selectors['shell'] ?? '.app-shell'

  await page.evaluate(
    (selector) =>
      new Promise<boolean>((done) => {
        const ready = () => [...document.querySelectorAll(selector)].some((el) => el.checkVisibility())

        if (ready()) {
          done(true)

          return
        }

        const observer = new MutationObserver(() => {
          if (!ready()) return

          observer.disconnect()
          clearTimeout(timer)
          done(true)
        })
        const timer = setTimeout(() => {
          observer.disconnect()
          done(false)
        }, 10_000)

        observer.observe(document, { childList: true, subtree: true, attributes: true })
      }),
    shell,
  )
}

// Set before the app's own scripts run, and again on every reload.
// The <html> element does not exist yet when an init script starts, so it waits for it.
const setRtl = () => {
  const root = (): Element | null => document.documentElement

  if (root() !== null) {
    root()?.setAttribute('dir', 'rtl')

    return
  }

  new MutationObserver((_, observer) => {
    if (root() === null) return

    root()?.setAttribute('dir', 'rtl')
    observer.disconnect()
  }).observe(document, { childList: true })
}

// One density for the whole page: every element gets it, whatever the app set.
const rowStyle = (row: string) => `:root, body, body * { --sb-row: ${row} !important; }`

// For a page loaded without a density: force one now, and let whatever it moves finish.
export const applyRow = async (page: Page, row: string) => {
  await page.addStyleTag({ content: rowStyle(row) })
  await settle(page)
}

const preparePage = async (session: Session, page: Page, row: string | null) => {
  const { options, source, errors } = session

  if (options.isRtl) await page.addInitScript(setRtl, null)

  page.on('pageerror', (error) => errors.push(`page error (text from the page): ${pageText(error.message)}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console error (text from the page): ${pageText(message.text())}`)
  })
  await page.goto(options.url, { waitUntil: 'load' })
  await waitForShell(page, options.selectors)

  // --wait is the escape hatch for pages that keep changing with nothing to wait on.
  if (options.wait > 0) await page.waitForTimeout(options.wait)

  if (row !== null) await page.addStyleTag({ content: rowStyle(row) })

  await page.evaluate(
    (selectors) => {
      Object.assign(globalThis, { __sbSelectors: selectors })
    },
    options.selectors,
  )
  await page.addScriptTag({ content: source })
  await settle(page)
}

// A fresh context per run keeps runs apart; it is always closed, even when the run throws.
export const withPage = async <T>(session: Session, setup: PageSetup, run: (page: Page) => Promise<T>) => {
  const { browser, options } = session
  const context = await browser.newContext({ viewport: options.viewport, bypassCSP: true, ...setup.settings })

  try {
    const page = await context.newPage()
    await preparePage(session, page, setup.row)

    return await run(page)
  } finally {
    await context.close()
  }
}
