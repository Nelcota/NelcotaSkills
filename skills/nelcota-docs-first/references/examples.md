# Examples

One case per step of `SKILL.md`: what usually happens, what should, and why the
difference matters.

## 1. Know what is installed

**Request:** "Group the orders by status."

Wrong: use `Object.groupBy` because it is the modern way.

Right: read `engines` and `tsconfig` first. The project targets Node 20, which
does not have `Object.groupBy` (Node 21 added it), so either use the utility
library the project already has or a `reduce`. Say which and why.

## 2. Name the need, then ask who already solves it

**Request:** "Only search after the user stops typing."

Wrong: write `useDebounce` with `setTimeout` and `clearTimeout` in a new file.

Right: name the need ("wait until typing stops"), search the lockfile, and find
that the installed data library already has a debounced query option, or that
the utility library in `package.json` exports `debounce`. Use it. If nothing is
installed, a ten-line hook is fine: say that nothing covered it.

**Request:** "Validate the sign-up form."

Wrong: a function with `if (!email.includes('@'))` and a regex for the password.

Right: `zod` is in `package.json` and `src/` already has schemas. Write a schema
next to the others and use the form library's resolver for it.

**Request:** "Retry the request when it fails."

Wrong: add `p-retry` to `package.json`.

Right: the HTTP client already installed has a `retry` option. If it did not,
ask before adding a package: "Nothing installed retries requests. Add `p-retry`
(about 2 kB), or write a small loop with backoff?"

## 3. Read the documentation of the installed version

**Request:** "Preload the page when the user hovers the link."

Wrong: add `preload="hover"` from memory.

Right: open the router's `.d.ts` in `node_modules`, find the link options and
their accepted values for the installed version (for example `"intent"`), and
read the docs page on preloading for the recommended default.

**Request:** "Upgrade the form library and fix what breaks."

Wrong: fix each type error by guessing the new name.

Right: read the migration guide between the two majors first. It lists every
renamed option, and some changes do not raise a type error at all (a changed
default).

## 4. Write with the API, the way its docs show

**Request:** "Show prices in reais."

Wrong:

```ts
export const formatPrice = (value: number) => 'R$ ' + value.toFixed(2).replace('.', ',')
```

Right:

```ts
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const formatPrice = (value: number) => BRL.format(value)
```

The hand version gets thousands separators and negative values wrong. `Intl`
gets both right, and the next locale is one argument away.

## 5. When writing it by hand is right

**Request:** "Parse '1.234,56' back into a number."

`Intl.NumberFormat` formats but does not parse, and no installed package does.
Write a small `parseBrl` with tests for thousands, cents and negatives, and say
in the report that nothing installed covered parsing.

## 6. Report what you read

```
Docs read: @tanstack/react-router@1.x: Link options in its .d.ts, the "Preloading" guide
Used instead of hand code: wait until typing stops → the query library's debounce option
Written by hand: parseBrl, because Intl formats but does not parse
Not checked: the online changelog (no network); relied on CHANGELOG.md in node_modules
```
