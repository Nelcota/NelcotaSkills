// Where every use happens: clean tabs of one browser, and how the page looks when the connection is good, to compare with.

import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'
import type { Plan, Step } from './args.ts'
import { isLoadingText, type Shown } from './signs.ts'
import { openTab, sleep, type Tab } from './tab.ts'

export type Word = { first: string; rest: string; rows: string[] }

// The page on a good connection. items: what the first two rows open. word: a search, and the rows it brings.
export type Normal = { loaded: Shown; items: [Shown, Shown] | null; word: Word | null }

export type World = { root: Cdp; plan: Plan; url: string }

const WORDS_TRIED = 4
const WORD_SIZE = 3
const TYPING_REST = 600
const ASKS_IN = 1500
const POLL = 100

const idOf = (value: unknown, key: string) => {
  const id = isRecord(value) ? value[key] : undefined

  if (typeof id !== 'string') throw new Error(`the browser gave no ${key}`)


  return id
}

export const inCleanTab = async <T>({ root, plan }: World, work: (tab: Tab) => Promise<T>): Promise<T> => {
  const context = idOf(await root.send('Target.createBrowserContext'), 'browserContextId')

  try {
    const targetId = idOf(await root.send('Target.createTarget', { url: 'about:blank', browserContextId: context }), 'targetId')
    const sessionId = idOf(await root.send('Target.attachToTarget', { targetId, flatten: true }), 'sessionId')

    return await work(await openTab(root.session(sessionId), plan))
  } finally {
    await root.send('Target.disposeBrowserContext', { browserContextId: context }).catch(() => undefined)
  }
}

export const take = async (tab: Tab, steps: readonly Step[]) => {
  for (const step of steps) await tab.act(step)
}

// The page and the steps that lead to the screen, without waiting for its data.
export const enter = async (tab: Tab, world: World) => {
  await tab.go(world.url)
  await take(tab, world.plan.steps)
}

// The request may leave after the screen changes: it has its own time before "asked for nothing" is said.
export const hasAsked = async (tab: { network: Pick<Tab['network'], 'touched'> }) => {
  for (let waited = 0; waited < ASKS_IN && tab.network.touched().length === 0; waited += POLL) await sleep(POLL)

  return tab.network.touched().length > 0
}

export const openItem = (tab: Tab, { rows, open }: Plan, index: number) => tab.pressIn(rows ?? '', index, open ?? '.')

// The screen where the saving happens: the first item open, when there are items.
export const enterItem = async (tab: Tab, world: World) => {
  await enter(tab, world)

  const shown = await tab.calm()

  if (world.plan.open === null) return shown

  await openItem(tab, world.plan, 0)

  return tab.calm()
}

export const sameRows = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.toSorted().join('\n') === b.toSorted().join('\n')

const wordsIn = (rows: readonly string[]) => {
  const words = rows.toReversed().map((row) => /\p{L}{3,}/u.exec(row)?.[0].toLowerCase() ?? '')

  return [...new Set(words.filter((word) => word !== '').map((word) => word.slice(0, WORD_SIZE)))].slice(0, WORDS_TRIED)
}

export const typeInto = async (tab: Tab, text: string) => {
  await tab.send('Input.insertText', { text })
}

// A word whose first letter brings other rows than the whole of it: only then does an old answer show.
const findWord = async (tab: Tab, { plan }: World, loaded: Shown): Promise<Word | null> => {
  const search = plan.search ?? ''

  for (const word of wordsIn(loaded.rows)) {
    const [first, rest] = [word.slice(0, 1), word.slice(1)]

    await tab.act({ kind: 'type', selector: search, value: first })
    await sleepAfterTyping()

    const wide = (await tab.calm()).rows

    await typeInto(tab, rest)
    await sleepAfterTyping()

    const { rows } = await tab.calm()

    if (rows.length > 0 && !sameRows(wide, rows)) return { first, rest, rows }
  }

  return null
}

export const sleepAfterTyping = () => new Promise((resolve) => setTimeout(resolve, TYPING_REST))

const openBoth = async (tab: Tab, world: World): Promise<[Shown, Shown]> => {
  await openItem(tab, world.plan, 0)

  const first = await tab.calm()

  await enter(tab, world)
  await tab.calm()
  await openItem(tab, world.plan, 1)

  return [first, await tab.calm()]
}

export const readNormal = (world: World): Promise<Normal> =>
  inCleanTab(world, async (tab) => {
    const { plan } = world

    await enter(tab, world)

    const loaded = await tab.calm()

    if (plan.rows !== null && loaded.rows.length === 0) throw new Error(`nothing visible matches --rows ${plan.rows}, even on a good connection`)

    const items = plan.open === null || loaded.rows.length < 2 ? null : await openBoth(tab, world)

    if (plan.search === null) return { loaded, items, word: null }

    await enter(tab, world)
    await tab.calm()

    return { loaded, items, word: await findWord(tab, world, loaded) }
  })

// What the panel says of one item and not of the other.
export const onlyIn = (item: Shown, other: Shown) => item.panel.filter((line) => !other.panel.includes(line) && !isLoadingText(line))
