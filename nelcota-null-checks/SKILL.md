---
name: nelcota-null-checks
description: Audit, fix or simplify JavaScript and TypeScript null checks, optional chains, defaults, falsy guards, coercion and numeric bounds. Use for missing or empty fields in API updates, React rendering and runtime schemas, or to compare behavior before and after a guard change.
---

# Nelcota Null Checks

Trace the input from its caller through validation, defaults and serialization to the observable result. Find the first step that merges states the contract distinguishes. Derive the intended behavior from tests, schemas and consumers. Preserve unrelated behavior and error precedence.

## Choose the requested mode

| Mode | Work | Completion check |
| --- | --- | --- |
| **Audit** | Review without editing. For each confirmed issue give the location, a reachable input, actual and expected outcomes, and the smallest correction. | Separate confirmed bugs, intentional behavior and unresolved questions. State coverage even if there are no findings. |
| **Fix** | Reproduce the defect, add a regression case, then correct the earliest responsible guard using the project's validator or convention. | Show the failure before the change and the passing result after it. Explain every intended difference in the matrix. |
| **Simplify** | Remove redundant checks or unreachable branches only when the contract, control flow and runtime inputs justify it. | Require equivalent outcomes, evaluation counts and side effects. Keep the guard if equivalence is uncertain. Report unrelated bugs separately. |

Follow the user's scope. A review request defaults to Audit. For a new validator, use the requested contract as the expected result. If intent is ambiguous, preserve the disputed behavior and identify the missing decision.

## Select the relevant checks

- [Presence, defaults and API updates](references/presence-and-defaults.md) covers omitted keys, explicit `undefined`, `null`, empty values, `||`, `??` and destructuring.
- [TypeScript and lookups](references/typescript.md) covers optional chains, assertions, arrays, records, control flow, redundant checks and compiler settings.
- [Coercion](references/coercion.md) covers truthiness, implicit conversions and parsing. For limits, integer precision or numeric text, use [numeric validation](references/numeric-validation.md).
- [React and JSX](references/react.md) covers numeric children, initial state and controlled inputs. [Runtime schemas](references/schemas.md) covers Zod presence, defaults and transforms.

## Gather evidence

For multiple files or uncertain types, use the optional [read-only scanner](references/scanner.md). Treat each match as a lead. Check whether the input is reachable and whether the observed result violates the contract. A type assertion cannot validate runtime input.

Before proposing a replacement, compare representative inputs and outcomes side by side. Include a normal control and the cases that distinguish the two rules. For a patch, start with a nonempty stored value and compare omission, explicit `undefined`, `null` and a valid falsy value. For bounds, include the endpoints and nearby values. Include error paths and side effects. A change from `||` to `??` can preserve both a valid zero and an invalid `NaN`.

Run the relevant example from this folder with Node 26. Use [the matrix helper](examples/behavior-matrix.mts) for synchronous examples with fresh inputs, or the project's test harness for actual writes, async outcomes and UI state. Label predicted outcomes separately from measured results.

```sh
node examples/behavior-matrix.mts
node scripts/audit.mts --json examples/behavior-matrix.mts
```
