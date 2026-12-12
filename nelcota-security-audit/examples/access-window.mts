/// <reference lib="esnext.temporal" />

import assert from "node:assert/strict";

type AccessWindow = { start: Temporal.Instant; end: Temporal.Instant };

// The service supplies the trusted instant. The viewer's time zone has no role in this decision.
export function allows({ start, end }: AccessWindow, now: Temporal.Instant) {
  return Temporal.Instant.compare(start, now) <= 0 && Temporal.Instant.compare(now, end) < 0;
}

export function oneDayAfterApproval(approvedAt: string): AccessWindow {
  const start = Temporal.Instant.from(approvedAt);
  return { start, end: start.add({ hours: 24 }) };
}

function requireNamedZone(zone: string) {
  if (typeof zone !== "string" || !zone || /^[+-]/.test(zone)) {
    throw new RangeError("A named policy time zone is required.");
  }
  // Temporal also accepts full date-time strings as zone inputs. Require a standalone name.
  new Intl.DateTimeFormat("en", { timeZone: zone });
}

export function localDay(date: string, zone: string): AccessWindow {
  requireNamedZone(zone);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError("Expected a calendar date.");
  const day = Temporal.PlainDate.from(date);
  // Resolve each day's first valid instant, even when the clock skips midnight.
  const start = day.toZonedDateTime(zone);
  if (!start.toPlainDate().equals(day))
    throw new RangeError("This date was skipped in the policy zone.");
  const end = day.add({ days: 1 }).toZonedDateTime(zone);
  return { start: start.toInstant(), end: end.toInstant() };
}

export function scheduledStart(local: string, zone: string) {
  requireNamedZone(zone);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local))
    throw new RangeError("Expected a local date and minute.");
  const time = Temporal.PlainDateTime.from(local);
  return time.toZonedDateTime(zone, { disambiguation: "reject" }).toInstant();
}

if (import.meta.main) {
  const saoPaulo = localDay("2026-12-12", "America/Sao_Paulo");
  assert.equal(saoPaulo.end.toString(), "2026-12-13T03:00:00Z");
  assert.ok(allows(saoPaulo, saoPaulo.end.subtract({ milliseconds: 1 })));
  assert.ok(!allows(saoPaulo, saoPaulo.end));
  assert.throws(() => localDay("2026-12-12", "2026-12-12T12:00-03:00"), RangeError);

  const newYork = "America/New_York";
  const shortDay = localDay("2026-03-08", newYork);
  const elapsed = oneDayAfterApproval(shortDay.start.toString());
  assert.ok(allows(elapsed, shortDay.end));
  assert.equal(shortDay.end.until(elapsed.end).total("hours"), 1);
  assert.throws(() => scheduledStart("2026-03-08T02:30", newYork), RangeError);
  assert.throws(() => scheduledStart("2026-11-01T01:30", newYork), RangeError);
  console.log("Access window checks passed.");
}
