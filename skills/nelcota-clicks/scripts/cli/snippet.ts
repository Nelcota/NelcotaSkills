// Builds the script that runs in the page, from the TypeScript files of scripts/probe.
// Types are stripped by the runtime itself (Bun's transpiler or Node's built-in stripper), so nothing is compiled ahead.

import { readFileSync } from 'node:fs'
// A namespace import: Bun has no stripTypeScriptTypes, and only the Node branch below calls it.
import * as nodeModule from 'node:module'

// Every probe file except types.ts, which holds types only. Top-level names are unique across them.
const PROBE_FILES = ['shown', 'things', 'screen']
const API = ['collect', 'spotOf', 'isSelectedNow', 'hasPart', 'isLit', 'rest', 'ready', 'changeSince', 'leave', 'looksDifferent']

// All files share one scope in the page, so their imports and exports are removed.
const IMPORT_STATEMENT = /^import\s[^;]*?from\s*['"][^'"]+['"];?[ \t]*$/gm
const EXPORT_KEYWORD = /^export\s+/gm

// Answers of the page that leave no trace on the screen, heard before its own scripts can stop them. What it sends
// over an open socket is dropped: the guard on requests does not see it, and a click could save for real.
const LISTENERS = `
const heard = (globalThis.__clickEvents = [])
addEventListener('invalid', () => heard.push('asks to fill in a field'), true)
addEventListener('play', () => heard.push('plays'), true)
addEventListener('copy', () => heard.push('copies'), true)
addEventListener('fullscreenchange', () => heard.push('fills the screen'), true)
const listen = (owner, name, words) => {
  const original = owner?.[name]
  if (typeof original !== 'function') return
  try { owner[name] = function (...args) { heard.push(words); return name === 'print' ? undefined : original.apply(this, args) } } catch {}
}
listen(globalThis, 'print', 'prints')
listen(globalThis.Clipboard?.prototype, 'writeText', 'copies')
listen(globalThis.Clipboard?.prototype, 'write', 'copies')
listen(globalThis.Navigator?.prototype, 'share', 'shares')
const { send } = WebSocket.prototype
WebSocket.prototype.send = function (...args) { if (globalThis.__clickGuard === true) { heard.push('sends to the server'); return } return send.apply(this, args) }
`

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

export const buildSnippet = () => {
  const body = PROBE_FILES.map((name) => stripTypes(readProbeFile(name)).replace(IMPORT_STATEMENT, '').replace(EXPORT_KEYWORD, '')).join('\n')

  return `(() => {\n${LISTENERS}\n${body}\nglobalThis.__clicks = { ${API.join(', ')} }\n})()\n`
}
