// Real typing in the page: an error that shows on the first keystroke, and masks that lose digits when a value is
// typed key by key or inserted at once, the way a paste does.

import { digitsOf, KINDS } from '../probe/kinds.ts'
import type { Field } from '../probe/types.ts'
import type { Observation } from './findings.ts'
import type { Page } from './page.ts'
import { isTypedType, landlineSample, typedValue } from './profile.ts'
import { probeCall, readNewTexts, readStates } from './state.ts'

// Long enough for a debounced validator (usually 300 ms) to have run.
const DEBOUNCE = 500
const SETTLE = 150
// Kinds people often get an error on while still typing: a format the first letters cannot match yet.
const EARLY_KINDS = new Set(['email', 'tel', 'postal-code', 'cpf', 'cnpj', 'cc-number'])

// Masks differ by country: a page that is not in Portuguese is typed a phone and a postal code of its own shape.
const FOREIGN_SAMPLES: Partial<Record<string, string>> = { tel: '(555) 555-0123', 'postal-code': '94103' }

const sampleOf = (field: Field) => {
  if (field.kind === null) return null

  if (field.lang !== '' && !field.lang.startsWith('pt')) return FOREIGN_SAMPLES[field.kind] ?? KINDS[field.kind].sample


  return landlineSample(field.kind, field.label) ?? KINDS[field.kind].sample
}

const valueOf = async (page: Page, key: number) => (await readStates(page, [key]))[0]

const earlyError = async (page: Page, field: Field, keys: number[]): Promise<Observation[]> => {
  const first = typedValue(field.kind, field.type).slice(0, 1)

  await probeCall(page, 'markTexts', field.form)
  await probeCall(page, 'selectKey', field.key)
  await page.type(first)
  await page.wait(DEBOUNCE)

  const near = (await readNewTexts(page, field.form, keys)).filter((text) => text.field === field.key)
  const state = await valueOf(page, field.key)
  const said = near[0]?.text ?? (state?.invalid === true ? 'aria-invalid="true"' : null)

  return said === null ? [] : [{ rule: 'early-error', sel: field.sel, cause: `after typing "${first}" in ${field.kind ?? 'the field'}: ${said}` }]
}

const lengthNote = (field: Field, sample: string) => (field.maxLength > 0 && field.maxLength < sample.length ? ` (maxlength=${String(field.maxLength)})` : '')

type Entry = { how: 'typing' | 'pasting'; text: string }

const enterValue = async (page: Page, key: number, entry: Entry) => {
  await probeCall(page, 'selectKey', key)

  if (entry.how === 'typing') await page.type(entry.text)

  if (entry.how === 'pasting') await page.paste(entry.text)

  await page.wait(SETTLE)

  return (await valueOf(page, key))?.value ?? ''
}

const maskBreaks = async (page: Page, field: Field, sample: string): Promise<Observation[]> => {
  const entries: Entry[] = [
    { how: 'pasting', text: sample },
    { how: 'typing', text: digitsOf(sample) },
  ]

  for (const entry of entries) {
    const kept = await enterValue(page, field.key, entry)

    if ((await probeCall(page, 'wasReplaced', field.key)) === true) return []

    if (digitsOf(kept) !== digitsOf(sample)) return [{ rule: 'mask-breaks', sel: field.sel, cause: `${entry.how} "${entry.text}" left "${kept}"${lengthNote(field, sample)}` }]
  }

  return []
}

const isTypable = (field: Field) => field.shown && field.kind !== null && isTypedType(field.type)

export const typingObservations = async (page: Page, fields: Field[]): Promise<Observation[]> => {
  const keys = fields.map((field) => field.key)
  const observations: Observation[] = []

  for (const field of fields.filter((entry) => isTypable(entry) && EARLY_KINDS.has(entry.kind ?? ''))) observations.push(...(await earlyError(page, field, keys)))

  for (const field of fields.filter(isTypable)) {
    const sample = sampleOf(field)

    if (sample !== null) observations.push(...(await maskBreaks(page, field, sample)))
  }

  return observations
}
