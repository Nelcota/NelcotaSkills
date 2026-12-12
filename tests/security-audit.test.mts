import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { allows, localDay, oneDayAfterApproval, scheduledStart } from "../nelcota-security-audit/examples/access-window.mts";
import { createExportQueue } from "../nelcota-security-audit/examples/export-approval.mts";
import { createPrivateNotes } from "../nelcota-security-audit/examples/private-notes.mts";
import { createPreviewReader } from "../nelcota-security-audit/examples/project-preview.mts";
import { createTemporaryPreview } from "../nelcota-security-audit/examples/temporary-preview.mts";
import { createProjectStore } from "../nelcota-security-audit/examples/project-rename.mts";
import { compareReviews, createTemplate, summarize } from "../nelcota-security-audit/scripts/coverage.mts";

const projects = [
  { id: "p1", workspaceId: "green", title: "Other", internalNote: "private green" },
  { id: "p1", workspaceId: "blue", title: "Draft", internalNote: "private blue" },
];
const editor = { workspaceId: "blue", role: "editor" } as const;

function fixture() {
  const events: unknown[] = [];
  const store = createProjectStore(projects, (event) => { events.push(event); });
  return { ...store, events };
}

test("a rename affects only the selected workspace and exposes only public fields", async () => {
  const { rename, snapshot, events } = fixture();
  const result = await rename(editor, "p1", {
    title: "  Release  ", workspaceId: "green", internalNote: "changed", extra: "synthetic marker",
  });
  assert.deepEqual(result, { status: "updated", project: { id: "p1", title: "Release" } });
  assert.deepEqual(snapshot(), [projects[0], { ...projects[1], title: "Release" }]);
  assert.deepEqual(events, [{ operation: "project.rename", outcome: "updated" }]);
});

test("missing identity, a viewer, a foreign workspace and a missing project leave storage unchanged", async () => {
  for (const [member, id] of [
    [null, "p1"], [{ ...editor, role: "viewer" }, "p1"], [{ ...editor, workspaceId: "red" }, "p1"], [editor, "absent"],
  ] as const) {
    const { rename, snapshot, events } = fixture();
    assert.deepEqual(await rename(member, id, { title: "New", role: "editor", workspaceId: "blue" }), { status: "denied" });
    assert.deepEqual(snapshot(), projects);
    assert.deepEqual(events, [{ operation: "project.rename", outcome: "denied" }]);
  }
});

test("invalid titles produce a minimal event without logging request data", async () => {
  const { rename, snapshot, events } = fixture();
  const inputs = [null, [], {}, { title: 3 }, { title: " " }, { title: "x".repeat(101) },
    Object.create({ title: "inherited" })];
  for (const input of inputs) assert.deepEqual(await rename(editor, "p1", input), { status: "invalid" });
  assert.deepEqual(snapshot(), projects);
  assert.deepEqual(events, inputs.map(() => ({ operation: "project.rename", outcome: "invalid" })));
});

test("failed best-effort telemetry preserves committed, denied and invalid outcomes", async () => {
  for (const record of [
    () => { throw new Error("synthetic private context"); },
    async () => { throw new Error("synthetic private context"); },
  ]) {
    const store = createProjectStore(projects, record);
    assert.deepEqual(await store.rename(editor, "p1", { title: "Saved" }),
      { status: "updated", project: { id: "p1", title: "Saved" } });
    assert.deepEqual(await store.rename(null, "p1", { title: "Other" }), { status: "denied" });
    assert.deepEqual(await store.rename(editor, "p1", { title: "" }), { status: "invalid" });
    assert.deepEqual(store.snapshot(), [projects[0], { ...projects[1], title: "Saved" }]);
    assert.equal(store.telemetryFailures(), 3);
  }
});

test("warm previews apply current permissions in both role orders and after revocation", () => {
  const viewer = { ...editor, role: "viewer" } as const;
  for (const order of [[viewer, editor], [editor, viewer]]) {
    let loads = 0;
    const { read } = createPreviewReader((workspaceId, id) => {
      loads++;
      return { workspaceId, id, title: "Published", draftTitle: "Draft", internalNote: "private" };
    });
    for (const member of order) {
      const preview = read(member, "p1");
      assert.deepEqual(preview, member.role === "editor"
        ? { id: "p1", title: "Published", draftTitle: "Draft" }
        : { id: "p1", title: "Published" });
      assert.ok(preview);
      preview.title = "Changed by caller";
    }
    assert.equal(read(null, "p1"), null);
    assert.equal(read(null, "unseen"), null);
    assert.equal(loads, 1);
  }
});

test("each workspace gets its own cached preview for the same local ID in either order", () => {
  for (const order of [["blue", "green"], ["green", "blue"]]) {
    const loads: string[] = [];
    const { read } = createPreviewReader((workspaceId, id) => {
      loads.push(workspaceId);
      return { workspaceId, id, title: workspaceId, draftTitle: "Private" };
    });
    for (const workspaceId of [...order, ...order]) {
      assert.deepEqual(read({ workspaceId, role: "viewer" }, "p1"), { id: "p1", title: workspaceId });
    }
    assert.deepEqual(loads, order);
  }
});

