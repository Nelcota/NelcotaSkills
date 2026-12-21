import { expect, test } from 'bun:test'

import { judgeFill, type FillResult } from '#skills/nelcota-forms/scripts/cli/judge-fill.ts'
import {
  judgeEmpty,
  formRequests,
  judgeServerError,
  noEnterCause,
  type Outcome,
} from '#skills/nelcota-forms/scripts/cli/judge-submit.ts'
import { addressFields, typedValue } from '#skills/nelcota-forms/scripts/cli/profile.ts'
import { staticObservations } from '#skills/nelcota-forms/scripts/cli/statics.ts'
import type { Field, FieldState, Form } from '#skills/nelcota-forms/scripts/probe/types.ts'

const field = (key: number, overrides: Partial<Field>): Field => ({
  key,
  form: 1,
  sel: `#f${String(key)}`,
  tag: 'input',
  type: 'text',
  inputmode: '',
  autocomplete: '',
  label: 'Campo',
  nameFrom: 'label',
  kind: null,
  fontSize: 16,
  maxLength: -1,
  shown: true,
  lang: 'pt-br',
  box: { x: 0, y: 0, w: 100, h: 40 },
  ...overrides,
})

const form: Form = {
  key: 1,
  sel: '#checkout',
  native: true,
  submit: 9,
  realSubmit: true,
  fields: [2, 3],
}

const rulesOf = (observations: { rule: string }[]) =>
  observations.map((observation) => observation.rule)

test('the markup alone shows names, tokens, keyboards, passwords and iOS zoom', () => {
  const fields = [
    field(2, { nameFrom: 'none', label: '' }),
    field(3, { nameFrom: 'placeholder', label: 'Complemento', kind: 'line2' }),
    field(4, { kind: 'email', label: 'E-mail', autocomplete: 'off' }),
    field(5, { kind: 'postal-code', type: 'number' }),
    field(6, { kind: 'cpf', autocomplete: 'cpf', fontSize: 14 }),
    field(7, { type: 'password', kind: 'current-password' }),
    field(8, { kind: 'family-name', label: 'Sobrenome', autocomplete: 'name' }),
    field(9, { kind: 'tel', type: 'tel', autocomplete: 'tel', shown: false, nameFrom: 'none' }),
  ]

  expect(rulesOf(staticObservations(fields, true))).toEqual([
    'no-label',
    'placeholder-label',
    'bad-token',
    'wrong-keyboard',
    'number-type',
    'bad-token',
    'wrong-keyboard',
    'zoom-on-focus',
    'password-token',
    'bad-token',
  ])
  expect(rulesOf(staticObservations([field(6, { fontSize: 14 })], false))).toEqual([])
})

const fill = (
  entries: [number, { type: string; strategy: string; value: string }, string][],
): FillResult => ({
  recognized: true,
  filled: new Map(entries.map(([key, filled]) => [key, filled])),
  values: new Map(entries.map(([key, , kept]) => [key, kept])),
})

test('autofill is judged against the label: missed, filled as something else, guessed, or undone', () => {
  const fields = [
    field(2, { kind: 'tel', label: 'Celular' }),
    field(3, { kind: 'given-name', label: 'Nome' }),
    field(4, { kind: 'postal-code', label: 'CEP' }),
    field(5, { kind: 'tel', label: 'Telefone', autocomplete: 'tel' }),
    field(6, { kind: 'cpf', label: 'CPF' }),
    field(7, { kind: 'house-number', label: 'Número' }),
  ]
  const result = fill([
    [2, { type: '', strategy: 'autofillInferred', value: '' }, ''],
    [
      3,
      { type: 'Full name', strategy: 'autofillInferred', value: 'Maria Santos' },
      'Maria Santos',
    ],
    [4, { type: 'ZIP code', strategy: 'autofillInferred', value: '01310-100' }, '01310-100'],
    [
      5,
      { type: 'Phone number', strategy: 'autocompleteAttribute', value: '+5511987654321' },
      '(55) 11987-6543',
    ],
    [
      6,
      { type: 'Phone number', strategy: 'autofillInferred', value: '+5511987654321' },
      '+5511987654321',
    ],
    [7, { type: 'House number', strategy: 'autofillInferred', value: '1000' }, '1000'],
  ])
  const observations = judgeFill(fields, result)

  expect(rulesOf(observations)).toEqual([
    'autofill-miss',
    'autofill-wrong',
    'autofill-guess',
    'autofill-mangled',
    'autofill-wrong',
  ])
  expect(observations[2]?.sel).toBe('#f4 (autocomplete="postal-code")')
})

test('a phone kept without the country code autofill wrote is not mangled', () => {
  const fields = [field(2, { kind: 'tel', autocomplete: 'tel' })]
  const result = fill([
    [
      2,
      { type: 'Phone number', strategy: 'autocompleteAttribute', value: '+55 11 98765-4321' },
      '(11) 98765-4321',
    ],
  ])

  expect(judgeFill(fields, result)).toEqual([])
})

test('a form Chrome does not take as an address form misses every address field', () => {
  const fields = [field(2, { kind: 'email' }), field(3, { kind: 'cpf' })]

  expect(
    rulesOf(judgeFill(fields, { recognized: false, filled: new Map(), values: new Map() })),
  ).toEqual(['autofill-miss'])
})

const state = (key: number, overrides: Partial<FieldState> = {}): FieldState => ({
  key,
  value: '',
  invalid: false,
  description: '',
  message: '',
  ...overrides,
})

