---
name: nelcota-null-checks
description: Implement or review JavaScript and TypeScript field guards for missing, empty, falsy, or non-finite values, numeric text, and inclusive or exclusive bounds.
---

# Nelcota Null Checks

Establish the field contract from its types, schema, and callers. Distinguish omitted, cleared, blank, and invalid input. Check whether zero or false is meaningful and whether equality is allowed at each bound. Keep the project's validators, error precedence, and behavior outside the requested rule.

Narrow the type before using it. Return early when a check decides the outcome. Preserve short-circuiting and separate invalid input from a valid value outside the range.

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

- Use `Number.isNaN(value)` to detect `NaN` specifically. For a field that requires a finite number, use `typeof value === "number" && Number.isFinite(value)`. Add `Number.isInteger` or `Number.isSafeInteger` when the field requires that guarantee. Flag the global `isNaN` and `isFinite` for nonnumeric input. They coerce first, so `isNaN("")` is `false` and `isFinite(null)` is `true`.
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

The [quantity parser](examples/quantity-update.mts) accepts decimal text in `(0, 100]`. These cases distinguish its contract from ordinary numeric coercion.

| Input | Result and reason |
| --- | --- |
| `undefined` or `null` | Leave unchanged or clear, respectively |
| `0`, `false`, `" "`, `"12px"`, `"1e2"` | Wrong type, blank, or unsupported syntax |
| `"0.000"`, `"-0.01"`, `"9".repeat(400)` | Outside the range, checked before conversion |
| `"100.000000000000001"` | Above 100 even though conversion rounds it to 100 |
| `"0." + "0".repeat(323) + "1"` | Positive but converts to zero, reported as lost precision |
| `"0.01"`, `" 100 "`, `"+0100.000"` | Set the parsed value |

Keep the decimal representation if the caller needs the exact fractional digits after validation.

## Verify the changed rule

Exercise the cases that distinguish the intended behavior. For presence and emptiness, check `null`, `undefined`, `""`, whitespace, `0`, `false`, and empty or populated collections as applicable. For bounds, check each endpoint and values just inside and outside it. Include `NaN`, infinities, and numeric strings when runtime input can supply them. For a review, point to the guard and give a concrete value it handles incorrectly.
