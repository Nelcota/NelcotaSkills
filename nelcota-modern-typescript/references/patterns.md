# Application Patterns

## Contents
1. Boundary validation
2. Typed configuration and environment variables
3. Exceptions and `Result`
4. Domain modeling
5. Dependency injection without a framework
6. Asynchronous work
7. Resource management with `using`
8. Iterators and generators
9. Dates with `Temporal`
10. Native collections
11. Module organization
12. When to use classes

---

## 1. Boundary validation

Treat incoming data as `unknown` until it passes validation. Define the schema and derive the type from it. The [checked order request example](../examples/order-request.mts) uses Zod 4 to handle malformed JSON and invalid order data. Its save function receives only the validated order.

For library-agnostic code, such as a framework, accept `StandardSchemaV1` from `@standard-schema/spec`.

## 2. Typed configuration and environment variables

Validate `process.env` at startup and export a frozen object. This example defaults an unset `PORT` to 3000 and requires a decimal port from 1 to 65535 when it is set.

```ts
// src/config.ts
import * as z from "zod";

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.string().trim().regex(/^[0-9]+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535))
    .prefault("3000"),
  DATABASE_URL: z.url(),
});

export const config = Object.freeze(Env.parse(process.env));
```

## 3. Exceptions and `Result`

- **Expected domain failure.** Return a `Result` for insufficient balance, an expired coupon, or a validation error that the caller needs to handle.
- **Unexpected failure.** Throw an exception with `cause` for infrastructure errors or bugs and let a central handler catch it.

```ts
export type Result<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export const ok = <T>(value: T) => ({ ok: true, value }) as const;
export const err = <E>(error: E) => ({ ok: false, error }) as const;

type ApplyCouponError =
  | { type: "not_found" }
  | { type: "expired"; expiredAt: Temporal.Instant }
  | { type: "min_total"; required: Cents };

function applyCoupon(cart: Cart, code: string): Result<Cart, ApplyCouponError> { /* … */ }

const r = applyCoupon(cart, code);
if (!r.ok) {
  switch (r.error.type) { /* exhaustive */ }
}
```

Consider `neverthrow` or `Effect` for large `Result` pipelines. Agree with the team before introducing Effect because it changes how the application is written.

Declare error class fields explicitly. A parameter property like `constructor(readonly x)` is incompatible with `erasableSyntaxOnly`.

```ts
export class NotFoundError extends Error {
  override name = "NotFoundError";
  readonly resource: string;
  readonly id: string;
  constructor(resource: string, id: string, options?: ErrorOptions) {
    super(`${resource} ${id} not found`, options);
    this.resource = resource;
    this.id = id;
  }
}
```

## 4. Domain modeling

Model data with immutable types and use pure functions for transitions. Represent state as a union.

```ts
type Order =
  | { status: "draft"; id: OrderId; items: readonly Item[] }
  | { status: "placed"; id: OrderId; items: readonly Item[]; placedAt: Temporal.Instant }
  | { status: "cancelled"; id: OrderId; reason: string };

function place(order: Extract<Order, { status: "draft" }>, now: Temporal.Instant): Order {
  if (order.items.length === 0) throw new Error("Empty order");
  return { ...order, status: "placed", placedAt: now };
}
```

The signature prevents `place` from receiving a canceled order at compile time.

## 5. Dependency injection without a framework

Pass dependencies as parameters. Keep containers, decorators, and `reflect-metadata` out of this pattern.

```ts
// Ports describe what the use case needs.
type PlaceOrderDependencies = {
  orders: {
    save(order: Order): Promise<void>;
    byId(id: OrderId): Promise<Order | undefined>;
  };
  clock: { now(): Temporal.Instant };
  events: { publish(event: DomainEvent): Promise<void> };
};

export function makePlaceOrder({ orders, clock, events }: PlaceOrderDependencies) {
  return async function placeOrder(id: OrderId) {
    const order = await orders.byId(id);

    if (!order) {
      throw new NotFoundError("Order", id);
    }

    if (order.status !== "draft") {
      return err({ type: "not_draft", status: order.status } as const);
    }

    const placed = place(order, clock.now());

    await orders.save(placed);
    await events.publish({ type: "order:placed", orderId: id });

    return ok(placed);
  };
}

// The composition root (main.ts) knows the concrete implementations.
const placeOrder = makePlaceOrder({ orders: pgOrders(db), clock: systemClock, events: bus });
```

