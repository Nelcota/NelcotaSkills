---
name: nelcota-null-checks
description: Implement or review JavaScript and TypeScript checks for null, undefined, empty or blank values, NaN, and numeric limits. Use for null checks, empty checks, greater-than or less-than conditions, and guards that may reject valid zero or false values.
---

# Nelcota Null Checks

Read the field's types, schema, and callers to establish which values it accepts, what counts as missing or empty, and whether each bound includes equality. Reuse the project's validators and error handling. Keep changes to existing behavior tied to the requested rule.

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

- Use `Number.isNaN(value)` to detect `NaN` specifically. For a field that requires a finite number, use `typeof value === "number" && Number.isFinite(value)`. Add `Number.isInteger` or `Number.isSafeInteger` when the field requires that guarantee.
- Check numeric type and validity before comparing bounds. Both comparisons in `value < min || value > max` evaluate to `false` for `NaN`, so that guard alone accepts it. When bounds come from runtime input, validate both and reject inverted bounds before checking the value. Equal endpoints allow a single value when both ends are inclusive. An exclusive endpoint makes that interval empty.
- Parse strings only when the field accepts numeric text. Check for blanks first because `Number("")` and `Number(" ")` both return `0`. Validate the whole string against the accepted format before converting it. A prefix parser such as `Number.parseFloat("12px")` returns `12` even when the field requires a unitless value. When decimal bounds must be exact, use the project’s decimal type or validated minor units.

| Accepted values | Acceptance check | Rejection check after number validation |
| --- | --- | --- |
| Strictly greater than `min` | `value > min` | `value <= min` |
| At least `min` | `value >= min` | `value < min` |
| Strictly less than `max` | `value < max` | `value >= max` |
| At most `max` | `value <= max` | `value > max` |

A finite or range check also rejects some numbers. If you extract one into a helper, keep its result `boolean` or return a validation result. A `value is number` predicate would incorrectly exclude all numbers from the false branch.

## Optional quantity update

For this update, `undefined` leaves the quantity unchanged and `null` clears it. A supplied quantity must be decimal text. The parsed number must be `> 0` and `<= 100`. Keep the validation outcomes distinct so the caller can apply the update or show the relevant field error. A field that allows `0` or `false` should preserve those values according to its own contract.

```ts
type QuantityUpdate =
  | { kind: "unchanged" }
  | { kind: "clear" }
  | { kind: "invalid"; reason: "type" | "blank" | "format" | "range" }
  | { kind: "set"; quantity: number };

function parseQuantityUpdate(input: unknown): QuantityUpdate {
  if (input === undefined) {
    return { kind: "unchanged" };
  }

  if (input === null) {
    return { kind: "clear" };
  }

  if (typeof input !== "string") {
    return { kind: "invalid", reason: "type" };
  }

  const text = input.trim();

  if (text === "") {
    return { kind: "invalid", reason: "blank" };
  }

  if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) {
    return { kind: "invalid", reason: "format" };
  }

  const quantity = Number(text);

  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100) {
    return { kind: "invalid", reason: "range" };
  }

  return { kind: "set", quantity };
}
```

| Input | Outcome |
| --- | --- |
| `undefined` | Leave unchanged |
| `null` | Clear |
| `0`, `false` | Reject the type |
| `""`, `" "` | Reject as blank |
| `"12abc"`, `"Infinity"`, `"NaN"`, `"1e2"` | Reject the format |
| `"-0.01"`, `"0"`, `"100.01"` | Reject because the value is outside the interval |
| `"0.01"`, `"99.99"`, `" 100 "` | Set the parsed quantity |

## Verify the changed rule

Exercise the cases that distinguish the intended behavior. For presence and emptiness, check `null`, `undefined`, `""`, whitespace, `0`, `false`, and empty or populated collections as applicable. For bounds, check each endpoint and values just inside and outside it. Include `NaN`, infinities, and numeric strings when runtime input can supply them. For a review, point to the guard and give a concrete value it handles incorrectly.
