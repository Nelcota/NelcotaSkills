// Builds the probe script that runs in the page, from the TypeScript files of scripts/probe.
// Types are stripped by the runtime itself (Bun's transpiler or Node's built-in stripper), so nothing is compiled ahead.

import { readFileSync } from 'node:fs'
// A namespace import: Bun has no stripTypeScriptTypes, and only the Node branch below calls it.
import * as nodeModule from 'node:module'

export const PROBE_VERSION = 1

// Every probe file except types.ts, which holds types only. Top-level names are unique across them.
export const PROBE_FILES = ['geometry', 'pseudo', 'registry', 'selector', 'seen', 'statics', 'ring', 'order', 'widgets', 'handmade', 'removal', 'overlay']

const API = [
  'reset: resetRegistry',
  'snap',
  'blurActive',
  'refocus',
  'statics',
  'ringCause',
  'orderCause',
  'triggerCount',
  'triggerAt',
  'openKeys',
  'stateOf',
  'openedBy',
  'isOpen',
  'isInside',
  'activeKey',
  'focusKey',
  'focusFirstIn',
  'selectorOfKey',
  'elementOf',
  'wasReplaced',
  'ancestorOf',
  'handmade',
  'watchAnswer',
  'hasAnswered',
  'matchCount',
  'matchKey',
  'placeOfFocus',
  'removers',
  'active: deepActive',
  'draw: drawOverlay',
  'clear: clearOverlay',
]

// All files share one scope in the page, so their imports and exports are removed.
const IMPORT_STATEMENT = /^import\s[^;]*?from\s*['"][^'"]+['"];?[ \t]*$/gm
const EXPORT_KEYWORD = /^export\s+/gm

type Transpiler = { transformSync: (code: string) => string }
type BunRuntime = { Transpiler: new (options: { loader: 'ts' }) => Transpiler }

// Node marks its stripper experimental and warns once; the warning would only confuse the agent reading the output.
const withoutWarnings = <T>(run: () => T): T => {
  const original = process.emitWarning.bind(process)

  process.emitWarning = () => undefined

  try {
    return run()
  } finally {
    process.emitWarning = original
  }
}

const isBunRuntime = (value: unknown): value is BunRuntime => typeof value === 'object' && value !== null && 'Transpiler' in value

const stripTypes = (source: string) => {
  const bun: unknown = Reflect.get(globalThis, 'Bun')

  if (isBunRuntime(bun)) return new bun.Transpiler({ loader: 'ts' }).transformSync(source)


  return withoutWarnings(() => nodeModule.stripTypeScriptTypes(source))
}

const readProbeFile = (name: string) => readFileSync(new URL(`../probe/${name}.ts`, import.meta.url), 'utf8')

const composeSnippet = () => {
  const body = PROBE_FILES.map((name) => `// ${name}.ts\n${stripTypes(readProbeFile(name)).replace(IMPORT_STATEMENT, '').replace(EXPORT_KEYWORD, '')}`).join('\n')
  const api = `globalThis.__focus = { version: ${String(PROBE_VERSION)}, ${API.join(', ')} };`

  return `(() => {\n${body}\n${api}\nreturn 'nelcota-focus ${String(PROBE_VERSION)} ready';\n})()\n`
}

// Read and stripped once per process: every run of an audit injects the same probe.
const snippetHolder: { snippet: string | null } = { snippet: null }

export const buildSnippet = () => {
  snippetHolder.snippet ??= composeSnippet()


  return snippetHolder.snippet
}
