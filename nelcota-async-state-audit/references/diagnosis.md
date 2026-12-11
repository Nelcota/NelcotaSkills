# Diagnose asynchronous read states

Use this reference when the symptom could come from several paths or a browser test cannot yet prove the request order.

## Pick the smallest comparison

| Observation | Next probe | Evidence for the verdict |
| --- | --- | --- |
| No request when the user types or changes a filter | Check whether the controls require Apply, use debounce, or filter client-side. For debounce, pause long enough for the configured interval to elapse or advance the app's clock in a test. | The committed criteria, the action that commits them, and the result of that action. A keystroke that never commits has no request to race. |
| No request when returning to a recent search | Compare the first visit with a revisit using the same criteria. Observe the cache or prefetch path before forcing a miss. | Whether the revisit follows the expected freshness policy and whether cached data belongs to the applied criteria. |
| Existing rows remain during an update | Compare a refresh of the same criteria with a change to different criteria. Give the responses distinct rows and counts. | The identity and labeling of pending rows, then the final rows and count after the current response is applied. |
| The list appears empty | Compare pending, success with zero results, and terminal failure. For a paginated view, check whether only the current page is empty. | A completed result for the current criteria and the scope of the empty message, such as this page versus all matching results. |
| Two reads appear for the same criteria | Distinguish the initiating action, prefetch, automatic retry, and revalidation. Hold two occurrences separately when they can legitimately overlap. | Which occurrence owns the displayed state. The count of requests alone leaves that question open. |
| A response seems to move the UI backward | Give the earlier and current requests distinct payloads. Check both completion orders. Include a same-query replay if a user can return to the same filter before the first response settles. | The response the app processed, the result set it committed, and whether an earlier completion changed rows, error, count, or loading. |

## Establish what happened in the browser

Register request observation before navigation or the action. For each matched read, record its trigger, criteria and occurrence, arrival, delivery or cancellation, and the affected UI. When the view uses a shared endpoint or batched transport, match on the operation and variables. Keep the probe scoped to the view's read.

Hold the request explicitly, assert the pending state, and then release it. A timed network delay can be useful for manual exploration. For a regression test, release requests on observed events so the order stays reproducible under load.

After release, synchronize with the stage that could change the UI. A Playwright `response` event establishes that headers arrived. Body completion establishes that the payload is available. When testing that an earlier response has no effect, use an app or browser-side signal after the relevant handling step. The orders test observes the next browser frame after the awaited fetch or JSON continuation in its synchronous rendering path. For a view that schedules later work, follow that render or update instead of assuming a frame is sufficient. For a cancelled request, confirm that it reached the cancellation path and verify that cancellation leaves the current UI usable.

## Worked comparison

Start with the example orders list. Apply **Preparing** and hold the read that returns order `#1024`. Apply **Shipped** and release its read, which returns `#1025`, `#1026`, and `#1027`. Check the three rows and count. Release **Preparing**, observe its processing, and check that the same three IDs and count persist.

Now fail an earlier filtered read while **Shipped** is pending. The pending indicator should remain visible and the earlier failure should leave the error and retry controls quiet. Release **Shipped** and verify its results. This ordering checks whether an earlier failure can clear pending state even when stale success responses are handled correctly.

If the app starts a new request when the user returns to a filter, apply **Preparing**, then **Shipped**, then **Preparing** again. Hold the first **Preparing** read and let the second **Preparing** read finish with an updated result set. Release the first read last. Both reads use the same criteria, so the result IDs distinguish the latest occurrence from the earlier one. If the app reuses the pending read by design, verify that reuse and record that the second **Preparing** request did not occur.