test("invalidating the old workspace after a transfer removes the previously cached result", () => {
  const project = { workspaceId: "blue", id: "p1", title: "Project", draftTitle: "Draft" };
  const { read, invalidate } = createPreviewReader((workspaceId) =>
    project.workspaceId === workspaceId ? project : undefined);
  assert.equal(read(editor, "p1")?.title, "Project");
  project.workspaceId = "green";
  invalidate("blue", "p1");
  assert.equal(read(editor, "p1"), null);
  assert.equal(read({ ...editor, workspaceId: "green" }, "p1")?.title, "Project");
});

test("a mismatched repository result cannot populate a preview cache", () => {
  const row = { workspaceId: "green", id: "p1", title: "Other", draftTitle: "Private" };
  const { read } = createPreviewReader(() => row);
  assert.equal(read(editor, "p1"), null);
  row.workspaceId = "blue";
  assert.equal(read(editor, "p2"), null);
  row.title = "Current";
  assert.equal(read(editor, "p1")?.title, "Current");
});

test("private notes enforce the grant for each action, record and workspace", () => {
  const owner = { workspaceId: "blue", userId: "owner" };
  const reader = { ...owner, userId: "reader" };
  const peer = { ...owner, userId: "peer" };
  const notes = createPrivateNotes([
    { workspaceId: "blue", id: "one", ownerId: "owner", readerIds: ["reader"], title: "Shared" },
    { workspaceId: "blue", id: "two", ownerId: "owner", readerIds: [], title: "Private" },
  ]);
  for (const member of [null, peer, { ...owner, workspaceId: "green" }, { ...reader, workspaceId: "green" }]) {
    assert.equal(notes.read(member, "one"), null);
    assert.equal(notes.edit(member, "one", "Rejected"), false);
    assert.deepEqual(notes.read(owner, "one"), { id: "one", title: "Shared" });
  }
  assert.deepEqual(notes.read(reader, "one"), { id: "one", title: "Shared" });
  assert.equal(notes.read(reader, "two"), null);
  assert.equal(notes.edit(reader, "one", "Rejected"), false);
  assert.deepEqual(notes.read(owner, "one"), { id: "one", title: "Shared" });
  assert.equal(notes.edit(owner, "one", "Approved"), true);
  assert.deepEqual(notes.read(reader, "one"), { id: "one", title: "Approved" });
  assert.deepEqual(notes.read(owner, "two"), { id: "two", title: "Private" });
});

const exportRequest = { actorId: "member", workspaceId: "blue", reportId: "summary", destinationId: "team" };
const approval = { ...exportRequest, id: "one", expiresAtMs: 100 };

test("export approval binds every material field and permits one dispatch of the approved snapshot", () => {
  const queue = createExportQueue([approval], () => "allow", () => 99);
  for (const field of Object.keys(exportRequest)) {
    assert.equal(queue.enqueue("one", { ...exportRequest, [field]: "different" }), false);
    assert.equal(queue.pendingCount(), 0);
  }
  const submitted = { ...exportRequest };
  assert.ok(queue.enqueue("one", submitted));
  submitted.destinationId = "changed";
  assert.equal(queue.enqueue("one", exportRequest), false);
  assert.equal(queue.pendingCount(), 1);
  assert.deepEqual(queue.takeForDispatch("one"), exportRequest);
  assert.equal(queue.takeForDispatch("one"), null);
  assert.equal(queue.enqueue("one", exportRequest), false);
  assert.throws(() => createExportQueue([approval, approval], () => "allow", () => 99), /Duplicate/);
});

test("revocation, an unknown policy decision or expiry prevent queued exports from being dispatched", () => {
  for (const reason of ["deny", "unknown", "expired", "clock"] as const) {
    let active = true;
    const queue = createExportQueue([approval], () => {
      if (active || reason === "expired" || reason === "clock") return "allow";
      return reason;
    }, () => active ? 99 : reason === "clock" ? NaN : reason === "expired" ? 100 : 99);
    assert.ok(queue.enqueue("one", exportRequest));
    active = false;
    assert.equal(queue.takeForDispatch("one"), null, reason);
    assert.equal(queue.pendingCount(), 0);
    active = true;
    assert.equal(queue.takeForDispatch("one"), null);
    assert.equal(queue.enqueue("one", exportRequest), false);
  }
});

test("a failed policy lookup cannot hand a job to the caller or queue an unapproved export", () => {
  let unavailable = true;
  const queue = createExportQueue([approval], () => {
    if (unavailable) throw new Error("Offline policy fixture");
    return "allow";
  }, () => 50);
  assert.throws(() => queue.enqueue("one", exportRequest), /Offline policy/);
  assert.equal(queue.pendingCount(), 0);
  unavailable = false;
  assert.ok(queue.enqueue("one", exportRequest));
  unavailable = true;
  assert.throws(() => queue.takeForDispatch("one"), /Offline policy/);
  assert.equal(queue.pendingCount(), 0);
});

test("dispatch cannot precede queue admission and a clock reading of zero is valid", () => {
  for (const dispatchTime of [-1, 0, 99]) {
    let clock = 0;
    const queue = createExportQueue([approval], () => "allow", () => clock);
    assert.equal(queue.enqueue("one", exportRequest), true);
    clock = dispatchTime;
    assert.deepEqual(queue.takeForDispatch("one"), dispatchTime < 0 ? null : exportRequest);
    clock = 10;
    assert.equal(queue.takeForDispatch("one"), null);
    assert.equal(queue.enqueue("one", exportRequest), false);
  }
});

