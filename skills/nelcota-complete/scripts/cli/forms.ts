// Giving up in the middle of a form, and editing: open what is saved, save it untouched, then change one field.

import type { Form } from './args.ts'
import type { Shown, Tab } from './tab.ts'
import { missingFrom, quoted, reloadMiss, saidAfter, type Verdict } from './verdict.ts'

// A form that is always on the page has nothing to close: giving up puts its fields back as they were.
const fixedMiss = async (tab: Tab, form: Form, values: string[]): Promise<Verdict> => {
  const left = await tab.valuesOf(form.panel)

  return JSON.stringify(left) === JSON.stringify(values) ? null : `${form.closer} leaves in the form what was typed`
}

export const tryForm = async (tab: Tab, form: Form): Promise<Verdict> => {
  const before = await tab.read()
  const isFixed = await tab.isOnScreen(form.panel)

  await tab.click(form.opener)
  await tab.read()

  if (!(await tab.isOnScreen(form.panel))) return `${form.opener} does not show ${form.panel}`


  const values = await tab.valuesOf(form.panel)

  await tab.fill(form.panel)
  await tab.click(form.closer)

  const after = await tab.read()

  if (missingFrom(before.rows, after.rows).length > 0) return 'cancelling changed the list'

  if (isFixed) return fixedMiss(tab, form, values)

  if (await tab.isOnScreen(form.panel)) return `${form.closer} does not close it`

  await tab.click(form.opener)
  await tab.read()

  const again = await tab.valuesOf(form.panel)

  return JSON.stringify(again) === JSON.stringify(values) ? null : 'opened again, it still has what was typed before cancelling'
}

// isFixed: the form is on the page all the time, so saving does not close it.
type Editing = { rows: string; edit: Form; open: () => Promise<Shown>; isFixed: boolean }

// Saved as it opened, the item has to stay as it was: a price read back wrong or a field the form does not know
// is lost here, with nobody touching it.
const untouchedMiss = async (tab: Tab, { rows, edit, open, isFixed }: Editing): Promise<Verdict> => {
  const before = await tab.read()

  await tab.pressIn(rows, 0, edit.opener)
  await tab.read()

  if (!(await tab.isOnScreen(edit.panel))) return `${edit.opener} does not show ${edit.panel}`

  if ((await tab.valuesOf(edit.panel)).every((value) => value === '')) return 'the form opens empty, not with what is saved'

  await tab.click(edit.closer)

  const saved = await tab.read()

  if (!isFixed && (await tab.isOnScreen(edit.panel))) return `saving it untouched does not close the form; ${saidAfter(before, saved)}`


  const kept = await open()
  const [lost] = missingFrom(before.rows, kept.rows)
  const unloaded = reloadMiss(kept)

  if (unloaded !== null) return unloaded


  return lost === undefined ? null : `saved with nothing changed, ${quoted(lost.text)} is not the same after a reload`
}

export const tryEdit = async (tab: Tab, options: Omit<Editing, 'isFixed'>): Promise<Verdict> => {
  const { rows, edit, open } = options
  const isFixed = await tab.isOnScreen(edit.panel)
  const untouched = await untouchedMiss(tab, { ...options, isFixed })

  if (untouched !== null) return untouched

  const before = await tab.read()

  await tab.pressIn(rows, 0, edit.opener)
  await tab.read()

  const typed = await tab.append(edit.panel)

  if (typed === null) return null

  await tab.click(edit.closer)

  const saved = await tab.read()

  if (!isFixed && (await tab.isOnScreen(edit.panel))) return `${quoted(typed)} is not saved; ${saidAfter(before, saved)}`


  const kept = await open()

  return [...kept.rows.map((row) => row.text), ...kept.lines].some((text) => text.includes(typed)) ? null : `${quoted(typed)} was saved and is not on the page after a reload`
}
