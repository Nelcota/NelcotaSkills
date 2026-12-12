# Runtime schemas and API contracts

Use the project's installed validator, version and parsing entry point. Compare raw input, parsed output, emitted keys and persistence behavior. For a partial update, ensure the create schema's defaults do not accidentally overwrite an omitted field.

## Zod example

For a boolean field with no other transforms, these are the cases to probe in a Zod 4 object schema.

| Field schema | Omitted | Own undefined | Null | False |
| --- | --- | --- | --- | --- |
| `z.boolean().optional()` | Omitted | Retain undefined | Reject | Keep |
| `z.boolean().nullable()` | Reject | Reject | Keep | Keep |
| `z.boolean().nullish()` | Omitted | Retain undefined | Keep | Keep |
| `z.boolean().nullable().default(true)` | true | true | Keep | Keep |

```ts
const patch = z.object({ enabled: z.boolean().nullish() });

for (const input of [
  {},
  { enabled: undefined },
  { enabled: null },
  { enabled: false },
  { enabled: "false" },
]) {
  const result = patch.safeParse(input);
  if (result.success) {
    console.log(Object.hasOwn(result.data, "enabled"), result.data.enabled);
  } else {
    console.log(result.error.issues.map((issue) => issue.path));
  }
}
```

Use synthetic inputs. If explicit undefined is invalid, check own-key presence before a default or JSON encoding removes the evidence. Verify the difference between input and output types when coercion, preprocessing, defaults, catches or transforms run. Check nested objects separately from their fields.

## Test conversions

`z.coerce.boolean()` treats the nonempty string `"false"` as true. `z.coerce.number()` can convert null or blanks to zero. Validate the allowed tokens or grammar before conversion when those values have different meanings. Compare malformed and absent inputs, inspect the expected issue path and confirm a rejected patch produced no write. Repeat with the actual schema chain because wrapper order can change outcomes.
