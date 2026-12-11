---
name: nelcota-async-state-audit
description: Audit a web data view in the browser, such as a list, search, filter, or dashboard, for asynchronous read states. Use for stale results, loading or refresh problems, empty and error states, retries, or responses that arrive out of order. For a code-level review of async execution, use nelcota-async-audit. For actions that change data, use nelcota-mutation-audit.
---

# Nelcota Async State Audit

Audit one data view through its normal controls. Track three facts for each transition: what the user entered, which criteria the app applied, and which result set the view displays. The three can differ during an edit, a refresh, or overlapping requests.

## Choose the probe

1. Reproduce the reported symptom with the app's normal timing and cache behavior. Record the trigger, applied criteria, previous data, and visible feedback. Identify the relevant request by its inputs and occurrence. If the view filters locally or renders from cache, observe that path before adding a network mock.
2. Establish the expected behavior from the product requirement or UI contract. Where the product leaves a choice open, check whether the results remain usable and the UI accurately identifies their state. For example, retained rows during refresh can be correct, and an indicator can be intentionally delayed or omitted for a background refresh. State any assumption that affects the verdict.
3. Isolate the first transition that differs from expectations. Start with the scenario that explains the symptom. Run a comparison with one changed condition, such as a cold start versus a warm refresh, or the same response delivered in a different order. Use the [diagnosis guide](references/diagnosis.md) when more than one mechanism can explain the observation.

## Probes by scenario

1. **Initial load and refresh.** Hold a cold read and check the intended loading feedback. Release it and verify the rows. Warm the same query, then refresh it with a distinguishable response. Inspect what remains accessible while pending, then verify rows, count, and pending state after it settles. If old rows belong to different criteria, check whether the view tells the user which results they are seeing.
2. **Empty results, failure, and retry.** Compare a completed empty result with a terminal failure for the same applied criteria. Check when automatic retries are exhausted and whether an error appears at the right time. Verify the empty message and that search or filters remain usable. If failure leaves rows visible, check how the view identifies them. Trigger the UI's retry and inspect the actual criteria, including when new edits still await Apply. Verify recovery, accessible feedback, and focus. Use the product's retry semantics when retry deliberately applies different criteria.
3. **Overlapping requests.** Start and hold A, then start B. Deliver B first and verify its results. Let A succeed late and check that B's data and status persist. In a separate run, deliver A's failure while B is still pending and check for an obsolete error or premature loading cleanup. If the client cancels A by design, observe its cancellation and check the resulting UI. For same-query races, distinguish calls by generation or occurrence and use different payloads for each one.

## Control request order

Use controlled fixtures or Playwright interception when timing or payload needs to be repeatable. Observe the matching request before changing its timing or result. Preserve the behaviors under test, including cache and cancellation. If interception changes the relevant behavior, use a controllable server or the app's test hooks for that scenario.

## Report evidence

For each finding, give the trigger and applied criteria, the request or cache path, the order of meaningful events, and the expected and actual UI. Include the result IDs or status text that demonstrate the impact. Name the cause when the trace or source establishes it. If a state was unreachable or completion was unobserved, report it as unverified with the reason. Replay the same steps after a requested fix.

## Run the orders example

The [orders page](examples/orders.html) uses a [local server with sample data](examples/site.mts). Search by order number or customer, filter by status or local pickup, and use **Refresh results** to reload the applied query.

```sh
node nelcota-async-state-audit/examples/site.mts
```

The server listens on port 4173. Pass another port as the first argument, or `0` for a free one. Open the address printed by the server.

From the repository, install Chromium for Playwright once and run the tests. To use an existing Chromium build, set `CHROMIUM_PATH` to its executable.

```sh
npx playwright install chromium
node --test tests/async-state-audit.test.mts
```

The tests supply changed data on refresh and return an HTTP 503 before retry. They check that a failed refresh keeps the previous rows and says so, and that superseded successes and failures leave the latest rows, status, search text, filters, and applied-filter indicator intact, including when the user returns to a filter whose first read is still pending.
