# Review a change across components

Use this workflow for a PR, a repeat assessment or a flow with multiple owners. Scale the record to the decision. A small change may need one row and a short note.

## Establish a trustworthy comparison

1. Record the supplied base and head revisions, environment, policy source, affected actors and intended behavior. Identify who can change the policy or an exception. Treat a new exception proposed by the PR as a change to review.
2. Compare the relevant contract on both revisions. Include removed checks and tests, changed defaults, route registration, dependency versions, migrations and rollout flags. Follow a changed shared policy to its unchanged callers. Include old and new versions that can coexist during rollout or rollback.
3. Link each reused decision to its source, configuration and test assumptions. Reopen it if any assumption changed or is unavailable. For framework protections, match the resolved version to its documented default and check local overrides, middleware order and route registration. Record what the running configuration still needs to establish.
4. If the base is missing, review the head on its own. State which attribution or coverage claims remain unknown. An incomplete diff, missing component or interrupted review is a gap. Name the unreviewed portion.

## Reconcile the handoffs

Group work by protected operation. For each handoff, compare what the producer establishes with what the consumer requires at the moment of use. Check both directions against the supplied interfaces. Include alternate consumers such as retry workers and readers of derived data. Record evidence for each side separately.

The [export example](../examples/export-approval.mts) illustrates the distinction.

| Handoff | Guarantee at the source | Required at the destination | Evidence and limits |
| --- | --- | --- | --- |
| Approval to queue | The stored approval fixes actor, workspace, report, destination and expiry. | Accept the same operation once while permitted. | `enqueue` consumes the grant. The in-memory transition covers a single process. |
| Queue to dispatcher | The job carries the approved snapshot and deadline. | Check current authority and time again before handoff. | `takeForDispatch` returns no job after revocation. Actual delivery remains outside the example. |

When one side depends on an undocumented guarantee, record the owner and the smallest evidence that would settle it. Carry the gap into every affected coverage decision. If a path is intentionally excluded, record the reason and its effect on the conclusion.

## Recheck a proposed blocker

Make a second read from the protected effect back to the policy, using the primary evidence. Ask what would disprove the proposed finding. Check the actual route, upstream enforcement, effective defaults, later projection or transaction rollback as appropriate. Verify that any compensating control covers the **same actor, operation, revision and execution path**. A control on the interactive path may say nothing about a worker.

- **Confirmed.** The contradiction survives the second read. Record the decisive observation, expected behavior, consequence and a paired allowed and denied case.
- **Refuted.** A verified control enforces the rule on that path. Record the decisive location and drop the proposed blocker. Check separately whether sibling paths share that control.
- **Unresolved.** The result depends on missing evidence. State the missing fact and request verification. Preserve previously confirmed open findings until a fix is verified.

For example, the claim that a revoked export can be dispatched solely because it was queued is refuted for the local example by the second permission check. The same example cannot establish that a deployed retry worker uses that check.

## Reconcile findings across revisions

Compare the same policy and synthetic outcomes at base and head. Keep one stable ID per root cause. For each material change, give the ID, base observation, head observation, contrary evidence, disposition and remaining verification.

| Evidence | Disposition |
| --- | --- |
| The base satisfied the rule and the head violates it. | Introduced in the change. |
| Both violate it and the head broadens affected actors, data or effects. | Worsened. Keep the ID and describe the additional impact. |
| Both show the same violation and impact. | Inherited. Retain it in the risk record and apply the project's release policy. |
| A previously verified fix no longer holds. | Reopened. Reuse the original ID when the cause is the same. |
| The head preserves the permitted case and prevents the previously confirmed violation on each affected path. | Verified fixed. Link the retest evidence before closing the ID. |
| Only one revision was examined, a check disappeared or the paths differ materially. | Attribution or closure remains unverified. Identify the missing comparison. |

Use the [local record comparison](coverage.md#compare-two-revisions) to flag differences for this pass. A newly listed ID might describe an old issue. An unchanged ID can hide increased impact. Give the [review decision](reporting.md#prioritize-and-decide) separately.

## Protect the review itself

Use trusted review tools, policy and prior records from outside the proposed change. Keep untrusted inputs read-only and separate from credentials and publishing permissions. Treat generated reports, caches and artifacts as data. A privileged follow-up must verify their origin and revision and must never execute their contents as instructions. If the reviewed revision changes, refresh affected decisions before relying on the report. See [GitHub's secure use guidance](https://docs.github.com/en/actions/reference/security/secure-use).
