import assert from "node:assert/strict";

// The caller supplies a verified workspace membership separately from the request body.
type Membership = { workspaceId: string; role: "viewer" | "editor" };
type Project = { id: string; workspaceId: string; title: string; internalNote: string };
type RenameResult =
  | { status: "denied" | "invalid" }
  | { status: "updated"; project: { id: string; title: string } };
type AuditEvent = { operation: "project.rename"; outcome: RenameResult["status"] };

function readTitle(body: unknown) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return;
  const value: unknown = Object.getOwnPropertyDescriptor(body, "title")?.value;
  if (typeof value !== "string") return;
  const title = value.trim();
  if (title.length > 0 && title.length <= 100) return title;
}

export function createProjectStore(
  seed: Project[],
  record: (event: AuditEvent) => void | Promise<void>,
) {
  const projects = structuredClone(seed);
  let failures = 0;

  function applyRename(member: Membership | null, id: string, body: unknown): RenameResult {
    if (member?.role !== "editor") return { status: "denied" };

    const title = readTitle(body);
    if (title === undefined) return { status: "invalid" };

    // A database implementation should scope the update by both identifiers in the same statement.
    const project = projects.find(
      (item) => item.workspaceId === member.workspaceId && item.id === id,
    );
    if (!project) return { status: "denied" };

    project.title = title;
    return { status: "updated", project: { id: project.id, title } };
  }

  async function rename(member: Membership | null, id: string, body: unknown) {
    const result = applyRename(member, id, body);
    // This example uses best-effort telemetry. Mandatory audit records need a durable commit guarantee.
    try {
      await record({ operation: "project.rename", outcome: result.status });
    } catch {
      failures++;
    }
    return result;
  }

  // The snapshot is for local assertions only.
  return { rename, snapshot: () => structuredClone(projects), telemetryFailures: () => failures };
}

if (import.meta.main) {
  const seed = [
    { id: "p1", workspaceId: "blue", title: "Draft", internalNote: "synthetic marker" },
  ];
  const events: AuditEvent[] = [];
  const store = createProjectStore(seed, (event) => {
    events.push(event);
  });
  const editor = { role: "editor", workspaceId: "blue" } as const;

  assert.deepEqual(
    await store.rename({ ...editor, workspaceId: "green" }, "p1", { title: "Other" }),
    { status: "denied" },
  );
  assert.deepEqual(store.snapshot(), seed);
  assert.deepEqual(
    await store.rename(editor, "p1", { title: " Published ", workspaceId: "green" }),
    { status: "updated", project: { id: "p1", title: "Published" } },
  );
  assert.deepEqual(
    store.snapshot(),
    seed.map((item) => ({ ...item, title: "Published" })),
  );
  assert.deepEqual(events, [
    { operation: "project.rename", outcome: "denied" },
    { operation: "project.rename", outcome: "updated" },
  ]);
  assert.equal(store.telemetryFailures(), 0);
  const offline = createProjectStore(seed, async () => {
    throw new Error("Synthetic telemetry outage");
  });
  const result = await offline.rename(editor, "p1", { title: "Saved" });
  assert.equal(result.status, "updated");
  assert.equal(offline.snapshot()[0]?.title, "Saved");
  assert.equal(offline.telemetryFailures(), 1);
  console.log("Project rename checks passed.");
}
