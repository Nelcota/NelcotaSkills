# Type modeling and inference

## Check a value or expose a contract

Use an annotation to publish a deliberately stable surface. Use [`satisfies`](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html#the-satisfies-operator) (TS 4.9+) to check compatibility while retaining the expression's inferred shape. Contextual typing still matters. A mutable string property can widen to `string`. The [route registry](../examples/routes.mts) uses `as const` to retain exact values and `keyof typeof routes` to derive the keys.

```ts
const mutable = { mode: "fast" } satisfies { mode: string };
mutable.mode = "slow";

type Role = "reader" | "editor";
const permissions = {
  reader: ["read"],
  editor: ["read", "write"],
} as const satisfies Record<Role, readonly string[]>;

type Action = (typeof permissions)[Role][number];
```

Use `Record<Role, …>` for a required finite set. `Record<string, …>` allows arbitrary names and does not enforce a list of required keys. Extra properties can pass through variables even when a fresh literal would fail. `as const` and `Readonly<T>` do not freeze objects at runtime.

## Model alternatives and narrow safely

The [state renderer](../examples/remote-data.mts) checks the residual type with `never`. Adding a variant should break the switch until handled. The `error?: never` on success also rejects an existing variable carrying an error. With `exactOptionalPropertyTypes` on, it rules out explicit `error: undefined` too. If refreshing with stale data is legitimate, model it as a distinct case.

A discriminated union checks known shapes at compile time. Parse untrusted states first. Avoid serializing the entire value in an exhaustiveness failure, since it could include sensitive fields or circular references.

- With `strictNullChecks`, narrow missing values before use. Check `value == null` for both nullish cases when the project permits loose equality. Truthiness also excludes `0`, `false` and `""`.
- `noUncheckedIndexedAccess` exposes possible misses for open dictionaries and array indices. Handle the miss, iterate over elements or express a nonempty collection as a tuple when guaranteed.
- `in` checks inherited properties too. For an own-key contract, check ownership and validate the value. Avoid a non-null assertion or double cast as a substitute for evidence.

## Inference at call sites

A `const` type parameter (TS 5.0+) preserves inline literals with a compatible readonly constraint. It cannot recover precision already lost in a variable. `NoInfer` (TS 5.4+) lets one argument supply the candidates and another consume them.

```ts
function initialState<const S extends readonly string[]>(
  states: S,
  initial: NoInfer<S[number]>,
): S[number] {
  if (!states.includes(initial)) throw new RangeError("Unknown state");
  return initial;
}

const state = initialState(["idle", "running"], "idle");
// state has type "idle" | "running"
```

In a type test, pass `"stopped"` and check for a diagnostic on that argument. An already widened `string[]` still needs the runtime check. Use a generic when it preserves a relationship between inputs and outputs. Prefer a simple union for alternatives sharing the same return type. Keep overloads when callers depend on correlated signatures.

## Predicates and assertions

TS 5.5+ can infer a type predicate from a single explicit refinement. A predicate promises both outcomes. For example, a guard claiming `x is number` based on a positive-number check incorrectly excludes negative numbers from the false branch. Split the type check from the business condition.

```ts
const ids = [0, undefined, 3].filter((x) => x !== undefined);

function assertDefined<T>(value: T): asserts value is NonNullable<T> {
  if (value === undefined || value === null) throw new Error("Missing value");
}
```

Test both branches of handwritten guards. The compiler trusts an explicit predicate and an assertion signature. Capture a narrowed property in a local before a callback if mutation could invalidate the refinement.

## Derive domain types

Use `typeof`, `keyof`, indexed access and `Awaited<ReturnType<typeof fn>>` for contracts owned by a value. A patch such as `Partial<Pick<User, "name" | "email">>` describes allowed updates statically. Validate actual update keys at the boundary. Template literal types such as `` `${"order" | "user"}:${"created" | "deleted"}` `` produce all combinations. Use a union of specific strings if only some pairs are valid.

A brand can prevent mixing IDs with the same representation. Validate before applying it and keep the assertion inside the constructor.

```ts
declare const userId: unique symbol;
type UserId = string & { readonly [userId]: true };

function parseUserId(value: unknown): UserId {
  if (typeof value !== "string" || !/^usr_[a-z0-9]{12}$/.test(value)) {
    throw new Error("Invalid user ID");
  }
  return value as UserId;
}
```

A schema brand needs the same format check. A plain branded string schema accepts any string. Revalidate after deserialization.

## Errors and public APIs

Catch as `unknown`. Narrow with `instanceof Error` for same-realm errors. For cross-realm errors, use `Error.isError` only where the [compiler declarations and runtime](compatibility.md) support it. Preserve the original failure with `cause` when adding context. A rejected promise can carry any value.

Review the emitted declaration of a public API. Check that consumers can name its types without internal paths or private dependencies. Replace broad `Function` with a concrete call signature. `object` excludes primitives, `{}` accepts any non-nullish value under strict null checking, and `Record<string, unknown>` describes string indexing. Choose the constraint the implementation actually uses.
