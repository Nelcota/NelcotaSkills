// What a person sees at one moment, and how to tell news from a wait: "Loading…" is not an answer, and "no orders
// found" is a lie while the orders are still on their way.

import { literal } from './literal.ts'

export type Look = { rows: string | null; panel: string | null; made: string | null; save: string | null }

// busy: every sign of waiting on the screen. save: the save button, as it is drawn now.
export type Shown = { lines: string[]; rows: string[]; panel: string[]; made: number; busy: string[]; save: string }

const LOADING =
  /^(?:(?:loading|fetching|saving|sending|opening|searching|updating|submitting|processing|please wait|one moment|carregando|buscando|abrindo|salvando|enviando|procurando|atualizando|registrando|gravando|marcando|aguarde|um momento|cargando|guardando|abriendo|espere)\b|(?:\.{3}|…)$)|(?:\.{3}|…)$/i
const EMPTY = /\b(?:nenhum|nothing|no (?:results|items|data|records|entries|matches)|no \w+ (?:found|yet|here)|empty|vazi[oa]|ning[uú]n|sin resultados|sem (?:resultados|itens|registros|dados)|não há)/i
const CONNECTION = /conex|connection|internet|sinal|signal|offline|network|rede\b/i
const LOADING_LIMIT = 60

export const isLoadingText = (text: string) => text.length <= LOADING_LIMIT && LOADING.test(text)

export const isEmptyText = (text: string) => EMPTY.test(text) && !CONNECTION.test(text)

// Matches through open shadow roots, the page's own first.
export const SHARED = `const deep = (selector, root = document) => [
  ...root.querySelectorAll(selector),
  ...[...root.querySelectorAll('*')].flatMap((element) => (element.shadowRoot === null ? [] : deep(selector, element.shadowRoot))),
]
const isDrawn = (element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true })
const linesOf = (element) => (element?.innerText ?? '').split('\\n').map((line) => line.replaceAll(/\\s+/g, ' ').trim()).filter((line) => line !== '')`

const drawn = (selector: string | null) => (selector === null ? '[]' : `deep(${literal(selector)}).filter(isDrawn)`)

// An animation without end is a spinner or a skeleton, whatever its class is called.
export const readOf = ({ rows, panel, made, save }: Look) => `(() => {
  ${SHARED}
  const nameOf = (element) => element.tagName.toLowerCase() + '.' + (element.getAttribute('class') ?? '')
  const endless = document.getAnimations().filter((animation) => animation.playState === 'running' && animation.effect?.getComputedTiming().iterations === Infinity).map((animation) => animation.effect.target).filter((element) => element !== null && isDrawn(element))
  const marked = deep('[aria-busy="true"], progress, [role="progressbar"]').filter(isDrawn)
  const [button] = ${drawn(save)}
  return {
    lines: linesOf(document.body),
    rows: ${drawn(rows)}.map((row) => linesOf(row).join(' ')).filter((text) => text !== ''),
    panel: ${drawn(panel)}.flatMap(linesOf),
    made: ${made === null ? '0' : `deep(${literal(made)}).filter(isDrawn).length`},
    busy: [...new Set([...endless, ...marked].map(nameOf))],
    save: button === undefined ? 'gone' : [linesOf(button).join(' '), button.value ?? '', button.matches(':disabled, [aria-disabled="true"], [aria-busy="true"]') || button.closest('[inert]') !== null].join('|'),
  }
})()`

// Lines the screen did not have in any of the earlier looks.
export const freshLines = (now: Shown, before: readonly Shown[]) => {
  const known = new Set(before.flatMap((shown) => shown.lines))

  return now.lines.filter((line) => !known.has(line))
}

// What says that something is on its way, and was not there before.
export const waitingSign = (now: Shown, before: readonly Shown[]) => {
  const known = new Set(before.flatMap((shown) => shown.busy))

  return now.busy.find((sign) => !known.has(sign)) ?? freshLines(now, before).find(isLoadingText) ?? null
}

// What tells the person how it went: new, not a wait, not an empty list, and not their own words shown back.
export const newsIn = (now: Shown, before: readonly Shown[], typed: readonly string[] = []) =>
  freshLines(now, before).find((line) => !isLoadingText(line) && !isEmptyText(line) && !typed.some((text) => text !== '' && line.includes(text))) ?? null
