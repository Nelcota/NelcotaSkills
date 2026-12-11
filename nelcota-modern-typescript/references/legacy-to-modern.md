# Legacy to Modern TypeScript

Use this table during reviews and refactors. Fix issues in scope and list the remaining findings as suggestions.

## Language and types

| Legacy | Modern | Why |
|---|---|---|
| `enum Status { A, B }` | `const Status = {...} as const` and a derived union | Type stripping cannot erase `enum` declarations |
| `namespace Utils {}` | ES modules | ES modules provide standard module scoping |
| `constructor(private repo: Repo)` | Declared field with assignment, or a factory | Parameter properties require transformation |
| `any` | `unknown` with narrowing or validation | `any` bypasses type checking |
| `data as User` on external data | Schema library such as Zod, Valibot, or ArkType with `parse` | Type assertions provide no runtime validation |
| `const x: Config = {...}` when literals matter | `const x = {...} satisfies Config` | Checks the shape and preserves narrower types |
| `value!` | Handle `undefined` or adjust the type | A non-null assertion can hide a bug |
| `interface IUser` | `interface User` or `type User` | The name can describe the domain directly |
| `Function`, `Object`, `{}` | Concrete function signature, `object`, or `Record<string, unknown>` | These broad types hide the intended shape |
| Handwritten `x is Foo` for simple filters | Inferred predicate (TS 5.5+) | Reduces boilerplate |
| `catch (e: any)` | `catch (e)` with `e instanceof Error`, or `Error.isError(e)` (`lib: esnext` on TS 7.0, `es2026` on TS 7.1+) | Narrows the `unknown` error |
| `throw new Error(msg + e.message)` | `throw new Error(msg, { cause: e })` | Preserves the error chain |
| Flags such as `isLoading/isError/data?` | Discriminated union | Makes impossible states unrepresentable |
| `experimentalDecorators` and `reflect-metadata` | TC39 decorators where the compiler or runtime supports them, or dependency injection through parameters | Check the integration's metadata requirements before changing decorator semantics |
| `/// <reference ... />` | `import type` or `types` in tsconfig | Expresses the dependency directly |
| Extension-based declarations such as `declare module "*.css"` | One `declare module "*" with { type: "..." }` per attribute type, such as `"css"`, `"text"`, or `"bytes"` (TS 7.1+); see [Import attributes for assets](patterns.md#import-attributes-for-assets-ts-71) | The type follows the attribute used by the runtime |
| `if (!map.has(k)) map.set(k, v); map.get(k)!` | `map.getOrInsertComputed(k, () => v)` (`lib: esnext` on TS 7.0, `es2026` on TS 7.1+) | Handles the operation without a non-null assertion |
| `[...a, ...b]` just to iterate | `Iterator.concat(a, b)` (TS 7.1+ with `lib: es2026`; TS 7.0 has no type for it) | Iterates lazily without an intermediate array |
| Custom hex or Base64 helpers or `Buffer` | `Uint8Array.prototype.toHex/toBase64`, `Uint8Array.fromHex/fromBase64` (`lib: esnext` on TS 7.0, `es2026` on TS 7.1+) | Native byte array APIs |

## Modules and configuration

| Legacy | Modern |
|---|---|
| `require()` / `module.exports` | `import` / `export`, `"type": "module"` |
| `import x = require("x")` or `export =` | `import x from "x"` or named exports |
| `__dirname`, `__filename` | `import.meta.dirname`, `import.meta.filename` |
| `JSON.parse(fs.readFileSync("x.json"))` | `import data from "./x.json" with { type: "json" }` |
| `baseUrl` and `paths` for aliases | For direct Node execution, use package.json `"imports": { "#internal/*": "./src/*" }`. For libraries, use relative imports or map emitted specifiers to compiled output. |
| `moduleResolution: "node"` | `nodenext` for Node, or `bundler` with `module: preserve` for frontend bundlers |
| `importsNotUsedAsValues` or relying solely on `isolatedModules` | `verbatimModuleSyntax: true` |
| `target: "es5"` + `downlevelIteration` | `target: "es2025"` (TS 7.0) or `"es2026"` (TS 7.1+) |
| An `index.ts` barrel in every directory | Direct imports, with barrels for public library APIs when needed |
| `export default` everywhere | Named exports |

## Runtime and libraries

| Legacy | Modern |
|---|---|
| `ts-node`, `ts-node-dev`, `babel-node` | `node file.ts`, or `tsx` if the code uses non-erasable syntax |
| `nodemon` | `node --watch` |
| `dotenv` | `node --env-file=.env` or `process.loadEnvFile()` with schema validation |
| `axios`, `node-fetch`, `request` | Native `fetch` with `AbortSignal.timeout` |
| `moment`, or `date-fns` and `dayjs` in new code | `Temporal` |
| `uuid` | `crypto.randomUUID()` |
| `lodash.groupBy` | `Object.groupBy` when callers can use a null-prototype object, or `Map.groupBy` when keys should retain their identity |
| `lodash.cloneDeep` | `structuredClone` for structured-cloneable data. Keep the existing clone strategy when inputs contain functions or callers depend on custom prototypes. |
| `lodash.uniq` | `[...new Set(values)]` for value or object-identity deduplication in input order |
| `lodash.isEqual` | Keep a deep-equality function that supports the data types and comparison behavior the callers expect |
| `JSON.parse(JSON.stringify(x))` | Use `structuredClone(x)` for cloning supported values. Preserve JSON serialization when callers rely on JSON's coercion or omission rules. |
| `arr.sort()` on a shared array | `arr.toSorted()` |
| `rimraf`, `mkdirp` | `fs.rm({ recursive: true })`, `fs.mkdir({ recursive: true })` |
| `glob` or `fast-glob` for simple cases | `fs.glob` |
| `chalk` / `colors` | `util.styleText` |
| `yargs` or `commander` for simple CLIs | `util.parseArgs` |
| `Buffer` in cross-platform code | `Uint8Array`, `TextEncoder`, `toBase64()` (`lib: esnext` on TS 7.0, `es2026` on TS 7.1+) |
| `bluebird` or `q` | Native `Promise` |
| `new Promise((res, rej) => { resolveFn = res })` | `Promise.withResolvers()` |
| `try { … } finally { conn.close() }` | `using` / `await using` (types from `lib: esnext` or `esnext.disposable`, or from `@types/node`) |
| `arr.forEach(async x => …)` | `for…of` with `await`, or `Promise.all` |
| `setTimeout` and a cancellation flag | `AbortController` or `AbortSignal` |
| Custom `escapeRegExp` | `RegExp.escape` |
| `events.EventEmitter` in browser code | `EventTarget` and `CustomEvent` |

## Tooling

| Legacy | Modern |
|---|---|
| TSLint | typescript-eslint (flat config), Biome, or Oxlint |
| `.eslintrc.*` | `eslint.config.ts` (flat config) |
| Jest with `ts-jest` or Babel | Vitest or `node:test` |
| Webpack with `ts-loader` for new apps | Vite for frontend apps, or direct execution on Node |
| `tsup` or Rollup with many plugins for new libraries | `tsc` or `tsdown` |
| Slow `tsc` 5.x in CI | Native `tsc` in TS 7 |
| `skipLibCheck: false` by default in an app | `skipLibCheck: true` to check app code while skipping dependency declaration validation |
