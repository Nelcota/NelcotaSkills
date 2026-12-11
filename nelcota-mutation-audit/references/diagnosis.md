# Diagnose mutations

Use this reference when a symptom could come from several paths or a browser test cannot yet prove what the server received.

## Pick the smallest comparison

| Observation | Next probe | Evidence for the verdict |
| --- | --- | --- |
| The UI shows a change that is gone after reload | Compare the request payload and response with the displayed value. Check whether a failure path updates the UI. | Whether the request was sent, what it carried, its outcome, and whether the UI rolled back on failure. |
| Two quick clicks leave the item in the wrong state | Hold the first request and count the requests the second click sends. Read the payloads. Release them in both orders. | Whether each request carries the target value or a relative change, and whether the client serializes writes per item or lets them race. |
| A counter or badge disagrees with the items | Change one item, then fail the same change. Compare the counter after each. | Whether the counter is derived from the displayed items or patched separately, and whether rollback restores it. |
| Undo brings the item back in the wrong place or not at all | Delete the first, a middle, and the last item and undo each. | The original position, the restored position, and whether a delete or compensating request was sent. |
| An undone item shows a value the server does not hold | Change the item, delete it while the save is pending, release the save, then undo. | Whether the client resumes the save it stopped for the delete, and which value the server holds afterward. |
| The server rejects a change made from another tab | Change the item in a second tab, then change it in the first. | The rejection status, such as 409 or 412, the value the first tab displays afterward, and whether it tells the user to review the newer value. |
| The item disappears and returns later | Compare an immediate delete with one that waits for undo. Fail the commit. | The time the request was sent, its outcome, and whether the restore is announced. |
| A change made just before leaving is lost | Start the change, navigate away, then read the server. Repeat with a held request, and with a second change while the first save is held. | Whether the app flushes pending work on `pagehide`, uses `keepalive` or `sendBeacon`, or warns before leaving. Requests sent while leaving are not ordered after earlier ones, so check whether the server can tell the newer write, such as by a sequence number or version. |
| A retried delete reports an error | Let the first delete succeed on the server but fail on the network, then retry. | Whether the client treats "already gone" (often 404 or 410) as success for an idempotent action. |

## Establish what happened

Register request observation before the action. For each write, record the trigger, the item, the payload, when it was sent, and how it ended. Read the server state through the API or test hooks after the UI settles, because a correct-looking screen can hide a write that never landed and a rolled-back screen can hide one that did.

Hold writes explicitly and release them on observed events, so a regression test does not depend on timing. When an undo window or debounce decides whether a request is sent, control time with Playwright's clock and advance it past the window rather than waiting in real time. After a release, wait for a UI signal that the response was handled, such as the item's busy state clearing, before asserting that nothing else changed.

## Worked comparison

In the tasks example, hold the save for **Renew passport**, then check and uncheck it. Only one PATCH is in flight, carrying `done: true`. Release it and observe a second PATCH carrying `done: false`, sent only after the first settled. The server ends unchecked, matching the screen and the open count. If the page instead sent a request per click, both would race and either value could win on the server.

Now delete **Pay electricity bill**, let the undo window expire, and fail the DELETE. The task reappears in third place with an alert and the open count goes back up. Delete it again and let the request through: the server no longer lists it, and the count stays one lower after reload.
