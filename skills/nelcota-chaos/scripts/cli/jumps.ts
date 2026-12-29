// The "jumps" scenario: uses the page as a person does and asks it, after each step, what moved on its own. The
// load is watched from the first paint; then the pointer rests on what reacts to it, fields are left empty and
// wrong, and each kind of button is pressed once, with every write answered by the guard.

import type { Aim } from '../jumps/aim.ts'
import type { RawGroup } from '../probe/types.ts'
import { isRecord } from '../kit/result.ts'
import { sleep, TOUCH_WIDTH, type Point } from './page.ts'
import type { Plan } from './plan.ts'
import { enrichCauses } from './rules.ts'
import type { Session } from './session.ts'

// A countdown ticks once a second.
const TICK_WAIT = 1200
const HOVER_WAIT = 80
const BLUR_WAIT = 150
// The guard answers a write after 300 ms: long enough to see the label it waits with, and the list that comes back.
const PRESS_WAIT = 1000
const MAX_RELOADS = 4
// The page may move a button under the pointer: a person would aim again.
const PRESSES = 3
// Wrong in an e-mail, a phone, a postal code and a card.
const WRONG_VALUE = '1'

const call = (session: Session, method: string, ...args: unknown[]) => session.page.evaluate(`globalThis.__chaos.jumps.${method}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`)

const isPoint = (value: unknown): value is Point => isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number'

const isGroups = (value: unknown): value is RawGroup[] => Array.isArray(value) && value.every((item) => isRecord(item) && typeof item['key'] === 'string')

const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string')

export const watchedLoad = async (session: Session, url: string) => {
  const added = await session.cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: 'if (globalThis === globalThis.top) globalThis.__chaos?.jumps.watchLoad()' })

  try {
    await session.page.navigate(url)
  } finally {
    if (isRecord(added)) await session.cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: added['identifier'] })
  }
}

type Visit = { session: Session; plan: Plan; restore: () => Promise<void>; url: string; reloads: number; groups: Map<string, RawGroup> }

// Taken after each step: a reload would lose what the page remembers.
const take = async (visit: Visit) => {
  const groups = await call(visit.session, 'take')

  if (!isGroups(groups) || groups.length === 0) return

  await enrichCauses(visit.session.cdp, groups, { sheets: visit.session.sheets, cache: visit.session.rules, scope: `jumps|${visit.url}` })

  for (const group of groups) {
    const known = visit.groups.get(group.key)

    if (known === undefined || (group.metric ?? 0) > (known.metric ?? 0)) visit.groups.set(group.key, group)
  }
}

const names = async (visit: Visit, aim: Aim) => {
  const listed = await call(visit.session, 'list', aim, visit.plan.ignore)

  return isNames(listed) ? listed : []
}

const pointAt = async (visit: Visit, name: string) => {
  const point = await call(visit.session, 'aim', name)

  return isPoint(point) ? point : null
}

const moveTo = (session: Session, point: Point) => session.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y })

const watchDigits = async (visit: Visit) => {
  await call(visit.session, 'rememberDigits')
  await sleep(TICK_WAIT)
  await call(visit.session, 'readDigits')
}

const hoverAll = async (visit: Visit) => {
  if (await isTouch(visit.session)) return

  for (const name of await names(visit, 'hover')) {
    await moveTo(visit.session, { x: 0, y: 0 })

    const point = await pointAt(visit, name)

    if (point === null) continue

    await call(visit.session, 'watch')
    await moveTo(visit.session, point)
    await sleep(HOVER_WAIT)
    await call(visit.session, 'endHover', name)
  }

  await moveTo(visit.session, { x: 0, y: 0 })
}

const isTouch = async (session: Session) => {
  const width = await session.page.evaluate('innerWidth')

  return typeof width === 'number' && width < TOUCH_WIDTH
}

const leaveField = async (visit: Visit) => {
  await call(visit.session, 'watch')
  await call(visit.session, 'blurField')
  await sleep(BLUR_WAIT)
  await call(visit.session, 'endField')
}

const leaveFields = async (visit: Visit) => {
  for (const name of await names(visit, 'field')) {
    const point = await pointAt(visit, name)

    if (point === null) continue

    await visit.session.page.click(point)
    await visit.session.cdp.send('Input.insertText', { text: WRONG_VALUE })
    await leaveField(visit)
    await call(visit.session, 'clearField', name, '')
  }
}

const reload = async (visit: Visit) => {
  visit.reloads += 1
  await visit.restore()
  await call(visit.session, 'fillForms')
  await names(visit, 'press')
}

// Covered by what an earlier press opened: Escape first, then a fresh page.
const reach = async (visit: Visit, name: string) => {
  const point = await pointAt(visit, name)

  if (point !== null) return point

  await visit.session.page.press('Escape')

  const uncovered = await pointAt(visit, name)

  if (uncovered !== null || visit.reloads >= MAX_RELOADS) return uncovered

  await reload(visit)

  return pointAt(visit, name)
}

// False when the page moved the button and the click fell beside it.
const pressOnce = async (visit: Visit, name: string, point: Point) => {
  // The pointer first, so what :hover does is not taken for what the press did.
  await moveTo(visit.session, point)
  await sleep(HOVER_WAIT)
  await call(visit.session, 'startPress', name)
  await visit.session.page.click(point)


  return (await call(visit.session, 'missed', name, point.x, point.y).catch(() => false)) !== true
}

const press = async (visit: Visit, name: string) => {
  for (let tries = 1; tries <= PRESSES; tries += 1) {
    const point = await reach(visit, name)

    if (point === null) return

    if (await pressOnce(visit, name, point)) break
  }

  await sleep(PRESS_WAIT)

  if ((await visit.session.page.url()) !== visit.url) return reload(visit)

  await call(visit.session, 'endPress')
  await take(visit)
}

export const findJumps = async (session: Session, plan: Plan, restore: () => Promise<void>): Promise<RawGroup[]> => {
  const visit: Visit = { session, plan, restore, url: await session.page.url(), reloads: 0, groups: new Map() }

  await call(session, 'endLoad')
  // A local API answers within one frame, and a list emptied to load again would never be seen empty.
  await session.network.setMode('late-data')
  await watchDigits(visit)
  await hoverAll(visit)
  await leaveFields(visit)
  await take(visit)
  await call(session, 'fillForms')

  for (const name of await names(visit, 'press')) await press(visit, name)

  return [...visit.groups.values()]
}
