import assert from "node:assert/strict";

type Request = {
  actorId: string;
  workspaceId: string;
  reportId: string;
  destinationId: string;
};
type Approval = Request & { id: string; expiresAtMs: number };
type Decision = "allow" | "deny" | "unknown";

// The service supplies the authenticated actor, stored approvals, policy decision and clock.
// Each approval is for one export. Clients cannot create or extend approvals here.
export function createExportQueue(
  approvals: readonly Approval[],
  authorize: (request: Readonly<Request>) => Decision,
  nowMs: () => number,
) {
  const grants = new Map(approvals.map((approval) => [approval.id, { ...approval }]));
  if (grants.size !== approvals.length) throw new Error("Duplicate approval ID.");
  const pending = new Map<
    string,
    { request: Readonly<Request>; expiresAtMs: number; queuedAtMs: number }
  >();

  function authorizeAtCommit(request: Readonly<Request>, expiresAtMs: number, queuedAtMs?: number) {
    const start = nowMs();
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(expiresAtMs) || start >= expiresAtMs)
      return null;
    if (queuedAtMs !== undefined && start < queuedAtMs) return null;
    if (authorize(request) !== "allow") return null;
    // The lookup can cross the deadline. A backward clock makes this decision uncertain.
    const finish = nowMs();
    return Number.isSafeInteger(finish) && finish >= start && finish < expiresAtMs ? finish : null;
  }

  function enqueue(id: string, request: Request) {
    const approval = grants.get(id);
    if (
      !approval ||
      approval.actorId !== request.actorId ||
      approval.workspaceId !== request.workspaceId ||
      approval.reportId !== request.reportId ||
      approval.destinationId !== request.destinationId
    )
      return false;
    const { actorId, workspaceId, reportId, destinationId } = approval;
    const job = Object.freeze({ actorId, workspaceId, reportId, destinationId });
    const queuedAtMs = authorizeAtCommit(job, approval.expiresAtMs);
    if (queuedAtMs === null) return false;

    // This synchronous transition models consuming the approval and recording the job together.
    if (!grants.delete(id)) return false;
    pending.set(id, { request: job, expiresAtMs: approval.expiresAtMs, queuedAtMs });
    return true;
  }

  // A denied or indeterminate decision cancels this job. Retrying requires fresh approval.
  function takeForDispatch(id: string) {
    const job = pending.get(id);
    if (!job) return null;
    pending.delete(id);
    const dispatchAtMs = authorizeAtCommit(job.request, job.expiresAtMs, job.queuedAtMs);
    return dispatchAtMs === null ? null : job.request;
  }

  return { enqueue, takeForDispatch, pendingCount: () => pending.size };
}

if (import.meta.main) {
  const request = {
    actorId: "member",
    workspaceId: "blue",
    reportId: "summary",
    destinationId: "team",
  };
  const approval = { ...request, id: "one", expiresAtMs: 100 };
  let allowed = true;
  const queue = createExportQueue(
    [approval],
    () => (allowed ? "allow" : "deny"),
    () => 50,
  );

  assert.equal(queue.enqueue("one", { ...request, destinationId: "other" }), false);
  assert.equal(queue.enqueue("one", request), true);
  assert.equal(queue.enqueue("one", request), false);
  assert.equal(queue.pendingCount(), 1);
  allowed = false;
  assert.equal(queue.takeForDispatch("one"), null);
  allowed = true;
  assert.equal(queue.takeForDispatch("one"), null);
  assert.equal(queue.enqueue("one", request), false);
  const fresh = createExportQueue(
    [{ ...approval, id: "two" }],
    () => "allow",
    () => 60,
  );
  assert.equal(fresh.enqueue("two", request), true);
  assert.deepEqual(fresh.takeForDispatch("two"), request);
  assert.equal(fresh.takeForDispatch("two"), null);
  let clock = approval.expiresAtMs - 1;
  let dispatching = false;
  const delayed = createExportQueue(
    [approval],
    () => {
      if (dispatching) clock = approval.expiresAtMs;
      return "allow";
    },
    () => clock,
  );
  assert.equal(delayed.enqueue("one", request), true);
  dispatching = true;
  assert.equal(delayed.takeForDispatch("one"), null);
  assert.equal(delayed.pendingCount(), 0);
  console.log("Export approval checks passed.");
}
