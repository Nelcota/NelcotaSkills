// Everything said about one thing: what the first click does and, when it matters, the second.

import type { Thing } from '../probe/types.ts'
import { plainUrl, press, type Answer, type Working } from './press.ts'
import type { Tab } from './tab.ts'
import { enter, inCleanTab, type World } from './world.ts'

export type State = 'pass' | 'fail' | 'look' | 'left'

export type Outcome = { thing: Thing; state: State; detail: string }

type Verdict = Omit<Outcome, 'thing'>

const pass = (detail: string): Verdict => ({ state: 'pass', detail })

const miss = (detail: string): Verdict => ({ state: 'fail', detail })

const look = (detail: string): Verdict => ({ state: 'look', detail })

const left = (detail: string): Verdict => ({ state: 'left', detail })

export const HERE = 'is already chosen, or leads to this same page'
export const BEHIND = 'is behind an open dialog: close it with --do to try it'
// One line for all of them: opening what is already open is right, and only a person can tell it from the rest.
export const ONCE = 'answers only the first click: right for what opens or chooses something, wrong for what adds, switches or closes'
const DEAD_LIST = 'has a list that folds, and in its own page a click on it does nothing: have it fold the list there'

const withError = (words: string, error: string | null) => (error === null ? words : `${words}, and the page throws: ${error.slice(0, 160)}`)

export const isEmptyLink = (href: string) => /^(?:#?$|javascript:)/i.test(href.trim())

const leadsHere = async (tab: Tab, { href }: Thing) => href !== null && plainUrl(href) === plainUrl(String(await tab.evaluate('location.href')))

const linkProblem = async (tab: Tab, { href, rawHref }: Thing): Promise<string | null> => {
  if (href === null || rawHref === null) return null

  if (isEmptyLink(rawHref)) return `is a link that leads nowhere (href="${rawHref.slice(0, 30)}")`

  const hash = URL.canParse(href) ? new URL(href).hash : ''

  return hash === '' || (await tab.hasPart(hash)) ? null : `leads to ${hash}, and there is no such part on the page`
}

// A menu item of the page you are on has nothing to do, unless it also promises to open and close a list.
const judgeHere = ({ hasList }: Thing) => (hasList ? miss(DEAD_LIST) : pass(HERE))

const judgeSilence = async (tab: Tab, thing: Thing, error: string | null): Promise<Verdict> => {
  const problem = await linkProblem(tab, thing)

  if (problem !== null) return miss(withError(problem, error))

  const dead = miss(withError(thing.kind === 'control' ? 'does nothing' : 'shows the hand cursor and does nothing', error))

  if (error !== null) return dead

  if (await leadsHere(tab, thing)) return judgeHere(thing)

  return thing.isSelected && !thing.hasList ? pass(HERE) : dead
}

// Frameworks ask the server again for the page they are already on: nothing a person sees.
const SILENT: Answer['kind'][] = ['none', 'same', 'asked']

const judgeSecond = async (tab: Tab, thing: Thing, first: string): Promise<Verdict> => {
  const second = await press(tab, thing)

  if (!SILENT.includes(second.kind)) return pass(first)

  if (thing.hasList) return miss(thing.href === null ? `${first}, and a second click does nothing: the list never folds back` : DEAD_LIST)

  if (await tab.isSelected(thing.key)) return pass(first)

  return look(ONCE)
}

// The same row on the page that the click opened: its element may be another.
const findAgain = async (tab: Tab, world: World, thing: Thing) => {
  // The pointer and the focus are still on it, and would pass for how it looks at rest.
  await tab.move(0, 0)
  await tab.leave()
  await tab.calm()

  const things = await tab.collect(world.plan.scope, world.plan.skip)

  return things.find((other) => other.key === thing.key && other.rawHref === thing.rawHref && other.where === thing.where) ?? things.find((other) => other.rawHref === thing.rawHref && other.name === thing.name) ?? null
}

const wantsSecond = ({ kind }: Working, { hasList }: Thing) => kind === 'screen' || ((kind === 'page' || kind === 'address') && hasList)

const judgeWorking = async (tab: Tab, world: World, thing: Thing, answer: Working) => {
  const again = wantsSecond(answer, thing) ? await findAgain(tab, world, thing) : null

  return again === null ? pass(answer.words) : judgeSecond(tab, again, answer.words)
}

const judgeAsked = async (tab: Tab, thing: Thing, words: string) =>
  (await leadsHere(tab, thing)) ? judgeSilence(tab, thing, null) : look(`asks the server for something (${words}) and shows nothing new`)

const judgeCover = ({ by, words }: { by: 'modal' | 'control' | 'other'; words: string }): Verdict => {
  if (by === 'modal') return left(BEHIND)

  return by === 'control' ? look(`is under another control (${words})`) : miss(`cannot be clicked: ${words} is on top of it`)
}

const isWorking = (answer: Answer): answer is Working => ['page', 'address', 'screen', 'other', 'save'].includes(answer.kind)

const judge = async (tab: Tab, world: World, thing: Thing): Promise<Verdict> => {
  const answer = await press(tab, thing)

  if (isWorking(answer)) return judgeWorking(tab, world, thing, answer)

  switch (answer.kind) {
    case 'none':
      return judgeSilence(tab, thing, answer.error)
    case 'same':
      return judgeHere(thing)
    case 'broken':
      return miss(answer.words)
    case 'asked':
      return judgeAsked(tab, thing, answer.words)
    case 'covered':
      return judgeCover(answer)
    case 'gone':
      return left('left the screen before it could be clicked')
  }
}

const tryOnce = (world: World, thing: Thing) =>
  inCleanTab(world, async (tab): Promise<Verdict> => {
    const mine = (await enter(tab, world)).find((other) => other.id === thing.id)

    return mine === undefined ? left('is not there on every load') : judge(tab, world, mine)
  })

// Silence has to come twice: a busy machine may be late once.
export const tryThing = async (world: World, thing: Thing): Promise<Outcome> => {
  const first = await tryOnce(world, thing)

  if (first.state === 'pass' || first.detail === ONCE) return { thing, ...first }

  const second = await tryOnce(world, thing)

  return { thing, ...(second.state === 'pass' ? second : first) }
}
