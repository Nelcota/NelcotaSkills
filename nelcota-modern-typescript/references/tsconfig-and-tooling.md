# tsconfig, package.json, and tooling

## Contents
1. Choose a project profile
2. tsconfig for a Node app that runs TypeScript directly
3. tsconfig for a published library
4. tsconfig for a bundled frontend
5. package.json for direct execution and publication
6. Run, test, and lint
7. Migrate to TS 7.x
8. Legacy options

---

## 1. Choose a project profile

| Profile | `module` | Emits JavaScript? | Relative imports |
|---|---|---|---|
| Node app or script (Node 26) | `nodenext` | No, Node runs `.ts` directly | `./x.ts` |
| npm library | `nodenext` | Yes, `.js` and `.d.ts` | `./x.ts` with `rewriteRelativeImportExtensions` |
| Frontend, such as Vite | `preserve` | No, the bundler emits JavaScript | Extensionless or `./x.ts` |

## 2. Node app that runs TypeScript directly

Node executes TypeScript by stripping types. Use `tsc` separately for type checking and configuration. Dependencies must publish JavaScript because Node refuses to strip types inside `node_modules` and throws `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`.

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "target": "es2025",
    "lib": ["es2025"],
    "module": "nodenext",
    "types": ["node"],            // TS 6+ defaults types to [].
    "noEmit": true,
    "allowImportingTsExtensions": true,

    // Type safety
    "strict": true,               // Explicit even though TS 6+ enables it by default.
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,

    // Compatible with type stripping
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,

    "noUncheckedSideEffectImports": true,
    "resolveJsonModule": true,
    "skipLibCheck": true
  },
  "include": ["src", "test"]
}
```

These options check type-stripping constraints and enforce stricter types.
- `erasableSyntaxOnly` rejects constructs that require transformation, such as `enum`, namespaces with values, and parameter properties. Check that Node also supports the JavaScript syntax, APIs, and imports you use.
- TypeScript can accept standard decorators with `erasableSyntaxOnly` enabled, while Node 26 rejects the syntax at startup. For decorated code, use a build that transforms decorators and run the emitted JavaScript. [Node.js TypeScript support](https://nodejs.org/api/typescript.html#typescript-features)
- `verbatimModuleSyntax` requires `import type` for type-only imports and preserves other imports in JavaScript. This matches Node's type-stripping behavior.
- `noUncheckedIndexedAccess` makes indexed access such as `arr[i]` or `record[key]` include `undefined` when applicable.
- `exactOptionalPropertyTypes` distinguishes an absent property from a property set to `undefined`.

## 3. Published library

```jsonc
{
  "compilerOptions": {
    "target": "es2025",
    "lib": ["es2025"],
    "module": "nodenext",
    "types": ["node"],
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "isolatedDeclarations": true, // Explicit export types support fast, stable declaration generation.
    "rewriteRelativeImportExtensions": true, // Write ./x.ts and emit ./x.js.
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

Use `tsc` for a typical build, or `tsdown` for bundling and multiple output formats. Publish ESM, adding CJS when consumers require it. Node 22.12+ and Node 24 support `require(esm)`.

With `rewriteRelativeImportExtensions`, a source export such as `export { order } from "./domain/order.ts"` becomes `export { order } from "./domain/order.js"` in the emitted JavaScript. The rewrite applies to relative specifiers. For an internal alias in a published package, configure the package's `imports` so the emitted specifier resolves to compiled JavaScript, then test it from an installed tarball.

## 4. Frontend with a bundler

```jsonc
{
  "compilerOptions": {
    "target": "es2025",
    "lib": ["es2025", "dom"],
    "module": "preserve",        // Uses bundler module resolution.
    "noEmit": true,
    "jsx": "react-jsx",           // Include when applicable.
    "types": ["vite/client"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

## 5. package.json for direct execution and publication

For a Node app that runs source files directly, keep source aliases private to the package.

```jsonc
{
  "name": "@acme/orders-app",
  "private": true,
  "type": "module",
  "engines": { "node": ">=26" },
  "imports": {
    "#internal/*": "./src/*" // import { order } from "#internal/domain/order.ts"
  },
  "scripts": {
    "dev": "node --watch --env-file-if-exists=.env src/main.ts",
    "start": "node src/main.ts",
    "typecheck": "tsc --noEmit",
    "test": "node --test"
  },
  "devDependencies": {
    "typescript": "7.0.2",
    "@types/node": "^26"
  }
}
```

When targeting Node 24, the `#/` form requires Node 24.14 or later. Use a named prefix such as `#internal/` to support earlier Node 24 releases, and verify native type stripping against the minimum Node version you support. [Node.js subpath imports](https://nodejs.org/download/release/v24.22.2/docs/api/packages.html#subpath-imports)

For an ESM library that emits JavaScript, pair this manifest with the library profile above and use relative imports within `src`.

```jsonc
{
  "name": "@acme/orders",
  "version": "1.0.0",
  "type": "module",
  "files": ["dist", "src"],
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "prepack": "npm run build"
  },
  "devDependencies": {
    "typescript": "7.0.2",
    "@types/node": "^26"
  }
}
```

- The package includes `src` so consumers can navigate from declaration maps to the corresponding TypeScript files. The public entry point uses `dist`.
- Put the `"types"` condition first in `"exports"`.
- Use the project's package manager, or consider pnpm with `catalog:` for monorepos.

## 6. Run, test, and lint

| Task | Modern | Legacy to avoid |
|---|---|---|
| Run `.ts` | `node file.ts` for syntax supported by native type stripping. Use a compiler or runner configured to transform features such as decorators when needed. | `ts-node`, `ts-node-dev`, `babel-node` |
| Watch | `node --watch` | `nodemon` |
| Env | `node --env-file=.env` / `process.loadEnvFile()` | `dotenv` |
| CLI arguments | `util.parseArgs` | `yargs` or `commander` for simple CLIs |
| Tests | `node:test` with `node:assert`, or Vitest | Jest with `ts-jest` or Babel |
| Type check | `tsc` (TS 7) in CI and pre-push | Editor checks alone |
| Lint | typescript-eslint with flat config (`eslint.config.ts`) and typed linting (`projectService: true`), type-aware Oxlint, or Biome | `.eslintrc`, TSLint |
| Format | Prettier or Biome | — |
| Library build | `tsc` or `tsdown` | Multiple Rollup plugins or `tsup` in new projects |

Useful lint rules include `no-floating-promises`, `no-misused-promises`, `switch-exhaustiveness-check`, `no-unnecessary-condition`, `consistent-type-imports`, `no-explicit-any`, and `prefer-nullish-coalescing`.

## 7. Migrate to TS 7.x

1. Check `npm view typescript dist-tags`. `latest` is stable, `beta` and `rc` are prereleases, and `next` is nightly.
2. If migrating from TS 5 or earlier, first migrate to TS 6 and resolve deprecation warnings. Treat `ignoreDeprecations` as temporary.
3. Remove every option listed under [Removed in TS 7](#removed-in-ts-7-the-build-fails), because TS 7 stops with an error. Replace `baseUrl` with relative `paths` or `"imports"`, choose `nodenext` or `bundler` instead of `moduleResolution: node`, raise `target` to at least `es2015`, use `verbatimModuleSyntax` instead of `importsNotUsedAsValues` or `preserveValueImports`, set `"types": [...]` explicitly, and review `rootDir`.
4. Install a 7.x version compatible with the runtime and tools. Verify the version behind `rc` before running `npm i -D typescript@rc` to evaluate 7.1 RC.
5. The profiles above use `es2025` for `target` and `lib` on TypeScript 7.0. With 7.1 or later, set both to `es2026` if that fits the execution and API support of the target runtime. Keep platform libraries such as `dom` where the project uses them. `es2026` still leaves out `Temporal` and the `using` types (`Symbol.dispose`, `DisposableStack`), which need `esnext` or, for disposables, `@types/node`.
6. **Compiler API.** TS 7.1 introduces a new programmatic API through entry points including `typescript/sync`, `typescript/async`, `typescript/fs`, `typescript/ast`, and `typescript/ast/factory`. Its `API`, `Program`, and `Snapshot` objects are disposable. TS 7.0 ships only an earlier unstable form under `typescript/unstable/*`, such as `typescript/unstable/sync`, without `createProgram`, so the snippet below requires 7.1 or later. Check compatibility for typed linting, ts-morph, code generation, and Vue, Svelte, or Angular tooling. Tools that depend on the old API may need `@typescript/typescript6` alongside `tsc` 7.1.

```ts
import { API } from "typescript/sync";

using api = new API();
using program = api.createProgram(["src/main.ts"], { strict: true, noEmit: true });
const diagnostics = program.getSemanticDiagnostics();
```

## 8. Legacy options

### Removed in TS 7 (the build fails)

TS 7.0 reports an error and exits with a failure while any of these remain. For TS5102 and TS5108, it also skips checking the project, so type errors stay hidden until you remove the option. For TS5023 and TS6046, it still reports type errors.

| Option | TS 7.0 error |
|---|---|
| `baseUrl`, `downlevelIteration`, `outFile` | TS5102, option removed |
| `moduleResolution: "node"`/`"node10"` or `"classic"` | TS5108, option value removed |
| `target: "es5"` | TS5108, option value removed |
| `target: "es3"` | TS6046, invalid `target` value |
| `module: "amd"`, `"umd"`, or `"system"` | TS5108, option value removed |
| `module: "none"` | TS6046, invalid `module` value |
| `alwaysStrict: false` | TS5108, option value removed |
| `esModuleInterop: false`, `allowSyntheticDefaultImports: false` | TS5108, option value removed |
| `importsNotUsedAsValues`, `preserveValueImports` | TS5023, unknown option; use `verbatimModuleSyntax` |
| `suppressImplicitAnyIndexErrors`, `keyofStringsOnly`, `noStrictGenericChecks` | TS5023, unknown option |

### Discouraged

- `experimentalDecorators` and `emitDecoratorMetadata`. TS 7.0 still accepts them. Keep them only where an older framework requires legacy decorator behavior.
