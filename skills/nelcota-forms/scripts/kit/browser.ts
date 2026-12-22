// Copied from kit/browser.ts by `bun run sync:kit`: edit the original, then run it again.

// Finds a Chromium on this machine and starts it headless, or lists the tabs of one already running.
// Order: --browser, CHROME_PATH, Playwright's browser cache (newest first), then Chrome, Edge or Chromium installs.

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, globSync, mkdtempSync, readdirSync, statSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { isRecord } from './result.ts'

export type Target = { url: string; type: string; webSocketDebuggerUrl: string }
// http: the DevTools HTTP endpoint; wsUrl: the browser's own socket. close() resolves once the profile is gone.
export type Launched = { http: string; wsUrl: string; close: () => Promise<void> }

// Chrome prints its DevTools address on start. Its first start on a cold machine (a CI runner, a slow disk)
// has taken over 20 s, so the wait is long; a browser that never starts still fails with a clear message.
const LAUNCH_TIMEOUT = 60_000
const EXIT_TIMEOUT = 2000
const STALE_PROFILE = 60 * 60 * 1000

// A folder such as "Google Chrome.app" is not the executable inside it.
const isFile = (path: string) => {
  try {
    return statSync(path, { throwIfNoEntry: false })?.isFile() === true
  } catch {
    return false
  }
}

const listDir = (root: string) => {
  try {
    return readdirSync(root)
  } catch {
    return []
  }
}

const playwrightCache = () => {
  const custom = process.env['PLAYWRIGHT_BROWSERS_PATH']

  if (custom !== undefined && custom !== '' && custom !== '0') return custom

  if (process.platform === 'win32') return join(process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), 'ms-playwright')

  if (process.platform === 'darwin') return join(homedir(), 'Library', 'Caches', 'ms-playwright')


  return join(homedir(), '.cache', 'ms-playwright')
}

// The executables inside each Playwright browser folder, for every platform and layout.
const PLAYWRIGHT_EXECUTABLES = [
  'chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell.exe',
  'chromium_headless_shell-*/chrome-headless-shell-*/chrome-headless-shell',
  'chromium-*/chrome-win*/chrome.exe',
  'chromium-*/chrome-linux*/chrome',
  'chromium-*/chrome-mac*/Chromium.app/Contents/MacOS/Chromium',
  'chromium-*/chrome-mac*/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
]

const revision = (path: string) => Number(/-(\d+)[\\/]/.exec(path)?.[1] ?? 0)

const playwrightBrowsers = () => {
  const cache = playwrightCache()

  if (!existsSync(cache)) return []



  return PLAYWRIGHT_EXECUTABLES.flatMap((pattern) => globSync(pattern, { cwd: cache }).map((file) => join(cache, file))).toSorted(
    (a, b) => revision(b) - revision(a),
  )
}

const LINUX_NAMES = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable']

const linuxDirs = () => {
  const fromPath = (process.env['PATH'] ?? '').split(':').filter((dir) => dir !== '')

  return [...new Set([...fromPath, '/usr/bin', '/usr/local/bin', '/snap/bin', '/opt/google/chrome'])]
}

const systemBrowsers = () => {
  if (process.platform === 'win32') {
    const roots = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env['LOCALAPPDATA']].filter((root) => root !== undefined)

    return roots.flatMap((root) => [join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')])
  }

  if (process.platform === 'darwin') {
    const apps = ['Google Chrome.app/Contents/MacOS/Google Chrome', 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge', 'Chromium.app/Contents/MacOS/Chromium']

    return ['/Applications', join(homedir(), 'Applications')].flatMap((root) => apps.map((app) => join(root, app)))
  }


  return linuxDirs().flatMap((root) => LINUX_NAMES.map((name) => join(root, name)))
}

// A browser the user named must exist: falling back to another one would run with a browser they did not choose.
export const findBrowser = (explicit: string | null): string | null => {
  const named = explicit ?? process.env['CHROME_PATH'] ?? ''

  if (named !== '') return isFile(named) ? named : null


  return [...playwrightBrowsers(), ...systemBrowsers()].find(isFile) ?? null
}

// Playwright's headless shell starts fastest but leaves out the browser's own features, autofill among them.
const isHeadlessShell = (path: string) => /headless[-_]shell/i.test(path)

// The same search for a full Chromium: a skill that drives autofill skips the headless shell.
export const findFullBrowser = (explicit: string | null): string | null => {
  const named = explicit ?? process.env['CHROME_PATH'] ?? ''

  if (named !== '') return isFile(named) ? named : null


  return [...playwrightBrowsers(), ...systemBrowsers()].find((path) => !isHeadlessShell(path) && isFile(path)) ?? null
}

// No crash reporter: Google Chrome's holds a crashed tab while it writes a report, and the audit waits for a tab that
// is already gone.
const LAUNCH_FLAGS = [
  '--headless',
  '--remote-debugging-port=0',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--disable-breakpad',
  '--disable-crash-reporter',
  '--hide-scrollbars',
  '--mute-audio',
  '--force-color-profile=srgb',
]

const launchFlags = () => {
  const isLinuxRoot = process.platform === 'linux' && typeof process.getuid === 'function' && process.getuid() === 0

  return isLinuxRoot ? [...LAUNCH_FLAGS, '--no-sandbox'] : LAUNCH_FLAGS
}

const waitForDevTools = (child: ChildProcess) =>
  new Promise<string>((resolve, reject) => {
    let output = ''
    const timer = setTimeout(() => reject(new Error('the browser did not open its DevTools port in time')), LAUNCH_TIMEOUT)

    // Once the port is known the browser's chatter is no longer read, or it would pile up for the whole run.
    const onData = (chunk: Buffer) => {
      output += chunk.toString()

      const match = /DevTools listening on (ws:\/\/\S+)/.exec(output)

      if (match === null) return

      clearTimeout(timer)
      child.stderr?.off('data', onData)
      child.stderr?.resume()
      resolve(match[1] ?? '')
    }

    child.stderr?.on('data', onData)
    child.once('error', (error) => {
      clearTimeout(timer)
      reject(new Error(`cannot start the browser: ${error.message}`))
    })
    child.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`the browser exited with code ${String(code)} before opening DevTools`))
    })
  })

