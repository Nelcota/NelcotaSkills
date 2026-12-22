# Rules

Every rule asks the project's own type checker, never a pattern over the text
(except the two comment rules). Each section says what is measured, what is
left alone on purpose, the known false positives, and a fix.

## Contents

- [unchecked-any](#unchecked-any)
- [double-cast](#double-cast)
- [narrowing-cast](#narrowing-cast)
- [generic-cast](#generic-cast)
- [non-exhaustive and default-swallows](#non-exhaustive-and-default-swallows)
- [ts-ignore and bare-expect-error](#ts-ignore-and-bare-expect-error)
- [strict-off](#strict-off)
- [non-null](#non-null)
- [explicit-any](#explicit-any)
- [any-inferred](#any-inferred)

## unchecked-any

**Measured:** a call whose result is `any`, or a `Promise` of `any`
(`res.json()`, `JSON.parse`, `require`, an untyped library), handed to a real
type: `as T` (including `Promise<any> as Promise<T>`), `satisfies T`,
`const x: T = …` (or a class field / default parameter), `x = …`, an object
property or array element with a typed context (`{ order: … }`, `[…]`),
`return …` in a function that declares its return type, or an argument where
the parameter has a type. The value is followed into the branches of `a ? b : c`,
`a || b` and `a ?? b`, and to the right side of `a && b`: in `return saved ?
JSON.parse(saved) : base` the call is reported. `x as T` where `x` is `unknown` (a caught error, a
value typed `unknown` on purpose) counts too. `root` is the call, so findings
that share it group.

**Left alone:** the value stays `any`, `unknown` or `Promise<unknown>`
(`console.log(JSON.parse(s))`, `const body: unknown = await res.json()`,
`const body: Promise<unknown> = res.json()`); the target is a type parameter
(that is `generic-cast`); `require('./logo.png')` and other asset files, which
are file handles by design.

**False positives:** a value checked by a function that does not narrow its
type (`assertOrder(value)` with no `asserts value is Order`). Give that function
a type predicate or an assertion signature, and the finding is right to go.

```ts
// before
const uncheckedOrders = (await res.json()) as Order[]

// after, with zod in the project
const parsedOrders = OrderList.parse(await res.json())

// after, with no schema library
const body: unknown = await res.json()
if (!isOrderList(body)) throw new Error('GET /api/orders: unexpected shape')
const orders = body
```

## double-cast

**Measured:** `x as unknown as T` or `x as any as T`: the outer cast of a chain
whose inner cast goes to `unknown` or `any`. Only the outer one reports.

**Fix:** remove the middle step and read the error the compiler gives for the
direct cast: it says why the types do not fit. Fix the type where the value is
made, convert the value (map the fields), or check it.

## narrowing-cast

**Measured:** `x as T` where the type of `x` is not assignable to `T`: the cast
says more than the compiler knows. A cast that only widens (`order as { id:
string }`), a literal cast to its union (`'open' as Status`) and `as const` are
left alone, and so is an object of CSS variables cast to a style type
(`{ '--gap': 4 } as CSSProperties`). For mixed CSSProperties objects, the
ordinary properties must also pass their contextual type checks.

**False positives:** a cast right after a check TypeScript cannot follow, such
as `key as keyof typeof obj` after `key in obj`. Still worth a guard
(`isKeyOf(obj, key)`), but low risk; leave it if the user prefers.

```ts
// before
const uncheckedValue = (event: Event) => (event.target as HTMLInputElement).value

// after
const inputValue = (event: Event) => {
  if (!(event.target instanceof HTMLInputElement)) return
  return event.target.value
}
// or, in a listener on the input itself: event.currentTarget.value
```

## generic-cast

**Measured:** a function, method or arrow function with a type parameter that
appears in none of its parameters, whose body makes that type out of something
unchecked: `as T` from `any`, `unknown` or a type that does not fit, or a
`return` of `any` where `T` is expected. `sites` lists every call that picks
the type with `<…>`, found through the checker's symbols, imports included.

**Left alone:** type parameters that a parameter carries (`<T>(value: T)`,
`<T>(url: string, check: (v: unknown) => v is T)`), and factories that only
build an empty container (`<T>() => ({ items: [] as T[] })`).

```ts
// before: the caller decides what the server sent
export const uncheckedJson = async <T>(url: string): Promise<T> => (await fetch(url)).json()
const uncheckedOrders = await uncheckedJson<Order[]>('/api/orders')

// after: the caller passes the check, T comes from it
export const fetchJson = async <T>(url: string, schema: { parse: (value: unknown) => T }) =>
  schema.parse(await (await fetch(url)).json())
const orders = await fetchJson('/api/orders', OrderList)
```

## non-exhaustive and default-swallows

**Measured:** a `switch` over a value whose type is a finite union of literals
(strings, numbers, booleans, enum members, null, undefined), when the cases do
not statically name every member. A non-literal or union-typed `case` expression
(such as a `string` variable) does not count as statically covering a member.
With no `default`, the missing members fall through: `non-exhaustive`. With a
`default`, they land there unnamed, and so will any member added later:
`default-swallows`. A `switch` over a plain `string` or `number` is left alone.

```ts
const unhandled = (value: never): never => {
  throw new Error(`unhandled: ${String(value)}`)
}

const statusLabel = (status: 'open' | 'paid' | 'shipped' | 'cancelled') => {
  switch (status) {
    case 'open':
      return 'Aberto'
    case 'paid':
      return 'Pago'
    case 'shipped':
      return 'Enviado'
    case 'cancelled':
      return 'Cancelado'
    default:
      return unhandled(status) // a new status fails the build here
  }
}
```

## ts-ignore and bare-expect-error

**Measured:** in real comments of the file (strings, template literals and
regex literals are skipped): `// @ts-ignore`, `// @ts-nocheck` (and their
`/* */` forms), and `@ts-expect-error` with nothing after it.

**Fix:** remove the comment and fix the error it hid; the project's tsc shows
it. If it must stay, `// @ts-expect-error <why>`: it fails once the error is
fixed, so it cannot outlive its reason.

## strict-off

**Measured:** the project's compiler options, as TypeScript resolved them
(`extends` included): `strictNullChecks` or `noImplicitAny` off. One finding, on
the tsconfig. Without `strictNullChecks` every type also holds `null` and
`undefined`; without `noImplicitAny` untyped values become `any` silently. From
TypeScript 6 on, `strict` is on when the tsconfig does not mention it.

**Fix:** fix the other findings, then measure with `flags`. At `+0` errors, turn
it on. Above 0 it is not a quick change: give the user the numbers and follow
[flags.md](flags.md).

## non-null

**Measured:** `value!` where the type of `value` includes `null` or
`undefined`. A `!` on a value that cannot be missing is left alone.

**Fix:** handle the missing case where it means something: an early return, a
default the product agrees with, or an error with a message. `arr[0]!` with
`noUncheckedIndexedAccess` is often a real bug (the empty list).

## explicit-any

**Measured:** every `any` keyword in the code: in an annotation, a generic
argument or `as any`.

**Fix:** the real type, or `unknown` narrowed where it is read. A callback
parameter that takes anything is `unknown`, not `any`.

## any-inferred

**Measured:** a variable with no annotation whose value is `any` (or a Promise
of `any`) from a call, straight or in a branch: `const data = await res.json()`,
`const data = saved ? JSON.parse(saved) : null`. Everything that
reads `data` is unchecked, so it is reported once, here, with the call as root.

**Fix:** the same as `unchecked-any`: check the value where it enters.
