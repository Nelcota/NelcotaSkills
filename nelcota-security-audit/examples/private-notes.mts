import assert from "node:assert/strict";

// The caller supplies the verified identity and current workspace membership.
type Member = { workspaceId: string; userId: string };
type Note = {
  workspaceId: string;
  id: string;
  ownerId: string;
  readerIds: string[];
  title: string;
};

export function createPrivateNotes(seed: Note[]) {
  const notes = structuredClone(seed);

  function authorizedNote(member: Member | null, id: string, action: "read" | "edit") {
    if (!member) return;
    return notes.find(
      (note) =>
        note.workspaceId === member.workspaceId &&
        note.id === id &&
        (note.ownerId === member.userId ||
          (action === "read" && note.readerIds.includes(member.userId))),
    );
  }

  function read(member: Member | null, id: string) {
    const note = authorizedNote(member, id, "read");
    return note ? { id: note.id, title: note.title } : null;
  }

  function edit(member: Member | null, id: string, title: string) {
    const note = authorizedNote(member, id, "edit");
    if (!note) return false;
    note.title = title;
    return true;
  }

  return { read, edit };
}

if (import.meta.main) {
  const notes = createPrivateNotes([
    { workspaceId: "green", id: "n1", ownerId: "sky", readerIds: [], title: "Separate" },
    { workspaceId: "blue", id: "n1", ownerId: "ash", readerIds: ["sam"], title: "Draft" },
  ]);
  const owner = { workspaceId: "blue", userId: "ash" };
  const reader = { ...owner, userId: "sam" };
  const peer = { ...owner, userId: "lee" };
  const otherOwner = { workspaceId: "green", userId: "sky" };
  for (const member of [
    null,
    peer,
    { ...owner, workspaceId: "green" },
    { ...reader, workspaceId: "green" },
  ]) {
    assert.equal(notes.read(member, "n1"), null);
    assert.equal(notes.edit(member, "n1", "Other"), false);
    assert.deepEqual(notes.read(otherOwner, "n1"), { id: "n1", title: "Separate" });
    assert.deepEqual(notes.read(owner, "n1"), { id: "n1", title: "Draft" });
  }
  assert.deepEqual(notes.read(reader, "n1"), { id: "n1", title: "Draft" });
  assert.equal(notes.edit(reader, "n1", "Other"), false);
  assert.deepEqual(notes.read(owner, "n1"), { id: "n1", title: "Draft" });
  assert.equal(notes.edit(owner, "n1", "Published"), true);
  assert.deepEqual(notes.read(reader, "n1"), { id: "n1", title: "Published" });
  assert.deepEqual(notes.read(otherOwner, "n1"), { id: "n1", title: "Separate" });
  console.log("Note access checks passed.");
}
