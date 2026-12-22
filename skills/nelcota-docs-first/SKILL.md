---
name: nelcota-docs-first
description: >-
  Use before writing a helper or calling a library: debounce, retry, unique ids,
  grouping, removing duplicates, validation, parsing, phone, money or date
  formatting, or when asked "by hand or a library?" (na mão ou pronto, formatar,
  tentar de novo). Finds what the platform or an installed package already does
  and reads its docs for the installed version.
license: MIT
---

# Nelcota Docs First

Code written from memory has two costs the user pays later. It **reinvents**
what an installed package or the platform already does, so the project carries
a second, less tested version of it. And it **calls APIs as they were**, not as
they are in the installed version, so an option was renamed, a default changed
or a function is deprecated. Both are prevented by the same habit: look up
before writing. A lookup costs a minute; a hand-made `debounce` lives for years.

## Scale it to the task

| Task | How much of this applies |
|---|---|
| Calls an API the same file already uses the same way | Check the version did not change; that usage is the documentation. |
| Normal: a feature or fix that uses a library or writes a helper | Every step, briefly. |
| New library, major upgrade, or a pattern the project has not used yet | Every step in full, including the changelog and migration guide. |

## 1. Know what is installed

Start with the package's manifest to identify direct dependencies. Then
check the lockfile for their resolved versions. A transitive entry alone
does not establish that this package can import it. Note the exact version of every package the change
will touch, and the runtime and targets: `engines`, `.nvmrc`, `.node-version`,
`browserslist`, the `target` in `tsconfig`, the Python or Go version. A
platform API is only available if every target has it.

Where to find each ecosystem's files:
[references/sources.md](references/sources.md).

## 2. Name the need, then ask who already solves it

Write the need in one line, with no implementation in it: "wait until the user
stops typing", "retry a request with backoff", "check this form input". **A
request usually has several: one line each**, also for the small ones inside a
bigger function (group by a key, drop repeated items, format money). Those are
the ones that get written by hand unnoticed. Then look, in this order, and stop
at the first that fits:

1. **The language and the runtime.** `structuredClone`, `Object.groupBy`,
   `crypto.randomUUID`, `URL` and `URLSearchParams`, `Intl` for numbers, money,
   dates, plurals and lists, `AbortSignal.timeout`, `Promise.withResolvers`,
   `Array.prototype.toSorted`, `Set` methods, `node:util` `parseArgs`,
   `<dialog>` and `popover` in HTML. Check them against the targets from step 1.
2. **The framework the project is built on.** Routers have loaders, search
   params, preloading and pending states; form libraries have validation and
   field arrays; build tools have env, glob imports and asset handling.
3. **The packages already installed.** Search `node_modules` or the lockfile
   for anything in the area (`grep -i retry bun.lock`). A transitive
   dependency is not yours to import: only use what the manifest lists.
4. **The repository's own helpers.** Search for the need by name and by shape.

**Before you say a package does not have it, search the whole package**, not the
entry point you expected it in:

```sh
grep -rli "retry" node_modules/<package> --include="*.d.ts"
```

And before you say it cannot do it your way (messages in another language, one
reason per field, a custom delay), look for the option in its types: validation
libraries take your own message on every rule.

Nothing fits? A **new dependency** is the user's call: ask, with the package,
its size and the alternative of writing it. Only then write it by hand.

Common reinventions and what usually replaces them are listed under "Common
reinventions" in [references/sources.md](references/sources.md).

## 3. Read the documentation of the installed version

Memory blends versions. Read the source that matches the lockfile, in this
order:

1. **What ships with the package**: its types (`.d.ts`), `README`,
   `CHANGELOG` and source in `node_modules` (or the ecosystem's equivalent).
   They always match the installed version, and they work offline.
2. **The official docs for that version**: versioned pages, and `llms.txt` or
   `llms-full.txt` when the site has one. A documentation tool or MCP server
   is fine if you confirm which version it serves.
3. **The changelog and migration guide** between the version you remember and
   the installed one, when they differ by a major or the API is recent.
4. **The source at the release tag**, when the docs are silent.

Blog posts, answers on forums and old examples show how something worked once.
Use them for ideas, never for the shape of an API.

Read for the **recommended way**, not just a signature that compiles: the docs
often name the pattern to use and the one to avoid.

## 4. Write with the API, the way its docs show

- Copy option names and types from the types file, not from memory.
- Follow the pattern the docs recommend for the installed version. If the
  repository already wraps the library, use the wrapper.
- Do not build a layer around a library just to hide it. One more abstraction
  is one more thing to read and keep in step with upgrades.
- A deprecated API is not an option, even if it still works. The docs name the
  replacement.

## 5. When writing it by hand is right

It is right when nothing in step 2 fits, when the only fit is a new dependency
the user declined, or when the docs say the built-in does not cover the case
(say which case). Write the smallest version that solves the need, with a test,
and give the reason in the report: "wrote `toCents` by hand: `Intl` formats but
does not parse, and the project has no money library."

## 6. Report what you read

Add to the final message, leaving out what is empty:

```
Docs read: <package@version: page or file>, …
Used instead of hand code: <need → API>, …
Written by hand: <what, and why nothing installed covers it>
Not checked: <docs you could not reach, and what you relied on instead>
```

If there was no network, say so: the shipped types and README were the only
source.

## Thoughts that mean look it up

| If you catch yourself thinking | Go back to |
|---|---|
| "I'll just write a quick helper for this." | 2. Name the need |
| "I know this library." | 3. Read the documentation |
| "This package does not have that." | 2. Search the whole package |
| "It cannot give the messages I need." | 3. Look for the option in its types |
| "This option was called X." | 3. Read the documentation |
| "The docs online say…" (no version on the page) | 3. Read the documentation |
| "Newer runtimes have this." (targets not checked) | 1. Know what is installed |
| "A small package would do it." | 2. Ask the user first |
| "I'll wrap the library so it's easier to swap." | 4. Write with the API |

A wrong and a right version of each step:
[references/examples.md](references/examples.md).
