---
name: nelcota-mutation-audit
description: Audit browser actions that change saved data outside form submissions. Use for optimistic updates, rollback, repeated clicks, undo, stale counters, and writes lost on navigation.
---

# Nelcota Mutation Audit

For each affected item track the user's last intent, the displayed value, and the last confirmed server value. Establish the product's rules for pending changes, failures, conflicts, and undo. A local optimistic update or a successful refresh alone cannot establish persistence.

## Trace one change

Use disposable records in a local or test environment for writes, deletes, and retries. Identify the action, request, item, payload, and dependent views. Reproduce normal timing first. Observe requests before intercepting them and match method, operation, item, and payload. Leave unrelated reads alone.

Hold and release requests on observed events. Install a controlled clock before navigation for debounce or undo windows. Distinguish delaying a request before it reaches the server from delaying its response after commit. Verify persistence with an independent uncached read or test hook. A lost response can leave the write committed.

## Choose the relevant comparisons

- **Save and rollback.** Hold a save and compare pending feedback with the intended optimistic or pessimistic behavior. Release a success, then repeat with a rejection. Check the confirmed value, item-specific feedback, focus, and any newer edits before judging rollback.
- **Repeated changes.** Change the same item twice, then try three changes. Count requests and compare target values with relative toggles. For queued writes inspect the next payload. For parallel writes test both delivery orders and compare final state with the accepted intent or conflict policy.
- **Delete and undo.** Verify the promised confirmation or undo, original position, focus, and any compensating request. Fail the commit after expiry. Try a second delete inside the window and undo a deletion that interrupted a save. Check whether the pending edit survives.
- **Derived state.** After success and rollback verify counters, totals, sort order, filters, empty state, and other mounted views against the relevant dataset.
- **Leaving and reconnecting.** Leave with a pending save or deferred delete. Repeat after another edit while the first save is held. Check for warnings, reordered writes during unload, loss, and duplicate replay after reconnecting.

See [diagnosis](references/diagnosis.md) for conflicts, retries, and ambiguous outcomes. Report the action, ordered requests and outcomes, relevant payload fields, UI transitions, and independent server evidence. State which steps or persisted values remain unverified. Replay the failing sequence after a requested fix.

Run `node examples/site.mts 0` here with Node 26 and open the printed URL for the [worked comparison](references/diagnosis.md#worked-comparison). The [tasks view](examples/tasks.html) offers five seconds to undo. Its [server](examples/site.mts) uses `Write-Order` to ignore older saves from the same page.
