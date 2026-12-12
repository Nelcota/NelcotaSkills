# Verifying application security controls

## Permission and ownership

For a protected mutation, write down the actor, action, resource, workspace, and effect. Change one dimension per test. Start with the permitted case so a handler that rejects everyone cannot pass the suite.

| Local fixture | Evidence for the example rename policy |
| --- | --- |
| Editor, own workspace | The title changes once. Ownership and unrelated fields stay unchanged. |
| Viewer, same workspace | The operation is denied and the record stays unchanged. |
| Editor, different workspace | The operation reveals no foreign record and makes no change. |
| Missing identity | No protected effect occurs. The response follows the application's authentication contract. |

If authorization lives in middleware, trace how the actual handler is registered. If the database enforces isolation, check which role the application uses and whether that policy covers this action. An unavailable deployment policy is an evidence gap. An in-memory test cannot establish how the production database enforces access.

When ownership can change between a read and a write, keep the ownership constraint in the write itself or verify equivalent transaction guarantees. In a local fixture, transfer the record between the two steps. Check the affected record count before reporting success or emitting a success event.

See the [OWASP Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) for policy enforcement and regression testing.

## Object-level authorization

An insecure direct object reference (IDOR) occurs when the application accepts a reference to a protected object without enforcing the caller's permission for that object. In an API this is a form of broken object level authorization (BOLA). A reference can legitimately be public. Establish the access rule before classifying a finding.

For a local test, hold the workspace, role, and resource constant. Vary only the verified actor and the explicit grant. Use the [private notes example](../examples/private-notes.mts) when sharing a record grants read access only.

| Relationship to the note | Read | Edit |
| --- | --- | --- |
| Owner in the workspace | Return public fields | Update only the title |
| Named reader in the workspace | Return public fields | Deny and preserve state |
| Other member with the same role | Return no content | Deny and preserve state |
| Same local user ID in another workspace | Return no content | Deny and preserve state |

Use the application's verified identity. Scope the data operation to the authorized records and the requested action. For nested records, enforce the parent-child relationship. For batch changes, apply the rule to each record and verify the documented all-or-nothing or partial-success behavior. Check that denied actions leave stored data and downstream work unchanged.

An opaque ID, a hidden button, or a workspace check alone cannot establish a private record's access policy. Conversely, a shared authorization layer or database policy may already enforce it. Confirm the effective policy before requesting another check. See the [OWASP IDOR Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html).

## Cached reads and deferred work

Classify the value by audience. A public, identical response can be shared. A private view can depend on workspace, resource, role, individual grants, or policy version. Establish the current permission before serving a cached result. Check invalidation when the resource changes visibility or ownership.

| Transition | Local assertion |
| --- | --- |
| Cold read followed by an identical read | The second read actually uses the cache. Both return the same permitted fields. |
| Same local resource ID in two workspaces | Each workspace gets its own content in either request order. |
| Editor becomes a viewer | The next response contains only viewer fields, even with a warm editor entry. |
| Membership ends | A cached success cannot supply a protected response. |
| Record is reassigned | After the change commits, the old owner cannot retrieve the previous representation. |

For a queued operation, distinguish permission to schedule the job from permission to perform it. Establish whether the contract uses a grant captured at submission or a fresh decision at execution. Simulate a membership change before the worker runs and check the protected effect against that contract. Inspect retries for repeated effects and the dead-letter record for unexpected private fields.

The [OWASP multi-tenant guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html) covers isolation across storage, caches, and sessions.

The [preview example](../examples/project-preview.mts) assumes every current workspace member may read every published title. It models one in-memory cache and explicit invalidation by the writer. For a service with record-level grants, check that grant before delivering any fields. For multiple cache instances, verify that all relevant copies expire or receive the invalidation.

## Access changes during a read

Use the [temporary preview](../examples/temporary-preview.mts) when the policy requires current authority at delivery. In this fixture a named reader may see one immutable note version in one workspace during a [local policy day](time-windows.md). The service holds the clock and grant. Storage supplies the title. Only the note ID and title may leave the service.

| Test | What establishes the result |
| --- | --- |
| Read twice under the same grant. | Both results contain exactly the permitted fields. A load counter records one storage read. Modifying a returned object cannot change the cached title. |
| Keep the cache warm. Change only the actor, workspace or note ID. | Each unauthorized read returns no content. An authorized read still works. |
| Advance the service clock to the exclusive end of the grant. | The last permitted instant succeeds and the cutoff denies access even when the title is cached. |
| Hold a storage response. Revoke the grant, expire it or change its version in separate runs. | Resume the response. The old title is neither returned nor added to the cache. A fresh grant for the original version requires another storage read. |
| Have storage return the wrong workspace, note or version. | Discard the response. A later valid response for the requested key succeeds. |

Run `node examples/temporary-preview.mts` from the skill folder. It imports [the clock helpers](../examples/access-window.mts) and exercises warm reads, access changes and a delayed storage response. For overlapping requests, also complete the newer authorized version first. Verify the older result cannot displace it in the cache.

Use a controllable promise or barrier to pause exactly after the first access decision. Verify the load started before changing the policy. Avoid sleeps and real clock changes. Record the rule, transition, decision point, returned fields and load count. If delivery after revocation is intentionally allowed, identify the policy that grants that authority and test its limits.

This fixture uses one in-memory cache, a synchronous grant lookup and immutable versions. It cannot establish session authenticity, distributed revocation latency or browser cache behavior. For a browser flow, separately check [literal rendering](rendering.md) and whether a late response can repopulate a view after sign-out or account switching.

## Input and output fields

List editable fields for this operation. Compare them with both runtime parsing and the final update object. Type annotations alone leave the original runtime object intact. Construct the update from validated values. Follow the existing contract for unknown fields, whether it rejects or ignores them.

Build the public response from the fields its audience needs. Give the synthetic record an extra internal field and assert the exact serialized shape. This catches accidental disclosure when the storage model grows. See [OWASP guidance on mass assignment](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html).

## Logs and errors

Inspect the final event after serializers, exception handlers, and telemetry enrichment. Use synthetic markers for sensitive values. Check normal and exceptional paths with an in-memory recorder. Assert that the expected event still arrives and contains only approved fields. Never paste a real secret into a fixture, finding, or screenshot.

Preserve useful incident context such as the operation, outcome, and a server-generated correlation ID when permitted. If a real credential appears in supplied material, identify its location without reproducing the value and recommend the owner's incident process. See the [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

Check the event sink's failure contract. If a record has already changed and the event writer throws, compare the caller's result with committed state. For best-effort telemetry, test that a failed sink leaves the operation's outcome intact and exposes a safe failure signal. For mandatory audit records, verify the application's durability guarantee, such as committing the event and change together.

## What the tests establish

A mock that silently scopes all reads can conceal an omitted workspace constraint. Assert the arguments passed to the repository or use a local implementation containing two tenants with the same local ID. A mock proves only the behavior exercised at that interface. Record untested database, middleware, queue, and deployment behavior separately when relevant.
