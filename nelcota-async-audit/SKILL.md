---
name: nelcota-async-audit
description: Review JavaScript or TypeScript execution for blocking work, serialized I/O, unhandled promises, unsafe concurrency, and background jobs. Use for code paths and completion guarantees.
---

# Nelcota Async Audit

Trace the requested handler, job, or function from the caller to the result it promises. Distinguish a saved record, an accepted job, and completed processing. For stale results in a browser, establish the UI transition separately before attributing it to the order of awaits.

## Trace the critical path

1. For each consequential operation, locate the earliest safe start, actual dispatch, and first required result or effect. Follow wrappers through lazy work, batching, resource queues, and synchronous computation. Two sequential awaits can observe work already running concurrently.
2. Mark prerequisites such as authorization, data, transaction order, snapshot consistency, and shared writes. Trace each rejection to its handler, including time before that handler attaches. Inspect callbacks whose return values are ignored.
3. Prioritize incorrect completion and lost work. For latency, identify the wait that delays the caller or blocks other requests. Separate measured time from an opportunity inferred from source.

## Choose and verify a change

| Observation | Decision and test |
| --- | --- |
| In-memory work or redundant `async` | Preserve Promise-returning APIs and thrown versus rejected errors. Check cleanup timing before removing `await` inside `try`, `catch`, or `finally`. |
| Blocking I/O or CPU work | Compare a nonblocking API for I/O. Profile CPU work before reducing, chunking, or moving it to a worker. Wrapping computation in a promise leaves it on the same thread. |
| Independent reads or fan-out | Compare a batch with bounded concurrency under real pool, quota, and memory limits. Verify actual overlap. Collecting existing promises together may only change rejection handling. |
| Partial failure or cancellation | Fail one operation with a sibling still pending. Check which effects can commit, who releases resources, and whether abort or timeout reaches the underlying work. Check duplicate effects before retrying. |
| Work after the response | Identify who observes failure and keeps the task alive. Use a supported background mechanism for best effort. If delivery must survive process loss, test interruption around the durable handoff and acknowledge only after acceptance. |

Report each finding with its location, dispatch and wait, caller impact, smallest safe change, and evidence still needed. When editing, exercise the success path and the failure or ordering condition the change could break.

For false positives and a worked dependency graph, see [review patterns](references/patterns.md). Run the self-checking examples from this folder with Node 26. [Order summary](examples/order-summary.mts) checks authorization and failure handling. [Await comparison](examples/compare-awaits.mts) tests actual overlap.

```sh
node examples/order-summary.mts
node examples/compare-awaits.mts
```
