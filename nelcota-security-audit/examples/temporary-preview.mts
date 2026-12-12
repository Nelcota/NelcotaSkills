/// <reference lib="esnext.temporal" />

import assert from "node:assert/strict";
import { allows, localDay } from "./access-window.mts";

type NoteKey = { workspaceId: string; noteId: string; version: string };
type Grant = NoteKey & { userId: string; window: ReturnType<typeof localDay> };
type Preview = NoteKey & { title: string };

function matches(record: NoteKey, key: NoteKey) {
  return (
    record.workspaceId === key.workspaceId &&
    record.noteId === key.noteId &&
    record.version === key.version
  );
}

// The service supplies a verified actor, current grant and trusted clock.
// Each note version is immutable. This fixture caches one title, never a grant.
export function createTemporaryPreview(
  currentGrant: (userId: string, workspaceId: string, noteId: string) => Grant | null,
  load: (key: Readonly<NoteKey>) => Promise<Preview | null>,
  now: () => Temporal.Instant,
) {
  let cached: Preview | undefined;

  return async function read(userId: string, workspaceId: string, noteId: string) {
    function permittedVersion() {
      const grant = currentGrant(userId, workspaceId, noteId);
      if (
        !grant ||
        grant.userId !== userId ||
        grant.workspaceId !== workspaceId ||
        grant.noteId !== noteId ||
        !allows(grant.window, now())
      )
        return null;
      return grant.version;
    }

    const version = permittedVersion();
    if (!version) return null;
    const key = Object.freeze({ workspaceId, noteId, version });
    const record = cached && matches(cached, key) ? cached : await load(key);
    if (!record || !matches(record, key) || typeof record.title !== "string") return null;

    // A read may finish after the grant expires, changes version or is revoked.
    if (permittedVersion() !== version) return null;
    cached = { ...key, title: record.title };
    return { noteId, title: cached.title };
  };
}

if (import.meta.main) {
  const window = localDay("2026-12-12", "America/Sao_Paulo");
  const key = { workspaceId: "blue", noteId: "n1", version: "v1" };
  const grant = { ...key, userId: "sam", window };
  let instant = window.start;
  let loads = 0;
  const read = createTemporaryPreview(
    () => grant,
    async () => {
      loads++;
      return { ...key, title: "<em>Draft</em>", internal: "private" };
    },
    () => instant,
  );
  const expected = { noteId: "n1", title: "<em>Draft</em>" };
  assert.deepEqual(await read("sam", "blue", "n1"), expected);
  assert.deepEqual(await read("sam", "blue", "n1"), expected);
  assert.equal(await read("lee", "blue", "n1"), null);
  assert.equal(await read("sam", "green", "n1"), null);
  assert.equal(await read("sam", "blue", "n2"), null);
  instant = window.end;
  assert.equal(await read("sam", "blue", "n1"), null);
  assert.equal(loads, 1);

  // Hold the first response until the grant changes. A later permitted read must load again.
  for (const change of ["revoke", "expire", "replace"]) {
    const pending = Promise.withResolvers<Preview>();
    let current: Grant | null = grant;
    let clock = window.start;
    let reads = 0;
    const delayed = createTemporaryPreview(
      () => current,
      async () => {
        reads++;
        return reads === 1 ? pending.promise : { ...key, title: expected.title };
      },
      () => clock,
    );
    const result = delayed("sam", "blue", "n1");
    assert.equal(reads, 1);
    if (change === "revoke") current = null;
    if (change === "expire") clock = window.end;
    if (change === "replace") current = { ...grant, version: "v2" };
    pending.resolve({ ...key, title: expected.title });
    assert.equal(await result, null, change);
    current = { ...grant, window: localDay("2026-12-13", "America/Sao_Paulo") };
    clock = current.window.start;
    assert.deepEqual(await delayed("sam", "blue", "n1"), expected);
    assert.equal(reads, 2, change);
  }
  console.log("Temporary preview checks passed.");
}
