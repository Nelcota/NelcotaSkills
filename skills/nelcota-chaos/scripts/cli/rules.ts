// Points each cause at the CSS rule that sets its property, with file and line, through CSS.getMatchedStylesForNode.
// When nothing sets it (min-width: auto is the default), "at" is the last rule styling the element: where to add the fix.

import { cached } from '../probe/memo.ts'
import type { RawGroup } from '../probe/types.ts'
import type { Cdp } from '../kit/cdp.ts'
import { isRecord } from '../kit/result.ts'

type Declaration = { name: string; value: string }
type Rule = { selector: string; origin: string; sheetId: string | null; line: number; declarations: Declaration[] }
type Sheets = Map<string, Record<string, unknown>>
type Traced = { rule: string; css: string | null; at: string | null }

// Kept for the whole audit: the file each inline sheet came from, and each cause already traced on a page state.
export type RuleCache = { files: Map<string, Promise<string | null>>; traced: Map<string, Traced | null> }

// scope: the page state the CSS was read in (route, viewport, network mode); the same cause there has the same rule.
type Enrich = { sheets: Sheets; cache: RuleCache; scope: string }

// Each group costs about four round trips to the browser: a few at a time, not one after another.
const ENRICH_CONCURRENCY = 4

export const createRuleCache = (): RuleCache => ({ files: new Map(), traced: new Map() })

// A longhand can come from any of these shorthands.
const SHORTHANDS: Record<string, string[]> = {
  'min-width': ['min-inline-size'],
  width: ['inline-size', 'flex-basis', 'flex'],
  height: ['block-size'],
  'max-height': ['max-block-size'],
  'flex-wrap': ['flex-flow'],
  'flex-shrink': ['flex'],
  'white-space': ['text-wrap', 'white-space-collapse', 'text-wrap-mode'],
  'overflow-wrap': ['word-wrap'],
  'overflow-x': ['overflow'],
  overflow: ['overflow-x', 'overflow-y'],
  'grid-template-columns': ['grid-template', 'grid'],
  'text-overflow': [],
  '-webkit-line-clamp': ['line-clamp'],
  color: [],
  'font-weight': ['font'],
  'font-family': ['font'],
  'font-variant-numeric': ['font-variant', 'font'],
  'border-width': ['border', 'border-block', 'border-inline', 'border-top', 'border-bottom', 'border-left', 'border-right'],
}

const textOf = (value: unknown) => (typeof value === 'string' ? value : '')

const numberOf = (value: unknown) => (typeof value === 'number' ? value : 0)

export const watchSheets = (cdp: Cdp): Sheets => {
  const sheets: Sheets = new Map()

  cdp.on('CSS.styleSheetAdded', (params) => {
    const header = isRecord(params) ? params['header'] : undefined

    if (isRecord(header) && typeof header['styleSheetId'] === 'string') sheets.set(header['styleSheetId'], header)
  })

  return sheets
}

const readDeclarations = (style: unknown): Declaration[] => {
  const list = isRecord(style) ? style['cssProperties'] : undefined

  if (!Array.isArray(list)) return []


  // Chrome also lists the longhands it expands from each shorthand, without a source range: keep what was written.
  const isWritten = list.some((item: unknown) => isRecord(item) && isRecord(item['range']))

  return list.flatMap((item: unknown) => {
    if (!isRecord(item) || item['disabled'] === true || (isWritten && !isRecord(item['range']))) return []


    const declaration = { name: textOf(item['name']), value: textOf(item['value']) }

    return declaration.name === '' || declaration.value === '' ? [] : [declaration]
  })
}

const readRule = (match: unknown): Rule | null => {
  const rule = isRecord(match) ? match['rule'] : undefined

  if (!isRecord(rule)) return null


  const selectorList = rule['selectorList']
  const style = rule['style']
  const range = isRecord(style) ? style['range'] : undefined
  const sheetId = textOf(rule['styleSheetId'])

  return {
    selector: isRecord(selectorList) ? textOf(selectorList['text']) : '',
    origin: textOf(rule['origin']),
    sheetId: sheetId === '' ? null : sheetId,
    line: isRecord(range) ? numberOf(range['startLine']) : 0,
    declarations: readDeclarations(style),
  }
}

const findDeclaration = (declarations: readonly Declaration[], prop: string) => {
  const names = [prop, ...(SHORTHANDS[prop] ?? [])]

  return names.map((name) => declarations.findLast((declaration) => declaration.name === name)).find((found) => found !== undefined) ?? null
}

// Vite serves CSS as inline <style> tags that name their file in data-vite-dev-id.
const viteFileOf = async (cdp: Cdp, header: Record<string, unknown>) => {
  if (header['isInline'] !== true || typeof header['ownerNode'] !== 'number') return null


  const described = await cdp.send('DOM.describeNode', { backendNodeId: header['ownerNode'] }).catch(() => null)
  const node = isRecord(described) ? described['node'] : undefined
  const attributes = isRecord(node) && Array.isArray(node['attributes']) ? node['attributes'].map(String) : []
  const index = attributes.indexOf('data-vite-dev-id')

  return index === -1 ? null : (attributes[index + 1] ?? null)
}

