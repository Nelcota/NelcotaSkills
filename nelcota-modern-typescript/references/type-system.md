# Modern Type System

## Contents
1. `satisfies` and literal inference
2. `as const` and unions
3. Discriminated unions and exhaustiveness
4. `const` type parameters
5. `NoInfer`
6. Inferred type predicates and `asserts`
7. Branded types
8. Template literal types
9. Derive types from their source
10. `unknown`, narrowing, and `Error.isError`
11. Useful utility types
12. Patterns to avoid

---

## 1. `satisfies`

Checks that a value conforms to a type while preserving its inferred literal type. The [checked route registry](../examples/routes.mts) keeps `RouteName` as `"home" | "admin"` and the admin path as `"/admin"`. A direct annotation with `Record<string, Route>` widens the registry's keys to `string`.

Reserve `as` for cases that cannot be expressed through the type system, and explain why. A double assertion such as `as unknown as X` signals a possible modeling problem.

## 2. Named values without enums

`enum` emits runtime code and is incompatible with type stripping and `erasableSyntaxOnly`. Numeric enums also have different semantics from literal unions.

```ts
// Use the object as the source of truth.
export const OrderStatus = {
  Pending: "pending",
  Paid: "paid",
  Shipped: "shipped",
} as const;
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];
// "pending" | "paid" | "shipped"

// Use just the union when you need neither iteration nor named members.
type Theme = "light" | "dark" | "system";

// Derive an iterable list.
const ALL_STATUSES = Object.values(OrderStatus);
```

## 3. Discriminated unions and exhaustiveness

Make impossible states unrepresentable. In the [checked state renderer](../examples/remote-data.mts), `data` exists in the success branch and `error` exists in the error branch. Adding a new status makes the call to `assertNever` fail type-checking until the renderer handles it.

Also enable the typescript-eslint `switch-exhaustiveness-check` rule.

## 4. `const` type parameters

Infers literals without requiring `as const` at the call site.

```ts
function defineRoles<const T extends readonly string[]>(roles: T): T {
  return roles;
}
const roles = defineRoles(["admin", "editor"]); // readonly ["admin", "editor"]
```

## 5. `NoInfer`

Prevents the parameter from contributing to generic type inference.

```ts
function createMachine<S extends string>(states: S[], initial: NoInfer<S>) {}

createMachine(["idle", "running"], "idle");    // ✅
createMachine(["idle", "running"], "stopped"); // Expected type error.
```

## 6. Inferred type predicates and `asserts`

TS 5.5 and later infer predicates from functions such as `x => x !== undefined`. Use the inferred predicate where it expresses the intended narrowing.

```ts
const ids = [1, undefined, 3].filter((x) => x !== undefined); // number[]
```

Validate and narrow in one step.

```ts
function assertDefined<T>(v: T, msg = "Missing value"): asserts v is NonNullable<T> {
  if (v == null) throw new Error(msg);
}
```

## 7. Branded types

Prevent accidental interchange of IDs or units with the same primitive type.

```ts
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

type UserId = Brand<string, "UserId">;
type OrderId = Brand<string, "OrderId">;
type Cents = Brand<number, "Cents">;

// Apply the brand at the boundary, after validation.
const UserId = (raw: string): UserId => {
  if (!/^usr_[a-z0-9]{12}$/.test(raw)) throw new Error("Invalid UserId");
  return raw as UserId; // Assert the brand after validating it.
};

function getOrder(id: OrderId) {}
getOrder(UserId("usr_abc123def456")); // Expected type error.
```

Schema libraries can create brands directly through `z.string().brand<"UserId">()` or Valibot's `v.brand()`.

## 8. Template literal types

```ts
type EventName = `${"user" | "order"}:${"created" | "deleted"}`;
type CssVar = `--${string}`;
type Getter<K extends string> = `get${Capitalize<K>}`;
```

Useful for event names, i18n keys, and typed routes.

## 9. Derive types from their source

Keep one source of truth and derive the dependent types.

```ts
const schema = z.object({ id: z.uuid(), email: z.email(), role: z.enum(["admin", "user"]) });
type User = z.infer<typeof schema>;

type UserPatch = Partial<Omit<User, "id">>;
type Role = User["role"];

const handlers = { create, update, remove } as const;
type Action = keyof typeof handlers;
type Result<A extends Action> = Awaited<ReturnType<(typeof handlers)[A]>>;
```

## 10. `unknown`, narrowing, and errors

```ts
try {
  await save();
} catch (e) {                 // e: unknown with useUnknownInCatchVariables in strict mode
  if (Error.isError(e)) {     // ES2026: recognizes errors across realms.
    logger.error(e.message, { cause: e.cause });
  }
  throw new Error("Failed to save the order", { cause: e });
}
```

`Error.isError` needs `lib: esnext` on TS 7.0 or `es2026` on TS 7.1+. With `lib: es2025`, as in the profiles for TS 7.0, use `e instanceof Error`.

Narrow with `in`, `typeof`, `instanceof`, discriminants, `Array.isArray`, or predicates. TS 5.4 and later preserve narrowing in closures after the last assignment. TS 5.5 and later narrow `obj[key]` when `key` is constant.

## 11. Useful utility types

- Built in: `Partial`, `Required`, `Readonly`, `Pick`, `Omit`, `Record`, `Exclude`, `Extract`, `NonNullable`, `ReturnType`, `Parameters`, `Awaited`, and `NoInfer`.
- For complex types, consider `type-fest` for `DeepPartial`, `Simplify`, `SetRequired`, and `Tagged`.
- `Simplify<T>` (`{ [K in keyof T]: T[K] } & {}`) makes intersections easier to read in editor hover text.

## 12. Patterns to avoid

- Treat implicit `any` from `JSON.parse` and `res.json()` as `unknown` and validate it.
- Use concrete signatures, `object`, `Record<string, unknown>`, or `unknown` for cases where `Function`, `Object`, or `{}` would be too broad.
- Handle null and undefined explicitly before using the value.
- Use a union or generic when it can express the same API as overloads.
- Simplify complex conditional types if they make the public type hard to read.
- Organize types in modules.
- Keep `declare global` declarations in a central `env.d.ts` or `global.d.ts`.
