# Truthiness and conversion

Decide whether the field accepts raw numbers, decimal text, boolean tokens or another representation. Inspect values before conversion. A schema, HTML control, parameter parser or JSON encoder may have changed the input already.

| Expression | Result | Review question |
| --- | --- | --- |
| `!value`, `Boolean(value)` or `.filter(Boolean)` | Groups 0, -0, 0n, false, empty string, NaN, null and undefined | Should a present falsy value survive? For ordinary data, `values.filter(v => v != null)` removes only missing values. |
| `Boolean("false")`, `Boolean("0")` | true | Which tokens and case variants does the protocol actually accept? Parse accepted true and false tokens explicitly and reject unknown ones. |
| `Number(null)`, `Number("")`, `+" "`, `Number(false)` | 0 | Is this a valid zero or missing, blank or malformed input? |
| `Number(undefined)` | NaN | Can NaN reach a comparison or a displayed total? |
| `isFinite(null)`, `isNaN("")` | true, false | These globals coerce first. For number-only fields, use the Number methods after narrowing. |
| `"10" < "2"`, `"2" + 1` | true, `"21"` | Two strings compare lexicographically. Addition may concatenate. Normalize the accepted representation first. |
| `Number.parseFloat("12px")` | 12 | A prefix parser accepts trailing junk. Require a complete match for unitless input. |

An empty array or object is truthy. A truthiness check cannot establish its contents. When raw input is unknown, guard the accepted type before calling its methods or coercing it. Objects can have custom conversion behavior. Use [numeric validation](numeric-validation.md) when the accepted range or precision matters.
