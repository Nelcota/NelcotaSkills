---
name: nelcota-mutation-audit
description: Audit actions that change data in a web interface outside a form submission, such as toggles, favorites, inline edits, reordering, archiving, and deletion. Use for optimistic updates that never roll back, repeated clicks that leave the UI and server out of sync, missing or broken undo, counters that go stale after a change, and changes lost when the request fails or the user leaves. For form submission use nelcota-form-audit; for read states use nelcota-async-state-audit.
---

# Nelcota Mutation Audit

Audit the actions on one screen that change saved data. Track three values for each affected item: the value the user last asked for, the value the server last confirmed, and the value the UI displays. While a request is pending, an optimistic screen displays the requested value and a pessimistic one displays the confirmed value. Once requests settle, the displayed value must equal the confirmed one. After a success, that is the value the user asked for. After a failure, the screen tells the user that their change was not saved.

## Choose the probe

1. List the screen's mutations and the item each one changes. For each, find the request, its payload, and every place the change appears: the control itself, counters, badges, sort order, and other views of the same item. Note whether the UI updates before the response (optimistic) or after it (pessimistic).
2. Establish the expected behavior from the product requirement. Decide what a failure should look like, whether the action needs confirmation or undo, and which value should win when the user changes their mind while a request is pending. State any assumption that affects the verdict.
3. Reproduce the reported symptom with normal timing, then isolate the first transition that diverges. Change one condition per comparison, such as a success versus a failure, or one click versus two. Use the [diagnosis guide](references/diagnosis.md) when more than one mechanism can explain the observation.

## Probes by scenario

1. **Optimistic update and rollback.** Hold the request and check that the control and every derived value show the new value, with pending feedback where the product calls for it. Fail the request. Verify that the control, counters, and order return to the last confirmed value, that an error names the item, and that focus stays where the user left it. Reload the page and compare with the server. For a pessimistic action, verify that nothing claims success before the response.
2. **Repeated input.** While the first request is held, change the same item again, then again. Count the requests and read their payloads. If the client sends more than one at a time, release them in order, and in a separate run out of order. If it waits for each save to settle, check that it then sends the latest choice once. The final server value must match the final displayed value and the user's last intent. A toggle that sends "flip" instead of the target value, or two overlapping writes the server can apply in either order, will drift.
3. **Destructive actions and undo.** Delete or archive an item and check the confirmation or undo the product promises. Use undo inside the window and verify that the item returns in its original position, with no request sent or with a compensating request that succeeds. Let the window expire, fail the commit, and verify that the item comes back with an explanation. Delete a second item while the first can still be undone, and check what happens to the first. Delete an item while one of its saves is pending, undo, and verify that the item and server end with the user's last choice. Check where focus goes when the item disappears, when undo appears, and when undo closes.
4. **Derived state.** After each success and each rollback, compare counters, totals, empty states, filters, and sort order with the items shown. Open another view of the same item, such as a detail page or a second list, and check that it reflects the confirmed value without a manual reload.
5. **Leaving and reconnecting.** Start a mutation, or a deferred one such as a delete waiting for its undo window, then navigate away, close the tab, or go offline. Check on the server whether the change was saved, lost, or duplicated, and whether the app warned the user when a change could be lost. Change the item twice while its first save is held, then leave: a request sent while leaving can reach the server before the held one, so check that the server keeps the last choice. When the connection returns, verify that queued changes are sent once.

## Control request order

Use Playwright interception to hold, fail, or reorder writes. Observe the matching request before changing it, and match on method, item, and payload so reads to the same endpoint pass through. Install Playwright's clock before navigation when an undo window or debounce decides the outcome. Confirm the server state with a read that bypasses the page's cache, since the UI alone cannot prove a write landed.

## Report evidence

For each finding, give the action and item, the requests with their payloads and outcomes in order, the values the UI showed at each step, and the value the server holds afterward. Include the counter or other derived value when it disagrees. Name the cause when the trace or source establishes it. If a step was unreachable or the server state could not be read, report it as unverified with the reason. Replay the same steps after a requested fix.

## Run the tasks example

The [tasks page](examples/tasks.html) uses a [local server with sample data](examples/site.mts). Mark a task done to save it optimistically, and delete a task to get five seconds to undo before the delete is sent. Each save carries a `Write-Order` header with a page ID and sequence number, and the server ignores a save that arrives after a newer one from the same page.

Start it from this skill's folder. It needs only Node.js 26.

```sh
node examples/site.mts
```

The server listens on port 4173. Pass another port as the first argument, or `0` for a free one. Open the address printed by the server.

The page shows the expected behavior for the probes above. A failed save rolls back the checkbox and the open count. Changing a task twice while its first save is pending sends the last choice once that save settles, and undoing a delete that interrupted the save resumes it. A delete waits for its undo window, and a failed delete restores the task. A save that failed while its task waited for undo is sent again. Leaving the page sends a pending delete and a choice that is still saving, and the server keeps the last choice even when an earlier save is still held. The [worked comparison](references/diagnosis.md#worked-comparison) walks through two of these cases.
