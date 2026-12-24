// Plausible values for the fields of a form, so its submit button gets past the validation and shows what it does
// while it sends. Written through the native setter, which frameworks that control the value also hear.

import { pushTo } from '../probe/memo.ts'

const isPortuguese = () => document.documentElement.lang.toLowerCase().startsWith('pt')

// What the field says it wants, by its hints. The first match wins; each value is [pt-BR, elsewhere].
const SAMPLES: [RegExp, [string, string]][] = [
  [/e-?mail/, ['maria.souza@example.com', 'maria.souza@example.com']],
  [/passw|senha/, ['Chaos-1234', 'Chaos-1234']],
  [/cpf/, ['529.982.247-25', '529.982.247-25']],
  [/cnpj/, ['11.222.333/0001-81', '11.222.333/0001-81']],
  [/\bcep\b|postal|\bzip/, ['01310-100', '10001']],
  [/tel|phone|celular|whats/, ['(11) 98765-4321', '(212) 555-0142']],
  [/url|site|link/, ['https://example.com', 'https://example.com']],
  [/date|data\b|nascimento/, ['2027-01-15', '2027-01-15']],
  [/number|quant|qty|amount|valor/, ['2', '2']],
]
const ANY_TEXT = 'Maria Souza'

const hintsOf = (el: HTMLInputElement | HTMLTextAreaElement) =>
  [el.type, el.autocomplete, el.getAttribute('name'), el.getAttribute('id'), el.placeholder, el.getAttribute('aria-label'), ...[...(el.labels ?? [])].map((label) => label.textContent)].join(' ').toLowerCase()

const sampleFor = (el: HTMLInputElement | HTMLTextAreaElement) => {
  const hints = hintsOf(el)

  return SAMPLES.find(([pattern]) => pattern.test(hints))?.[1][isPortuguese() ? 0 : 1] ?? ANY_TEXT
}

const announce = (el: Element) => {
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

export const setField = (el: Element, value: string) => {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return

  const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype

  Reflect.set(proto, 'value', value, el)
  announce(el)
}

const TEXTUAL = 'input:not([type="hidden"], [type="checkbox"], [type="radio"], [type="submit"], [type="button"], [type="reset"], [type="file"], [type="range"], [type="color"], [type="image"], [type="search"]), textarea'

const isEmptyField = (el: Element): el is HTMLInputElement | HTMLTextAreaElement => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value === '' && !el.disabled && !el.readOnly

const chooseOptions = () => {
  for (const select of document.querySelectorAll('select')) {
    const option = [...select.options].find((item) => item.value !== '' && !item.disabled)

    if (select.value !== '' || select.disabled || option === undefined) continue

    select.value = option.value
    announce(select)
  }
}

// One of each group, clicked: a framework listens to the click, not to the property.
const chooseRadios = () => {
  const groups = new Map<string, HTMLInputElement[]>()

  for (const radio of document.querySelectorAll<HTMLInputElement>('input[type="radio"]:not(:disabled)')) pushTo(groups, radio.name, radio)

  for (const radios of groups.values()) {
    if (!radios.some((radio) => radio.checked)) radios[0]?.click()
  }
}

export const fillForms = () => {
  for (const el of document.querySelectorAll(TEXTUAL)) {
    if (isEmptyField(el)) setField(el, sampleFor(el))
  }

  chooseOptions()
  chooseRadios()
}
