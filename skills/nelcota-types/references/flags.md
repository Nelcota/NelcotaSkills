# Strict flags

`flags` checks the project again with each recommended flag the project leaves
off, and counts the errors each one raises. The numbers are for the user: a
flag is turned on only when they ask, and as its own change. The exception is
`strictNullChecks` or `noImplicitAny` at `+0` once the findings are fixed:
nothing is left to adopt, so turn it on in the same change and say so.

```
TypeScript 7.0.2 · 0 type error(s) now
  noUncheckedIndexedAccess: +37 error(s) in 12 file(s) · catches array[i] and record[key] read as present when they can be missing
  exactOptionalPropertyTypes: +4 error(s) in 3 file(s) · catches `{ name: undefined }` passed where name may only be absent
```

## The flags

| Flag | What it catches | Usual fix for its errors |
|---|---|---|
| `strictNullChecks` | null and undefined reaching code that does not expect them | handle the missing case where it is produced |
| `noImplicitAny` | values with no type that silently become any | annotate parameters; check input at the boundary |
| `useUnknownInCatchVariables` | `catch (error)` used as an Error without checking | `error instanceof Error ? error.message : String(error)` |
| `noUncheckedIndexedAccess` | `array[i]` and `record[key]` read as present | `const first = items[0]; if (first === undefined) …`, or `for…of`, `.at()`, `.find()` with a check |
| `exactOptionalPropertyTypes` | `{ name: undefined }` where `name` may only be absent | leave the key out, or allow `undefined` in the type when it is a real value |
| `noImplicitOverride` | a method that stops overriding after a rename | `override` on each method that overrides |
| `noFallthroughCasesInSwitch` | a case that runs into the next by accident | `break` or `return` at the end of each case |
| `noImplicitReturns` | a path through a function that returns nothing | return on every path, or make the gap explicit |

`strict: true` turns on the first three and several more; the audit reads each
flag after `strict` and `extends` resolve, so an explicit `false` counts as off.

## Turning one on

1. One flag per change. Each raises its own kind of error, and a reviewer can
   check one kind at a time.
2. Start with the flag that costs least and catches most. With
   `strictNullChecks` off, start there: it changes what every other type means.
3. Fix the errors at their cause, by the same rules as the audit: no `!`, no
   `as`, no `// @ts-expect-error` to make the count reach zero. When a flag
   raises hundreds of errors, ask the user before fixing them all in one
   change; on a large codebase it can go folder by folder through a second
   tsconfig that extends the first and turns the flag on for the folders done.
4. Run the project's tsc and tests, then the audit and `compare`: the type
   errors must be back to the baseline and no finding new.
