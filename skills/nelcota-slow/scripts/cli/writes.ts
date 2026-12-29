// What becomes of a save on a weak connection. These run one after the other: they write to the same data.

import type { Asked } from './network.ts'
import { freshLines, newsIn, waitingSign, type Shown } from './signs.ts'
import { sleep, type Tab } from './tab.ts'
import { miss, pass, quoted, skip, type Verdict } from './verdict.ts'
import { enterItem, take, type World } from './world.ts'

const HOLD = 2500
const FEEDBACK = 600
const AGAIN = 300
const FAILS_IN = 10_000
const LANDS_IN = 8000
const NOT_SENT = 'the save asked the server for nothing: check --fill and --save'

const isWrite = (asked: Asked) => asked.isWrite

const typedIn = ({ fill }: World['plan']) => fill.flatMap((step) => (step.kind === 'type' ? [step.value] : []))

const count = async (tab: Tab, world: World) => (await enterItem(tab, world)).made

const ready = async (tab: Tab, world: World) => {
  const { made } = await enterItem(tab, world)

  await take(tab, world.plan.fill)

  return { made, before: await tab.now() }
}

const press = (tab: Tab, world: World) => tab.click(world.plan.save ?? '')

// Pressing a button that is off, or gone, does nothing: that is what it is for.
const pressIfThere = (tab: Tab, world: World) => tab.press(`deep(${JSON.stringify(world.plan.save ?? '')}).find(isDrawn) ?? document.body`, 'the save button').catch(() => undefined)

// said: filled with what the screen shows while a save goes well, and after it.
export const trySaveFeedback = async (tab: Tab, world: World, said: Shown[]): Promise<Verdict> => {
  const { before } = await ready(tab, world)

  tab.network.decide((asked) => (isWrite(asked) ? { hold: HOLD } : 'pass'))
  await press(tab, world)
  await sleep(FEEDBACK)

  const now = await tab.now()
  const hasSent = tab.network.touched().length > 0

  if (!hasSent) return skip(NOT_SENT)

  await sleep(HOLD - FEEDBACK)
  said.push(now, await tab.until((shown) => newsIn(shown, [before, now]) !== null, FEEDBACK), await tab.calm())


  return now.save !== before.save || waitingSign(now, [before]) !== null || freshLines(now, [before]).length > 0 ? pass() : miss('0.6 s after pressing save the screen is exactly the same: people press again')
}

export const trySaveThrice = async (tab: Tab, world: World): Promise<Verdict> => {
  const { made } = await ready(tab, world)

  tab.network.decide((asked) => (isWrite(asked) ? { hold: HOLD } : 'pass'))
  await press(tab, world)
  await sleep(AGAIN)
  await pressIfThere(tab, world)
  await sleep(AGAIN)
  await pressIfThere(tab, world)

  if (tab.network.touched().length === 0) return skip(NOT_SENT)

  await sleep(HOLD)
  await tab.calm()
  tab.network.decide(() => 'pass')

  const saved = (await count(tab, world)) - made

  if (saved === 0) return miss('nothing was saved, or --made does not match what a save adds')


  return saved === 1 ? pass() : miss(`pressed three times while the first save was on its way: saved ${String(saved)} times`)
}

// The text is still in its field, or the page keeps it to send later: both end in one more.
const landed = async (tab: Tab, world: World, made: number) => {
  const [field] = world.plan.fill
  const isKept = field === undefined || field.kind === 'click' || (await tab.valueOf(field.selector)) === field.value

  if (isKept) await pressIfThere(tab, world)

  await (isKept ? sleep(AGAIN).then(tab.calm) : sleep(LANDS_IN))

  return { isKept, saved: (await count(tab, world)) - made }
}

export const trySaveFailing = async (tab: Tab, world: World, said: readonly Shown[]): Promise<Verdict> => {
  const { made, before } = await ready(tab, world)
  const known = [before, ...said]

  tab.network.decide((asked) => (isWrite(asked) ? 'drop' : 'pass'))
  await press(tab, world)

  const now = await tab.until((shown) => newsIn(shown, known, typedIn(world.plan)) !== null, FAILS_IN)

  if (tab.network.touched().length === 0) return skip(NOT_SENT)

  const news = newsIn(now, known, typedIn(world.plan))

  tab.network.decide(() => 'pass')

  const { isKept, saved } = await landed(tab, world, made)

  if (news === null) return miss('the save never left and the page says nothing about it')

  if (saved === 0) return miss(isKept ? 'pressing save again, with the connection back, saves nothing' : 'the save failed and what was typed is gone')


  return saved === 1 ? pass() : miss(`the failed save ended up saved ${String(saved)} times`)
}

export const trySaveLost = async (tab: Tab, world: World): Promise<Verdict> => {
  const { made } = await ready(tab, world)
  const first = { isLost: false }

  tab.network.decide((asked) => {
    if (!isWrite(asked) || first.isLost) return 'pass'

    first.isLost = true

    return 'lose'
  })
  await press(tab, world)
  await sleep(HOLD)

  if (!first.isLost) return skip(NOT_SENT)

  const { saved } = await landed(tab, world, made)

  if (saved === 1) return pass()


  return saved === 0 ? miss('the server got the save and nothing shows it') : miss(`the server saved, the answer got lost on the way back, and trying again saved it ${String(saved)} times: send the same key on every try`)
}

export const tryPress = async (tab: Tab, world: World, selector: string): Promise<Verdict> => {
  const before = await enterItem(tab, world)

  // Once with a good connection, to know both faces of the button.
  await tab.click(selector)

  const worked = await tab.calm()
  const start = await enterItem(tab, world)

  tab.network.decide((asked) => (isWrite(asked) ? 'drop' : 'pass'))
  await tab.click(selector)

  const known = [before, worked, start]
  const now = await tab.until((shown) => newsIn(shown, known) !== null, FAILS_IN)

  if (tab.network.touched().length === 0) return skip(`${selector} asked the server for nothing`)

  if (newsIn(now, known) !== null) return pass()

  const claim = freshLines(now, [start])[0]


  return miss(claim === undefined ? 'the change never reached the server and the page says nothing' : `the change never reached the server and the screen shows it as done, ${quoted(claim)}`)
}
