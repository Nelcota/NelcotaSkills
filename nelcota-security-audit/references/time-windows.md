# Time zones and access windows

Start with a precise rule. “Access lasts 24 hours after approval” measures elapsed time. “Access lasts through December 12 in São Paulo” ends when December 13 begins in the policy zone. “Open at 09:00 every business day” needs a local calendar, time zone and recurrence policy. Ask which rule applies when the distinction could change access.

## Identify the source of authority

- **Instant.** For an issued grant, expiry, or audit event, require an unambiguous instant at the service boundary. Use a timestamp with a known offset or an epoch with explicit units. Compare instants on the enforcing service using its trusted clock. Render them in the viewer's zone only for display.
- **Calendar date.** Keep a date-only value as a calendar date. Resolve it in the zone that owns the rule, such as a workspace's configured IANA zone. Changing the browser or server zone must not change access. A profile update should affect an existing grant only if its policy says so.
- **Scheduled local time.** Keep the intended wall time and named zone, such as `America/Sao_Paulo`. A fixed offset describes one instant's relationship to UTC. It cannot express future changes to zone rules. Decide how changes to the [IANA time zone database](https://www.iana.org/time-zones) affect future runs versus already issued deadlines.
- **Duration.** For an elapsed lifetime, add the duration to the issuance instant. For a calendar day, resolve the start of that local date and the start of the next independently. The first valid instant can occur after midnight. Avoid a hard-coded end of day or a fixed 24-hour increment.

## Verify decisions across layers

1. Trace a synthetic timestamp from the API through storage, serialization, cache, worker and display. Confirm units, precision and zone conversion at each boundary. Round-trip the same instant expressed with two offsets. Reject an offset-free local timestamp when the contract requires an instant.
2. Establish whether each endpoint is inclusive. The [example](../examples/access-window.mts) accepts the start and excludes the end. Test immediately before, at and after both boundaries using the actual storage precision. Include revoked grants and a cache warmed before expiry. If work runs later, establish when authorization must still hold.
3. For JWTs, [RFC 7519](https://www.rfc-editor.org/rfc/rfc7519.html#section-4.1.4) defines NumericDate in seconds. Check the verifier's expected units and configured clock tolerance. With zero tolerance, `nbf` is inclusive and `exp` is exclusive. Test tolerance separately from time-zone conversion. Keep the verifier's other checks enabled.
4. For local schedules, decide what happens to a skipped time and to a repeated time. The example rejects both until the caller resolves them. If a job should run exactly once per business day, identify it by the operation, workspace and policy date. Verify that scheduler retries and repeated hours do not duplicate the effect.
5. For daily quotas, test two requests on opposite sides of local midnight and two on the same local date but different UTC dates. Confirm which zone governs the reset. Check the rule for changes of workspace zone during an active period.

## Local fixtures

Supply the policy zone as a standalone name, such as `America/Sao_Paulo` or `UTC`. Reject a numeric offset or a complete timestamp in that field, even if a date library can extract a zone from it. Keep the calendar date, policy zone and service clock independent in the fixture.

| Case | Expected observation |
| --- | --- |
| December 12, 2026 in São Paulo | The exclusive end is December 13 at 03:00 UTC. At 02:59 UTC it is still December 12 locally. |
| November 4, 2018 in São Paulo | The day began at 01:00 local time. A midnight-only assumption loses the correct boundary. |
| March 8 and November 1, 2026 in New York | The local dates span 23 and 25 hours respectively. A fixed 24-hour grant still lasts exactly 24 hours. |
| Server runs in UTC, São Paulo or Kathmandu | The same trusted instant and policy zone produce the same decision in every process. |

See the Temporal references for [resolving local times](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal/ZonedDateTime/from) and [calendar arithmetic](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal/ZonedDateTime/add). Report the clock, policy zone, expected cutoff, observed decision and any unverified storage or scheduler behavior. A display-only difference needs separate classification from a change in access.
