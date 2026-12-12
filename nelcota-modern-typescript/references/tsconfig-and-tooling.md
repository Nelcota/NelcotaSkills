# TypeScript configuration and module resolution

## Diagnose the actual project

Run the package's scripts first. Use its local compiler and the same working directory as CI. In a workspace, follow `extends` and project references to the config that owns the failing file. A solution config can have an empty file list and delegate all checks to `tsc -b`.

```sh
tsc --version
tsc -p tsconfig.json --showConfig
tsc -p tsconfig.json --listFilesOnly
tsc -p tsconfig.json --traceResolution --noEmit
```

Use the trace for one failing specifier. Compare its resolved declaration or source file with the code loaded by the runtime. Check the nearest `package.json`, `type`, `imports`, `exports` conditions and file extensions. Passing source filenames directly to `tsc` can bypass project settings or trigger a configuration error. Preserve project build mode when checking references.

| Who runs the code? | TypeScript settings | What must resolve? |
|---|---|---|
| Node strips source types | `nodenext`, `noEmit` | Actual source files such as `./x.ts` |
| Node loads emitted JS | `nodenext` or a matching fixed Node mode | Output files such as `./x.js` |
| A bundler transforms source | `preserve`, `bundler`, `noEmit` | Imports supported by that bundler and its plugins |

The profiles below use the [example baseline](compatibility.md). Select the relevant options for an existing project. `target` controls emitted syntax, `lib` supplies ambient API declarations, and `types` controls automatic inclusion of type packages. None installs a polyfill. Keep production, browser and test globals separate. `skipLibCheck` skips declaration checking and can hide dependency conflicts. Check library consumers with it off.

## Direct Node execution

