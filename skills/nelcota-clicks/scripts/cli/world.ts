// The browser and what every tab starts from. Each click gets a context of its own, so nothing one of them changes,
// such as a theme or a closed menu, is there for the next.

import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'
import type { Plan } from './args.ts'
import { literal } from './literal.ts'
import { buildSnippet } from './snippet.ts'
import { openTab, type Tab } from './tab.ts'

export type World = { root: Cdp; plan: Plan; url: string; snippet: string; cookies: object[]; memory: string }

const COOKIE_FIELDS = ['name', 'value', 'domain', 'path', 'secure', 'httpOnly', 'sameSite', 'expires']

const idOf = (value: unknown, key: string) => {
  const id = isRecord(value) ? value[key] : undefined

  if (typeof id !== 'string') throw new Error(`the browser gave no ${key}`)

  return id
}

export const inCleanTab = async <T>(world: World, work: (tab: Tab, context: string) => Promise<T>): Promise<T> => {
  const { root, plan, snippet, cookies, memory } = world
  const context = idOf(await root.send('Target.createBrowserContext'), 'browserContextId')

  try {
    if (cookies.length > 0) await root.send('Storage.setCookies', { browserContextId: context, cookies })

    await root.send('Browser.setDownloadBehavior', { behavior: 'deny', browserContextId: context })

    const targetId = idOf(await root.send('Target.createTarget', { url: 'about:blank', browserContextId: context }), 'targetId')
    const sessionId = idOf(await root.send('Target.attachToTarget', { targetId, flatten: true }), 'sessionId')
    const tab = await openTab(root.session(sessionId), { snippet, width: plan.width, memory })
    const off = root.on('Target.targetCreated', (params) => {
      const info = isRecord(params) ? params['targetInfo'] : undefined

      if (isRecord(info) && info['browserContextId'] === context && info['type'] === 'page' && info['targetId'] !== targetId) tab.trace.add('opens a new tab')
    })

    try {
      return await work(tab, context)
    } finally {
      off()
    }
  } finally {
    await root.send('Target.disposeBrowserContext', { browserContextId: context }).catch(() => undefined)
  }
}

// Session cookies carry -1 as their end, which the browser takes for one that ended.
const cookieOf = (cookie: Record<string, unknown>) =>
  Object.fromEntries(COOKIE_FIELDS.filter((field) => cookie[field] !== undefined && !(field === 'expires' && Number(cookie[field]) < 0)).map((field) => [field, cookie[field]]))

// Written once per tab, or what the page itself saves would be undone on every load.
const memoryOf = (origin: string, saved: string) => `(() => {
  if (location.origin !== ${literal(origin)} || sessionStorage.getItem('__clicks') !== null) return
  sessionStorage.setItem('__clicks', '1')
  for (const [name, value] of Object.entries(JSON.parse(${literal(saved)}))) localStorage.setItem(name, value)
})();`

const signIn = async (world: World): Promise<World> =>
  inCleanTab(world, async (tab, context) => {
    await tab.go(world.url)
    await tab.calm()

    for (const step of world.plan.signIn) await tab.act(step)

    await tab.calm()

    const answer = await world.root.send('Storage.getCookies', { browserContextId: context })
    const cookies = isRecord(answer) && Array.isArray(answer['cookies']) ? answer['cookies'].filter(isRecord).map(cookieOf) : []
    const saved = String(await tab.evaluate('JSON.stringify({ ...localStorage })'))

    return { ...world, cookies, memory: memoryOf(new URL(world.url).origin, saved) }
  })

export const createWorld = async (root: Cdp, plan: Plan, url: string): Promise<World> => {
  await root.send('Target.setDiscoverTargets', { discover: true })

  const world = { root, plan, url, snippet: buildSnippet(), cookies: [], memory: '' }

  return plan.signIn.length === 0 ? world : signIn(world)
}

export const enter = async (tab: Tab, { url, plan }: World) => {
  await tab.go(url)
  await tab.calm()

  for (const step of plan.steps) {
    await tab.act(step)
    await tab.calm()
  }

  return tab.collect(plan.scope, plan.skip)
}
