// One browser tab for the whole audit: a launched full Chromium, or a new tab in the user's running Chrome; a local
// file served over HTTP; the guard that answers every write request; and the probe injected after each load.

import { closeTab, findFullBrowser, launchBrowser, listTargets, openTab, pickTarget, type Target } from '../kit/browser.ts'
import { connectCdp } from '../kit/cdp.ts'
import { fail, firstLine, ok, type Result } from '../kit/result.ts'
import { serveLocal } from '../kit/serve.ts'
import { startGuard, type Guard } from './guard.ts'
import { openPage, type Page } from './page.ts'
import type { Plan } from './plan.ts'
import { buildSnippet } from './snippet.ts'

export type Session = { page: Page; guard: Guard; url: string; load: () => Promise<void>; close: () => Promise<void> }

type Stop = () => Promise<void>

const SIGNALS: NodeJS.Signals[] = ['SIGINT', 'SIGTERM']
const INTERRUPTED = 130

// A frozen page never answers the goodbye either: the tab is closed right after, with whatever it still holds.
const GOODBYE_TIMEOUT = 5000

const within = (work: Promise<void>, timeout: number) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, timeout)

    work.then(resolve, reject).finally(() => clearTimeout(timer))
  })

const servedUrl = async (plan: Plan, fallback: string | null): Promise<{ url: string | null; stop: Stop }> => {
  if (plan.target.local === null) return { url: plan.target.url ?? fallback, stop: () => Promise.resolve() }


  const served = await serveLocal(plan.target.local)

  return { url: served.url, stop: served.close }
}

// Ctrl+C in the middle of a run still answers the held requests and closes the tab and the local server.
const closeOnSignal = (close: Stop) => {
  const onSignal = () => {
    const exit = () => process.exit(INTERRUPTED)

    close().then(exit, exit)
  }

  for (const signal of SIGNALS) process.once(signal, onSignal)


  return () => {
    for (const signal of SIGNALS) process.off(signal, onSignal)
  }
}

const drive = async (target: Target, url: string, stop: Stop): Promise<Session> => {
  const cdp = await connectCdp(target.webSocketDebuggerUrl)
  const page = await openPage(cdp)
  const guard = await startGuard(cdp)

  // A tab that loses focus stops drawing frames and slows its timers: the audit's waits would no longer hold.
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true })

  const load = async () => {
    await page.navigate(url)
    await page.evaluate(buildSnippet())
  }

  const state = { closed: false }

  const close = async () => {
    if (state.closed) return

    state.closed = true
    await within(guard.stop(), GOODBYE_TIMEOUT)
    cdp.close()
    await stop()
  }

  const release = closeOnSignal(close)

  return {
    page,
    guard,
    url,
    load,
    close: async () => {
      release()
      await close()
    },
  }
}

// The tab to audit: the one --tab names, or the first page of a launched browser.
const sourceOf = async (http: string, plan: Plan): Promise<Result<Target | null>> => {
  const targets = await listTargets(http)

  if (plan.tab === null) return ok(pickTarget(targets, null, null))


  const tab = pickTarget(targets, plan.tab, null)

  return tab === null ? fail(`no tab whose URL contains "${plan.tab}"`) : ok(tab)
}

const start = async (http: string, plan: Plan, target: Target, stopTarget: Stop): Promise<Result<Session>> => {
  const source = await sourceOf(http, plan)

  if (!source.ok) {
    await stopTarget()

    return fail(source.error)
  }


  const served = await servedUrl(plan, source.value?.url ?? null)

  const stopAll = async () => {
    await served.stop()
    await stopTarget()
  }

  if (served.url === null) {
    await stopAll()

    return fail('audit needs a URL, a file or --tab')
  }

  // A failure past this point must still stop the local server, or it keeps the process alive.
  return drive(target, served.url, stopAll).then(ok, async (error: unknown) => {
    await stopAll()

    return fail<Session>(firstLine(error))
  })
}

// The user's Chrome: the audit works in a new tab of the same profile (signed in like the user), reached at the URL
// given or the URL of the tab --tab names, and closes it at the end. The user's own tabs are never touched.
const attachRunning = async (cdpUrl: string, plan: Plan): Promise<Result<Session>> => {
  const http = cdpUrl.replace(/\/+$/, '')
  const reachable = await fetch(`${http}/json/version`).then((response) => response.ok, () => false)

  if (!reachable) return fail(`nothing answers at ${http}: start Chrome with --remote-debugging-port=9222 and its own --user-data-dir`)


  const target = await openTab(http)

  if (target === null) return fail(`${http} did not open a new tab (PUT /json/new)`)


  return start(http, plan, target, () => closeTab(http, target))
}

const launched = async (http: string, plan: Plan, close: Stop): Promise<Result<Session>> => {
  const target = pickTarget(await listTargets(http), null, null)

  if (target === null) {
    await close()

    return fail('the launched browser has no tab')
  }


  return start(http, plan, target, close)
}

export const openSession = async (plan: Plan): Promise<Result<Session>> => {
  if (plan.cdp !== null) return attachRunning(plan.cdp, plan)


  const executable = findFullBrowser(plan.browser)

  if (executable === null) return fail('no full Chromium found (the headless shell has no autofill): pass --browser <path>, set CHROME_PATH, or run "npx playwright install chromium"')


  const browser = await launchBrowser(executable, 'nelcota-forms-')

  // Every failure inside closes the browser itself; one that escapes as an error closes it here.
  return launched(browser.http, plan, browser.close).catch(async (error: unknown) => {
    await browser.close()

    return fail<Session>(firstLine(error))
  })
}
