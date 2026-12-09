# Compiler and runtime support

The NelcotaSkills examples are checked with the repository lockfile. The baseline below describes this repository.

| Layer | Tested baseline |
|---|---|
| Compiler | TypeScript 7.0.2 with strict typing and erasable syntax |
| Node.js | Node 26 with native type stripping for the `.mts` examples |
| Language and modules | `target: es2025`, `lib: ["es2025", "dom"]`, and `module: nodenext` |
| Validation | The executable order handler uses the pinned Zod 4 release |

Verify this baseline against [package.json](../../package.json), [tsconfig.json](../../tsconfig.json), and the lockfile in the source repository. Run `npm run check` there after updating versions.

For another project, inspect the effective TypeScript configuration and the runtime actually used by CI and deployment. A compiler can recognize syntax or types for APIs that the deployment runtime still lacks. For example, verify runtime support independently before relying on `Temporal` or newer collection methods.

For migrations, check the compiler version supported by the project tooling, then look up available channels with `npm view typescript dist-tags`. Guidance explicitly marked TS 7.1+ requires a compatible compiler and runtime or bundler. Confirm those features in the compiler release notes and type-check a minimal example before applying them.