test("expiry or clock failure during authorization prevents both enqueue and dispatch", () => {
  for (const stage of ["enqueue", "dispatch"]) {
    for (const end of [approval.expiresAtMs, approval.expiresAtMs + 1, approval.expiresAtMs - 2, NaN]) {
      let clock = approval.expiresAtMs - 1;
      let advance = stage === "enqueue";
      const queue = createExportQueue([approval], () => {
        if (advance) clock = end;
        return "allow";
      }, () => clock);
      assert.equal(queue.enqueue("one", exportRequest), stage === "dispatch");
      advance = true;
      assert.equal(queue.takeForDispatch("one"), null);
      assert.equal(queue.pendingCount(), 0);
      assert.equal(queue.takeForDispatch("one"), null);
    }
  }
});

function installSkill(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "nelcota-security-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(new URL("../nelcota-security-audit/", import.meta.url), cwd, { recursive: true });
  return cwd;
}

function scopedReview() {
  const review = createTemplate();
  review.scope = "Synthetic preview";
  review.revision = "A";
  for (const check of review.checks) {
    check.status = "out-of-scope";
    check.evidence = "Only the preview renderer was requested.";
  }
  const renderer = review.checks.find(({ area }) => area === "rendering");
  assert.ok(renderer);
  renderer.status = "reviewed";
  renderer.evidence = "The offline renderer preserved a literal title on both renders.";
  return { review, renderer };
}

test("ASVS levels include each lower-level requirement once and preserve independent recovery decisions", () => {
  let previous = new Set<string>();
  for (const [level, count] of [[1, 70], [2, 253], [3, 345]] as const) {
    const template = createTemplate(level);
    const ids = new Set(template.checks.map(({ area }) => area));
    assert.equal(template.checks.length, count);
    assert.equal(ids.size, count);
    assert.ok(previous.isSubsetOf(ids));
    assert.equal(ids.has("v5.0.0-6.4.3"), level >= 2);
    assert.equal(ids.has("v5.0.0-6.4.5"), level === 3);
    assert.equal(summarize(template, level).groups.unverified.length, count);
    previous = ids;
  }
});

test("JavaScript callers cannot create unofficial ASVS levels outside the CLI", () => {
  for (const level of [0, 2.5, 4, "1", null, NaN]) {
    assert.throws(() => Reflect.apply(createTemplate, undefined, [level]), RangeError);
    assert.throws(() => Reflect.apply(summarize, undefined, [createTemplate(), level]), RangeError);
  }
});

test("ASVS coverage requires the requested level and flags omitted, excluded and unverified requirements", () => {
  const review = createTemplate(2);
  review.scope = "Synthetic integration";
  review.revision = "A";
  for (const row of review.checks) {
    row.status = "reviewed";
    row.evidence = "Synthetic decision for a validator test";
  }
  assert.equal(summarize(review, 2).incomplete, false);
  assert.throws(() => summarize(review, 1), /level/);
  assert.throws(() => summarize(review));
  assert.throws(() => summarize(createTemplate(), 2));
  const recovery = review.checks.find(({ area }) => area === "v5.0.0-6.4.3");
  assert.ok(recovery);
  recovery.status = "unverified";
  recovery.evidence = "Identity provider configuration unavailable.";
  assert.equal(summarize(review, 2).incomplete, true);
  recovery.status = "out-of-scope";
  assert.equal(summarize(review, 2).incomplete, true);
  review.checks = review.checks.filter((row) => row !== recovery);
  assert.deepEqual(summarize(review, 2).missingAreas, [recovery.area]);
});

test("isolated ASVS CLI rejects a damaged index, incompatible profiles and unresolved findings", (t) => {
  const cwd = installSkill(t);
  const run = (...args: string[]) => spawnSync(process.execPath, ["scripts/coverage.mts", ...args], {
    cwd, encoding: "utf8", timeout: 10_000,
  });
  const result = run("--asvs", "1", "--template");
  assert.equal(result.status, 0, result.stderr);
  const review = createTemplate(1);
  assert.deepEqual(JSON.parse(result.stdout), review);
  review.scope = "private-marker";
  review.revision = "private-marker";
  for (const row of review.checks) {
    row.status = "reviewed";
    row.evidence = "private-marker";
  }
  const save = () => writeFileSync(join(cwd, "review.json"), JSON.stringify(review));
  save();
  assert.equal(run("--asvs", "1", "review.json").status, 0);
  assert.equal(run("--asvs", "1", "--expect-revision", "private-marker", "review.json").status, 0);
  assert.equal(run("--asvs", "1", "--expect-revision", "other", "review.json").status, 2);
  review.revision = "";
  save();
  const missing = run("--asvs", "1", "review.json");
  assert.equal(missing.status, 1);
  assert.equal(JSON.parse(missing.stdout).revisionMissing, true);
  review.revision = "private-marker";
  save();
  assert.equal(run("--asvs", "2", "review.json").status, 2);
  assert.equal(run("--asvs", "0", "--template").status, 2);
  review.checks[0]!.findings.push("private-marker");
  save();
  const open = run("--asvs", "1", "review.json");
  assert.equal(open.status, 1);
  assert.equal(JSON.parse(open.stdout).openFindings, 1);
  assert.ok(!(open.stdout + open.stderr).includes("private-marker"));
  writeFileSync(join(cwd, "references/asvs-5.0.0.csv"), "requirement,level\nv5.0.0-1.2.1,1\n");
  assert.equal(run("--asvs", "1", "--template").status, 2);
  assert.equal(run("--template").status, 0);
});

