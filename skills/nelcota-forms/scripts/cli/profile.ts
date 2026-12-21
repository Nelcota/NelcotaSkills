// The test person the audit fills forms with: a Brazilian address profile for Chrome's autofill, and a value for
// every other kind of field. Made up, and never sent anywhere: every write request is answered by the audit itself.

import type { Kind } from '../probe/kinds.ts'
import type { Field } from '../probe/types.ts'

// Chrome's own field names (components/autofill field_types) and the values a saved profile would hold.
export const ADDRESS_PROFILE: Record<string, string> = {
  NAME_FULL: 'Maria Aparecida dos Santos',
  NAME_FIRST: 'Maria',
  NAME_MIDDLE: 'Aparecida dos',
  NAME_LAST: 'Santos',
  EMAIL_ADDRESS: 'maria.santos@example.test',
  PHONE_HOME_WHOLE_NUMBER: '+55 11 98765-4321',
  COMPANY_NAME: 'Padaria Aurora',
  ADDRESS_HOME_STREET_ADDRESS: 'Avenida Paulista, 1000\nApto 52',
  ADDRESS_HOME_LINE1: 'Avenida Paulista, 1000',
  ADDRESS_HOME_LINE2: 'Apto 52',
  // Brazilian forms ask for the street and the number apart; Chrome fills them from these two.
  ADDRESS_HOME_STREET_NAME: 'Avenida Paulista',
  ADDRESS_HOME_HOUSE_NUMBER: '1000',
  ADDRESS_HOME_DEPENDENT_LOCALITY: 'Bela Vista',
  ADDRESS_HOME_CITY: 'São Paulo',
  ADDRESS_HOME_STATE: 'SP',
  ADDRESS_HOME_ZIP: '01310-100',
  ADDRESS_HOME_COUNTRY: 'BR',
}

export const addressFields = (fields: Field[] = []) => {
  const phones = fields.filter((field) => field.shown && field.kind === 'tel')
  const fixed = phones.length > 0 && phones.every((field) => landlineSample(field.kind, field.label) !== null)
  const profile = fixed ? { ...ADDRESS_PROFILE, PHONE_HOME_WHOLE_NUMBER: '+55 11 3333-4444' } : ADDRESS_PROFILE

  return Object.entries(profile).map(([name, value]) => ({ name, value }))
}

// What the audit types into a field autofill left empty, so a submit is not stopped by blanks the test made.
const TYPED: Record<Kind, string> = {
  person: 'Maria Aparecida dos Santos',
  'full-name': 'Maria Aparecida dos Santos',
  'given-name': 'Maria',
  'family-name': 'Santos',
  email: 'maria.santos@example.test',
  tel: '(11) 98765-4321',
  'postal-code': '01310-100',
  street: 'Avenida Paulista',
  line2: 'Apto 52',
  'house-number': '1000',
  neighborhood: 'Bela Vista',
  city: 'São Paulo',
  state: 'SP',
  country: 'Brasil',
  organization: 'Padaria Aurora',
  cpf: '529.982.247-25',
  cnpj: '11.222.333/0001-81',
  bday: '15/03/1990',
  'cc-number': '4111 1111 1111 1111',
  'cc-name': 'MARIA A SANTOS',
  'cc-exp': '12/30',
  'cc-csc': '123',
  otp: '123456',
  username: 'maria.santos',
  'new-password': 'Teste-de-senha-2026',
  'current-password': 'Teste-de-senha-2026',
}

// Fields whose value is not typed text take it in their own format.
const BY_TYPE: Record<string, string> = {
  email: 'maria.santos@example.test',
  tel: '(11) 98765-4321',
  url: 'https://example.test',
  number: '1000',
  date: '1990-03-15',
  month: '2030-12',
  week: '2030-W01',
  time: '10:30',
  'datetime-local': '2030-12-01T10:30',
}

// A national landline has ten digits. A short maxlength alone may be the bug being tested.
export const landlineSample = (kind: Kind | null, label: string) => kind === 'tel' && /\bfixo\b/i.test(label) && !/celular|móvel|movel/i.test(label) ? '(11) 3333-4444' : null

export const typedValue = (kind: Kind | null, type: string, label = '') => {
  const landline = landlineSample(kind, label)

  if (landline !== null) return landline


  const byType = BY_TYPE[type]

  if (byType !== undefined) return byType

  if (kind !== null) return TYPED[kind]


  return type === 'password' ? 'Teste-de-senha-2026' : 'Teste'
}

// Typed one key at a time, or set at once by the page: dates, numbers and times have no free text to type.
export const isTypedType = (type: string) => ['text', 'search', 'email', 'tel', 'url', 'password', 'textarea', ''].includes(type)
