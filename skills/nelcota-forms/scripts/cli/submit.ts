// Real submits on a freshly loaded page, with every write request answered by the guard: the empty form, Enter in a
// filled form, a server that answers 500, and a second press while the first is pending.

import type { Field, FieldState, Form } from '../probe/types.ts'
import { autofillForm } from './autofill.ts'
import type { Observation } from './findings.ts'
import type { Guard } from './guard.ts'
import { firstLine } from '../kit/result.ts'
import { formRequests, judgeEmpty, judgeServerError, noEnterCause, type Outcome } from './judge-submit.ts'
import type { Page } from './page.ts'
import { isTypedType, typedValue } from './profile.ts'
import { probeCall, readActive, readCollected, readNewTexts, readPoint, readSeen, readStates, type Collected } from './state.ts'

// The guard holds a request 700 ms; then the page needs a moment to show what it does with the answer.
const AFTER_SUBMIT = 1600
// A slow computer, or a page with much to do, shows its answer later: nothing is called silent before this.
const PATIENCE = 3000
const LOOK_AGAIN = 200
// The page may move the button under the pointer: a person would aim again.
const PRESSES = 3
// A person's double click, or an impatient second press.
const SECOND_PRESS = 120

export type Context = { page: Page; guard: Guard; scope: string; load: () => Promise<void> }

export type Checked = { observations: Observation[]; notes: string[] }

const loadForm = async (context: Context, index: number): Promise<(Collected & { form: Form }) | null> => {
  await context.load()

  const collected = await readCollected(context.page, context.scope)
  const form = collected.forms[index]

  return form === undefined ? null : { ...collected, form, fields: collected.fields.filter((field) => field.form === form.key) }
}

const pressSubmit = async (page: Page, form: Form) => {
  if (form.submit === null) return false


  for (let press = 0; press < PRESSES; press += 1) {
    const point = await readPoint(page, form.submit)

    if (point === null) return press > 0

    await page.click(point)

    const missed = await probeCall(page, 'missedBy', form.submit, point.x, point.y).catch(() => false)

    if (missed !== true) return true
  }

  return true
}

const outcomeOf = async (context: Context, form: Form, fields: Field[]): Promise<Outcome> => {
  const { page } = context
  const keys = fields.map((field) => field.key)
  const texts = await readNewTexts(page, form.key, keys)
  const focusOnErrors = await probeCall(page, 'focusOnTexts', texts.map((text) => text.key))

  return { form, fields, seen: await readSeen(page), held: context.guard.held(), texts, states: await readStates(page, keys), active: await readActive(page), focusOnErrors: focusOnErrors === true }
}

const firstTyped = (fields: Field[]) => fields.find((field) => field.shown && isTypedType(field.type) && field.type !== 'textarea') ?? null

const startWatching = async (context: Context, form: Form, status: number) => {
  await probeCall(context.page, 'watch')
  await probeCall(context.page, 'markTexts', form.key)
  context.guard.arm(status)
}

// A form that posts as a page load (no script) is answered by a new page: what that page says is the server's, not
// something this audit can judge. The probe stops such a submit so the page stays; the request, if any, went nowhere.
const pageLoadNote = (form: Form, what: string) => `${form.sel} posts as a page load: ${what} comes back as a new page and was not checked`

const leftPage = (context: Context) => context.guard.held().some((request) => request.page)

// The page is read after the submit; if it went away (a script posted it as a page load), there is nothing to read.
const readOutcome = async (context: Context, form: Form, fields: Field[]): Promise<Outcome | string> => {
  if (leftPage(context)) return pageLoadNote(form, 'the answer')


  return outcomeOf(context, form, fields).catch((error: unknown) => `${form.sel}: the page changed under the check (${firstLine(error)}) and it was not finished`)
}

const hasAnswer = async ({ page }: Context, form: Form, keys: number[]) => {
  const seen = await readSeen(page)

  if (seen.invalids.length > 0 || seen.navigations > 0) return true

  if ((await readNewTexts(page, form.key, keys)).length > 0) return true


  return (await readStates(page, keys)).some((state) => state.invalid)
}

