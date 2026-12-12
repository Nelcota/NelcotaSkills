# Diagnose asynchronous read states

Use this reference when the symptom could come from several paths or a browser test cannot yet prove the request order.

## Pick the smallest comparison

| Observation | Next probe | Evidence for the verdict |
| --- | --- | --- |
| No request when the user types or changes a filter | Check whether the controls require Apply, use debounce, or filter client-side. For debounce, pause long enough for the configured interval to elapse or advance the app's clock in a test. | The committed criteria, the action that commits them, and the result of that action. A keystroke that never commits has no request to race. |
| No request when returning to a recent search | Compare the first visit with a revisit using the same criteria. Observe the cache or prefetch path before forcing a miss. | Whether the revisit follows the expected freshness policy and whether cached data belongs to the applied criteria. |
| Existing rows remain during an update | Compare a refresh of the same criteria with a change to different criteria. Give the responses distinct rows and counts. | The identity and labeling of pending rows, then the final rows and count after the current response is applied. |
| The list appears empty | Compare pending, success with zero results, and terminal failure. For a paginated view, check whether only the current page is empty. | A completed result for the current criteria and the scope of the empty message, such as this page versus all matching results. |
| A refresh reports success with missing or broken rows | Return a valid empty list, malformed JSON, then a well-formed payload missing a required field. Check the API contract for valid partial results. | Whether validation happened before replacing rows and counts, what data was retained, and whether a retry can recover. |
| A filter change mixes results from different pages | Hold the next page of A, apply B, then release the old page. Repeat with a different sort or scope if it changes the cache key. | Inspect appended IDs, totals, cursor and availability of the next page. Confirm whether a later revisit reads a polluted cache even if the current DOM stayed correct. |
| Two reads appear for the same criteria | Distinguish the initiating action, prefetch, automatic retry, and revalidation. Hold two occurrences separately when they can legitimately overlap. | Which occurrence owns the displayed state. The count of requests alone leaves that question open. |
| A response seems to move the UI backward | Give the earlier and current requests distinct payloads. Check both completion orders. Include a same-query replay if a user can return to the same filter before the first response settles. | The response the app processed, the result set it committed, and whether an earlier completion changed rows, error, count, or loading. |

## Establish what happened in the browser

Register request observation before navigation or the action. For each matched read, record its trigger, criteria and occurrence, arrival, delivery or cancellation, and the affected UI. When the view uses a shared endpoint or batched transport, match on the operation and variables. Keep the probe scoped to the view's read.

Hold the request explicitly, assert the pending state, and then release it. A timed network delay can be useful for manual exploration. For a regression test, release requests on observed events so the order stays reproducible under load.

After release, synchronize with the stage that could change the UI. A Playwright `response` event establishes that headers arrived. Body completion establishes that the payload is available. When testing that an earlier response has no effect, use an app or browser-side signal after the relevant handling step. The orders test observes the next browser frame after the awaited fetch or JSON continuation in its synchronous rendering path. For a view that schedules later work, follow that render or update instead of assuming a frame is sufficient. For a cancelled request, confirm that it reached the cancellation path and verify that cancellation leaves the current UI usable.

## Locate a stale update

Separate the steps that can finish independently. For example, let A receive headers and pause its JSON continuation. Apply B and let B fail. Resume A and wait for its handling to finish. If the current error disappears, inspect the last ownership check before rows, cache or status changed. A check immediately after `fetch` leaves a gap across a later `await`. Trace success, error and `finally` separately.

For a view that shows only the latest query, identify the current occurrence at commit time. For independent panels, use each panel's own scope. For infinite scrolling, multiple pages may legitimately belong to the same query. Check merge order and deduplication before recommending that older responses be dropped.

Cancellation and stale-result protection answer different questions. Verify whether the request, body read, or later transformation actually stopped. An abandoned view may share a read with an active consumer. Distinguish a superseded request from a timeout of the current request, which may require recovery. Check that a new attempt receives a usable signal.

## Worked comparison

Hold a refresh, then press **Cancel**. Check that the request was aborted, the existing rows remain, loading ends, and focus moves to **Try again**. Retry and confirm a fresh signal reaches the read. Repeat with a different filter and pause after JSON parsing. Cancel and resume the paused continuation. The cancelled result must leave the cancellation message intact. The example deliberately lets superseded reads finish when filters change so the following comparisons can exercise stale completions.

Start with the example orders list. Apply **Preparing** and hold the read that returns order `#1024`. Apply **Shipped** and release its read, which returns `#1025`, `#1026`, and `#1027`. Check the three rows and count. Release **Preparing**, observe its processing, and check that the same three IDs and count persist.

Refresh a populated list with a controlled HTTP 200 response containing one complete order and one without an ID. This view requires nonempty strings for ID, customer, status and fulfillment. Check that the complete previous list remains visible with a refresh error. Retry with `[]`. Only this valid empty result should clear the list and show the empty message.

Now fail an earlier filtered read while **Shipped** is pending. The pending indicator should remain visible and the earlier failure should leave the error and retry controls quiet. Release **Shipped** and verify its results. This ordering checks whether an earlier failure can clear pending state even when stale success responses are handled correctly.

If the app starts a new request when the user returns to a filter, apply **Preparing**, then **Shipped**, then **Preparing** again. Hold the first **Preparing** read and let the second **Preparing** read finish with an updated result set. Release the first read last. Both reads use the same criteria, so the result IDs distinguish the latest occurrence from the earlier one. If the app reuses the pending read by design, verify that reuse and record that the second **Preparing** request did not occur.
