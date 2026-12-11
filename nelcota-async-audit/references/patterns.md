# Review async execution

## Read the dependency graph

An order endpoint checks the caller's access and obtains the scope for the read. It then reads a page of orders and the total count. The page and count are required in the response. If both reads can use the same authorized scope and neither needs the other's result, both may start after authorization. If a consistent snapshot is part of the endpoint's contract, confirm that the database API can provide it for both reads before changing their execution. Optional processing such as telemetry has a separate completion and delivery contract.

```text
authorize ─┬─ read order page ──┐
           └─ read total count ─┴─ return the summary
```

The [runnable example](../examples/order-summary.mts) pauses authorization to verify it precedes both reads. It then pauses the reads to verify that both start before either finishes. It also checks that denial prevents reads and that a failed count can reject the summary while the page read continues.

## Diagnose where the time goes

| Observation | What to verify before changing it |
| --- | --- |
| Two sequential `await`s | Locate the calls that start the operations. When both requests already started, the waits may just collect results in order. Check whether the second operation can reject while the first result is awaited. That rejection has no handler yet. In Node, the default `--unhandled-rejections=throw` mode then terminates the process even when a `try`/`catch` surrounds both `await`s. Browsers fire `unhandledrejection`. Use a joined owner for promises that are already running together. [MDN on async execution](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function) |
| A group of async calls starts together but completes one at a time | Compare application dispatch with database or service execution. A single transaction connection, client-side queue, or upstream limit can serialize the work. Verify a batch API or fewer round trips before adding more concurrency. |
| A small `await` sits before slow independent work | Find the earliest point where the slow operation has all its inputs and permission to run. Start it there only if its error will be observed promptly and its work can still be cancelled or discarded if an earlier branch fails. |
| A function returns a promise but responsiveness is still poor | Profile the synchronous portion of the call, including work before its first suspension and after it resumes. The delay may be computation or parsing on the calling thread. [MDN on `await`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await) |
| A required side effect makes responses slow | Identify which part must complete before success. If callers can accept an acknowledgement instead of a finished result, measure the cost of a durable handoff and verify what happens if the primary write succeeds and the handoff fails. |

For example, if authorization takes 20 ms, the page takes 80 ms, and the count takes 40 ms, sequential execution takes about 140 ms for those operations. If both reads genuinely overlap, their contribution is about 100 ms including authorization. These figures are illustrative. Measure the full path when scheduling, queuing, or resource contention can change the result.

## Compare execution with one result held

The [await comparison](../examples/compare-awaits.mts) uses the same page and count in five scenarios. It holds the first result and checks what was submitted by the caller and what actually began executing while that result was pending.

| Case | Submitted before the page settles | Executing before the page settles | Review conclusion |
| --- | --- | --- | --- |
| Await page, then start count | Page | Page | The caller serializes the reads. Check dependencies and resources before overlapping them. |
| Start both, await each | Page and count | Page and count | The reads already overlap. A join can still improve rejection handling. |
| Start both and join | Page and count | Page and count | The join preserves the overlap already present in the previous case. |
| Start page, await briefly, then start count | Page and count | Page and count | The count starts a few microtasks later but still overlaps the pending page. |
| Start both and join through a single slot | Page and count | Page | The resource serializes execution. Investigate the queue or reducing the calls. |

Run the comparison with `node examples/compare-awaits.mts` from this skill's folder. It exercises successful reads. Use the order summary example to observe what happens when one concurrent read rejects.

## Common findings and limits

| Pattern | What would justify a change |
| --- | --- |
| `Promise.all` around several operations | Check whether the caller expects all results, independent outcomes, or fail-fast behavior. An early rejection leaves the other operations running unless they are cancelled separately. A synchronous throw while constructing the list can also leave earlier work running before a join is attached. [MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all) |
| `await` inside a loop | Check whether the loop enforces order, a transaction boundary, rate limits, or deliberate backpressure. If items are independent, compare a batch API or bounded concurrency. Calling an async function for every item before joining its promises starts the work before the join. |
| `forEach(async ...)` or an ignored promise | Check whether the caller expects completion or failure propagation. Use `for...of` for required ordering or join the operations when overlap is acceptable. An intentionally unawaited task still needs explicit error handling and a lifetime that supports it. |
| `async` on a function with no `await`, or `return await` | Inspect the public return type, whether synchronous throws become rejected promises, and whether callers use Promise methods or depend on scheduling. For `return await`, check whether a local `catch` must process rejection or a `finally` must hold a resource until the promise settles. [MDN on `await`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await) |
| Timeout around a promise | Check whether the caller only stops waiting or whether the operation also receives and honors cancellation. Verify cleanup and any effects that could complete after the timeout. |
| Large synchronous computation inside an async function | Measure event-loop or main-thread impact with representative input. Evaluate a smaller workload first. Compare worker overhead if the computation needs isolation. [Node.js event loop guidance](https://nodejs.org/learn/asynchronous-work/dont-block-the-event-loop) · [Node.js worker threads](https://nodejs.org/api/worker_threads.html) |

## Choose evidence

- To prove concurrency, pause one dependency and observe that the independent work starts before the pause is released. To prove ordering, observe that downstream work starts only when its prerequisite completes.
- To prove latency improvement, compare the same entry point under comparable load before and after the change. Track request duration together with effects on connections, rate limits, or event-loop delay when relevant.
- To prove work can finish after the response, verify the runtime's completion guarantee. If durability is required, test what happens when the process stops after acknowledging acceptance and when the same job is delivered twice.
