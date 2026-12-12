# Audit retries and background delivery

Trace one logical operation through the request, storage, queue, worker and destination. Record the event that permits each acknowledgement and the identifier that survives retries. Use controlled substitutes for side effects.

## What does success promise?

| Caller expects | Evidence to seek |
| --- | --- |
| Completed processing | The required effect finished before success, including errors from callbacks or streams. Moving it to a queue changes the contract. |
| Accepted work | The runtime or store confirmed acceptance with the required durability. Check how a caller can recover the outcome after a lost response. |
| Best effort | The runtime supports the remaining lifetime, failures are observed, and losing the task is acceptable. A detached promise with a catch only addresses error handling. |

When the primary write and scheduling must succeed together, inspect the gap between them. If the write commits and enqueue fails, look for a durable record that allows recovery. One option is an outbox written in the same transaction and picked up by a separate dispatcher. Check how it finds unfinished work after restart and how operators detect stuck jobs.

## Interrupt one boundary at a time

| Stop or fault | Verify on recovery |
| --- | --- |
| Before durable acceptance | A failed commit cannot produce a success response. Check for orphaned records or work dispatched before commit. |
| After commit, before the caller sees success | Retry the same logical request. It should recover the accepted operation without a second effect. Check that a different payload cannot reuse the same key silently. |
| After acceptance, before processing | Start a fresh worker with only durable state. It should discover the pending job even when no new requests arrive. |
| After the effect, before worker acknowledgement | Redeliver the job. Verify one effect at the destination. A local completion flag written after an external call leaves a gap. Check concurrent duplicates as well as sequential replay. |
| During repeated failure | Put a failing job ahead of a healthy, independent job. Check whether the healthy job progresses. Trace per-attempt timeouts, retryable errors, backoff and the total budget across clients and workers. Permanent failure needs a visible recovery path. |

A timeout can leave the outcome unknown. Reconcile with the destination or retry under a stable operation key when the destination enforces it. A fresh attempt ID is useful for tracing but cannot deduplicate retries. Check that the key's scope and retention cover the replay window.

The [handoff example](../examples/job-handoff.mts) models one receipt per order with pending work recorded on the order itself. It simulates a lost response and a lost receipt acknowledgement. The second order completes even when the first fails. Two workers then retry the pending order. The destination checks and records each receipt in one synchronous step. Real deployments need equivalent atomic uniqueness and durable storage. An in-memory restart simulation cannot prove those properties.
