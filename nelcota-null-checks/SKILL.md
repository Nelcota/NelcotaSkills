---
name: nelcota-null-checks
description: Implement or review JavaScript and TypeScript validation guards for missing or empty input, NaN, and numeric bounds. Use when defining what a field accepts, including whether zero or false is valid and whether bounds include their endpoints.
---

# Nelcota Null Checks

Read the field's types, schema, and callers to establish which values it accepts, what counts as missing or empty, and whether each bound includes equality. Reuse the project's validators and error handling. For schema validation of a whole payload at a runtime boundary, use `nelcota-modern-typescript`. Keep changes to existing behavior tied to the requested rule.

## Return early from validation guards

Return as soon as a check determines the outcome. Handle missing values first and narrow the type before using it. Validate numeric input before comparing bounds, using its exact representation when the contract requires it. Group checks that express the same rule and return the successful result at the end. When refactoring existing validation, preserve which result or error takes precedence.

## Missing and empty values

| Rule | Check |
| --- | --- |
| `null` only | `value === null` |
| `undefined` only | `value === undefined` |
| Either `null` or `undefined` | `value === null \|\| value === undefined`, or `value == null` where the project allows this idiom for ordinary data |
| Empty string | `value === ""` |
| Empty or whitespace-only string | `value.trim().length === 0` after checking the type |
| Empty array or collection | `.length === 0` for arrays and `.size === 0` for `Map` and `Set`, after establishing the type |
| Plain record with no own enumerable string keys | `Object.keys(value).length === 0` after establishing that the value is a plain record |

Use truthiness when the rule genuinely groups every falsy value. A guard like `!value` also matches `0`, `false`, `""`, and `NaN`. Use `??` for a fallback that preserves existing `0`, `false`, and `""`. When an omitted property and an explicitly supplied `undefined` have different meanings, narrow the input to a non-null object first. Then check property presence with `Object.hasOwn` or the project's equivalent before checking its value.

## Numbers and bounds

- Use `Number.isNaN(value)` to detect `NaN` specifically. For a field that requires a finite number, use `typeof value === "number" && Number.isFinite(value)`. Add `Number.isInteger` or `Number.isSafeInteger` when the field requires that guarantee. Flag the global `isNaN` and `isFinite` when the input may not be a number: they coerce first, so `isNaN("")` is `false` and `isFinite(null)` is `true`.
- Check numeric type and validity before comparing bounds. Both comparisons in `value < min || value > max` evaluate to `false` for `NaN`, so that guard alone accepts it. When bounds come from runtime input, validate both and reject inverted bounds before checking the value. Equal endpoints allow a single value when both ends are inclusive. An exclusive endpoint makes that interval empty.
- Parse strings only when the field accepts numeric text. Check for blanks first because `Number("")` and `Number(" ")` both return `0`. Validate the whole string against the accepted format before converting it. A prefix parser such as `Number.parseFloat("12px")` returns `12` even when the field requires a unitless value.
- When a bound applies to the exact decimal input, compare it before converting the full value to `number`. Use integer units for a fixed decimal scale or the project's decimal validator for more general comparisons. Check representability when the returned type is `number`.

| Accepted values | Acceptance check | Rejection check after number validation |
| --- | --- | --- |
| Strictly greater than `min` | `value > min` | `value <= min` |
| At least `min` | `value >= min` | `value < min` |
| Strictly less than `max` | `value < max` | `value >= max` |
| At most `max` | `value <= max` | `value > max` |

A finite or range check also rejects some numbers. If you extract one into a helper, keep its result `boolean` or return a validation result. A `value is number` predicate would incorrectly exclude all numbers from the false branch.

## Optional quantity update

In the [optional quantity example](examples/quantity-update.mts), `undefined` leaves the quantity unchanged and `null` clears it. A supplied quantity must be decimal text in the interval `(0, 100]`. The parser compares the exact text with both bounds before converting the full value. Signed negative text and text with only zero digits are outside the interval. After removing the sign and leading zeros, a whole part longer than three digits exceeds 100, so very long text is rejected as out of range without overflowing to infinity. The upper bound is an integer, so the parser can then compare the whole part and reject a nonzero fraction when that part equals 100. Finally it converts the validated text to a `number`. Positive text that converts to zero is inside the interval but cannot be represented, so it is rejected with a separate precision reason. If the caller needs the exact fractional digits after validation, keep the decimal representation. A field that allows `0` or `false` should preserve those values according to its own contract.

| Input | Outcome |
| --- | --- |
| `undefined` | Leave unchanged |
| `null` | Clear |
| `0`, `false` | Reject the type |
| `""`, `" "` | Reject as blank |
| `"12abc"`, `"Infinity"`, `"NaN"`, `"1e2"` | Reject the format |
| `"-0.01"`, `"-" + "9".repeat(400)`, `"0"`, `"0.000"`, `"100.01"`, `"100.000000000000001"`, `"1000"`, `"9".repeat(400)` | Reject because the value is outside the interval |
| `"0." + "0".repeat(323) + "1"` | Reject because the value is in range but converts to zero |
| `"0.01"`, `"99.99"`, `" 100 "`, `"+0100.000"` | Set the parsed quantity |

## Verify the changed rule

Exercise the cases that distinguish the intended behavior. For presence and emptiness, check `null`, `undefined`, `""`, whitespace, `0`, `false`, and empty or populated collections as applicable. For bounds, check each endpoint and values just inside and outside it. Include `NaN`, infinities, and numeric strings when runtime input can supply them. For a review, point to the guard and give a concrete value it handles incorrectly.
