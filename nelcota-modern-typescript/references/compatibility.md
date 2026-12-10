# Compiler and runtime support

The NelcotaSkills examples are checked with the repository lockfile. The baseline below describes this repository.

| Layer | Tested baseline |
|---|---|
| Compiler | TypeScript 7.0.2 with strict typing and erasable syntax |
| Node.js | Node 26 with native type stripping for the `.mts` examples |
| Language and modules | `target: es2025`, `lib: ["es2025", "dom"]`, and `module: nodenext` |
| Validation | The executable order handler uses the pinned Zod 4 release |

Verify this baseline against [package.json](https://github.com/Nelcota/NelcotaSkills/blob/317e9e8c1d64b4cb16f6feb845f27c5128550997/package.json), [tsconfig.json](https://github.com/Nelcota/NelcotaSkills/blob/317e9e8c1d64b4cb16f6feb845f27c5128550997/tsconfig.json), and the [lockfile](https://github.com/Nelcota/NelcotaSkills/blob/317e9e8c1d64b4cb16f6feb845f27c5128550997/package-lock.json) for this tested baseline. Run `npm run check` in the source checkout after updating versions.

For another project, inspect the effective TypeScript configuration and the runtime actually used by CI and deployment. A compiler can recognize syntax or types for APIs that the deployment runtime still lacks. For example, verify runtime support independently before relying on `Temporal` or newer collection methods.

For migrations, check the compiler version supported by the project tooling, then look up available channels with `npm view typescript dist-tags`. Guidance explicitly marked TS 7.1+ requires a compatible compiler and runtime or bundler. Confirm those features in the compiler release notes and type-check a minimal example before applying them.

## Run the examples

Use Node 26 and a checkout of [NelcotaSkills](https://github.com/Nelcota/NelcotaSkills). From the checkout root, install the locked dependencies and run the tests.

```sh
npm ci
node --test tests/modern-typescript.test.mts
```

The order handler is an exported function. Its test exercises it with a request and an injected storage function. Node resolves `zod` from the handler's location, so use the example under the checkout's `nelcota-modern-typescript/examples/` directory.
