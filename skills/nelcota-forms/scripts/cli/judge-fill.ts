// Chrome's own autofill against what each label asks: missed, filled as something else, guessed, or undone by the
// page's script. Pure: the browser part lives in autofill.ts.

import { digitsOf, familyOf, fieldToken, KINDS, type Kind } from '../probe/kinds.ts'
import type { Field } from '../probe/types.ts'
import type { Observation } from './findings.ts'

// One field as Chrome reported it in Autofill.addressFormFilled.
export type Filled = { type: string; strategy: string; value: string }

export type FillResult = {
  // Chrome took the form as an address form; when false, no field of it can be filled.
  recognized: boolean
  filled: Map<number, Filled>
  // What each field holds once the page's scripts have run after the fill.
  values: Map<number, string>
}

// The fix for one field: its autocomplete token, or for a house number, which has none, the label Chrome reads.
const hintFor = (kind: Kind) => {
  const token = KINDS[kind].tokens[0]

  return token === undefined ? 'no autocomplete token exists, label it "Número" right after the street field' : `autocomplete="${token}"`
}

// Chrome fills phones with the country code; a Brazilian field that keeps only the national digits kept them all.
const sameDigits = (written: string, kept: string, kind: Kind) => {
  const wrote = digitsOf(written)
  const holds = digitsOf(kept)

  if (holds === wrote) return true


  return kind === 'tel' && wrote.startsWith('55') && wrote.length >= 12 && holds === wrote.slice(2)
}

// The test profile is Brazilian: a page in another language may rightly keep fewer digits of a Brazilian phone.
const isBrazilian = (field: Field) => field.lang === '' || field.lang.startsWith('pt')

const mangled = (field: Field, kind: Kind, got: Filled, kept: string): Observation[] => {
  if (got.value === '') return []

  if (kept.trim() === '') return [{ rule: 'autofill-mangled', sel: field.sel, cause: `autofill wrote "${got.value}" and the page emptied it` }]

  if (KINDS[kind].sample !== null && isBrazilian(field) && !sameDigits(got.value, kept, kind)) return [{ rule: 'autofill-mangled', sel: field.sel, cause: `autofill wrote "${got.value}" and the page kept "${kept}"` }]


  return []
}

// A field no saved address should fill (a CPF, a card) that Chrome filled anyway.
const unexpected = (field: Field, got: Filled): Observation[] => {
  if (familyOf(got.type) === null || got.value === '') return []


  return [{ rule: 'autofill-wrong', sel: field.sel, cause: `"${field.label}" was filled as ${got.type}` }]
}

// Chrome filled the right thing, but only by reading the label: a token makes it certain.
const guessed = (field: Field, kind: Kind, got: Filled): Observation[] => {
  const { tokens } = KINDS[kind]
  const token = fieldToken(field.autocomplete)

  if (got.strategy === 'autocompleteAttribute' || tokens.length === 0 || (token !== null && token !== 'on')) return []


  // One finding for all of them: each element carries its own token, the cause is shared.
  return [{ rule: 'autofill-guess', sel: `${field.sel} (${hintFor(kind)})`, cause: 'no autocomplete token: Chrome guessed these from their labels' }]
}

const classified = (field: Field, kind: Kind, got: Filled | undefined): Observation[] => {
  const expected = KINDS[kind].family

  if (expected === null) return got === undefined ? [] : unexpected(field, got)

  if (got === undefined || familyOf(got.type) === null) return [{ rule: 'autofill-miss', sel: field.sel, cause: `Chrome did not recognize "${field.label}": ${hintFor(kind)}` }]

  if (familyOf(got.type) !== expected) return [{ rule: 'autofill-wrong', sel: field.sel, cause: `"${field.label}" was filled as ${got.type}: ${hintFor(kind)}` }]


  return guessed(field, kind, got)
}

// Chrome did not take the form as an address form. A field that already has its token is right whatever Chrome did
// with the rest of the form.
const unrecognized = (field: Field, kind: Kind): Observation[] => {
  const { family, tokens } = KINDS[kind]

  if (family === null || tokens.includes(fieldToken(field.autocomplete) ?? '')) return []


  return [{ rule: 'autofill-miss', sel: field.sel, cause: `Chrome did not take the form as an address form: ${hintFor(kind)}` }]
}

const judgeField = (field: Field, result: FillResult): Observation[] => {
  const { kind } = field

  if (kind === null || !field.shown || field.type === 'password') return []

  if (!result.recognized) return unrecognized(field, kind)


  const got = result.filled.get(field.key)
  const kept = result.values.get(field.key) ?? ''

  return [...classified(field, kind, got), ...(got === undefined ? [] : mangled(field, kind, got, kept))]
}

export const judgeFill = (fields: Field[], result: FillResult): Observation[] => fields.flatMap((field) => judgeField(field, result))