A nonexistent order throws because the caller supplied an invalid ID. An order in the wrong state is an expected domain failure and returns a `Result`. Tests can supply simple fakes.

## 6. Asynchronous work

```ts
// Combine timeout and cancellation.
async function fetchJson(url: string, { signal }: { signal?: AbortSignal } = {}) {
  const signals = [AbortSignal.timeout(5_000)];

  if (signal) {
    signals.push(signal);
  }

  const response = await fetch(url, {
    signal: AbortSignal.any(signals),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }

  const payload: unknown = await response.json();
  return payload; // Validate the result before use.
}

// Run concurrently and collect failures.
const requests = urls.map((url) => fetchJson(url));
const results = await Promise.allSettled(requests);

// Create a promise that can be resolved externally.
const { promise, resolve, reject } = Promise.withResolvers<string>();

// Normalize a sync or async function that may throw.
const value = await Promise.try(() => maybeSyncOrAsync());

// Collect an async iterable into an array (lib esnext on TS 7.0, es2026 on TS 7.1+).
const rows = await Array.fromAsync(db.stream("select * from t"));
```

Keep the following rules when coordinating asynchronous work.
- Accept `signal?: AbortSignal` in asynchronous I/O functions and pass it through.
- Use `for…of` with `await` for sequential work or `Promise.all` for concurrent work.
- Limit concurrency for large batches with `p-limit` or a pool.
- Handle rejections for background promises, as in `void task().catch(log)`.

## 7. Resource management with `using`

Use `using` for automatic resource cleanup. `lib: esnext` (or `esnext.disposable`) types `Symbol.dispose`, `DisposableStack`, and `AsyncDisposableStack` on TS 7.0 and 7.1; `es2026` does not include them. In Node projects, `@types/node` also declares them. Verify support in Node and target browsers.

```ts
function openTempDir(): AsyncDisposable & { path: string } {
  const path = mkdtempSync(join(tmpdir(), "job-"));
  return { path, [Symbol.asyncDispose]: () => rm(path, { recursive: true, force: true }) };
}

async function runJob() {
  await using dir = openTempDir();         // Clean up on scope exit, including errors.
  await using tx = await db.transaction(); // Requires AsyncDisposable support in the client.
  using span = tracer.startSpan("job");
  // …
}

// Register multiple resources discovered at runtime.
await using stack = new AsyncDisposableStack();
const a = stack.use(await connectA());
stack.defer(() => console.log("cleaned up"));
```

## 8. Iterators and generators

ES2025 iterator helpers are lazy and avoid intermediate arrays.

```ts
function* naturals() { let n = 0; while (true) yield n++; }

const firstEvenSquares = naturals()
  .filter((n) => n % 2 === 0)
  .map((n) => n * n)
  .take(5)
  .toArray(); // [0, 4, 16, 36, 64]

// Paginate with an async generator.
async function* paginate<T>(fetchPage: (cursor?: string) => Promise<{ items: T[]; next?: string }>) {
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    yield* page.items;
    cursor = page.next;
  } while (cursor);
}

for await (const user of paginate(api.listUsers)) { /* … */ }
```

## 9. Dates with `Temporal`

`Temporal` is global in Node 26 and current supporting browsers. Use `lib: esnext` for its types and `temporal-polyfill` where the runtime lacks support.

```ts
const now = Temporal.Now.instant();                        // Absolute point in time for logs and timestamps.
const today = Temporal.Now.plainDateISO("America/Sao_Paulo"); // Calendar date.
const due = today.add({ days: 30 });
const meeting = Temporal.ZonedDateTime.from("2026-12-10T14:00[America/Sao_Paulo]");
const diff = due.since(today).days;

// Serialize as ISO strings and parse with a schema at the boundary.
const Schema = z.object({ dueDate: z.iso.date().transform((s) => Temporal.PlainDate.from(s)) });
```

