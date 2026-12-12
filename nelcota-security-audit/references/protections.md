# Verify protections across a failure

For a consequential operation, name the protected effect and the condition that must hold at commit. Identify which component enforces it, how failure is observed, what limits the damage, and what restores a safe state. Adapt the checks to the actual architecture. Mark unavailable controls unverified.

## High-impact decisions

| Flow | Protection to verify | Local evidence |
| --- | --- | --- |
| Factor replacement, account linking, recovery | Require the assurance the product specifies for the change. Keep recovery paths, notifications and revocation consistent across self-service and support. | A synthetic session alone cannot replace a factor when fresh verification is required. Verify what happens to existing sessions, remembered devices and pending recovery grants. |
| Privileged exports, admin changes, bulk deletion | Bind confirmation to the exact actor, workspace, operation and material parameters. Enforce any required independent approval. At commit, verify current authority, expiry and single use together. | Change one approved field or revoke the actor's permission before commit. Verify no new job or mutation. Repeat an accepted submission and count committed effects. |
| Delegated administration and temporary support access | Scope elevation by tenant, action, duration and reason. Preserve the initiating and effective identities. Verify a revocation path independent of the elevated session. | After expiry, ordinary permitted operations still work and elevated ones stop. A queued action uses the intended authority at execution. |
| Shared infrastructure | Separate application, worker and deployment identities. Constrain data access and outbound calls to the resources each requires. Check that a privileged backend does not turn a caller's request into an unrestricted operation. | Use a recording adapter and representative policy fixtures. Confirm that denied operations make no protected call. Leave effective cloud permissions unverified without deployment evidence. |
| High-volume or irreversible actions | Enforce per-actor and tenant budgets as appropriate. Bound concurrency, fan-out, retries and work queued during dependency outages. | Use small fake limits. Check that exceeding one tenant's budget leaves another tenant's authorized request usable. Verify that retries respect the original budget. |

See [OWASP transaction authorization](https://cheatsheetseries.owasp.org/cheatsheets/Transaction_Authorization_Cheat_Sheet.html), [MFA guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html) and [microservice security](https://cheatsheetseries.owasp.org/cheatsheets/Microservices_Security_Cheat_Sheet.html).

## Containment and recovery

Use a tabletop exercise or isolated fixtures. Keep operational changes, notifications, revocations and restores out of a review-only task.

1. **Prevent.** Identify the last enforcement point. Withhold a required decision in a fake dependency. Confirm the protected operation cannot proceed under an unknown decision. Identify what remains available safely.
2. **Observe.** Specify the event, expected alert, recipient and response owner. Check the signal with a test collector and synthetic correlation ID. Distinguish application emission from confirmed delivery. Exclude secret values and private contents.
3. **Contain.** Identify the narrowest action that stops the affected operation. Verify how revocation reaches sessions, grants, caches, queued jobs and workers. Establish who can activate and reverse the control. Keep unaffected tenants available where feasible.
4. **Recover.** Identify the source of truth for interrupted work. Reconcile committed effects before retrying. Check the latest authorized restore exercise against recovery time and data-loss objectives. Verify that a restore or rollback cannot silently reactivate revoked access, deleted records or previously consumed jobs.
5. **Retest.** Pair a restored permitted action with a previously denied action. Verify reconciliation, cleanup of temporary privileges and restored monitoring. Record unresolved dependencies and the owner of each follow-up.

In a release review, connect these observations to the relevant matrix rows, especially authorization, workflow, isolation, resources, telemetry and failures. A working prevention check does not demonstrate that a restore will succeed. See [NIST incident response guidance](https://csrc.nist.gov/pubs/sp/800/61/r3/final).

## Worked local example

The [export queue](../examples/export-approval.mts) models a server-held confirmation for one export. Execute the following checks with a synthetic actor and destination.

| Change | Expected effect |
| --- | --- |
| Submit the exact approved operation twice | One pending job and at most one handoff to dispatch. |
| Change the actor, workspace, report or destination before submission | No job is created. |
| Revoke access or reach the expiry instant after submission | The pending job is cancelled. Restoring membership cannot reuse the spent confirmation. |
| Reach the cutoff during a policy lookup | Check the clock again after authorization. Neither admission nor dispatch may complete at or after expiry. |
| Move the clock backward during a lookup or before the recorded queue admission time | The example treats the decision as uncertain. No new job or dispatch is allowed at that step. A cancelled job requires fresh approval. |
| The policy service cannot decide | No protected handoff occurs. A thrown lookup error is surfaced to the caller. |

The example uses one in-memory process. Production systems need an equivalent atomic guarantee across workers and restart boundaries. Review durable storage, worker authorization, fault reporting and actual delivery separately. A handoff to a dispatcher is not proof of successful delivery.
