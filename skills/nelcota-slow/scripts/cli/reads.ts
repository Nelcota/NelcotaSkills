// What the person sees while the data is on its way, late, out of order or not coming at all.

import { isRead } from './network.ts'
import { freshLines, isEmptyText, newsIn, waitingSign, type Shown } from './signs.ts'
import { sleep, type Tab } from './tab.ts'
import { look, miss, pass, quoted, skip, type Verdict } from './verdict.ts'
import { enter, onlyIn, openItem, sameRows, sleepAfterTyping, typeInto, type Normal, type World } from './world.ts'

const HOLD = 4000
const LATE = 3000
const GLANCE = 1500
const FAILS_IN = 10_000
const GIVES_UP_IN = 32_000
const RECOVERS_IN = 10_000
const RETRY = /try again|retry|reload|refresh|tentar|tente|novamente|de novo|recarregar|atualizar|reintentar/i

const NO_DATA = 'the page asked the server for no data'

const emptyLie = (now: Shown, normal: Normal) => freshLines(now, [normal.loaded]).find(isEmptyText)

// The rows came back, or, without --rows, the text of the loaded page did.
const isLoaded = (now: Shown, { loaded }: Normal) => (loaded.rows.length > 0 ? now.rows.length > 0 : freshLines(loaded, [now]).length === 0)

export const tryWaiting = async (tab: Tab, world: World, normal: Normal): Promise<Verdict> => {
  tab.network.decide((asked) => (isRead(asked) ? { hold: HOLD } : 'pass'))
  await enter(tab, world)
  await sleep(GLANCE)

  if (tab.network.touched().length === 0) return skip(NO_DATA)

  const now = await tab.now()
  const lie = emptyLie(now, normal)

  if (lie !== undefined) return miss(`the data is still on its way and the page already says ${quoted(lie)}`)

  if (isLoaded(now, normal)) return pass('it shows what it had')


  return waitingSign(now, [normal.loaded]) === null ? miss('1.5 s after opening, nothing on the screen says that the data is on its way') : pass()
}

const RETRY_BUTTON = `[...deep('button, a, [role="button"]')].find((element) => isDrawn(element) && ${String(RETRY)}.test(element.textContent + ' ' + (element.getAttribute('aria-label') ?? '')))`

const comesBack = async (tab: Tab, world: World, normal: Normal) => {
  tab.network.decide(() => 'pass')

  if (isLoaded(await tab.until((shown) => isLoaded(shown, normal), GLANCE), normal)) return true

  await (world.plan.refresh === null ? tab.press(RETRY_BUTTON, 'a button to try again') : tab.click(world.plan.refresh)).catch(() => undefined)


  return isLoaded(await tab.until((shown) => isLoaded(shown, normal), RECOVERS_IN), normal)
}

export const tryFailing = async (tab: Tab, world: World, normal: Normal): Promise<Verdict> => {
  tab.network.decide((asked) => (isRead(asked) ? 'drop' : 'pass'))
  await enter(tab, world)

  const now = await tab.until((shown) => newsIn(shown, [normal.loaded]) !== null, FAILS_IN)

  if (tab.network.touched().length === 0) return skip(NO_DATA)

  const lie = emptyLie(now, normal)

  if (newsIn(now, [normal.loaded]) === null) return miss(lie === undefined ? 'the connection dropped and the page says nothing about it' : `the connection dropped and the page says ${quoted(lie)}`)


  return (await comesBack(tab, world, normal)) ? pass() : miss('it says it failed, but once the connection is back only a reload of the page brings the data')
}

export const tryNever = async (tab: Tab, world: World, normal: Normal): Promise<Verdict> => {
  tab.network.decide((asked) => (isRead(asked) ? 'never' : 'pass'))
  await enter(tab, world)
  await sleep(GLANCE)

  if (tab.network.touched().length === 0) return skip(NO_DATA)

  const now = await tab.until((shown) => newsIn(shown, [normal.loaded]) !== null, GIVES_UP_IN)

  return newsIn(now, [normal.loaded]) === null ? miss('no answer came for 30 s and the page is still waiting, without a word: give the request a time limit') : pass()
}

