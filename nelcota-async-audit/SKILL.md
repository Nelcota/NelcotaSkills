---
name: nelcota-async-audit
description: Audit JavaScript and TypeScript async execution for latency, unnecessary awaits, floating promises, unsafe concurrency, timeouts, and lost or duplicated background jobs. Includes a type-aware scanner for Promise and callback mistakes.
---

# Nelcota Async Audit

Start with the caller's contract. What must be true when the function resolves, the response is sent, or the job is acknowledged? Distinguish a saved record, an accepted job, and completed processing. For stale browser results, identify the first incorrect UI transition before blaming the order of awaits.

## Find candidates

For a file review, use the [optional scanner](scripts/audit.mts) on the relevant source files. Run from this skill's directory with Node 26 and TypeScript 7.0.2, or invoke the script by absolute path.

```sh
node scripts/audit.mts --json /path/to/handler.ts /path/to/worker.js
```

Follow each candidate to its caller before reporting a bug. Inspect unresolved types manually. If the scan fails, record the gap and continue from source. Even a clean scan leaves runtime overlap, cancellation, and delivery to verify. See [scanner usage](references/scanner.md) for setup, rule boundaries and exit codes.

## Trace the critical path

1. Mark dependencies on authorization, data, transaction order, snapshot consistency, and shared writes. Include branches that skip work on denial, cache hits, or early returns.
2. For each consequential operation, locate the earliest safe start, submission, actual execution, and first required result or effect. Follow lazy calls and queues. Two sequential awaits can observe concurrent work.
3. Trace setup throws, rejections, and cancellation to the code that observes them. Check gaps before handlers attach, ignored callback returns, and promises created by `.then` or `.finally`. Identify who owns unfinished work after each exit.
4. Prioritize lost work, duplicate effects, and incorrect success. For latency, name the wait on the critical path and check what would become the next bottleneck.

## Choose and verify a change

| Observation | Decision and test |
| --- | --- |
| In-memory work or redundant `async` | Preserve Promise-returning APIs and thrown versus rejected errors. Check cleanup timing before removing `await` inside `try`, `catch`, or `finally`. |
| Blocking I/O or CPU work | Compare a nonblocking API for I/O. Profile CPU work before reducing, chunking, or moving it to a worker. Wrapping computation in a promise leaves it on the same thread. |
| Independent reads or fan-out | Compare batching with bounded concurrency under pool, quota, and memory limits. Hold one result and observe which work starts. Apply limits before dispatch. |
| Partial failure or cancellation | Fail one operation while a sibling is pending. Test what starts next, what can still commit, when resources are released, and whether abort reaches the operation. Check for a late success before retrying. |
| Work after the response | Establish who keeps the task alive and observes failure. For required delivery, test interruption on both sides of durable acceptance and replay after the effect. |

## Report and retest

Lead with confirmed findings in order of impact. For each, give the location, triggering sequence, caller impact, evidence and smallest safe change. Keep estimates separate from measurements. If no defect is confirmed, state what was checked and which paths remain unverified. When a fix is requested, exercise success and the failure or ordering condition the change could break.

Use [review patterns](references/patterns.md) for dependencies, rejection handling and latency, or [delivery checks](references/delivery.md) for retries and background work. Run the relevant self-check from this folder with Node 26.

```sh
node examples/order-summary.mts
node examples/compare-awaits.mts
node examples/bounded-reads.mts
node examples/job-handoff.mts
```
