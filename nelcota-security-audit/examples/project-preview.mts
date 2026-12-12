import assert from "node:assert/strict";

type Membership = { workspaceId: string; role: "viewer" | "editor" };
type Project = { workspaceId: string; id: string; title: string; draftTitle: string };
type LoadProject = (workspaceId: string, id: string) => Project | undefined;

// All current members may read published titles. Only editors may see drafts.
// The caller resolves current membership for each read, including cache hits.
export function createPreviewReader(load: LoadProject) {
  const cache = new Map<string, Pick<Project, "title" | "draftTitle">>();
  const keyFor = (workspaceId: string, id: string) => JSON.stringify([workspaceId, id]);

  function read(member: Membership | null, id: string) {
    if (member?.role !== "viewer" && member?.role !== "editor") return null;
    const key = keyFor(member.workspaceId, id);
    let project = cache.get(key);
    if (!project) {
      const row = load(member.workspaceId, id);
      if (!row || row.workspaceId !== member.workspaceId || row.id !== id) return null;
      project = { title: row.title, draftTitle: row.draftTitle };
      cache.set(key, project);
    }

    // Select the current audience's fields on every read, including cache hits.
    return {
      id,
      title: project.title,
      ...(member.role === "editor" && { draftTitle: project.draftTitle }),
    };
  }

  // The writer invalidates affected keys after commit, including the old workspace on transfer.
  function invalidate(workspaceId: string, id: string) {
    cache.delete(keyFor(workspaceId, id));
  }

  return { read, invalidate };
}

if (import.meta.main) {
  let loads = 0;
  const project = { workspaceId: "blue", id: "p1", title: "Published", draftTitle: "Unpublished" };
  const preview = createPreviewReader((workspaceId, id) => {
    loads++;
    return project.workspaceId === workspaceId && project.id === id ? project : undefined;
  });
  const editor = { workspaceId: "blue", role: "editor" } as const;
  const viewer = { workspaceId: "blue", role: "viewer" } as const;
  assert.deepEqual(preview.read(editor, "p1"), {
    id: "p1",
    title: "Published",
    draftTitle: "Unpublished",
  });
  assert.deepEqual(preview.read(viewer, "p1"), { id: "p1", title: "Published" });
  assert.equal(preview.read(null, "p1"), null);
  assert.equal(loads, 1);
  const recipient = { ...viewer, workspaceId: "green" };
  assert.equal(preview.read(recipient, "p1"), null);
  project.workspaceId = "green";
  preview.invalidate("blue", "p1");
  assert.equal(preview.read(viewer, "p1"), null);
  assert.deepEqual(preview.read(recipient, "p1"), { id: "p1", title: "Published" });
  assert.equal(loads, 4);
  console.log("Project preview checks passed.");
}
