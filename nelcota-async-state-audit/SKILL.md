---
name: nelcota-async-state-audit
description: Audit asynchronous reads in browser lists, searches, filters, and dashboards. Use for loading, refresh, empty results, invalid responses, retry, cancellation, or stale UI after overlapping reads.
---

# Nelcota Async State Audit

Track the user's draft input, applied criteria, active read and displayed result IDs through the view's normal controls. Include page, sort and account scope when they affect the result. A write followed by a refresh has two outcomes to verify separately.

## Establish the baseline

Reproduce the symptom with normal timing and cache behavior. Determine when the app commits edits and whether results come from a request, local filtering, or cache. Establish the intended behavior before judging retained rows, delayed loading indicators, or automatic retries. State any assumption that changes the verdict.

## Isolate the first incorrect transition

| Symptom | Controlled comparison |
| --- | --- |
| Loading or stale rows | Hold a cold read, inspect feedback, then release it. Refresh the warm query with distinct data. Check usability and labeling during the wait, then rows, count, and pending status after completion. Compare a change of criteria if old rows remain. |
| Empty results or errors | Compare a valid empty result, an unusable payload, and a terminal failure after retries. Check retained rows, accessible feedback, focus, and controls. Retry with unapplied edits and verify which criteria were sent and which results recovered. |
| Out-of-order responses | Hold A, start B, settle B, then release A. Check that B keeps its success or error and retry action. Separately fail A while B is pending and check for obsolete errors or early loading cleanup. For A → B → A, distinguish occurrences with different result IDs. |
| Cancellation or navigation | Change criteria or leave the view during a read. Check who still needs the result, which stage stopped, and what a returning user sees. Verify that an obsolete cancellation cannot clear a newer read's loading state. |

Observe requests before changing timing. Match the operation, inputs, and occurrence. Use a controlled server if interception changes caching or cancellation. Follow the result through body parsing, transformation, cache writes and rendering. Verify ownership at the step that changes state. See the [diagnosis guide](references/diagnosis.md) for ambiguous results.

## Report evidence

Give the trigger, applied criteria, cache or request sequence, expected and actual UI, and decisive IDs or messages. Separate confirmed causes from hypotheses. Mark unreachable states or unobserved completions as unverified. After a requested fix, repeat the comparison.

To practice, run `node examples/site.mts 0` here with Node 26 and open the printed URL. The [orders view](examples/orders.html) and [local server](examples/site.mts) support the [worked comparison](references/diagnosis.md#worked-comparison). Hold a read to exercise **Cancel** and **Try again** separately from changing filters.
