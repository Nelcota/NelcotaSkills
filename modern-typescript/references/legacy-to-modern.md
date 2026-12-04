# Legado → Moderno

Use esta tabela em code reviews e refatorações. Em projeto existente, corrija o que está no escopo da tarefa e liste o resto como sugestão.

## Linguagem e tipos

| ❌ Legado | ✅ Moderno | Por quê |
|---|---|---|
| `enum Status { A, B }` | `const Status = {...} as const` + union derivada | Não apagável; quebra type stripping; enum numérico aceita qualquer número |
| `namespace Utils {}` | Módulos ES | Namespaces são pré-ESM |
| `constructor(private repo: Repo)` | Campo declarado + atribuição, ou função fábrica | Parameter properties não são apagáveis |
| `any` | `unknown` + narrowing/validação | `any` desliga o compilador e se espalha |
| `data as User` em dado externo | Schema (`Zod`/`Valibot`/`ArkType`) + `parse` | `as` não valida nada em runtime |
| `const x: Config = {...}` (perdendo literais) | `const x = {...} satisfies Config` | Valida sem alargar |
| `value!` | Tratar o `undefined` / ajustar o tipo | `!` esconde bug |
| `interface IUser` | `interface User` / `type User` | Prefixo húngaro é convenção de C#/Java antiga |
| `Function`, `Object`, `{}` | Assinatura concreta, `object`, `Record<string, unknown>` | Tipos amplos demais |
| `x is Foo` escrito à mão em filtros simples | Predicado inferido (TS 5.5+) | Menos código |
| `catch (e: any)` | `catch (e)` + `Error.isError(e)` / `instanceof` | `e` é `unknown` |
| `throw new Error(msg + e.message)` | `throw new Error(msg, { cause: e })` | Preserva a cadeia de erro |
| Booleans `isLoading/isError/data?` | Discriminated union | Estados impossíveis ficam irrepresentáveis |
| `experimentalDecorators` + `reflect-metadata` | Decorators TC39 ou DI por parâmetros | Padrão oficial; sem metadata mágica |
| `/// <reference ... />` | `import type` / `types` no tsconfig | Triple-slash é legado |
| `declare module "*.css"`, `"*.md"`, `"*.png"` por extensão | `declare module "*" with { type: "css" \| "text" \| "bytes" }` (TS 7.1+) | O tipo segue o atributo que o runtime usa; import sem `with` vira erro |
| `if (!map.has(k)) map.set(k, v); map.get(k)!` | `map.getOrInsertComputed(k, () => v)` | Uma operação, sem `!` |
| `[...a, ...b]` só para iterar | `Iterator.concat(a, b)` | Preguiçoso, sem array intermediário |
| Helpers `toHex`/base64 caseiros ou `Buffer` | `Uint8Array.prototype.toHex/toBase64`, `Uint8Array.fromHex/fromBase64` | Nativo e universal |
| `Promise.all([a, b])` + desestruturar por posição | `Promise.allKeyed({ a, b })` (esnext; checar runtime) | Nomes em vez de índices |

## Módulos e configuração

| ❌ Legado | ✅ Moderno |
|---|---|
| `require()` / `module.exports` | `import` / `export`, `"type": "module"` |
| `import x = require("x")` / `export =` | `import x from "x"` / exports nomeados |
| `__dirname`, `__filename` | `import.meta.dirname`, `import.meta.filename` |
| `JSON.parse(fs.readFileSync("x.json"))` | `import data from "./x.json" with { type: "json" }` |
| `baseUrl` + `paths` para aliases | `"imports": { "#/*": "./src/*" }` no package.json |
| `moduleResolution: "node"` | `nodenext` (Node) ou `bundler` / `module: preserve` (frontend) |
| `importsNotUsedAsValues`, `isolatedModules` sozinho | `verbatimModuleSyntax: true` |
| `target: "es5"` + `downlevelIteration` | `target: "es2026"` (TS 7.1+) |
| Barrel `index.ts` em cada pasta | Imports diretos; barrel só na API pública de lib |
| `export default` em todo lugar | Exports nomeados |

## Runtime e bibliotecas

| ❌ Legado | ✅ Moderno |
|---|---|
| `ts-node`, `ts-node-dev`, `babel-node` | `node arquivo.ts`, `tsx` se precisar de sintaxe não apagável || `nodemon` | `node --watch` |
| `dotenv` | `node --env-file=.env` / `process.loadEnvFile()` + validação com schema |
| `axios`, `node-fetch`, `request` | `fetch` nativo (+ `AbortSignal.timeout`) |
| `moment`, (em código novo) `date-fns`/`dayjs` | `Temporal` |
| `uuid` | `crypto.randomUUID()` |
| `lodash` (`groupBy`, `cloneDeep`, `uniq`, `isEqual`…) | `Object.groupBy`, `structuredClone`, `new Set`, métodos de `Set`; restantes via `es-toolkit`/`remeda` |
| `JSON.parse(JSON.stringify(x))` | `structuredClone(x)` |
| `arr.sort()` em array compartilhado | `arr.toSorted()` |
| `rimraf`, `mkdirp` | `fs.rm({ recursive: true })`, `fs.mkdir({ recursive: true })` |
| `glob` / `fast-glob` (casos simples) | `fs.glob` |
| `chalk` / `colors` | `util.styleText` |
| `yargs`/`commander` (CLIs simples) | `util.parseArgs` |
| `Buffer` em código universal | `Uint8Array`, `TextEncoder`, `toBase64()` |
| `bluebird`, `q` | `Promise` nativa |
| `new Promise((res, rej) => { resolveFn = res })` | `Promise.withResolvers()` |
| `try { … } finally { conn.close() }` | `using` / `await using` (`lib: es2026`) |
| `arr.forEach(async x => …)` | `for…of` + `await` ou `Promise.all` |
| `setTimeout` + flag para cancelar | `AbortController` / `AbortSignal` |
| `escapeRegExp` caseiro | `RegExp.escape` |
| `events.EventEmitter` em código de browser | `EventTarget` + `CustomEvent` |

## Tooling

| ❌ Legado | ✅ Moderno |
|---|---|
| TSLint | typescript-eslint (flat config), Biome ou Oxlint |
| `.eslintrc.*` | `eslint.config.ts` (flat config) |
| Jest + `ts-jest` / Babel | Vitest ou `node:test` |
| Webpack + `ts-loader` para apps novos | Vite (frontend) / sem bundler (Node) |
| `tsup` / rollup com vários plugins em libs novas | `tsc` ou `tsdown` |
| `tsc` 5.x lento em CI | TS 7 (`tsc` nativo) |
| `skipLibCheck: false` "por segurança" em app | `skipLibCheck: true` (checa seu código, não o de `node_modules`) |
