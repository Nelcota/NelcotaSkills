// Where a failing color comes from: the declaration that wins the cascade for it, the rule and file that hold it,
// and the custom property it reads. A color fixed at its token is fixed on every screen that uses it.

import { isRecord } from '../kit/result.ts'
import type { Kind, Side } from '../probe/types.ts'
import type { Page } from './page.ts'

export type Cause = { decl: string; where: string; token: string | null }

type Declaration = { name: string; value: string; important: boolean }

type Rule = { selector: string; sheet: string | null; line: number | null; origin: string; declarations: Declaration[] }

// Families of properties, in the order they paint the color. Inside a family, the cascade picks the winner:
// `border: 1px solid var(--line)` and `border-top-color` set the same thing.
type Family = string[]

const TEXT: Family[] = [['-webkit-text-fill-color'], ['color']]
const ICON: Family[] = [['fill'], ['stroke'], ['color']]
const INHERITED = new Set([...TEXT.flat(), ...ICON.flat()])
const TOKEN = /var\(\s*(--[\w-]+)/

const borderFamily = (side: Side): Family => [`border-${side}-color`, 'border-color', `border-${side}`, 'border']

// Text with no single color (gradient text, blend modes) is painted by its background.
const PAINTED: Family[] = [['background-image', 'background'], ['mix-blend-mode'], ...TEXT]

export const propsFor = (kind: Kind, side: Side | null, pixel: boolean): Family[] => {
  if (kind === 'icon' || kind === 'picture') return ICON

  if (kind === 'svg-text') return [['fill'], ['color']]

  if (kind === 'text' && pixel) return PAINTED

  if (kind !== 'field') return TEXT

  if (side === null) return [['background-color', 'background'], borderFamily('bottom')]


  return [borderFamily(side)]
}

const asDeclarations = (style: unknown): Declaration[] => {
  const props = isRecord(style) && Array.isArray(style['cssProperties']) ? style['cssProperties'] : []

  return props.filter(isRecord).flatMap((prop) => {
    const value = typeof prop['value'] === 'string' ? prop['value'] : ''

    return value === '' || prop['disabled'] === true ? [] : [{ name: String(prop['name']), value, important: prop['important'] === true }]
  })
}

const selectorText = (rule: Record<string, unknown>) => {
  const list = rule['selectorList']

  return isRecord(list) && typeof list['text'] === 'string' ? list['text'] : ''
}

// A stylesheet's file name, and the line it starts on in its file: an inline <style> counts its lines from its own tag.
export type Sheet = { name: string; offset: number }

const sheetIn = (style: Record<string, unknown>, sheets: Map<string, Sheet>) => (typeof style['styleSheetId'] === 'string' ? (sheets.get(style['styleSheetId']) ?? null) : null)

const sheetOf = (style: Record<string, unknown>, sheets: Map<string, Sheet>) => sheetIn(style, sheets)?.name ?? null

const lineOf = (style: Record<string, unknown>, sheets: Map<string, Sheet>) => {
  const range = style['range']
  const offset = sheetIn(style, sheets)?.offset ?? 0

  return isRecord(range) && typeof range['startLine'] === 'number' ? range['startLine'] + offset + 1 : null
}

const asRule = (match: unknown, sheets: Map<string, Sheet>): Rule | null => {
  const rule = isRecord(match) ? match['rule'] : undefined
  const style = isRecord(rule) ? rule['style'] : undefined

  if (!isRecord(rule) || !isRecord(style)) return null


  return { selector: selectorText(rule), sheet: sheetOf(style, sheets), line: lineOf(style, sheets), origin: String(rule['origin']), declarations: asDeclarations(style) }
}

const inlineRule = (style: unknown): Rule | null => (isRecord(style) ? { selector: 'style attribute', sheet: null, line: null, origin: 'inline', declarations: asDeclarations(style) } : null)

// Rules of one level in cascade order, the style attribute last; the last match wins, !important first.
const levelRules = (level: unknown, key: string, sheets: Map<string, Sheet>) => {
  const matches = isRecord(level) && Array.isArray(level[key]) ? level[key] : []
  const inline = isRecord(level) ? inlineRule(level['inlineStyle']) : null

  return [...matches.map((match) => asRule(match, sheets)), inline].filter((rule) => rule !== null)
}

// The declaration of one family that wins the cascade among these rules: later rules, and !important, win.
const winnerOf = (rules: Rule[], family: Family) => {
  const hits = rules.flatMap((rule) => rule.declarations.filter((declaration) => family.includes(declaration.name)).map((declaration) => ({ rule, declaration })))

  return hits.findLast((hit) => hit.declaration.important) ?? hits.at(-1) ?? null
}

// props are in order of what paints the color: the first one set anywhere at this level is the cause.
const winnerIn = (rules: Rule[], families: Family[]) => {
  for (const family of families) {
    const hit = winnerOf(rules, family)

    if (hit !== null) return hit
  }

  return null
}

const whereOf = (rule: Rule) => {
  if (rule.origin === 'user-agent') return 'the browser default style'

  if (rule.origin === 'inline') return 'a style attribute'


  const file = rule.sheet ?? 'a stylesheet'

  return `${rule.selector} in ${file}${rule.line === null ? '' : `:${String(rule.line)}`}`
}

type Matched = Record<string, unknown>

// Own rules first, then each ancestor for the inherited properties.
const levelsOf = (matched: Matched, props: Family[], sheets: Map<string, Sheet>) => {
  const own = levelRules(matched, 'matchedCSSRules', sheets)
  const inherited = Array.isArray(matched['inherited']) && props.flat().some((name) => INHERITED.has(name)) ? matched['inherited'] : []

  return [own, ...inherited.map((level) => levelRules(level, 'matchedCSSRules', sheets))]
}

export const causeIn = (matched: Matched, props: Family[], sheets: Map<string, Sheet>): Cause | null => {
  for (const rules of levelsOf(matched, props, sheets)) {
    const hit = winnerIn(rules, props)

    if (hit === null) continue

    return { decl: `${hit.declaration.name}: ${hit.declaration.value}`, where: whereOf(hit.rule), token: TOKEN.exec(hit.declaration.value)?.[1] ?? null }
  }

  return null
}

export type Lookup = { key: number; kind: Kind; side: Side | null; pixel: boolean }

export type CauseFinder = { find: (lookup: Lookup) => Promise<Cause | null>; dispose: () => Promise<void> }

const sheetName = (header: Record<string, unknown>) => {
  if (header['isInline'] === true) return 'inline <style>'


  const url = typeof header['sourceURL'] === 'string' ? header['sourceURL'] : ''

  return url === '' ? 'a constructed stylesheet' : (url.split(/[?#]/)[0]?.split('/').at(-1) ?? url)
}

const PLACEHOLDER_PSEUDO = '-webkit-input-placeholder'

// A list field of a CDP answer, typed as unknown values to narrow one by one.
const listOf = (value: unknown, key: string): unknown[] => {
  const list: unknown = isRecord(value) ? value[key] : undefined

  return Array.isArray(list) ? list.map((entry: unknown) => entry) : []
}

const isPlaceholderNode = (node: unknown) => {
  const attributes = listOf(node, 'attributes')

  return attributes.some((value, index) => value === 'pseudo' && attributes[index + 1] === PLACEHOLDER_PSEUDO)
}

// A placeholder is drawn by a node in the field's user-agent shadow tree: its rules are the ::placeholder rules.
const placeholderNodeId = async (page: Page, objectId: string) => {
  const described = await page.cdp.send('DOM.describeNode', { objectId, depth: 2, pierce: true }).catch(() => null)
  const node = isRecord(described) ? described['node'] : undefined
  const children = listOf(node, 'shadowRoots').flatMap((root) => listOf(root, 'children'))
  const backend = children.find(isPlaceholderNode)
  const backendNodeId = isRecord(backend) ? backend['backendNodeId'] : undefined

  if (typeof backendNodeId !== 'number') return null


  const pushed = await page.cdp.send('DOM.pushNodesByBackendIdsToFrontend', { backendNodeIds: [backendNodeId] }).catch(() => null)
  const [nodeId] = listOf(pushed, 'nodeIds')

  return typeof nodeId === 'number' && nodeId > 0 ? nodeId : null
}

const nodeIdOf = async (page: Page, objectId: string, kind: Kind) => {
  if (kind === 'placeholder') return placeholderNodeId(page, objectId)


  const node = await page.cdp.send('DOM.requestNode', { objectId }).catch(() => null)
  const nodeId = isRecord(node) ? node['nodeId'] : undefined

  return typeof nodeId === 'number' && nodeId > 0 ? nodeId : null
}

// The CSS domain names stylesheets by id; their file names arrive as events when it is enabled.
export const causeFinder = async (page: Page): Promise<CauseFinder> => {
  const sheets = new Map<string, Sheet>()

  const stop = page.cdp.on('CSS.styleSheetAdded', (params) => {
    const header = isRecord(params) ? params['header'] : undefined

    if (isRecord(header) && typeof header['styleSheetId'] === 'string') sheets.set(header['styleSheetId'], { name: sheetName(header), offset: header['isInline'] === true && typeof header['startLine'] === 'number' ? header['startLine'] : 0 })
  })

  await page.cdp.send('CSS.enable')
  await page.cdp.send('DOM.getDocument', { depth: 0 })

  const find: CauseFinder['find'] = async ({ key, kind, side, pixel }) => {
    const objectId = await page.objectOf(`globalThis.__contrast.elementOf(${String(key)})`)

    if (objectId === null) return null


    const nodeId = await nodeIdOf(page, objectId, kind)
    const matched = nodeId === null ? null : await page.cdp.send('CSS.getMatchedStylesForNode', { nodeId }).catch(() => null)

    await page.cdp.send('Runtime.releaseObject', { objectId }).catch(() => undefined)

    return isRecord(matched) ? causeIn(matched, propsFor(kind, side, pixel), sheets) : null
  }

  // Disabled at the end of each run, so the next page sends its own stylesheets again.
  const dispose = async () => {
    stop()
    await page.cdp.send('CSS.disable').catch(() => undefined)
  }

  return { find, dispose }
}