test("the documented matrix and the CLI cover the same areas exactly once", () => {
  const matrix = readFileSync(new URL("../nelcota-security-audit/references/coverage.md", import.meta.url), "utf8");
  const documented = matrix.split(/\r?\n/).filter((line) => line.trim().startsWith("|"))
    .slice(2).map((line) => line.split("|")[1]?.trim());
  const ids = createTemplate().checks.map(({ area }) => area);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(documented, ids);
});

test("an incomplete copy of the guide cannot remove an area from the review", (t) => {
  const cwd = installSkill(t);
  const guide = join(cwd, "references/coverage.md");
  const content = readFileSync(guide, "utf8").split("\n").filter((line) => !line.startsWith("| authorization |"));
  writeFileSync(guide, content.join("\n"));
  const { review } = scopedReview();
  review.checks = review.checks.filter(({ area }) => area !== "authorization");
  writeFileSync(join(cwd, "review.json"), JSON.stringify(review));
  const result = spawnSync(process.execPath, ["scripts/coverage.mts", "review.json"], {
    cwd, encoding: "utf8", timeout: 10_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).missingAreas, ["authorization"]);
});

test("older reviews retain their decisions but lack evidence for time-dependent access", () => {
  const { review } = scopedReview();
  review.checks = review.checks.filter(({ area }) => area !== "time-windows");
  const result = summarize(review);
  assert.deepEqual(result.missingAreas, ["time-windows"]);
  assert.deepEqual(result.groups.reviewed, ["rendering"]);
  assert.equal(result.incomplete, true);
});

test("coverage requires a scoped review with evidence, including reasons for exclusions", () => {
  const empty = summarize(createTemplate());
  assert.equal(empty.scopeMissing, true);
  assert.equal(empty.incomplete, true);
  assert.equal(empty.groups.unverified.length, 24);
  const { review, renderer } = scopedReview();
  const report = summarize(review);
  assert.equal(report.incomplete, false);
  assert.equal(report.openFindings, 0);
  assert.deepEqual(report.groups.reviewed, ["rendering"]);
  assert.equal(report.groups["out-of-scope"].length, 23);

  const excluded = review.checks.find(({ area }) => area === "tokens");
  assert.ok(excluded);
  excluded.status = "not-applicable";
  excluded.evidence = "  ";
  assert.deepEqual(summarize(review).missingEvidence, ["tokens"]);
  excluded.evidence = "This offline fixture has no identity service.";
  renderer.status = "out-of-scope";
  assert.equal(summarize(review).incomplete, true);
  renderer.status = "reviewed";
  review.scope = " ";
  assert.equal(summarize(review).incomplete, true);
});

test("control and invisible characters alone cannot count as a decision or finding ID", () => {
  const { review, renderer } = scopedReview();
  review.scope = "\u200b";
  renderer.evidence = "\t\u0000\u200d\ufe0f";
  const result = summarize(review);
  assert.equal(result.scopeMissing, true);
  assert.deepEqual(result.missingEvidence, ["rendering"]);
  assert.equal(result.incomplete, true);
  renderer.findings = ["\u2060"];
  assert.throws(() => summarize(review));
});

test("missing areas, unresolved evidence and confirmed findings remain independent", () => {
  const { review, renderer } = scopedReview();
  renderer.findings = ["SEC-1"];
  assert.equal(summarize(review).incomplete, false);
  const browser = review.checks.find(({ area }) => area === "browser");
  assert.ok(browser);
  browser.status = "unverified";
  browser.evidence = "Production browser headers are unavailable.";
  browser.findings = ["SEC-1", "SEC-2"];
  review.checks = review.checks.filter(({ area }) => area !== "authorization");
  const result = summarize(review);
  assert.equal(result.incomplete, true);
  assert.deepEqual(result.missingAreas, ["authorization"]);
  assert.deepEqual(result.groups.unverified, ["browser"]);
  assert.equal(result.openFindings, 2);
});

test("coverage rejects duplicate decisions, unknown fields and findings hidden in exclusions", () => {
  const { review, renderer } = scopedReview();
  const check = (row: unknown) => summarize({ scope: review.scope, checks: [row] });
  assert.throws(() => summarize({ ...review, checks: [...review.checks, renderer] }), /duplicate/);
  for (const override of [
    { status: "approved" }, { area: "unknown" }, { extra: true }, { findings: [" "] },
    { findings: "SEC-1" }, { evidence: null }, { status: "not-applicable", findings: ["SEC-1"] },
  ]) assert.throws(() => check({ ...renderer, ...override }));
});

function revisionPair() {
  const { review } = scopedReview();
  review.scope = "Synthetic preview in a private environment";
  review.revision = "A";
  return { base: review, head: { ...structuredClone(review), revision: "B" } };
}