Use `Instant` for a point in time, `ZonedDateTime` for a point in time with a time zone, `PlainDate`, `PlainTime`, or `PlainDateTime` for calendar values without a time zone, and `Duration` for a span. Prefer Temporal for new calendar arithmetic and reserve older date libraries for existing code.

## 10. Native collections

```ts
Object.groupBy(orders, (o) => o.status);      // Partial<Record<status, Order[]>> because groups can be absent.
Map.groupBy(orders, (o) => o.customerId);
items.toSorted((a, b) => a.price - b.price);  // Leaves items unchanged.
items.with(0, replacement);
items.findLast((i) => i.active);
new Set(a).union(new Set(b));                 // intersection, difference, isSubsetOf…
structuredClone(deep);                       // Clones without a JSON round trip.
crypto.randomUUID();
RegExp.escape(userInput);

// ES2026 (lib es2026, TS 7.1+; on TS 7.0, lib esnext types only the Map, WeakMap, and Uint8Array methods)
cache.getOrInsertComputed(key, (k) => expensive(k)); // Compute missing values in a Map or WeakMap.
counts.getOrInsert(word, 0);
Iterator.concat(listA, listB, genC()).filter(isActive).toArray();
Uint8Array.fromBase64(b64); bytes.toBase64(); // Works in cross-platform code.
bytes.toHex(); Uint8Array.fromHex(hex);
Math.sumPrecise(values);                      // Not available in Node 26: use a polyfill or keep the existing sum.
JSON.parse(text, (key, value, { source }) => (key === "id" && source ? BigInt(source) : value)); // Primitive source text preserves precision.
JSON.rawJSON("12345678901234567890");        // Serialize a large number without quotes.
```

The following proposals have no types in TS 7.0, even with `lib: ["esnext"]`, and Node 26 does not implement them. Use them only after the project's compiler types them and the target runtime supports them, or with a polyfill and your own declarations.

```ts
const { user, orders } = await Promise.allKeyed({ user: getUser(id), orders: getOrders(id) });
for (const [a, b] of Iterator.zip([xs, ys])) { /* … */ }
for (const batch of rows.values().chunks(500)) await insertBatch(batch);
```

Check native APIs before adding `lodash`. Consider the typed, tree-shakeable utilities in `es-toolkit` or `remeda` for other cases.

## 11. Module organization

- Organize by feature or domain, such as `src/orders/` and `src/billing/`.
- Use named exports for predictable refactoring and auto-imports.
- Limit barrel files to public library entry points to reduce dependency cycles and support tree shaking.
- For a Node app that runs TypeScript directly, define source aliases with package.json `"imports"`, such as `#internal/orders/place.ts`. Use relative imports or aliases that resolve to compiled output in published libraries.
- Give each module a single responsibility and keep related code together.
- Keep types next to the code that uses them. Reserve shared type modules for types with multiple consumers.

### Import attributes for assets (TS 7.1+)

Declare types by import attribute so TypeScript can catch missing `with` clauses and match what the runtime returns. Place declarations in a project-wide `.d.ts` file and keep them out of published libraries.

```ts
// src/assets.d.ts
declare module "*" with { type: "css" } { const sheet: CSSStyleSheet; export default sheet; }
declare module "*" with { type: "text" } { const text: string; export default text; }
declare module "*" with { type: "bytes" } { const bytes: Uint8Array; export default bytes; }
```

```ts
import theme from "./theme.css" with { type: "css" };
import readme from "../README.md" with { type: "text" };
document.adoptedStyleSheets.push(theme);
```

`import source` (TS 7.1 with `module` set to `esnext`, `nodenext`, or `preserve`) loads a compiled WebAssembly module before instantiation. It can replace a manual `fetch` followed by `WebAssembly.compileStreaming`.

```ts
import source Engine from "./engine.wasm";
const instance = await WebAssembly.instantiate(Engine, imports);
```

## 12. When to use classes

Use a class for encapsulated mutable state with identity and a lifecycle, such as a connection client, cache, or pool, or when an API requires a class, such as `Error` or Web Components.

- Use `#field` for runtime-private fields.
- Mark overrides explicitly with `noImplicitOverride`.
- Declare fields explicitly to keep TypeScript syntax erasable.
- Use `static` blocks for complex initialization.
- Use TC39 decorators when the build transforms them or the target runtime supports them natively.