const outcome = (overrides: Partial<Outcome>): Outcome => ({
  form,
  fields: [field(2, { label: 'E-mail' }), field(3, { label: 'CEP' })],
  seen: { submits: 1, navigations: 0, invalids: [] },
  held: [],
  texts: [],
  states: [state(2), state(3)],
  active: null,
  focusOnErrors: false,
  ...overrides,
})

test("the browser's own validation passes an empty submit", () => {
  expect(
    judgeEmpty(outcome({ seen: { submits: 0, navigations: 0, invalids: ['email'] } })),
  ).toEqual([])
})

test('an empty submit that shows nothing is silent; messages must be tied to their field and get focus', () => {
  expect(rulesOf(judgeEmpty(outcome({})))).toEqual(['error-silent'])

  const texts = [
    { key: 20, text: 'Informe o e-mail', field: 2, linked: true },
    { key: 21, text: 'CEP inválido', field: 3, linked: false },
  ]
  const tied = [state(2, { invalid: true, description: 'Informe o e-mail' }), state(3)]

  expect(rulesOf(judgeEmpty(outcome({ texts, states: tied })))).toEqual([
    'error-unlinked',
    'error-no-focus',
  ])
  expect(
    judgeEmpty(outcome({ texts, states: tied, active: 2 })).map((entry) => entry.sel),
  ).toEqual(['#f3'])
  expect(judgeEmpty(outcome({ texts: [], states: tied, focusOnErrors: true }))).toEqual([])
})

test('a server error must be told, keep what was typed, and a second press must not send again', () => {
  const before = [state(2, { value: 'maria@example.test' }), state(3, { value: '01310-100' })]
  const sent = 'email=maria%40example.test&cep=01310-100'
  const held = [
    { method: 'POST', url: 'http://127.0.0.1:50504/api', page: false, data: sent },
    { method: 'POST', url: 'http://127.0.0.1:50504/api', page: false, data: sent },
  ]

  expect(rulesOf(judgeServerError(outcome({ held }), before))).toEqual([
    'double-submit',
    'lost-on-error',
    'lost-on-error',
    'error-silent',
  ])

  const kept = [state(2, { value: 'maria@example.test' }), state(3, { value: '01310-100' })]
  const told = [{ key: 30, text: 'Não conseguimos enviar', field: null, linked: false }]

  expect(
    judgeServerError(outcome({ held: held.slice(0, 1), states: kept, texts: told }), before),
  ).toEqual([])
})

test('a double submit is named by path, so the random port of a local audit never makes it a new finding', () => {
  const before = [state(2, { value: 'maria@example.test' })]
  const held = [1, 2].map(() => ({
    method: 'POST',
    url: 'http://127.0.0.1:61234/api/pedido?x=1',
    page: false,
    data: '{"email":"maria@example.test"}',
  }))
  const found = judgeServerError(
    outcome({
      held,
      states: before,
      texts: [{ key: 1, text: 'Erro', field: null, linked: false }],
    }),
    before,
  )

  expect(found.map((entry) => entry.cause)).toEqual([
    'two quick submits sent POST /api/pedido?x=1 2 times',
  ])
})

test("only requests that carry what was typed are the form's: analytics on the same click are not", () => {
  const before = [state(2, { value: 'maria@example.test' })]
  const analytics = {
    method: 'POST',
    url: 'https://www.clarity.ms/collect',
    page: false,
    data: 'event=click',
  }
  const own = {
    method: 'POST',
    url: '/api/pedido',
    page: false,
    data: 'email=maria%40example.test',
  }
  const unseen = { method: 'POST', url: '/upload', page: false, data: null }

  expect(formRequests([analytics, own, unseen], before)).toEqual([own, unseen])
  expect(
    rulesOf(
      judgeServerError(
        outcome({
          held: [analytics, analytics],
          states: before,
          texts: [{ key: 1, text: 'Erro', field: null, linked: false }],
        }),
        before,
      ),
    ),
  ).toEqual([])
})

test('Enter that does not submit names its cause', () => {
  expect(noEnterCause({ ...form, native: false }, 'E-mail')).toContain('not in a <form>')
  expect(noEnterCause({ ...form, realSubmit: false }, 'E-mail')).toContain('no submit button')
  expect(noEnterCause(form, 'E-mail')).toContain('keydown')
})

test('only explicitly landline-only fields use ten digits', () => {
  const fixed = field(1, { kind: 'tel', label: 'Telefone fixo' })
  const mobile = field(2, { kind: 'tel', label: 'Celular' })

  expect(addressFields([fixed])).toContainEqual({
    name: 'PHONE_HOME_WHOLE_NUMBER',
    value: '+55 11 3333-4444',
  })
  expect(addressFields([fixed, mobile])).toEqual(addressFields())
  expect(typedValue('tel', 'tel', 'Telefone fixo')).toBe('(11) 3333-4444')
  expect(typedValue('tel', 'tel', 'Fixo ou celular')).toBe('(11) 98765-4321')
})

test('an invalid explicit autocomplete token is not also a missing token', () => {
  const fields = [field(2, { kind: 'full-name', autocomplete: 'nome' })]
  const result = fill([
    [2, { type: 'Full name', strategy: 'autofillInferred', value: 'Maria' }, 'Maria'],
  ])

  expect(rulesOf(judgeFill(fields, result))).not.toContain('autofill-guess')
})