test("comparisons track distinct IDs across moved and repeated decisions without exposing private text", () => {
  const { base, head } = revisionPair();
  base.checks.find((row) => row.area === "rendering")!.findings = ["private-old", "private-same"];
  const browser = head.checks.find((row) => row.area === "browser")!;
  browser.status = "reviewed";
  browser.evidence = "private-note";
  browser.findings = [" private-same ", "private-new"];
  head.checks.find((row) => row.area === "rendering")!.findings = ["private-new"];
  head.checks.reverse();
  const result = compareReviews(base, head);
  assert.deepEqual(result.retained, { count: 1, areas: ["browser"] });
  assert.deepEqual(result.newlyListed, { count: 1, areas: ["browser", "rendering"] });
  assert.deepEqual(result.noLongerListed, { count: 1, areas: ["rendering"] });
  assert.deepEqual(result.coverageGained, ["browser"]);
  assert.deepEqual(result.coverageLost, []);
  assert.equal(result.current.openFindings, 2);
  assert.equal(result.needsReview, true);
  assert.ok(!JSON.stringify(result).includes("private"));
});

test("comparison flags omitted, unsupported and excluded decisions even when another area passes", () => {
  const { base, head } = revisionPair();
  for (const review of [base, head]) {
    for (const row of review.checks) row.status = "reviewed";
  }
  head.checks.find((row) => row.area === "browser")!.status = "out-of-scope";
  head.checks.find((row) => row.area === "tokens")!.status = "not-applicable";
  assert.equal(summarize(head).incomplete, false);
  assert.equal(compareReviews(base, head).needsReview, true);
  head.checks.find((row) => row.area === "authorization")!.evidence = " ";
  head.checks.find((row) => row.area === "isolation")!.status = "unverified";
  head.checks = head.checks.filter((row) => row.area !== "workflow");
  const result = compareReviews(base, head);
  assert.deepEqual(result.newExclusions, ["browser", "tokens"]);
  assert.deepEqual(result.coverageLost, ["authorization", "browser", "isolation", "tokens", "workflow"]);
  assert.equal(result.current.incomplete, true);
  const reverse = compareReviews(head, base);
  assert.equal(reverse.baselineIncomplete, true);
  assert.equal(reverse.needsReview, true);
});

test("legacy reviews still summarize but comparisons require matching scopes and separate revisions", () => {
  const { base, head } = revisionPair();
  const legacy = { scope: "Preview at A", checks: base.checks };
  const result = summarize(legacy);
  assert.equal(result.incomplete, true);
  assert.equal(result.legacyFormat, true);
  assert.equal(result.revisionMissing, true);
  assert.deepEqual(result.groups, summarize(base).groups);
  assert.throws(() => compareReviews({ ...legacy, scope: base.scope }, head), /revision/);
  assert.throws(() => compareReviews(base, { ...head, scope: "Another service" }), /scope/);
  assert.throws(() => compareReviews({ ...base, scope: "" }, { ...head, scope: "" }), /scope/);
  for (const revision of [" A ", "", "\u200b", null, 42]) {
    assert.throws(() => compareReviews(base, { ...head, revision }), /revision/);
  }
});

test("removing a revision never clears an incomplete CLI check, including all ASVS levels", (t) => {
  const cwd = installSkill(t);
  for (const level of [undefined, 1, 2, 3] as const) {
    const review = createTemplate(level);
    review.scope = "private-scope";
    for (const row of review.checks) {
      row.status = "reviewed";
      row.evidence = "private-observation";
    }
    const args = level ? ["--asvs", String(level)] : [];
    const legacy: Partial<typeof review> = { ...review };
    delete legacy.revision;
    writeFileSync(join(cwd, "legacy.json"), JSON.stringify(legacy));
    const run = spawnSync(process.execPath, ["scripts/coverage.mts", ...args, "legacy.json"], {
      cwd, encoding: "utf8", timeout: 10_000,
    });
    assert.ifError(run.error);
    assert.equal(run.status, 1, run.stderr);
    assert.ok(!(run.stdout + run.stderr).includes("private"));
    const summary = JSON.parse(run.stdout);
    assert.equal(summary.legacyFormat, true);
    assert.equal(summary.revisionMissing, true);
    assert.equal(summary.groups.reviewed.length, review.checks.length);
    assert.equal(summarize({ ...legacy, revision: "verified-A" }, level).incomplete, false);
  }
});

test("current reviews require a visible revision even when all decisions have evidence", () => {
  const { review } = scopedReview();
  for (const revision of ["", "  ", "\u200b\u0000"]) {
    const summary = summarize({ ...review, revision });
    assert.equal(summary.incomplete, true);
    assert.equal(summary.legacyFormat, false);
    assert.equal(summary.revisionMissing, true);
    assert.equal(summary.scopeMissing, false);
  }
});

test("invisible suffixes and malformed Unicode cannot distinguish revisions or finding IDs", () => {
  const { base, head } = revisionPair();
  const renderer = head.checks.find((row) => row.area === "rendering")!;
  for (const suffix of ["\u200b", "\u0000", "\u202e", "\u2028", "\n", "\ud800"]) {
    const changed = { ...head, revision: base.revision + suffix };
    assert.equal(summarize(changed).incomplete, true);
    assert.throws(() => compareReviews(base, changed), /revision/);
    renderer.findings = ["SEC-1" + suffix];
    assert.throws(() => summarize(head), /finding IDs/);
    renderer.findings = [];
  }
  renderer.evidence = "\ud800";
  assert.deepEqual(summarize(head).missingEvidence, ["rendering"]);
  renderer.evidence = "Line one\nSão Paulo — checked at the cutoff.";
  renderer.findings = ["SEC-1", " SEC-1 "];
  assert.equal(summarize(head).openFindings, 1);
  assert.equal(summarize(head).incomplete, false);
});