export const trySearch = async (tab: Tab, world: World, normal: Normal): Promise<Verdict> => {
  const { word } = normal

  if (word === null) return skip('no word was found that narrows the rows in two steps')

  await enter(tab, world)
  await tab.calm()
  tab.network.decide((asked) => (isRead(asked) ? { hold: LATE } : 'pass'))
  await tab.act({ kind: 'type', selector: world.plan.search ?? '', value: word.first })
  await sleepAfterTyping()

  if (tab.network.touched().length === 0) return pass('it searches without asking the server')

  tab.network.decide(() => 'pass')
  await typeInto(tab, word.rest)
  await sleep(LATE)

  const { rows } = await tab.calm()

  return sameRows(rows, word.rows) ? pass() : miss(`the search field says ${quoted(word.first + word.rest)} and the list shows ${String(rows.length)} rows instead of ${String(word.rows.length)}: a late answer replaced the newer one`)
}

const TOO_ALIKE = 'the first two rows open the same text in --panel'

export const tryOrder = async (tab: Tab, world: World, normal: Normal): Promise<Verdict> => {
  if (normal.items === null) return skip('the list has fewer than two rows')

  const [first, second] = normal.items
  const [ofFirst, ofSecond] = [onlyIn(first, second), onlyIn(second, first)]

  if (Math.min(ofFirst.length, ofSecond.length) === 0) return skip(TOO_ALIKE)

  await enter(tab, world)
  await tab.calm()
  tab.network.decide((asked) => (isRead(asked) ? { hold: LATE } : 'pass'))
  await openItem(tab, world.plan, 0)
  await sleep(300)
  tab.network.decide(() => 'pass')

  try {
    await openItem(tab, world.plan, 1)
  } catch {
    return pass('the list is out of reach while an item opens')
  }

  await sleep(LATE)

  const { panel } = await tab.calm()
  const wrong = panel.find((line) => ofFirst.includes(line))

  return wrong === undefined ? pass() : miss(`the second row was opened last and the screen shows the first one, ${quoted(wrong)}: a late answer replaced the newer one`)
}

const judgeOpening = (now: Shown, open: Shown, ofFirst: readonly string[]): Verdict => {
  const old = now.panel.find((line) => ofFirst.includes(line))
  const isTold = waitingSign(now, [open]) !== null

  if (old === undefined) return isTold || now.panel.length > 0 ? pass() : miss('1.5 s after opening an item, nothing says that it is on its way')


  return isTold
    ? look(`it says the item is on its way, but still shows the earlier one (${quoted(old)}): make sure its buttons cannot be pressed meanwhile`)
    : miss(`1.5 s after opening the second row the screen still shows the first one, ${quoted(old)}, and nothing says the other is coming`)
}

// The first item is open and the second is on its way: whose data is on the screen?
export const tryOpening = async (tab: Tab, world: World, normal: Normal): Promise<Verdict> => {
  if (normal.items === null) return skip('the list has fewer than two rows')

  const ofFirst = onlyIn(...normal.items)

  if (ofFirst.length === 0) return skip(TOO_ALIKE)

  await enter(tab, world)
  await tab.calm()
  await openItem(tab, world.plan, 0)

  const open = await tab.calm()

  tab.network.decide((asked) => (isRead(asked) ? { hold: HOLD } : 'pass'))

  try {
    await openItem(tab, world.plan, 1)
  } catch {
    return skip('the list is out of reach while an item is open')
  }

  await sleep(GLANCE)

  if (tab.network.touched().length === 0) return pass('it opens without asking the server')

  return judgeOpening(await tab.now(), open, ofFirst)
}

export const tryRefresh = async (tab: Tab, world: World): Promise<Verdict> => {
  await enter(tab, world)

  const before = await tab.calm()

  tab.network.decide((asked) => (isRead(asked) ? 'drop' : 'pass'))
  await tab.click(world.plan.refresh ?? '')

  const now = await tab.until((shown) => newsIn(shown, [before]) !== null, FAILS_IN)

  if (tab.network.touched().length === 0) return skip('--refresh asked the server for nothing')

  if (now.rows.length < before.rows.length) return miss(`a refresh that failed took ${String(before.rows.length - now.rows.length)} of the ${String(before.rows.length)} rows off the screen`)


  return newsIn(now, [before]) === null ? miss('a refresh that failed says nothing: the person takes the old rows for new ones') : pass()
}
