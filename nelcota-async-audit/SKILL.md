---
name: nelcota-async-audit
description: Review async execution in JavaScript and TypeScript code. Use to find blocking I/O, unnecessary async or await, accidental serialization, missing promise handling, and work that can run concurrently or finish in the background. For loading, stale, or out-of-order results visible in a browser data view, use nelcota-async-state-audit.
---

# Nelcota Async Audit

Trace the selected handler, job, or function from its normal caller to its observable result. Establish the runtime and what the caller expects when it receives success. A saved record, an accepted job, and completed processing have different completion points.

## Map execution before recommending changes

1. For each consequential operation, mark where it can start, where it starts today, and where its result or side effect is first required. Follow wrappers far enough to tell whether they perform synchronous work, start I/O immediately, create a lazy operation, or queue behind another resource. The order of `await` expressions alone does not establish the order in which work runs.
2. Identify each prerequisite. Check for data dependencies, authorization, ordering of effects, transactions, and resource limits. Look for fan-out that could use a batch operation and for independent operations that could start earlier once their prerequisites are met. Preserve prerequisites even when moving work could shorten the request.
3. Prioritize lost work, missed errors, and incorrect completion first. For speed or responsiveness, locate the wait that actually delays the caller or blocks other work. Compare the current path with the smallest change that could remove that wait. Use traces or source evidence to distinguish a confirmed issue from a candidate that needs measurement.

## Test the proposed change against the current behavior

- If the proposal changes only how promises are collected, compare when the underlying work starts. A change can improve rejection handling while leaving the execution timeline identical.
- If the proposal starts more work at once, compare application submission with actual execution. When a shared resource still serializes it, investigate batching or fewer calls before changing the concurrency limit.
- Replay the condition that makes the proposed change risky. Examples include one request failing while siblings remain in flight, two operations updating the same record, or interruption before a background handoff. Preserve the ordering or completion contract when breaking it would change the result.

## Decide how each operation should run

| Situation | Decision to evaluate |
| --- | --- |
| Small in-memory computation, validation, or mapping | Keep it synchronous if callers can use a synchronous contract. Check callers before changing an existing Promise-returning API. |
| Blocking file, network, or process I/O on a latency-sensitive path | Check for a nonblocking API supported by the runtime. Compare with the actual workload. One-time startup scripts can have different constraints. |
| An operation requires a previous result, authorization, transaction order, or shared state | Preserve the dependency. Start each operation after the conditions it needs are satisfied. |
| Multiple required operations can start with the same available inputs | Verify their dispatch timing and where they compete for resources. Evaluate a batch read or query shape when it reduces round trips. When overlapping independent calls, keep concurrency within the pool, quota, and memory budget. |
| CPU-heavy work delays other work | Profile the hot path. Consider less work, chunking when only responsiveness matters, or a worker when isolation or parallel execution is needed. Changing the function's return type alone leaves the computation on the same thread. |
| Work can complete after the caller receives a result | Verify what the response promises and what happens on interruption. Use the runtime's supported background mechanism for best-effort work. When delivery must survive process loss, keep the durable handoff on the required path before acknowledging acceptance. |

## Check ownership and failure

- Follow each promise to the code that observes failure. Check when the handler attaches, especially when several operations start before the first `await`. Inspect callbacks in loops, event handlers, and APIs that ignore callback return values. For detached work, verify who observes failure and what keeps execution alive.
- Before overlapping work, check what must happen if one operation fails. Verify how siblings finish or cancel, whether partial writes are allowed, and who closes resources. Preserve error handling and cleanup when changing `await`, especially inside `try`, `catch`, and `finally`.
- Confirm that cancellation and timeouts reach the operation if it supports them. For retries, check whether the operation can already have taken effect and how duplicate work is handled.

## Report and verify

For each finding, give the source location, the observed start and wait, the consequence to the caller, and the proposed change with its prerequisites. State what was verified and what still needs a trace, load measurement, or runtime confirmation. When editing, verify the caller contract, an affected failure path, and any ordering or cancellation guarantees the change relies on.

When the symptom is a browser view that shows stale rows, stuck loading, or an obsolete error, use `nelcota-async-state-audit` to reproduce it through the UI. Use [review examples](references/patterns.md) for common false positives and a worked dependency analysis. The [order summary example](examples/order-summary.mts) demonstrates authorization and failure handling. The [await comparison](examples/compare-awaits.mts) shows when a source-level change affects real overlap. Each example is self-contained and needs only Node.js 26. Run it with `node` and the file's path, such as `node examples/order-summary.mts` from this skill's folder. It exits with an error if an assertion fails.