test("matching evidence is reported only for reviewed decisions and cannot certify freshness", () => {
  const { base, head } = revisionPair();
  const renderer = head.checks.find((row) => row.area === "rendering")!;
  renderer.evidence = "  " + renderer.evidence + "\n";
  const result = compareReviews(base, head);
  assert.deepEqual(result.unchangedEvidence, ["rendering"]);
  assert.equal(result.needsReview, false);
  renderer.evidence = "private-observation";
  assert.deepEqual(compareReviews(base, head).unchangedEvidence, []);
  renderer.status = "unverified";
  assert.deepEqual(compareReviews(head, base).unchangedEvidence, []);
  assert.deepEqual(compareReviews(base, head).coverageLost, ["rendering"]);
});

test("reclassifying an exclusion calls for review even with no change in assessed areas", () => {
  const { base, head } = revisionPair();
  const row = head.checks.find((entry) => entry.area === "tokens")!;
  row.status = "not-applicable";
  row.evidence = "The local example has no token verifier.";
  const result = compareReviews(base, head);
  assert.deepEqual(result.coverageLost, []);
  assert.deepEqual(result.newExclusions, ["tokens"]);
  assert.equal(result.current.incomplete, false);
  assert.equal(result.needsReview, true);
});

test("isolated comparison CLI never infers resolution and checks both records at the requested level", (t) => {
  const cwd = installSkill(t);
  const run = (base: unknown, head: unknown, expected: number, ...options: string[]) => {
    writeFileSync(join(cwd, "base.json"), JSON.stringify(base));
    writeFileSync(join(cwd, "head.json"), "\uFEFF" + JSON.stringify(head), "utf16le");
    const result = spawnSync(process.execPath, [
      "scripts/coverage.mts", ...options, "--compare", "base.json", "head.json",
    ], { cwd, encoding: "utf8", timeout: 10_000 });
    assert.ifError(result.error);
    assert.equal(result.status, expected, result.stderr);
    assert.ok(!(result.stdout + result.stderr).includes("private"));
    if (expected !== 2) assert.equal(JSON.parse(result.stdout).needsReview, expected === 1);
  };
  const { base, head } = revisionPair();
  run(base, head, 0);
  run(base, head, 0, "--expect-revision", "B");
  run(base, head, 2, "--expect-revision", "A");
  run(base, head, 2, "--expect-revision", "private-wrong-revision");
  base.checks.find((row) => row.area === "rendering")!.findings = ["private-id"];
  run(base, head, 1);
  run(head, base, 1);
  run(base, base, 2);
  const first = { ...createTemplate(1), scope: "private-scope", revision: "private-base" };
  for (const row of first.checks) {
    row.status = "reviewed";
    row.evidence = "private-evidence";
  }
  const second = { ...first, revision: "private-head" };
  run(first, second, 0, "--asvs", "1");
  run(first, second, 2, "--asvs", "2");
  run(first, { ...second, profile: "ASVS-5.0.0-L2" }, 2, "--asvs", "1");
  run(first, second, 2);
});

test("expected revisions reject stale or legacy reports without echoing either identifier", (t) => {
  const cwd = installSkill(t);
  const { review } = scopedReview();
  const run = (...args: string[]) => {
    const result = spawnSync(process.execPath, ["scripts/coverage.mts", "--expect-revision", ...args], {
      cwd, encoding: "utf8", timeout: 10_000,
    });
    assert.ifError(result.error);
    assert.ok(!(result.stdout + result.stderr).includes("private"));
    return result.status;
  };
  const path = join(cwd, "review.json");
  review.revision = "private-current";
  writeFileSync(path, JSON.stringify(review));
  assert.equal(run("private-current", path), 0);
  assert.equal(run("private-stale", path), 2);
  assert.equal(run("\u200b", path), 2);
  assert.equal(run("private-current", "--template"), 2);
  writeFileSync(path, JSON.stringify({ scope: "private-current", checks: review.checks }));
  assert.equal(run("private-current", path), 2);
});

test("isolated coverage CLI flags gaps and open findings without printing private review data", (t) => {
  const cwd = installSkill(t);
  const cli = "scripts/coverage.mts";
  const template = execFileSync(process.execPath, [cli, "--template"], { cwd, encoding: "utf8" });
  assert.deepEqual(JSON.parse(template), createTemplate());
  const marker = "private-review-marker";
  function run(raw: string, expected: number, encoding: BufferEncoding = "utf8") {
    writeFileSync(join(cwd, "review.json"), raw, encoding);
    const run = spawnSync(process.execPath, [cli, "review.json"], { cwd, encoding: "utf8", timeout: 10_000 });
    assert.ifError(run.error);
    assert.equal(run.status, expected, run.stderr);
    assert.ok(!(run.stdout + run.stderr).includes(marker));
    if (expected !== 2) assert.deepEqual(JSON.parse(run.stdout), summarize(JSON.parse(raw.replace(/^\uFEFF/, ""))));
  }
  run(template, 1);
  const { review, renderer } = scopedReview();
  review.scope = marker;
  review.revision = "";
  run(JSON.stringify(review), 1);
  review.revision = marker;
  renderer.evidence = marker;
  run("\uFEFF" + JSON.stringify(review), 0);
  run("\uFEFF" + JSON.stringify(review), 0, "utf16le");
  renderer.findings = [marker];
  run(JSON.stringify(review), 1);
  renderer.findings = [];
  const identity = review.checks.find(({ area }) => area === "authentication");
  assert.ok(identity);
  identity.status = "unverified";
  identity.evidence = "The local example receives a membership. The identity provider was not supplied.";
  run(JSON.stringify(review), 1);
  identity.status = "out-of-scope";
  identity.evidence = "Only the offline renderer is in scope.";
  review.checks = review.checks.filter(({ area }) => area !== "files");
  run(JSON.stringify(review), 1);
  run(JSON.stringify({ ...review, unexpected: marker }), 2);
  run(`{"scope": "${marker}",`, 2);
});