[Node's type stripping](https://nodejs.org/api/typescript.html) ignores `tsconfig.json`. It neither type-checks nor lowers JavaScript. Use explicit relative extensions, including in dynamic imports. `.mts` is ESM, `.cts` is CommonJS and `.ts` follows the rules for `.js`. This app chooses ESM with `"type": "module"`.

```json app/tsconfig.json
{
  "compilerOptions": {
    "target": "es2025",
    "lib": ["es2025"],
    "module": "nodenext",
    "types": ["node"],
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true
  },
  "include": ["src", "test"]
}
```

```json app/package.json
{
  "name": "@acme/orders-app",
  "private": true,
  "type": "module",
  "engines": { "node": ">=26" },
  "imports": { "#internal/*": "./src/*" },
  "scripts": {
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

- `import { order } from "#internal/domain/order.ts"` uses the package's private mapping. TypeScript `paths` alone cannot teach Node how to load that specifier.
- Use `import type` and `export type` for erased bindings. Preserve side effects separately with a value import such as `import "./register.ts"` when required.
- `erasableSyntaxOnly` catches enums, parameter properties and namespaces with runtime code. Native execution still excludes TSX, stripping dependencies inside `node_modules` and syntax the runtime cannot parse. For decorators, check the transform and metadata requirements even if type checking passes.

## Emitted Node ESM package

Keep working `./x.js` specifiers when they already match the output. TypeScript can resolve them to `x.ts` during checking. For a project that also runs source directly, [relative extension rewriting](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-7.html#path-rewriting-for-relative-paths) in TS 5.7+ allows `./x.ts` in source. A relative `./x.mts` becomes `./x.mjs`. Aliases, package specifiers and computed paths require separate verification.

```json library/tsconfig.json
{
  "compilerOptions": {
    "target": "es2025",
    "lib": ["es2025"],
    "module": "nodenext",
    "types": [],
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true,
    "noEmitOnError": true,
    "rewriteRelativeImportExtensions": true,
    "verbatimModuleSyntax": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true
  },
  "include": ["src"]
}
```

```json library/package.json
{
  "name": "@acme/orders",
  "version": "1.0.0",
  "type": "module",
  "files": ["dist"],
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
  "devDependencies": { "typescript": "7.0.2" }
}
```

This library uses no Node globals. Add Node declarations when needed and ensure consumers can resolve any public type dependencies. Keep `types` first within an export condition group. With separate ESM and CommonJS outputs, match declarations to each format, including `.d.mts` and `.d.cts` where appropriate.

Check the JavaScript and declarations independently. In this profile, TypeScript 7.0.2 emits a re-export from `"./value.ts"` as `"./value.js"` in JavaScript. The declaration can still refer to `"./value.ts"`. Trace the consumer's resolution to `value.d.ts` before changing that path or shipping source files.

Build cleanly, inspect JS and declarations, then test the packed files from an isolated consumer. Import by package name, including any public subpaths. Check the minimum supported compiler and runtime. Test `require` if promised. [Node's synchronous ESM loading](https://nodejs.org/api/modules.html#loading-ecmascript-modules-using-require) requires a compatible Node release and a graph without top-level `await`. Verify the returned export shape.

## Bundled frontend

```json frontend/tsconfig.json
{
  "compilerOptions": {
    "target": "es2025",
    "lib": ["es2025", "dom", "dom.iterable"],
    "module": "preserve",
    "moduleResolution": "bundler",
    "noEmit": true,
    "types": [],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true
  },
  "include": ["src"]
}
```

Add the framework's JSX settings and ambient types such as `vite/client` only when installed. Check how the bundler resolves aliases and handles asset imports. A wildcard declaration can hide a missing file. A declaration for an import attribute cannot add loader support. Run the production build and open the relevant route. Check SSR, workers and test runners separately when they resolve imports differently.

For a loader that selects asset types by attribute, the [TypeScript 7.1 release candidate](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-rc/) documents ambient declarations such as `declare module "*" with { type: "text" } { const text: string; export default text; }`. Keep this syntax outside the 7.0 profile. Check both the attributed import and the missing-attribute case against the installed compiler, including any existing wildcard declarations.

## Migrating to TypeScript 7

1. Record diagnostics and output under the current compiler. When upgrading from 5.x, a 6.x check can expose deprecations before they become errors. Inspect inherited configs and tool peer requirements.
2. Check [TypeScript 6 defaults](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html) including `strict`, `types`, `rootDir` and module resolution. Specify the intended values where output layout or ambient globals matter.
3. Address [removed options](#removed-options-in-typescript-70), then run the full check again. Configuration errors can mask source diagnostics. Raising `target` requires a runtime check or a separate downstream transform.
4. Verify tools that use the compiler API separately. [TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) does not expose the old API at the package root. Check the exact package exports before using a newer API. For an older consumer, verify whether it requires a compatible `typescript` peer or supports `@typescript/typescript6`. Confirm which binary each script invokes.
5. Compare declarations, output paths and diagnostics. Run the existing tests, typed lint, framework checks, code generation and affected consumers as applicable. Keep unrelated changes to runner, linter or module format out of a compiler upgrade.

### Removed options in TypeScript 7.0

| Setting to check | Migration decision |
|---|---|
| `baseUrl` | Rebase each `paths` target relative to its config, including `./`. Check bare imports formerly resolved by `baseUrl` alone and real runtime resolution. |
| `moduleResolution: node`, `node10` or `classic` | Match the host and choose a compatible `module` setting. Verify package export conditions. |
| `outFile`, `module: amd`, `umd`, `system` or `none` | Preserve the required output format with a compatible build step. |
| `target: es3` or `es5`, `downlevelIteration` | Use a supported target starting at ES2015 and check iteration and older clients. |
| `alwaysStrict: false`, `esModuleInterop: false`, `allowSyntheticDefaultImports: false` | Check strict execution, default imports and CommonJS consumers after removal. |
| `importsNotUsedAsValues`, `preserveValueImports` | Audit type-only and side-effect imports before enabling `verbatimModuleSyntax`. |
| `suppressImplicitAnyIndexErrors`, `keyofStringsOnly`, `noStrictGenericChecks` | Fix key constraints and generic signatures exposed by the migration. |

Legacy decorators and `emitDecoratorMetadata` require a separate compatibility decision. Preserve them where the framework consumes that metadata.