const waitForAnswer = async (context: Context, form: Form, fields: Field[]) => {
  const keys = fields.map((field) => field.key)

  await context.page.wait(AFTER_SUBMIT)

  for (let waited = 0; waited < PATIENCE; waited += LOOK_AGAIN) {
    if (leftPage(context) || (await hasAnswer(context, form, keys).catch(() => true))) return

    await context.page.wait(LOOK_AGAIN)
  }
}

export const checkEmpty = async (context: Context, index: number): Promise<Checked> => {
  const loaded = await loadForm(context, index)

  if (loaded === null) return { observations: [], notes: [] }


  const { form, fields } = loaded
  const typed = firstTyped(fields)

  await startWatching(context, form, 400)

  if (typed !== null) await probeCall(context.page, 'focusKey', typed.key)

  if (!(await pressSubmit(context.page, form)) && typed !== null) await context.page.enter()

  await waitForAnswer(context, form, fields)

  const outcome = await readOutcome(context, form, fields)

  if (typeof outcome === 'string') return { observations: [], notes: [outcome] }

  if (outcome.seen.invalids.length === 0 && outcome.seen.navigations > 0) return { observations: [], notes: [pageLoadNote(form, 'the empty submit')] }


  return { observations: judgeEmpty(outcome), notes: [] }
}

const fillEmptyFields = async (page: Page, fields: Field[]) => {
  const states = await readStates(page, fields.map((field) => field.key))

  for (const field of fields.filter((entry) => entry.shown)) {
    const value = typedValue(field.kind, field.type, field.label)
    const empty = states.find((state) => state.key === field.key)?.value === ''

    if (!empty) continue

    if (isTypedType(field.type)) {
      await probeCall(page, 'selectKey', field.key)
      await page.paste(value)

      continue
    }

    await probeCall(page, 'setValue', field.key, value)
  }
}

const fillForm = async (context: Context, loaded: Collected & { form: Form }) => {
  await autofillForm(context.page, loaded.form, loaded.fields).catch(() => null)
  await fillEmptyFields(context.page, loaded.fields)
  await probeCall(context.page, 'fillRest', loaded.form.key)
}

// Enter in a filled field, then the submit button: the second press finds the first request still pending.
const sendTwice = async (context: Context, form: Form, typed: Field | null): Promise<Observation[]> => {
  const { page } = context

  if (typed !== null) {
    await probeCall(page, 'focusKey', typed.key)
    await page.enter()
    await page.wait(SECOND_PRESS)
  }

  const seen = await readSeen(page)
  const entered = seen.submits > 0 || seen.invalids.length > 0 || context.guard.held().length > 0

  await pressSubmit(page, form)

  if (!entered) {
    await page.wait(SECOND_PRESS)
    await pressSubmit(page, form)
  }

  return entered || typed === null ? [] : [{ rule: 'no-enter', sel: form.sel, cause: noEnterCause(form, typed.label) }]
}

const skipNote = (outcome: Outcome, before: FieldState[]) => {
  if (outcome.seen.navigations > 0) return pageLoadNote(outcome.form, 'a server error')

  if (outcome.seen.invalids.length > 0) return `${outcome.form.sel} filled with test data did not pass the browser's own checks (${outcome.seen.invalids.join(', ')}): the server error was not checked`

  if (formRequests(outcome.held, before).length === 0) return `${outcome.form.sel} sent no request with test data: the server error was not checked`


  return null
}

export const checkServerError = async (context: Context, index: number): Promise<Checked> => {
  const loaded = await loadForm(context, index)

  if (loaded === null) return { observations: [], notes: [] }


  await fillForm(context, loaded)

  const { form, fields } = loaded
  const before: FieldState[] = await readStates(context.page, fields.map((field) => field.key))

  await startWatching(context, form, 500)

  const noEnter = await sendTwice(context, form, firstTyped(fields))

  await waitForAnswer(context, form, fields)

  const outcome = await readOutcome(context, form, fields)

  if (typeof outcome === 'string') return { observations: noEnter, notes: [outcome] }


  const note = skipNote(outcome, before)

  if (note !== null) return { observations: noEnter, notes: [note] }


  return { observations: [...noEnter, ...judgeServerError(outcome, before)], notes: [] }
}