test("ambiguous JSON cannot silently erase findings or overwrite incomplete decisions", (t) => {
  const cwd = installSkill(t);
  const { review } = scopedReview();
  review.scope = 'Reviewed "findings": [] in a fixture at 10:00';
  const raw = JSON.stringify(review);
  const run = (data: string | Buffer) => {
    writeFileSync(join(cwd, "input.json"), data);
    const result = spawnSync(process.execPath, ["scripts/coverage.mts", "input.json"], {
      cwd, encoding: "utf8", timeout: 10_000,
    });
    assert.ifError(result.error);
    assert.ok(!(result.stdout + result.stderr).includes("private-marker"));
    return result.status;
  };
  assert.equal(run(raw), 0);
  assert.equal(run(raw.replace('"findings":[]', '"findings":["private-marker"],"findings":[]')), 2);
  assert.equal(run(raw.replace('"status":"reviewed"', '"status":"unverified","st\\u0061tus":"reviewed"')), 2);
  assert.equal(run(raw.replace('"scope":', '"scope":"private-marker","scope":')), 2);
  const damaged = Buffer.from(raw);
  damaged[damaged.indexOf("Reviewed")] = 0xff;
  assert.equal(run(damaged), 2);
});

const previewKey = { workspaceId: "blue", noteId: "n1", version: "v1" };
const previewGrant = { ...previewKey, userId: "sam", window: localDay("2026-12-12", "America/Sao_Paulo") };

test("warm temporary previews honor the exact grant, version, expiry and response fields", async () => {
  let grant: typeof previewGrant | null = previewGrant;
  let instant = previewGrant.window.start;
  let loads = 0;
  const read = createTemporaryPreview(() => grant, async (key) => {
    loads++;
    return { ...key, title: key.version, internal: "private" };
  }, () => instant);
  const allowed = () => read("sam", "blue", "n1");
  const first = await allowed();
  assert.deepEqual(first, { noteId: "n1", title: "v1" });
  first.title = "Client edit";
  assert.equal(await read("lee", "blue", "n1"), null);
  assert.equal(await read("sam", "green", "n1"), null);
  assert.equal(await read("sam", "blue", "n2"), null);
  grant = null;
  assert.equal(await allowed(), null);
  grant = previewGrant;
  instant = grant.window.end.subtract({ nanoseconds: 1 });
  assert.deepEqual(await allowed(), { noteId: "n1", title: "v1" });
  instant = grant.window.end;
  assert.equal(await allowed(), null);
  assert.equal(loads, 1);
  grant = { ...grant, version: "v2", window: localDay("2026-12-13", "America/Sao_Paulo") };
  assert.deepEqual(await allowed(), { noteId: "n1", title: "v2" });
  assert.equal(loads, 2);
});

test("a late response cannot replace a more recent authorized version in the preview cache", async () => {
  let grant = previewGrant;
  const first = Promise.withResolvers<typeof previewKey & { title: string }>();
  const loads: string[] = [];
  const read = createTemporaryPreview(() => grant, async (key) => {
    loads.push(key.version);
    return key.version === "v1" ? first.promise : { ...key, title: "Current" };
  }, () => previewGrant.window.start);
  const previous = read("sam", "blue", "n1");
  assert.deepEqual(loads, ["v1"]);
  grant = { ...grant, version: "v2" };
  const expected = { noteId: "n1", title: "Current" };
  assert.deepEqual(await read("sam", "blue", "n1"), expected);
  first.resolve({ ...previewKey, title: "Previous" });
  assert.equal(await previous, null);
  assert.deepEqual(await read("sam", "blue", "n1"), expected);
  assert.deepEqual(loads, ["v1", "v2"]);
});

test("a mismatched storage response cannot enter the temporary preview cache", async () => {
  for (const mismatch of [{ workspaceId: "green" }, { noteId: "n2" }, { version: "v2" }]) {
    let loads = 0;
    const read = createTemporaryPreview(() => previewGrant, async (key) => ({
      ...key, title: "Draft", ...(loads++ === 0 && mismatch),
    }), () => previewGrant.window.start);
    assert.equal(await read("sam", "blue", "n1"), null);
    assert.deepEqual(await read("sam", "blue", "n1"), { noteId: "n1", title: "Draft" });
    assert.equal(loads, 2);
  }
});

