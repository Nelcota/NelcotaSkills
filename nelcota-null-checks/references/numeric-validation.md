# Numeric validation

## Validate before comparing

Use `Number.isNaN(value)` to detect NaN specifically. For a finite number require `typeof value === "number" && Number.isFinite(value)`. Add integer or safe-integer constraints when required. Both `NaN < min` and `NaN > max` are false, so rejecting only an out-of-range value lets NaN through.

Validate dynamic endpoints and reject inverted bounds. Equal endpoints allow one value when both ends are inclusive. An exclusive endpoint makes that interval empty. For integers, check that any allowed integer exists. Keep malformed inputs distinct from well-formed values outside the range.

| Accepted | Acceptance | Rejection after validation |
| --- | --- | --- |
| Greater than min | `value > min` | `value <= min` |
| At least min | `value >= min` | `value < min` |
| Less than max | `value < max` | `value >= max` |
| At most max | `value <= max` | `value > max` |

Test both endpoints and values just inside and outside at the domain's scale. Include zero, negative values, NaN, infinities and numeric strings when reachable.

## Preserve the decimal contract

Parse strings only where allowed. Decide how to handle surrounding whitespace, signs, decimal separators, exponents and units. Check for blank text and validate the complete grammar before converting. For an exact decimal bound, compare the original digits or use the project's decimal validator before conversion. With a fixed scale, parse into integer units without first rounding through a floating-point value. Check the returned representation too.

The [quantity parser](../examples/quantity-update.mts) accepts decimal text in `(0, 100]`. At this value boundary undefined means unchanged and null means clear.

| Input | Outcome |
| --- | --- |
| `0`, `false`, `" "`, `"12px"`, `"1e2"` | Wrong type, blank or unsupported format |
| `"0.000"`, `"-0.01"`, `"9".repeat(400)` | Outside the range |
| `"100.000000000000001"` | Above the exact bound despite rounding to 100 |
| `"0." + "0".repeat(323) + "1"` | Positive but converts to zero, reported as lost precision |
| `"0.01"`, `" 100 "`, `"+0100.000"` | Set the parsed quantity |

Other accepted fractions can round. Keep a decimal representation when exact digits must survive.
