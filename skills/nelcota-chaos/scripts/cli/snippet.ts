// Builds the script that runs in the page from the TypeScript files of scripts/probe and scripts/mutate.
// Types are stripped by the runtime itself (Bun's transpiler or Node's built-in stripper): nothing is compiled ahead.

import { readFileSync } from 'node:fs'
// A namespace import: Bun has no stripTypeScriptTypes, and only the Node branch below calls it.
import * as nodeModule from 'node:module'

const PROBE_VERSION = 1

// Every in-page file, dependencies first. Top-level names are unique across them: they share one scope.
const PAGE_FILES = [
  'probe/memo',
  'probe/geometry',
  'probe/walk',
  'probe/selector',
  'probe/color',
  'probe/cause',
  'probe/source',
  'probe/group',
  'probe/overflow',
  'probe/clip',
  'probe/collide',
  'probe/controls',
  'probe/split',
  'probe/contrast',
  'probe/states',
  'probe/health',
  'probe/shift',
  'probe/overlay',
  'mutate/random',
  'mutate/undo',
  'mutate/hostile',
  'mutate/content',
  'mutate/layout',
  'mutate/popups',
  'jumps/track',
  'jumps/culprit',
  'jumps/digits',
  'jumps/hover-rules',
  'jumps/aim',
  'jumps/fill',
  'jumps/scroll-lock',
  'jumps/judge',
  'jumps/jumps',
  'probe/probe',
]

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

const readPageFile = (name: string) => readFileSync(new URL(`../${name}.ts`, import.meta.url), 'utf8')

const API = `globalThis.__chaos = {
  version: ${String(PROBE_VERSION)},
  measure: measureProbe,
  draw: drawMarks,
  clear: removeOverlay,
  run: runProbe,
  cause: causeByKey,
  mutate: mutatePage,
  undo: undoAll,
  triggers: listTriggers,
  openTrigger,
  checkPopup,
  isTriggerOpen,
  jumps: { ...jumpActions, take: groupJumps },
};
globalThis.__chaosProbe = runProbe;`

export const buildSnippet = () => {
  const body = PAGE_FILES.map((name) => `// ${name}.ts\n${stripTypes(readPageFile(name)).replace(IMPORT_STATEMENT, '').replace(EXPORT_KEYWORD, '')}`).join('\n')

  return `(() => {\n${body}\n${API}\nreturn 'nelcota-chaos ${String(PROBE_VERSION)} ready: run __chaosProbe() or __chaos.run()';\n})()\n`
}