const waitForExit = (child: ChildProcess) =>
  new Promise<void>((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve()

      return
    }

    const timer = setTimeout(resolve, EXIT_TIMEOUT)

    child.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
  })

// Every browser still open is killed on Ctrl+C, then the process ends with the signal's usual code.
const activeClosers = new Set<() => unknown>()
const signals = { bound: false }

const bindSignals = () => {
  if (signals.bound) return

  signals.bound = true

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      for (const stop of activeClosers) stop()

      process.exit(signal === 'SIGINT' ? 130 : 143)
    })
  }
}

const isStale = (root: string, name: string, prefix: string) => {
  if (!name.startsWith(prefix)) return false


  try {
    const info = statSync(join(root, name), { throwIfNoEntry: false })

    return info !== undefined && Date.now() - info.mtimeMs > STALE_PROFILE
  } catch {
    return false
  }
}

// Profiles Windows kept locked when an earlier run ended; an hour later nothing uses them.
const removeStaleProfiles = (prefix: string) => {
  const root = tmpdir()

  for (const name of listDir(root).filter((entry) => isStale(root, entry, prefix))) {
    void rm(join(root, name), { recursive: true, force: true }).catch(() => undefined)
  }
}

// profilePrefix names the skill's temp profiles, so one skill never sweeps away another's.
export const launchBrowser = async (executable: string, profilePrefix: string, extraFlags: readonly string[] = []): Promise<Launched> => {
  removeStaleProfiles(profilePrefix)
  bindSignals()

  const profile = mkdtempSync(join(tmpdir(), profilePrefix))
  const child = spawn(executable, [...launchFlags(), ...extraFlags, `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const state: { closing: Promise<void> | null } = { closing: null }

  // Windows keeps the profile locked for a moment after the kill; a leftover temp folder is harmless.
  const stop = async () => {
    child.kill()
    await waitForExit(child)
    await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined)
  }

  const close = () => {
    activeClosers.delete(close)
    state.closing ??= stop()

    return state.closing
  }

  activeClosers.add(close)

  try {
    const wsUrl = await waitForDevTools(child)

    return { http: `http://${new URL(wsUrl).host}`, wsUrl, close }
  } catch (error) {
    await close()

    throw error
  }
}

const isTarget = (value: unknown): value is Target =>
  isRecord(value) && typeof value['url'] === 'string' && typeof value['type'] === 'string' && typeof value['webSocketDebuggerUrl'] === 'string'

export const listTargets = async (http: string): Promise<Target[]> => {
  const response = await fetch(`${http}/json/list`)

  if (!response.ok) return []


  const body: unknown = await response.json()

  return Array.isArray(body) ? body.filter(isTarget) : []
}

// The browser's own pages (new tab, settings, extensions) in Chrome, Edge and the other Chromium builds.
const BROWSER_PAGE = /^(?:devtools|chrome-extension|chrome|edge|brave|opera|vivaldi|extension):\/\//

const isUserPage = (target: Target) => target.type === 'page' && !BROWSER_PAGE.test(target.url)

const hostOf = (url: string | null) => {
  if (url === null || !URL.canParse(url)) return null


  const { host } = new URL(url)

  return host === '' ? null : host
}

const withoutHash = (url: string) => url.split('#')[0] ?? url

// Same host for web pages; the same file for file:// pages, which have no host.
const isSamePlace = (open: string, wanted: string) => {
  const host = hostOf(wanted)

  return host === null ? withoutHash(open) === withoutHash(wanted) : hostOf(open) === host
}

// The tab whose URL contains `tab`, else the one on the wanted URL's host. Without a URL, the first page.
// A URL with no tab on its host picks none: navigating some other tab of the user's would lose their work.
export const pickTarget = (targets: Target[], tab: string | null, url: string | null): Target | null => {
  const pages = targets.filter(isUserPage)

  if (tab !== null) return pages.find((target) => target.url.includes(tab)) ?? null


  if (url === null) return pages[0] ?? null


  return pages.find((target) => isSamePlace(target.url, url)) ?? null
}

// A new tab in the user's browser: it shares the profile's cookies, so a signed-in app stays signed in, and a
// tab the user is working in is never touched.
export const openTab = async (http: string): Promise<Target | null> => {
  const response = await fetch(`${http}/json/new?about:blank`, { method: 'PUT' })
  const body: unknown = response.ok ? await response.json() : null

  return isTarget(body) ? body : null
}

export const closeTab = async (http: string, target: Target) => {
  const id = /\/devtools\/page\/([^/?#]+)/.exec(target.webSocketDebuggerUrl)?.[1]

  if (id === undefined) return


  await fetch(`${http}/json/close/${id}`).catch(() => undefined)
}
