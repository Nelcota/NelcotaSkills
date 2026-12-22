// Runs the audit: one browser session, every viewport, then per viewport the markup, Chrome's autofill, real typing,
// real submits and the screenshot.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { frameNotes, SHOWN_FRAMES } from '../kit/blank.ts'
import { isHopeless } from '../kit/load.ts'
import { fail, firstLine, type Result } from '../kit/result.ts'
import type { Field, Form } from '../probe/types.ts'
import { autofillForm, enableAutofill } from './autofill.ts'
import { groupFindings, type Finding, type Observation } from './findings.ts'
import { judgeFill } from './judge-fill.ts'
import type { Plan, Viewport } from './plan.ts'
import { RULES, type Severity } from './rules.ts'
import { buildReport, failedRun, toRunReport, type Report, type RunReport } from './report.ts'
import { openSession, type Session } from './session.ts'
import { readCollected } from './state.ts'
import { staticObservations } from './statics.ts'
import { checkEmpty, checkServerError, type Checked, type Context } from './submit.ts'
import { typingObservations } from './typing.ts'

// Screenshots stop at a few screens: a long page would make an image nobody reads.
const MAX_SHOT_SCREENS = 4
const ZOOM_LOCKED = `/maximum-scale\\s*=\\s*1(\\.0*)?(\\D|$)/.test(document.querySelector('meta[name="viewport"]')?.content ?? '')`

type Found = { observations: Observation[]; notes: string[] }

const fieldsOf = (form: Form, fields: Field[]) => fields.filter((field) => field.form === form.key)

const hasShownField = (form: Form, fields: Field[]) => fieldsOf(form, fields).some((field) => field.shown)

const fillAll = async (session: Session, forms: Form[], fields: Field[]): Promise<Found> => {
  const enabled = await enableAutofill(session.page)

  if (!enabled.ok) return { observations: [], notes: [`autofill not checked: ${enabled.error}`] }


  const found: Found = { observations: [], notes: [] }

  for (const form of forms.filter((entry) => hasShownField(entry, fields))) {
    // One form Chrome would not fill must not cost the rest of the run.
    const result = await autofillForm(session.page, form, fields).catch((error: unknown) => {
      found.notes.push(`${form.sel}: autofill not checked: ${firstLine(error)}`)

      return null
    })

    if (result !== null) found.observations.push(...judgeFill(fieldsOf(form, fields), result))
  }

  return found
}

// A standalone search box may filter as the user types. The last button in its header can be an unrelated action.
const standaloneSearch = (form: Form, fields: Field[]) => !form.native && !form.realSubmit && fieldsOf(form, fields).filter((field) => field.shown).every((field) => field.type === 'search')

const submitAll = async (context: Context, forms: Form[], fields: Field[]): Promise<Found> => {
  const checked: Checked[] = []

  for (const [index, form] of forms.entries()) {
    if (!hasShownField(form, fields)) continue

    if (standaloneSearch(form, fields)) {
      checked.push({ observations: [], notes: [`${form.sel}: standalone search without a submit button, submission not tested`] })

      continue
    }

    checked.push(await checkEmpty(context, index), await checkServerError(context, index))
  }

  return { observations: checked.flatMap((entry) => entry.observations), notes: checked.flatMap((entry) => entry.notes) }
}

const typeAll = async (session: Session, scope: string) => {
  await session.load()

  const { fields } = await readCollected(session.page, scope)

  return typingObservations(session.page, fields)
}

// The page filled by autofill, every field outlined, colored by its worst finding and badged with that finding's id.
const drawShot = async (session: Session, plan: Plan, viewport: Viewport, flagged: Map<string, FieldMark>) => {
  const path = join(plan.out, `${viewport.name}.png`)

  await session.load()

  const { forms, fields } = await readCollected(session.page, plan.scope)

  await fillAll(session, forms, fields)

  const marks = fields.filter((field) => field.shown).map((field) => ({ key: field.key, label: flagged.get(field.sel)?.id ?? '', sev: flagged.get(field.sel)?.sev ?? null }))

  // Focus left by autofill would draw a caret into the picture.
  await session.page.evaluate(`document.activeElement?.blur(); window.scrollTo(0, 0); globalThis.__forms.draw(${JSON.stringify(marks)})`)
  await session.page.screenshot(path, MAX_SHOT_SCREENS * viewport.height)
  await session.page.evaluate('globalThis.__forms.clear()')

  return path
}

