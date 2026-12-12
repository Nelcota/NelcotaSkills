# TypeScript, lookups and simplification

## Follow the access

| Expression | Failure to probe | Decision |
| --- | --- | --- |
| `user?.profile.name` | A present user with a missing profile throws | Use `user?.profile?.name` when both absences should yield undefined. Otherwise report a required-profile error at the boundary. |
| `(user?.profile).name` | Parentheses end short-circuiting | Preserve the continuous chain where absence is allowed. |
| `service?.save()` | The service exists but its method is missing | A method can use `save?.()` when optional. Verify required work actually runs. Even an optional call throws for a present non-function. |
| `items[i].id`, `items.at(-1).id`, `items.find(match).id` | Out-of-range index, hole, empty array or no match | Capture the lookup once. Handle the miss or establish a checked invariant before accessing the property. |
| `byId[key]` or `map.get(key)` | Missing key versus a stored undefined | Use an own-key check or `map.has(key)` if those states differ. A record type alone cannot guarantee runtime membership for arbitrary keys. |

Optional chaining does not protect later arithmetic. If `order?.total` is undefined, division can yield NaN. Decide if an absent order is pending, an error or a genuine zero. Check that optional calls do not turn required work into silent success.

## Assertions and flow

- Trace `value!`, `value as T`, double assertions and definite assignment back to a runtime guarantee. Prefer a discriminated union, checked local value or an existing assertion function that actually throws on failure. Inspect the false branch of type predicates. A finite-number test rejects some numbers, so a general `value is number` predicate is unsound for that test.
- For `if (x == null) return` followed by `if (x === null) ...`, verify the same binding dominates the second guard on every path. Preserve error order and short-circuiting. A second check of a getter, mutable reference, indexed expression or value read after an await may observe a different result.
- Before removing a redundant fallback, check untyped callers, deserialized data and inaccurate return types. For `read() == null ? fallback : read()`, a change to `read() ?? fallback` also changes evaluation count. Include calls, thrown errors and writes in the comparison.

## Inspect the effective project

Use the owning config, including extends and overrides. For a project build, compare the scanner's settings to the project's compiler output, for example `tsc --showConfig -p path/to/tsconfig.json` with the local compiler. An inferred project does not establish CI settings.

| Option | What it changes | Probe |
| --- | --- | --- |
| `strictNullChecks` | Separates missing values in types. An explicit setting overrides `strict`. | Read a nullable value without narrowing. With this off, avoid trusting apparent non-nullability. |
| `noUncheckedIndexedAccess` | Adds possible undefined to unchecked array and index-signature reads under strict null checking. | Compare a dynamic key with an explicitly declared key or known tuple slot. |
| `exactOptionalPropertyTypes` | Under strict null checking, `name?: string` permits omission but excludes writing explicit undefined unless declared. | Check assignment of `{ name: undefined }` and separately read a missing name. Reads can still yield undefined. |

Report disabled settings and their concrete impact on the selected code. Treat enabling options across a project as a separate migration unless requested. Check compilation and boundary behavior independently.