test("the note preview preserves literal text on initial render, edits and clearing in Chromium", async (t) => {
  const cwd = installSkill(t);
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true });
  await page.goto(pathToFileURL(join(cwd, "examples/note-preview.html")).href);
  const note = page.getByLabel("Note", { exact: true });
  const preview = page.locator("#preview");
  const initial = '<em>Draft</em> & "Review"';
  assert.equal(await note.inputValue(), initial);
  const title = "<strong>Review</strong> & 'Notes'\nSecond line";
  const read = createTemporaryPreview(() => previewGrant, async (key) => ({
    ...key, title, internal: "private",
  }), () => previewGrant.window.start);
  const response = await read("sam", "blue", "n1");
  assert.deepEqual(response, { noteId: "n1", title });
  // The test supplies the returned field to the independent browser fixture.
  for (const value of [initial, response.title, "A &amp; B", ""]) {
    if (value !== initial) await note.fill(value);
    assert.equal(await preview.textContent(), value);
    assert.equal(await preview.locator("*").count(), 0);
  }
});

test("a São Paulo policy day includes its first instant and excludes the next local date", () => {
  const window = localDay("2026-12-12", "America/Sao_Paulo");
  for (const [instant, expected] of [
    ["2026-12-12T02:59:59.999Z", false],
    ["2026-12-12T00:00:00-03:00", true],
    ["2026-12-12T03:00:00.001Z", true],
    ["2026-12-13T02:59:59.999Z", true],
    ["2026-12-13T03:00:00Z", false],
    ["2026-12-13T03:00:00.001Z", false],
  ] as const) assert.equal(allows(window, Temporal.Instant.from(instant)), expected, instant);
});

test("calendar days and elapsed grants diverge across both daylight saving transitions", () => {
  for (const [day, hours] of [["2026-03-08", 23], ["2026-11-01", 25]] as const) {
    const window = localDay(day, "America/New_York");
    const grant = oneDayAfterApproval(window.start.toString());
    assert.equal(window.start.until(window.end).total("hours"), hours);
    assert.equal(grant.start.until(grant.end).total("hours"), 24);
  }
  const brazil = localDay("2018-11-04", "America/Sao_Paulo");
  assert.equal(brazil.start.toString(), "2018-11-04T03:00:00Z");
  assert.equal(brazil.end.toString(), "2018-11-05T02:00:00Z");
  assert.throws(() => localDay("2011-12-30", "Pacific/Apia"), RangeError);
});

test("scheduled local minutes reject missing or repeated times and invalid time contracts", () => {
  const zone = "America/New_York";
  assert.throws(() => scheduledStart("2026-03-08T02:30", zone), RangeError);
  assert.throws(() => scheduledStart("2026-11-01T01:30", zone), RangeError);
  assert.equal(scheduledStart("2026-11-01T02:30", zone).toString(), "2026-11-01T07:30:00Z");
  assert.equal(scheduledStart("2026-12-12T09:00", "Asia/Kathmandu").toString(), "2026-12-12T03:15:00Z");
  assert.throws(() => scheduledStart("2026-12-12T09:00Z", zone), RangeError);
  assert.throws(() => oneDayAfterApproval("2026-12-12T09:00"), RangeError);
  assert.throws(() => localDay("2026-12-12T09:00", zone), RangeError);
  for (const invalid of [
    "", "-03:00", "+0330", "Unknown/Zone", "2026-12-12T12:00-03:00", "2026-12-12T12:00Z",
    "2026-12-12T12:00[America/Sao_Paulo]",
  ]) {
    assert.throws(() => localDay("2026-12-12", invalid), RangeError);
    assert.throws(() => scheduledStart("2026-12-12T09:00", invalid), RangeError);
  }
  assert.equal(localDay("2026-12-12", "UTC").start.toString(), "2026-12-12T00:00:00Z");
  assert.equal(localDay("2026-12-12", "Etc/GMT+3").start.toString(), "2026-12-12T03:00:00Z");
});

test("the installed example makes the same decisions in three server time zones", (t) => {
  const cwd = installSkill(t);
  for (const [TZ, offset] of [["UTC", 0], ["America/Sao_Paulo", 180], ["Asia/Kathmandu", -345]] as const) {
    const env = { ...process.env, TZ };
    // Check the effective offset because runtimes can use different aliases for the same zone.
    const actual = execFileSync(process.execPath, ["-e",
      "console.log(new Date('2026-12-12T12:00:00Z').getTimezoneOffset())",
    ], { cwd, env, encoding: "utf8", timeout: 10_000 });
    assert.equal(actual.trim(), String(offset), TZ);
    execFileSync(process.execPath, ["examples/access-window.mts"], {
      cwd, env, timeout: 10_000,
    });
  }
});

test("the security examples run from an isolated skill installation", (t) => {
  const cwd = installSkill(t);
  execFileSync(process.execPath, ["examples/temporary-preview.mts"], { cwd, timeout: 10_000 });
  execFileSync(process.execPath, ["examples/export-approval.mts"], { cwd, timeout: 10_000 });
  execFileSync(process.execPath, ["examples/private-notes.mts"], { cwd, timeout: 10_000 });
  execFileSync(process.execPath, ["examples/project-rename.mts"], { cwd, timeout: 10_000 });
  execFileSync(process.execPath, ["examples/project-preview.mts"], { cwd, timeout: 10_000 });
});