type FieldMark = { sev: Severity; id: string }

// A grouped finding writes its element as "#sel (token)": the base selector is the field.
const baseSelector = (sel: string) => sel.split(' (')[0] ?? sel

// Each field's worst finding, by id, so the badge in the picture names the finding in the report. Findings come worst
// first. A field past the elements a finding lists still gets its color, without an id.
const marksByField = (findings: Finding[], observations: Observation[]) => {
  const marks = new Map<string, FieldMark>()

  for (const finding of findings) {
    for (const el of finding.els) if (!marks.has(baseSelector(el))) marks.set(baseSelector(el), { sev: finding.sev, id: finding.id })
  }

  for (const observation of observations) {
    const sel = baseSelector(observation.sel)

    if (!marks.has(sel)) marks.set(sel, { sev: observation.sev ?? RULES[observation.rule].sev, id: '' })
  }

  return marks
}

const measure = async (session: Session, plan: Plan, viewport: Viewport) => {
  await session.load()

  const { forms, fields } = await readCollected(session.page, plan.scope)

  // A blank page, a login wall or a form still closed in a dialog has nothing to fill: a failed run, not a clean one.
  const frames = frameNotes(await session.page.evaluate(SHOWN_FRAMES))

  if (!fields.some((field) => field.shown)) throw new Error(`no form field on screen in ${plan.scope}: the page may be empty, still loading, behind a login, or the form opens with a click (audit an address where it starts open)${frames.map((note) => `; ${note}`).join('')}`)

  const fill = await fillAll(session, forms, fields)
  const typed = await typeAll(session, plan.scope)
  const context: Context = { page: session.page, guard: session.guard, scope: plan.scope, load: session.load }
  const submitted = plan.submit ? await submitAll(context, forms, fields) : { observations: [], notes: [] }
  // A page that keeps its zoom at 1 (maximum-scale=1) is not zoomed by iOS when a small field takes focus.
  const zoomable = viewport.mobile && (await session.page.evaluate(ZOOM_LOCKED)) !== true
  const observations = [...staticObservations(fields, zoomable), ...fill.observations, ...typed, ...submitted.observations]

  return { forms, fields, observations, notes: [...frames, ...fill.notes, ...submitted.notes] }
}

const auditOne = async (session: Session, plan: Plan, viewport: Viewport): Promise<RunReport> => {
  const vp = `${String(viewport.width)}x${String(viewport.height)}`

  try {
    await session.page.setViewport(viewport.width, viewport.height, viewport.mobile)

    const measured = await measure(session, plan, viewport)
    const counted = { forms: measured.forms.length, fields: measured.fields.filter((field) => field.shown).length, notes: measured.notes }
    const report = toRunReport(viewport.name, vp, counted, groupFindings(measured.observations))

    if (!plan.shots) return report


    // The findings are measured by now: a screenshot that fails costs the picture, not the run.
    const shot = await drawShot(session, plan, viewport, marksByField(report.findings, measured.observations)).catch((error: unknown) => ({ failed: firstLine(error) }))

    if (typeof shot !== 'string') return { ...report, notes: [...report.notes, `screenshot not taken: ${shot.failed}`] }


    return { ...report, shot }
  } catch (error) {
    return failedRun(viewport.name, vp, firstLine(error))
  }
}

export const runAudit = async (plan: Plan): Promise<Result<Report>> => {
  mkdirSync(plan.out, { recursive: true })

  const session = await openSession(plan).catch((error: unknown) => fail<Session>(firstLine(error)))

  if (!session.ok) return fail(session.error)


  const runs: RunReport[] = []

  try {
    for (const viewport of plan.viewports) {
      runs.push(await auditOne(session.value, plan, viewport))

      if (isHopeless(runs.at(-1)?.error ?? '')) break
    }
  } finally {
    await session.value.close()
  }

  return { ok: true, value: buildReport(plan.label, runs, plan) }
}
