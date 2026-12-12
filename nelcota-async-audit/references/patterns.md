# Review async execution

## Read the dependency graph

An order endpoint checks the caller's access and obtains the scope for the read. It then reads a page of orders and the total count. The page and count are required in the response. If both reads can use the same authorized scope and neither needs the other's result, both may start after authorization. If a consistent snapshot is part of the endpoint's contract, confirm that the database API can provide it for both reads before changing their execution. Optional processing such as telemetry has a separate completion and delivery contract.

```text
authorize ─┬─ read order page ──┐
           └─ read total count ─┴─ return the summary
```

The [order summary](../examples/order-summary.mts) holds authorization, then both reads. Denial prevents both reads. A failed count rejects the summary while the page continues. Both reads are safe to attempt independently even if the first throws during setup.

## Diagnose where the time goes

| Observation | What to verify before changing it |
| --- | --- |
| Two sequential `await`s | Locate the calls that start the operations. If both have started, the waits may just collect results in order. Reject the second while the first is held. A surrounding `try` cannot handle the second rejection until execution reaches its `await`. If the first rejects, that point may never be reached. [MDN on async execution](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function) |
| A group of async calls starts together but completes one at a time | Compare application dispatch with database or service execution. A single transaction connection, client-side queue, or upstream limit can serialize the work. Verify a batch API or fewer round trips before adding more concurrency. |
| A small `await` sits before slow independent work | Find the earliest point where the slow operation has all its inputs and permission to run. Start it there only if its error will be observed promptly and its work can still be cancelled or discarded if an earlier branch fails. |
| A function returns a promise but responsiveness is still poor | Profile the synchronous portion of the call, including work before its first suspension and after it resumes. The delay may be computation or parsing on the calling thread. [MDN on `await`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await) |
| A required side effect makes responses slow | Identify which part must complete before success. If callers can accept an acknowledgement instead of a finished result, measure the cost of a durable handoff and verify what happens if the primary write succeeds and the handoff fails. |

For example, suppose authorization takes 20 ms, the page takes 80 ms, and the count takes 40 ms. Serial execution costs about 140 ms. Full overlap after authorization costs about 100 ms. Once the page dominates, making the count 10 ms faster saves no caller time in this model. A single database slot could erase the entire 40 ms opportunity.

For actual measurements, compare the same entry point, inputs, cache state and concurrency. Record submission, start, finish and response against one clock. Separate queue time from service time. Check typical and tail latency alongside throughput and errors under load. Include early exits if moving a call earlier would turn skipped work into speculative work.

## Compare execution with one result held

The [await comparison](../examples/compare-awaits.mts) uses the same page and count in five scenarios. It holds the first result and checks what was submitted by the caller and what actually began executing while that result was pending.

| Case | Submitted before the page settles | Executing before the page settles | Review conclusion |
| --- | --- | --- | --- |
| Await page, then start count | Page | Page | The caller serializes the reads. Check dependencies and resources before overlapping them. |
| Start both, await each | Page and count | Page and count | The reads already overlap. A join can still improve rejection handling. |
| Start both and join | Page and count | Page and count | The join preserves the overlap already present in the previous case. |
| Start page, await briefly, then start count | Page and count | Page and count | The count starts after a yield but still overlaps the pending page. |
| Start both and join through a single slot | Page and count | Page | The resource serializes execution. Investigate the queue or reducing the calls. |

These five scenarios use successful reads to establish overlap. They do not measure a speedup. Before reusing a scheduling pattern, test failures separately.

## Follow failures through a join

In `Promise.all([page(), count()])`, JavaScript evaluates the array first. If `count()` throws synchronously, the join never runs. Reject the pending page later to expose a missing handler. A declared Promise return type alone cannot rule out a setup throw. The order summary uses `Promise.try` to capture each call immediately on Node 26. Where unavailable, an async wrapper can also turn a setup throw into a rejection. If failure of the first call must prevent the second, preserve that dependency.

Check error precedence before replacing separate awaits with a join. Reject the count first, then the page. Awaiting the page first would report the page error. A prompt `Promise.all` can report the count error earlier. If the caller requires a particular priority, observe both immediately and select the error according to that contract.

| Caller contract | Probe |
| --- | --- |
| All results required, first error can reach the caller immediately | Join promptly with `Promise.all`. Reject one, then finish or fail another. The aggregate can reject while siblings still use a shared resource. Keep that resource alive for its users. |
| Every outcome required or cleanup must wait | Hold a sibling after failure. Check when cleanup starts. With `Promise.allSettled`, inspect rejected entries and explicitly propagate the required failures. |
| Partial results allowed | Fail one optional source and one required source separately. Confirm which fallback is allowed and how the caller distinguishes missing data from a genuine empty result. |
| A caller can stop waiting | Trigger the timeout, then let work finish. Verify abort propagation, timer and listener cleanup, and late effects. A race against a timer alone leaves the operation running. See [delivery checks](delivery.md) before retrying. |

Trace each derived promise separately. For example, `task.finally(release)` creates a new promise that can reject even if `task` has its own catch. Return, await, or handle the derived promise. Check whether a failing cleanup masks the original error. `void` alone only discards the result.

For callbacks typed as returning `void`, inspect both the implementation and the caller. A TypeScript assignment can hide an async return value. Hold the callback open and check whether the caller reports success, starts another iteration, or closes a resource before the callback finishes.

## Common findings and limits

| Pattern | What would justify a change |
| --- | --- |
| `await` inside a loop | Check ordering, transactions, rate limits, and backpressure. Compare a batch with [bounded reads](../examples/bounded-reads.mts) for independent items. Passing already started promises to a limiter is too late. A concurrency cap alone cannot enforce requests per second. |
| `forEach(async ...)` or an ignored promise | Check whether the caller expects completion or failure propagation. Use `for...of` for required ordering or join the operations when overlap is acceptable. An intentionally unawaited task still needs explicit error handling and a lifetime that supports it. |
| `async` on a function with no `await`, or `return await` | Inspect the public return type, whether synchronous throws become rejected promises, and whether callers use Promise methods or depend on scheduling. For `return await`, check whether a local `catch` must process rejection or a `finally` must hold a resource until the promise settles. [MDN on `await`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await) |
| Large synchronous computation inside an async function | Measure event-loop or main-thread impact with representative input. Evaluate a smaller workload first. Compare worker overhead if the computation needs isolation. [Node.js event loop guidance](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) · [Node.js worker threads](https://nodejs.org/api/worker_threads.html) |

## Test a concurrency limit

Hold enough items to fill the limit. Verify that the next item starts only when a slot opens. Complete items out of order and check result ordering if promised. Fail one with another pending and work still queued. The example stops taking new items after observing failure and waits for active reads before rejecting. That policy requires active reads to settle. A caller with a deadline may need cooperative cancellation.

Check where the cap lives. Ten simultaneous requests with four slots each can submit forty operations to one shared pool. Include other users of that pool when choosing a limit.
