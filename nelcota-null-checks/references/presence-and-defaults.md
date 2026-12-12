# Presence, defaults and API updates

## Preserve intent at the boundary

For a partial update, establish the wire format and what the storage adapter does with each field. Start with an existing value. Trace the submitted object, encoded payload, parsed output, write arguments and final read. A default at any of these steps can turn an omitted key into a write.

| Input | Read with `patch.retries` | Own key | Ordinary JSON object | [Retry example](../examples/retry-limit.mts) starting at 3 |
| --- | --- | --- | --- | --- |
| `{}` | `undefined` | No | `{}` | Keep 3 |
| `{ retries: undefined }` | `undefined` | Yes | `{}` | Reject before encoding |
| `{ retries: null }` | `null` | Yes | `{"retries":null}` | Clear the override |
| `{ retries: 0 }` | `0` | Yes | `{"retries":0}` | Disable retries |

These actions belong to this example. A different endpoint can require deletion, replacement, rejection or another explicit operation. Validate the container first. If own-key presence matters, check `Object.hasOwn(patch, "retries")` or the project's equivalent before extracting the value. An inherited key passes `in`. JSON also converts `undefined` array entries and non-finite numbers to `null`. Inspect the actual transport when a serializer overrides these defaults.

## Choose the condition

| Rule | Check |
| --- | --- |
| Only null or only undefined | `value === null` or `value === undefined` respectively |
| Either missing value | `value === null \|\| value === undefined`, or `value == null` for ordinary data where permitted |
| Empty or blank text | `value === ""` for exact emptiness, or `value.trim().length === 0` after confirming string type |
| Empty array, Map or Set | `.length === 0` for arrays, `.size === 0` for Map and Set after narrowing |
| Plain record with no own enumerable string keys | `Object.keys(value).length === 0` after validating the record shape |

An array with holes can have positive length and no present elements. Check the required item if the rule is about usable entries.

## Compare defaults

- `value || fallback` replaces every falsy value. `value ?? fallback` replaces null and undefined. `patch.retries ?? current` cancels a clear when null means clear.
- Destructuring and parameter defaults run on undefined, including ordinary omission. They preserve null. Neither preserves the distinction between an omitted key and an own key with undefined.
- `||=` and `??=` can invoke a setter and persist a change. Compare writes and getter calls before replacing them. Keep lazy fallback evaluation and avoid evaluating a call twice.

## Build a behavior matrix

Import `compareBehavior` and `display` from [behavior-matrix.mts](../examples/behavior-matrix.mts) into a local test or temporary probe. Use trusted synchronous functions and independent inputs. Return a snapshot of any observable effects along with the value. For example, test a proposed simplification with a lazy fallback.

```ts
import { compareBehavior, display, fallbackSamples } from "./examples/behavior-matrix.mts";

const rows = compareBehavior(
  fallbackSamples,
  (value) => (value === null || value === undefined ? 10 : value),
  (value) => value ?? 10,
);

display(rows);
```

Each row contains the label, both outcomes and a change flag. The helper compares returned and thrown values with deep strict equality. Test object identity or reference reuse explicitly when relevant. Extend the sample factories for domain values, malformed inputs and key presence. Never run application writes just to populate a matrix.
