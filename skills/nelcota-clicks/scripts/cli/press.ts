// One real click, and the first sign that the page answered it.

import type { Thing } from '../probe/types.ts'
import { pressAimed, type Point } from '../kit/aim.ts'
import { isBroken } from './trace.ts'
import { sleep, type Tab } from './tab.ts'

// page: another document. same: this one, loaded again. address: it changed inside this document. screen: something here did.
export type Working = { kind: 'page' | 'address' | 'screen' | 'other' | 'save'; words: string }

export type Answer =
  | Working
  | { kind: 'same' | 'broken' | 'asked'; words: string }
  | { kind: 'none'; error: string | null }
  | { kind: 'covered'; by: 'modal' | 'control' | 'other'; words: string }
  | { kind: 'gone' }

const HOVER = 250
const POLL = 100
const PATIENCE = 1500
// A page that is asking the server is still busy with the click.
const LONGEST = 10_000
const LEAVES = 300
const TO_TOP = /\b(?:top|topo|in[ií]cio|arriba)\b/i

export const plainUrl = (url: string) => url.replace(/#$/, '')

const locationOf = async (tab: Tab) => String(await tab.evaluate('location.href').catch(() => ''))

// Going to a part that is not on the page changes the address and shows nothing.
const isRealMove = async (tab: Tab, before: string, after: string) => {
  if (after === '' || plainUrl(after) === plainUrl(before)) return false

  const { hash } = new URL(after)

  return hash === '' || after.replace(hash, '') !== plainUrl(before.replace(new URL(before).hash, '')) || tab.hasPart(hash)
}

const newPage = async (tab: Tab, before: string): Promise<Answer> => {
  const isSame = plainUrl(await locationOf(tab)) === plainUrl(before)

  return isSame ? { kind: 'same', words: 'loads this page again' } : { kind: 'page', words: 'opens a page' }
}

const answerOutside = async (tab: Tab, before: string): Promise<Answer | null> => {
  const trace = tab.trace.now()

  if (isBroken(trace)) return { kind: 'broken', words: `opens an error page (${String(trace.status)})` }

  if (trace.hasNewPage) return newPage(tab, before)

  const [said] = trace.answers

  if (said !== undefined) return { kind: 'other', words: said }

  if (await isRealMove(tab, before, await locationOf(tab))) return { kind: 'address', words: 'opens a page' }

  const [save] = trace.saves

  return save === undefined ? null : { kind: 'save', words: `sends ${save}` }
}

// href="#" jumps to the top of the page: an accident, unless that is what it says it does.
const isAccident = ({ rawHref, name }: Thing) => rawHref !== null && plainUrl(rawHref) === '' && !TO_TOP.test(name)

const answerInside = async (tab: Tab, thing: Thing): Promise<Answer | null> => {
  const change = await tab.changeSince(thing.key).catch(() => null)

  if (change === null) return null

  const [said] = change.said

  if (said !== undefined) return { kind: 'other', words: said }

  const words = change.elsewhere ?? (change.own === 'state' ? 'changes itself' : null)

  if (words !== null) return { kind: 'screen', words }

  return change.hasScrolled && !isAccident(thing) ? { kind: 'other', words: 'scrolls' } : null
}

const waitForAnswer = async (tab: Tab, thing: Thing, before: string): Promise<Answer | null> => {
  const start = Date.now()
  let lastBusy = start

  for (;;) {
    await sleep(POLL)

    const answer = (await answerOutside(tab, before)) ?? (await answerInside(tab, thing))

    if (answer !== null) return answer

    // What was asked for has just come: the page still has to draw it.
    if (tab.trace.now().pending.size > 0) lastBusy = Date.now()

    if (Date.now() - start > LONGEST || Date.now() - lastBusy > PATIENCE) return null
  }
}

// Pressed and focused, a dead button looks pressed and focused. What stays once the pointer and the focus are gone is an answer.
const answerLeft = async (tab: Tab, thing: Thing): Promise<Answer> => {
  await tab.move(0, 0)
  await tab.leave()
  await sleep(LEAVES)

  if (await tab.looksDifferent(thing.key)) return { kind: 'screen', words: 'changes how it looks' }

  const { reads, error } = tab.trace.now()
  const [read] = reads

  return read === undefined ? { kind: 'none', error } : { kind: 'asked', words: read }
}

// The new document has to show its status before "opens a page" can be said.
const settled = async (tab: Tab, answer: Answer, before: string) => {
  if (answer.kind !== 'page' && answer.kind !== 'same') return answer

  await tab.settle()

  return (await answerOutside(tab, before)) ?? answer
}

// A page that moves the thing between the aim and the click gets another press, compared with the screen of then.
const pressWhereItIs = (tab: Tab, { key }: Thing, first: Point) => {
  let next: Point | null = first

  const aim = async () => {
    const point = next

    next = null

    if (point !== null) return point

    const spot = await tab.spotOf(key)

    if (spot === null || 'by' in spot) return null

    await tab.ready()

    return spot
  }

  return pressAimed(tab.evaluate, aim, ({ x, y }) => tab.press(x, y))
}

export const press = async (tab: Tab, thing: Thing): Promise<Answer> => {
  const found = await tab.spotOf(thing.key)

  if (found === null) return { kind: 'gone' }

  // Bringing it into view may start what appears on scroll, and move it.
  await tab.still()

  const spot = (await tab.spotOf(thing.key)) ?? found

  if ('by' in spot) return { kind: 'covered', by: spot.by, words: spot.cover }

  await tab.move(spot.x, spot.y)
  await sleep(HOVER)

  const before = await locationOf(tab)

  await tab.ready()
  await tab.evaluate('globalThis.__clickGuard = true')
  await tab.trace.start()
  await pressWhereItIs(tab, thing, spot)

  const answer = await waitForAnswer(tab, thing, before)

  return answer === null ? answerLeft(tab, thing) : settled(tab, answer, before)
}
