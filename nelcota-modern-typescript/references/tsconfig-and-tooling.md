# tsconfig, package.json, and tooling

## Contents
1. Choose a project profile
2. tsconfig for a Node app that runs TypeScript directly
3. tsconfig for a published library
4. tsconfig for a bundled frontend
5. Modern package.json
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

Node executes TypeScript by stripping types. Use `tsc` separately for type checking and configuration. Dependencies must publish JavaScript because Node skips type stripping inside `node_modules`.

```jsonc
// tsconfig.json
{
  "compilerOptions": {
    "target": "es2026",           // TS 7.1 example. Use ES2025 if the project is on 7.0.
    "lib": ["esnext"],             // ES2026 plus Temporal, which is not in the ES2026 lib.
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

These options enforce runtime-compatible syntax and stricter types.
- `erasableSyntaxOnly` rejects constructs that require transformation, such as `enum`, namespaces with values, and parameter properties. Check that Node also supports the JavaScript syntax, APIs, and imports you use.
- `verbatimModuleSyntax` requires `import type` for type-only imports and preserves other imports in JavaScript. This matches Node's type-stripping behavior.
- `noUncheckedIndexedAccess` makes indexed access such as `arr[i]` or `record[key]` include `undefined` when applicable.
- `exactOptionalPropertyTypes` distinguishes an absent property from a property set to `undefined`.

## 3. Published library

```jsonc
{
  "compilerOptions": {
    "target": "es2026",           // TS 7.1 example. Use ES2025 if the project is on 7.0.
    "lib": ["es2026"],             // Prefer the stable lib for publication. Use esnext if you need Temporal.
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

## 4. Frontend with a bundler

```jsonc
{
  "compilerOptions": {
    "target": "es2026",           // TS 7.1 example. Use ES2025 if the project is on 7.0.
    "lib": ["esnext", "dom"],     // TS 6 folds DOM iterable and async iterable declarations into dom.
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

## 5. Modern package.json

```jsonc
{
  "name": "@acme/orders",
  "type": "module",
  "engines": { "node": ">=26" }, // Use >=24 when supporting the maintenance LTS line.
  "imports": {
    "#/*": "./src/*"                // import { x } from "#/domain/order.ts"
  },
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "dev": "node --watch --env-file-if-exists=.env src/main.ts",
    "start": "node src/main.ts",
    "typecheck": "tsc",
    "test": "node --test",        // Or vitest.
    "lint": "eslint ."            // Or Biome or Oxlint.
  },
  "devDependencies": {
    "typescript": "7.1.1-rc",     // Reproduces the TS 7.1 RC examples.
    "@types/node": "^26"          // Match the target Node major version.
  }
}
```

- Use package.json `"imports"` for internal aliases. Node and TypeScript resolve these subpath imports without a bundler plugin.
- Put the `"types"` condition first in `"exports"`.
- Use the project's package manager, or consider pnpm with `catalog:` for monorepos.

## 6. Run, test, and lint

| Task | Modern | Legacy to avoid |
|---|---|---|
| Run `.ts` | `node file.ts`, or `tsx` for features such as enums, legacy decorators, or path aliases | `ts-node`, `ts-node-dev`, `babel-node` |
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
3. Replace `baseUrl` with relative `paths` or `"imports"`, choose `nodenext` or `bundler` instead of `moduleResolution: node`, set `"types": [...]` explicitly, and review `rootDir`.
4. Install a 7.x version compatible with the runtime and tools. Verify the version behind `rc` before running `npm i -D typescript@rc` to evaluate 7.1 RC.
5. With 7.1, use `es2026` for `target` and `lib` where appropriate.
6. **Compiler API.** TS 7.1 introduces a new programmatic API through entry points including `typescript/sync`, `typescript/async`, `typescript/fs`, `typescript/ast`, and `typescript/ast/factory`. Its `API`, `Program`, and `Snapshot` objects are disposable. Check compatibility for typed linting, ts-morph, code generation, and Vue, Svelte, or Angular tooling. Tools that depend on the old API may need `@typescript/typescript6` alongside `tsc` 7.1.

```ts
import { API } from "typescript/sync";

using api = new API();
using program = api.createProgram(["src/main.ts"], { strict: true, noEmit: true });
const diagnostics = program.getSemanticDiagnostics();
```

## 8. Legacy options

- `baseUrl` (removed in TS 7) and `moduleResolution: "node"`, `"node10"`, or `"classic"`
- `target: "es5"`/`"es3"`, `downlevelIteration`
- `module: "amd" | "umd" | "system"`, `outFile`
- `experimentalDecorators` and `emitDecoratorMetadata`, except where required by an older framework
- `esModuleInterop: false`, `allowSyntheticDefaultImports: false`
- `importsNotUsedAsValues` and `preserveValueImports`, superseded by `verbatimModuleSyntax`
- `suppressImplicitAnyIndexErrors`, `keyofStringsOnly`, `noStrictGenericChecks`
