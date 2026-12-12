# Coverage by application boundary

For each in-scope operation, consider the full path from the caller to the final effect. Use the table to choose relevant checks, then assess their evidence independently. A single operation can touch several rows. For a narrow question, apply the relevant rows directly.

For broad reviews, compare the product's intended flows with its declared routes, event handlers, jobs, deployment configuration, and test inventory. Include older supported versions and alternate entry points to the same operation. Mark unavailable layers as unverified. Split materially different permission models or user journeys into separate reviews.

The labels below are local review areas. The final column points to related chapters in [ASVS 5.0.0](https://github.com/OWASP/ASVS/tree/v5.0.0/5.0/en), categories in the [OWASP Top 10 for 2025](https://owasp.org/Top10/2025/), and risks in the [API Security Top 10 for 2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/). These pointers help select questions. They do not establish compliance with individual requirements.

| Area | When to apply | Evidence to seek | Related topics |
| --- | --- | --- | --- |
| inventory | Services, route versions, workers, admin surfaces | Compare approved operations and exposed versions with the supplied routing and deployment manifests. Identify who can invoke each path. | V4 V15 A06 API9 |
| authentication | Login, MFA, enrollment, password or account recovery | Check how the server establishes identity and whether account recovery preserves required assurance. Verify expiration and single use with a fake clock. | V6 A07 API2 |
| sessions | Cookies, session stores, logout, privilege changes | Confirm renewal at privilege changes, expiry, invalidation, cookie scope, and the behavior of active clients after revocation. | V7 A07 API2 |
| tokens | Signed tokens, OAuth, OIDC, delegated grants | Locate the trusted issuer, intended audience, token purpose, lifetime and grant checks. Verify the callback belongs to the initiating session. | V9 V10 A07 API2 |
| authorization | Protected functions, resources, fields, batches | Check action, object, relationship, and field permissions separately. Compare actors with the same role and different grants. | V8 A01 API1 API3 API5 |
| isolation | Workspaces, shared caches, background work | Check how current authority and tenant identity survive cache reuse, membership changes and handoffs. | V8 V14 A01 API1 |
| browser | Cookie-authenticated writes, cross-origin reads, redirects, frames, messaging | Distinguish CSRF protection from CORS. Check sender identity, destination policy, framing rules and effective browser response headers. | V3 A01 A02 API8 |
| rendering | Templates, rich text, DOM updates | Check the final rendering context, sanitization policy and literal text preservation. | V1 V3 A05 |
| interpreters | Database queries, search filters, commands, templates | Verify separation of values from query or command structure. Check how user-selectable fields map to fixed identifiers. | V1 A05 |
| parsing | JSON, XML, imports, serialized objects, typed input | Verify allowed fields, types, bounds, parser options, and server-owned values after conversion. | V1 V2 A05 A08 API3 |
| files | Uploads, archives, downloads, signed links | Check storage isolation, file handling limits, path containment, retrieval authorization, and response type. | V5 A01 A02 |
| outbound | URL import, web previews, external callbacks | Verify SSRF prevention through destination and network policy at connection time, including redirects. | V4 V13 A01 API7 |
| integrations | Webhooks, RPC, queues, third-party APIs, model-assisted actions | Verify source authenticity, schema compatibility, account binding, replay permissions, partial responses and independent authorization at each [handoff](change-review.md#reconcile-the-handoffs). | V4 V15 A08 API10 |
| workflow | State transitions, balances, quotas, one-time actions | Check permitted ordering, authoritative values, atomicity, retry semantics and concurrent effects. | V2 A06 API6 |
| time-windows | Temporary access, token expiry, daily quotas, scheduled work | Check the trusted clock, units, policy time zone, inclusive or exclusive cutoffs, daylight saving transitions and duplicate effects. See [time windows](time-windows.md). | V2 V7 V9 A01 A07 API2 |
| resources | Expensive work, exports, pagination, queues, GraphQL | Verify bounds on work, time, memory and downstream cost per request and actor. | V2 V4 A06 API4 |
| realtime | WebSockets, subscriptions, WebRTC | Check connection and message permissions, loss of access during a session, signaling authorization and media consent. | V4 V17 A01 API5 |
| cryptography | Password storage, keys, secrets, encrypted data | Confirm purpose-specific library use, key ownership, rotation and safe behavior when key material is unavailable. | V11 V13 A04 |
| transport | TLS clients, service connections, proxy termination | Check peer verification, trusted proxies, forwarded identity and protection between hops. | V12 A04 |
| privacy | Personal or confidential data, search indexes, exports, retention, backups | Compare each copy with its intended audience, purpose and lifetime. Verify access after revocation, reindexing or restore. | V14 A01 API3 |
| configuration | Runtime flags, cloud roles, service identities, deployment | Compare effective production settings with secure defaults and least privilege. Identify which controls depend on the environment. | V13 A02 API8 |
| supply-chain | Dependencies, build jobs, artifacts, updates | Trace the selected version and source through build and release. Check review boundaries, credentials, provenance and artifact verification. | V15 A03 A08 |
| telemetry | Logs, traces, audit records and alerting | Verify expected events and alert delivery without recording raw credentials or personal content. | V16 A09 |
| failures | Exceptions, unavailable dependencies, retries, cancellation | Check that permission uncertainty prevents protected effects, partial writes have a defined outcome, and errors preserve confidentiality. | V16 A10 |

## Apply it to a change

For a feature that imports a workspace logo from an approved media provider, begin with the caller's right to change that workspace. Follow the source selection through the outbound client, provider response, image limits, storage, delivery, cache, and telemetry. Use a fake transport and a tiny synthetic file. Confirm the previous logo remains available if processing fails. Check what a retry publishes.

If the local client enforces the approved destination but the deployment's network policy is unavailable, record the local observation and the missing evidence separately. A passing image test says nothing about who can publish the image. Revisit the table whenever a shared service adds a new boundary.

For a release review of the bundled note examples, the in-memory checks establish read and edit behavior for supplied identities. The preview shows how an ordinary text container handles literal text. Neither fixture establishes who can create a note, how the server assigns its owner, or how the deployed route verifies membership. If these decisions are in scope, keep them unverified pending the relevant source or tests. Zero confirmed findings can coexist with incomplete coverage.

## Optional local coverage check

For a repeatable review, run the [coverage helper](../scripts/coverage.mts) with Node.js 26 from the installed skill folder. Use a fresh, private path for the template. The helper reads local records only. It does not inspect application code, contact services, or approve a release. For individual requirements use a separate [ASVS record](asvs.md).

```sh
node scripts/coverage.mts --template > review.json
node scripts/coverage.mts review.json
```

Set `scope` to the operation, actors and environment. Put the reviewed snapshot identifier in `revision`. Each row has an `area`, `status`, `evidence`, and a `findings` array of unresolved finding IDs. Keep evidence concise and redacted. Link it to a source location, test, or policy decision. Track details in the review report.

Use visible, single-line revision labels and finding IDs. Control characters, invisible formatting characters and malformed Unicode are invalid in identifiers. A blank or invalid `revision` makes a current record incomplete and sets `revisionMissing`. Invalid finding IDs make the input invalid. Evidence may span multiple lines.

Older records without a `revision` field still show all recorded decisions. A standalone check sets `legacyFormat`, `revisionMissing` and `incomplete` and returns exit 1. Verify the original snapshot and add its identifier to a copy. If the original scope included that identifier, separate it from the operation, actors and environment. Never substitute the latest revision for an unknown one.

For release decisions, pass `--expect-revision` with the exact snapshot ID from the trusted release process. Replace `release-42` with that value. The option checks the single record or the head of a comparison. A mismatch or missing field returns exit 2. This checks the label only. Verify the origin of the record separately.

```sh
node scripts/coverage.mts --expect-revision release-42 review.json
node scripts/coverage.mts --asvs 2 --expect-revision release-42 --compare base-l2.json head-l2.json
```

For a reviewed row, identify the evidence location, the condition exercised, the observed effect and its limits. For example, “Temporary preview, delayed read. Revoked the reader before storage returned. No title was delivered. The next authorized read loaded storage again. Single process only.” If the deployment also uses a shared cache and its behavior is unknown, keep isolation unverified and preserve this local observation.

For records created before `time-windows` was added, keep the existing decisions and append the missing row from a fresh template. Assess timing separately from authentication. A valid session may still be outside a permitted access window.

Use UTF-8 or BOM-prefixed UTF-16LE. Each JSON field must occur once. Keep one row per area and list related finding IDs in its array. If two areas share a root cause, use the same ID in both. The summary counts distinct IDs and omits free-form text. The original file still contains your notes.

- `reviewed` means the scoped control was assessed. Include evidence even if no issue was found.
- `unverified` means evidence is missing or incomplete. Name the unresolved question. Retain any confirmed finding IDs. For example, if direct GraphQL reads were checked but nested reads remain unverified, record both observations here.
- `not-applicable` means the feature is absent or the requirement's condition does not hold. Explain why.
- `out-of-scope` means the agreed boundary excludes this area. Record the boundary. Missing access to an in-scope component belongs under `unverified`.

Exit 0 means every area was accounted for, at least one was reviewed, and no open finding or evidence gap was recorded. Exit 1 flags an incomplete review or open findings. Exit 2 signals an invalid input or invocation. The summary lists excluded areas separately. The helper checks the record's structure and cannot judge whether evidence is sufficient. Never use its exit code as a security certification.

## Compare two revisions

Use two private records in base-to-head order. Both need the same exact nonempty `scope`, distinct nonempty `revision` labels and the same profile. Use immutable revision identifiers where possible. Migrate legacy records before comparing them. If the actual boundaries differ, assess the records separately.

```sh
node scripts/coverage.mts --compare base.json head.json
node scripts/coverage.mts --asvs 2 --compare base-l2.json head-l2.json
```

- `coverageLost` lists previously reviewed areas that are missing, lack evidence or no longer have reviewed status. `coverageGained` shows the reverse. `newExclusions` also flags a change between exclusion types. Check the reasons even when the head record alone looks complete.
- `unchangedEvidence` lists areas reviewed on both revisions with identical evidence after trimming surrounding whitespace. It is advisory and leaves the exit code unchanged. For a changed flow, link the new test run or explain why the previous evidence still applies. If neither is available, mark the decision unverified. Editing a sentence cannot establish that a test ran.
- `newlyListed`, `retained` and `noLongerListed` count distinct IDs across all rows. The first two show affected areas at head and the last shows areas at base. Moving an ID to a different row preserves its identity. Match IDs in the private files to [verify the actual change](change-review.md#reconcile-findings-across-revisions).
- `baselineIncomplete` flags gaps in the base. Inspect that file separately for details. `current` contains the head summary. Neither labels nor evidence are printed. Matching labels cannot establish trustworthy provenance, correct ordering or fresh evidence.

Exit 1 means `needsReview` is true. Either record is incomplete, the head lists open findings, coverage was lost, an exclusion was added or reclassified, or an ID disappeared. A verified fix still triggers this reminder when the ID is removed. Document the retest in the report. Exit 0 means none of those conditions were recorded. Exit 2 indicates invalid or incompatible inputs. Keep the merge decision separate.