const shortPath = (url: string) => url.replace(/^(?:https?|file):\/\/[^/]*/, '').replace(/\?.*$/, '').replace(/^\/+/, '')

const locate = async (cdp: Cdp, rule: Rule, enrich: Enrich): Promise<string | null> => {
  const header = rule.sheetId === null ? undefined : enrich.sheets.get(rule.sheetId)

  if (rule.sheetId === null || header === undefined) return null


  const vite = await cached(enrich.cache.files, rule.sheetId, () => viteFileOf(cdp, header))

  if (vite !== null) return `${shortPath(vite)}:${String(rule.line + 1)}`


  const offset = header['isInline'] === true ? numberOf(header['startLine']) : 0
  const file = shortPath(textOf(header['sourceURL'])).split('/').slice(-3).join('/')

  return `${file === '' ? 'inline <style>' : file}:${String(offset + rule.line + 1)}`
}

const nodeOfCause = async (cdp: Cdp, key: string) => {
  const evaluated = await cdp.send('Runtime.evaluate', { expression: `globalThis.__chaos.cause(${JSON.stringify(key)})` })
  const result = isRecord(evaluated) ? evaluated['result'] : undefined
  const objectId = isRecord(result) ? result['objectId'] : undefined

  if (typeof objectId !== 'string') return null


  const requested = await cdp.send('DOM.requestNode', { objectId })

  return isRecord(requested) && typeof requested['nodeId'] === 'number' ? requested['nodeId'] : null
}

const matchedRules = async (cdp: Cdp, nodeId: number) => {
  const matched = await cdp.send('CSS.getMatchedStylesForNode', { nodeId })
  const rules = isRecord(matched) && Array.isArray(matched['matchedCSSRules']) ? matched['matchedCSSRules'].map(readRule) : []
  const inline = isRecord(matched) ? readDeclarations(matched['inlineStyle']) : []

  return { rules: rules.filter((rule) => rule?.origin === 'regular'), inline }
}

type Matched = Awaited<ReturnType<typeof matchedRules>>

// "*, ::before" resets (and the audit's own freeze sheet) style everything: no place to add a fix.
const isUniversal = (selector: string) => selector.split(',').every((part) => /^\s*(?:\*|::?[\w-]+|\*::?[\w-]+)\s*$/.test(part))

const traceProp = async (cdp: Cdp, matched: Matched, prop: string, enrich: Enrich): Promise<Traced | null> => {
  const inline = findDeclaration(matched.inline, prop)

  if (inline !== null) return { rule: 'style=""', css: `${inline.name}: ${inline.value}`, at: null }


  const winner = matched.rules.findLast((rule) => rule !== null && findDeclaration(rule.declarations, prop) !== null) ?? null
  const target = winner ?? matched.rules.findLast((rule) => rule !== null && !isUniversal(rule.selector)) ?? null
  const declaration = winner === null ? null : findDeclaration(winner.declarations, prop)

  if (target === null) return null


  return { rule: target.selector, css: declaration === null ? null : `${declaration.name}: ${declaration.value}`, at: await locate(cdp, target, enrich) }
}

const traceGroup = async (cdp: Cdp, group: RawGroup, prop: string, enrich: Enrich) => {
  const nodeId = await nodeOfCause(cdp, group.key)

  return nodeId === null ? null : traceProp(cdp, await matchedRules(cdp, nodeId), prop, enrich)
}

// The same element, property and cause in the same page state matches the same rule: the strings, i18n and zoom
// runs of a viewport ask for the CSS of the cause the baseline already traced.
const enrichOne = async (cdp: Cdp, group: RawGroup, enrich: Enrich) => {
  const { cause } = group

  if (cause.prop === undefined || cause.el === 'console') return


  const id = `${enrich.scope}|${group.key}|${cause.el}|${cause.prop}`
  const known = enrich.cache.traced.get(id)
  const traced = known === undefined ? await traceGroup(cdp, group, cause.prop, enrich) : known

  enrich.cache.traced.set(id, traced)

  if (traced === null) return


  cause.rule = traced.rule

  if (traced.css !== null) cause.css = traced.css

  if (traced.at !== null) cause.at = traced.at
}

// Runs the task over every item, at most limit at a time.
export const forEachLimited = async <T extends NonNullable<unknown>>(items: readonly T[], limit: number, task: (item: T) => Promise<void>) => {
  const queue = [...items]

  const worker = async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await task(item)
  }

  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, worker))
}

export const enrichCauses = async (cdp: Cdp, groups: readonly RawGroup[], enrich: Enrich) => {
  await cdp.send('DOM.getDocument', { depth: 0 })
  await forEachLimited(groups, ENRICH_CONCURRENCY, (group) => enrichOne(cdp, group, enrich).catch(() => undefined))
}
