// Each use starts in a clean tab of a private context, so nothing is left over from the one before. The ones that only
// read run at the same time; the ones that write come last, one by one: what they delete is gone for the others.

import { BLANK_HINT, SHOWS_NOTHING } from '../kit/blank.ts'
import { findBrowser, launchBrowser } from '../kit/browser.ts'
import { connectCdp, type Cdp } from '../kit/cdp.ts'
import { fail, firstLine, isRecord, ok, type Result } from '../kit/result.ts'
import { serveLocal } from '../kit/serve.ts'
import type { Plan, Step } from './args.ts'
import { openTab, type Shown, type Tab } from './tab.ts'
import { tryEdit, tryForm } from './forms.ts'
import { tryAll, trySearch } from './uses.ts'
import type { Use, Verdict } from './verdict.ts'
import { tryBulk, tryRemove } from './writes.ts'

type World = { root: Cdp; plan: Plan; url: string }

type Work = (tab: Tab, open: () => Promise<Shown>) => Promise<Verdict>

const idOf = (value: unknown, key: string) => {
  const id = isRecord(value) ? value[key] : undefined

  if (typeof id !== 'string') throw new Error(`the browser gave no ${key}`)


  return id
}

const inCleanTab = async (world: World, work: Work): Promise<{ miss: Verdict; errors: string[] }> => {
  const context = idOf(await world.root.send('Target.createBrowserContext'), 'browserContextId')

  try {
    const targetId = idOf(await world.root.send('Target.createTarget', { url: 'about:blank', browserContextId: context }), 'targetId')
    const sessionId = idOf(await world.root.send('Target.attachToTarget', { targetId, flatten: true }), 'sessionId')
    const tab = await openTab(world.root.session(sessionId), world.plan)

    const take = async (steps: Step[]) => {
      for (const step of steps) {
        await tab.act(step)
        await tab.read()
      }
    }

    const open = async () => {
      await tab.go(world.url)
      await take(world.plan.steps)

      return tab.read()
    }

    await open()
    await take(world.plan.seed)

    return { miss: await work(tab, open), errors: tab.heard.errors }
  } finally {
    await world.root.send('Target.disposeBrowserContext', { browserContextId: context }).catch(() => undefined)
  }
}

// A step that finds nothing is a wrong selector or a control that is not there: either way it was not proven.
const attempt = async (world: World, name: string, work: Work): Promise<Use> => {
  try {
    const { miss, errors } = await inCleanTab(world, work)
    const problems = [...(miss === null ? [] : [miss]), ...errors.slice(0, 1).map((error) => `page error: ${error}`)]

    return { name, state: problems.length === 0 ? 'pass' : 'fail', detail: problems.join('; ') }
  } catch (error) {
    return { name, state: 'fail', detail: firstLine(error) }
  }
}

const skipped = (name: string, option: string): Use => ({ name, state: 'skipped', detail: `no ${option}` })

const loads = (world: World) =>
  attempt(world, 'the page loads without errors', async (tab) => {
    const shown = await tab.read()

    if (await tab.isBlank(SHOWS_NOTHING)) return BLANK_HINT


    return world.plan.rows !== null && shown.rows.length === 0 ? `nothing visible matches --rows ${world.plan.rows}` : null
  })

type Maybe = { name: string; option: string; given: boolean; work: Work }

const listUses = (plan: Plan): Maybe[] => {
  const rows = plan.rows ?? ''

  return [
    { name: 'select all ticks every row, and unticks them', option: '--all', given: plan.all !== null, work: (tab) => tryAll(tab, { rows, all: plan.all ?? '' }) },
    { name: 'a search that finds nothing says so, and can be cleared', option: '--search', given: plan.search !== null, work: (tab) => trySearch(tab, plan.search ?? '') },
  ]
}

const editUse = ({ edit, rows }: Plan): Maybe => ({
  name: 'editing opens what is saved, and keeps it',
  option: '--edit',
  given: edit !== null,
  work: (tab, open) => (edit === null ? Promise.resolve(null) : tryEdit(tab, { rows: rows ?? '', edit, open })),
})

const writingUses = (plan: Plan): Maybe[] => [
  editUse(plan),
  { name: 'the action on two ticked rows changes those two', option: '--bulk', given: plan.bulk !== null, work: (tab) => tryBulk(tab, plan) },
  { name: 'deleting asks first or can be undone, and deletes one row', option: '--remove', given: plan.remove.length > 0, work: (tab, open) => tryRemove(tab, plan, open) },
]

const formUses = (plan: Plan): Maybe[] => {
  if (plan.forms.length === 0) return [{ name: 'cancelling a form keeps nothing', option: '--form', given: false, work: () => Promise.resolve(null) }]


  return plan.forms.map((form) => ({ name: `cancelling ${form.panel} (${form.opener}) keeps nothing`, option: '--form', given: true, work: (tab) => tryForm(tab, form) }))
}

const tryEverything = async (world: World): Promise<Use[]> => {
  const loaded = await loads(world)

  // A script that stopped half way breaks every use: one cause, said once.
  if (loaded.state === 'fail') return [loaded]


  const take = ({ name, option, given, work }: Maybe) => (given ? attempt(world, name, work) : Promise.resolve(skipped(name, option)))

  const uses = [loaded, ...(await Promise.all([...listUses(world.plan), ...formUses(world.plan)].map(take)))]

  for (const writing of writingUses(world.plan)) uses.push(await take(writing))

  return uses
}

export const runUses = async (plan: Plan): Promise<Result<Use[]>> => {
  const executable = findBrowser(plan.browser)

  if (executable === null) return fail('no Chromium found: pass --browser <path>, set CHROME_PATH, or run "npx playwright install chromium"')


  const served = plan.local === null ? null : await serveLocal(plan.local)
  const browser = await launchBrowser(executable, 'nelcota-complete-')

  try {
    const root = await connectCdp(browser.wsUrl)
    const uses = await tryEverything({ root, plan, url: served?.url ?? plan.url ?? '' })

    root.close()

    return ok(uses)
  } finally {
    await browser.close()
    await served?.close()
  }
}
