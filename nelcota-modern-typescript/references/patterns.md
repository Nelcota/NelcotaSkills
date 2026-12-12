# Application patterns

## Parse once at the boundary

Read external data as `unknown`. Reuse the project's validator. In Zod 4, `z.input<typeof Schema>` describes accepted input and `z.output<typeof Schema>` (also `z.infer`) describes the parsed value. They can differ after defaults or transformations. Pass parsed values to the domain. Use the async parser if any refinement or transform is asynchronous.

The [order handler](../examples/order-request.mts) assumes an upstream HTTP layer limits body size and handles transport failures. Its example contract is explicit.

| Input or event | Result |
|---|---|
| Empty body or broken JSON | 400 with a syntax error message, no save |
| Invalid UUID, empty item list, blank SKU, unsafe or nonpositive integer quantity, or null coupon | 400 with validation errors, no save |
| Omitted coupon or empty string | Both accepted and kept distinct |
| Extra fields on the order or an item | Stripped before saving, as in [Zod's default object policy](https://zod.dev/api#objects) |
| Valid input | Save once, then return 201 with only the generated ID |
| Read or storage failure | Propagate to the caller, even for a `SyntaxError` |

Here the SKU must contain at least one non-whitespace character. The handler preserves the original spelling. Use the real contract when adapting this example. Choose rejection, stripping or passthrough deliberately at every nesting level. Use strict objects if extra keys must fail. Flattened field errors group nested issues under the top-level field. Preserve issue paths when the UI needs an item index. Keep internal exception details out of public responses.

## Environment and coercion

Validate configuration once at startup. This example defaults only an unset port. Trimming happens before a decimal digit check, so blank strings, exponents and hexadecimal values cannot become valid ports through numeric coercion.

```ts
import * as z from "zod";

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z
    .string()
    .trim()
    .regex(/^[0-9]+$/)
    .transform(Number)
    .pipe(z.int().min(1).max(65535))
    .prefault("3000"),
});

export function readConfig(env: NodeJS.ProcessEnv) {
  return Object.freeze(Env.parse(env));
}
```

Call `readConfig(process.env)` at the composition root. For booleans, parse the supported spellings explicitly. JavaScript converts the string `"false"` to true with `Boolean`. A URL check alone does not restrict protocols or reachable hosts.

## State transitions and dependencies

Keep the caller's error convention. This use case returns expected domain failures and propagates unexpected storage failures. The clock and save operation are injectable so tests can observe exactly which effects happen.

```ts
type Draft = { status: "draft"; id: string; items: readonly string[] };
type Placed = Omit<Draft, "status"> & { status: "placed"; placedAt: string };
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export async function place(
  order: Draft,
  deps: { now: () => Date; save: (order: Placed) => Promise<void> },
): Promise<Result<Placed, "empty_order">> {
  if (order.items.length === 0) return { ok: false, error: "empty_order" };

  const placed: Placed = {
    ...order,
    status: "placed",
    placedAt: deps.now().toISOString(),
  };

  await deps.save(placed);
  return { ok: true, value: placed };
}
```

Narrow an existing order to `Draft` before calling. If other writers can change it concurrently, verify the expected state or version in the storage operation. When saving and publishing must succeed together, use the project's transaction or outbox mechanism. Two consecutive awaits can leave a saved record without a published event.

## Async work

Check HTTP status before decoding. Keep the caller's cancellation signal when adding a timeout. This example expects a successful JSON body. Model a 204 response separately when the endpoint permits it.

```ts
export async function fetchJson(url: URL, signal?: AbortSignal): Promise<unknown> {
  const timeout = AbortSignal.timeout(5_000);
  const response = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`HTTP ${response.status}`);
  }

  const body: unknown = await response.json();
  return body;
}
```

Validate the result before use. For independent work use `Promise.all` when any failure rejects the operation, or inspect every `Promise.allSettled` result when partial success matters. Neither bounds concurrency or cancels the remaining work. Preserve ordering where side effects depend on it. For a large batch use bounded workers or consume an async iterable incrementally.

## Pagination and iterators

Check the protocol's end marker explicitly. This generator treats only `undefined` as the end and preserves an empty cursor. Pass a closure if the client method relies on `this`.

```ts
type Page<T> = { items: readonly T[]; next?: string };

export async function* paginate<T>(fetchPage: (cursor: string | undefined) => Promise<Page<T>>) {
  let cursor: string | undefined;

  do {
    const page = await fetchPage(cursor);
    yield* page.items;
    cursor = page.next;
  } while (cursor !== undefined);
}
```

Validate the page shape and guard against repeated cursors when the provider can loop. For a synchronous iterator, helpers such as `filter` and `take` defer work until consumption. Materializing with `toArray` or `Array.fromAsync` requires a finite input that fits in memory.

## Resource lifetime

Use `using` with a synchronous disposer or `await using` for asynchronous cleanup when the build and runtime support it. Register a cleanup callback when a resource only exposes `close()`. In this Node example, the directory exists until the callback settles, including a rejection.

```ts
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function withJobDir<T>(run: (path: string) => Promise<T>): Promise<T> {
  await using stack = new AsyncDisposableStack();
  const path = await mkdtemp(join(tmpdir(), "job-"));
  stack.defer(() => rm(path, { recursive: true, force: true }));

  return await run(path);
}
```

Returning the promise directly could dispose the directory before the job finishes. Test both success and failure. Disposal runs in reverse registration order and cleanup can also fail. Preserve explicit transaction commit and rollback logic.

## Calendar and collection semantics

Use an instant for an event and a calendar date for a due date. When converting between them, specify the business time zone and the policy for skipped or repeated local times. Adding one calendar day can differ from adding 24 elapsed hours. Check [Temporal availability](compatibility.md) and the wire format before migrating.

For grouping, `Object.groupBy` produces a null-prototype object with possibly missing groups. `Map.groupBy` preserves key identity. Check for a missing group before indexing. Use `toSorted` when callers should retain the original array. `structuredClone` handles cycles but cannot preserve arbitrary methods or custom class behavior. See the [migration checks](legacy-to-modern.md) before replacing existing utilities.
