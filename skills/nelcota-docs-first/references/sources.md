# Sources

Where to find what is installed and the documentation that matches it, by
ecosystem, and the hand-written code that most often already exists.

## What is installed

| Ecosystem | Asked for | Actually installed | Runtime and targets |
|---|---|---|---|
| JavaScript / TypeScript | `package.json` | `bun.lock`, `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock` | `engines`, `.nvmrc`, `.node-version`, `browserslist`, `tsconfig` `target` and `lib` |
| Python | `pyproject.toml`, `requirements*.txt` | `uv.lock`, `poetry.lock`, `pip freeze` | `requires-python`, `.python-version` |
| Go | `go.mod` | `go.sum`, `go list -m all` | `go` line in `go.mod` |
| Rust | `Cargo.toml` | `Cargo.lock`, `cargo tree` | `rust-version`, `rust-toolchain.toml` |
| Ruby | `Gemfile` | `Gemfile.lock` | `.ruby-version` |
| PHP | `composer.json` | `composer.lock` | `require.php` |
| .NET | `*.csproj` | `packages.lock.json` | `TargetFramework` |

A command that prints the resolved version is as good as the lockfile:
`bun pm ls <pkg>`, `npm ls <pkg>`, `pip show <pkg>`, `go list -m <mod>`,
`cargo tree -p <crate>`.

## Documentation that matches the version

| Ecosystem | Shipped with the package | Versioned online |
|---|---|---|
| JavaScript / TypeScript | `node_modules/<pkg>/package.json` (`types`, `exports`), `*.d.ts`, `README.md`, `CHANGELOG.md` | The project's docs with a version picker, `llms.txt`, the release notes on its repository |
| Python | `site-packages/<pkg>/`, docstrings (`python -m pydoc <pkg>`), `*.pyi` stubs | Read the Docs version switcher, the changelog |
| Go | the module source in the module cache (`go env GOMODCACHE`), `go doc <pkg>.<Name>` | `pkg.go.dev/<module>@<version>` |
| Rust | `cargo doc --open` builds the docs of the locked versions | `docs.rs/<crate>/<version>` |
| Ruby | `gem contents <gem>`, `ri` | `rubydoc.info/gems/<gem>/<version>` |

Notes:

- `exports` in a package's `package.json` lists what may be imported. A path
  outside it is private, even if the file exists.
- Types are the fastest check of an option name or a return shape. Search the
  `.d.ts` for the function and read its JSDoc: many libraries put the docs
  there, with `@deprecated` tags.
- Docs without a version picker describe the latest release. Compare it with the
  installed one before trusting the page.
- `llms.txt` is a Markdown map of a site's docs written for AI assistants;
  `llms-full.txt`, when present, is the whole text in one file. Check that it
  describes the installed major.

## Common reinventions

Check the runtime targets before using a built-in: each one below needs a
recent enough browser, Node or Bun.

| Written by hand | Usually already there |
|---|---|
| deep clone with `JSON.parse(JSON.stringify())` or recursion | `structuredClone` |
| `groupBy`, `uniq`, sort without mutating | `Object.groupBy`, `Map.groupBy`, `new Set()`, `toSorted`, `toReversed`, `Set` union and intersection methods |
| random IDs | `crypto.randomUUID` |
| query string parsing and building | `URL`, `URLSearchParams` |
| money, number, date, relative time, plural and list formatting | `Intl.NumberFormat`, `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat`, `Intl.PluralRules`, `Intl.ListFormat` |
| a timeout around `fetch` | `AbortSignal.timeout`, `AbortSignal.any` |
| a deferred promise | `Promise.withResolvers` |
| CLI argument parsing | `node:util` `parseArgs` |
| reading files by pattern | `fs.glob` (Node), `Bun.Glob`, the build tool's glob import |
| modal, focus trap, inert background | `<dialog>` with `showModal()`, `inert` |
| dropdown, tooltip, menu that closes on outside click | `popover`, anchor positioning |
| form checks: required, length, pattern, email | HTML constraint validation, or the schema library already installed (zod, valibot, yup) |
| fetching in `useEffect` | the router's loader, or the data library already installed |
| debounce or throttle | the utility library or framework hook already installed; otherwise a small hand version is fine |
| retry with backoff | the HTTP or query library's retry option |
| date math across time zones | `Temporal` where the targets have it, or the date library already installed |
| slugify, escaping HTML | the framework's escaping; for slugs, `normalize('NFD')` plus a regex is often enough |
