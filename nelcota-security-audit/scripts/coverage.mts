import { readFileSync } from "node:fs";
import { asvsProfile } from "./asvs.mts";
import type { Level } from "./asvs.mts";

// A documentation edit must not silently change the required review decisions.
const areas = [
  "inventory",
  "authentication",
  "sessions",
  "tokens",
  "authorization",
  "isolation",
  "browser",
  "rendering",
  "interpreters",
  "parsing",
  "files",
  "outbound",
  "integrations",
  "workflow",
  "time-windows",
  "resources",
  "realtime",
  "cryptography",
  "transport",
  "privacy",
  "configuration",
  "supply-chain",
  "telemetry",
  "failures",
] as const;

const statuses = ["reviewed", "unverified", "not-applicable", "out-of-scope"] as const;
type Status = (typeof statuses)[number];
type Check = { area: string; status: Status; evidence: string; findings: string[] };

export function createTemplate(level?: Level) {
  const profile = level === undefined ? undefined : asvsProfile(level);
  const checks: Check[] = (profile?.ids ?? areas).map((area) => ({
    area,
    status: "unverified",
    evidence: "",
    findings: [],
  }));
  return { ...(profile && { profile: profile.name }), scope: "", revision: "", checks };
}

function hasShape(value: unknown, fields: string[]): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field))
  );
}

function isStatus(value: unknown): value is Status {
  return statuses.some((status) => status === value);
}

function isText(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.isWellFormed() &&
    /[^\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}]/u.test(value)
  );
}

// Labels identify revisions and root causes. Multiline text belongs in the evidence field.
function isIdentifier(value: unknown): value is string {
  return (
    isText(value) && !/[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)
  );
}

function assess(input: unknown, level?: Level) {
  const profile = level === undefined ? undefined : asvsProfile(level);
  const fields = profile ? ["profile", "scope", "checks"] : ["scope", "checks"];
  // Single reviews written before revision tracking embedded the revision in scope.
  const legacyFormat =
    typeof input === "object" && input !== null && !Object.hasOwn(input, "revision");
  if (!legacyFormat) fields.push("revision");
  if (!hasShape(input, fields) || typeof input.scope !== "string" || !Array.isArray(input.checks)) {
    throw new Error("Expected a scope string and a checks array.");
  }
  const revision = legacyFormat ? "" : input.revision;
  if (typeof revision !== "string") throw new Error("Expected a revision string.");
  if (profile && input.profile !== profile.name)
    throw new Error("The review does not match the requested ASVS level.");

  const remaining = new Set<string>(profile?.ids ?? areas);
  const groups: Record<Status, string[]> = {
    reviewed: [],
    unverified: [],
    "not-applicable": [],
    "out-of-scope": [],
  };
  const missingEvidence: string[] = [];
  const findings = new Map<string, Set<string>>();
  const reviewed = new Map<string, string>();
  for (const [index, row] of input.checks.entries()) {
    if (!hasShape(row, ["area", "status", "evidence", "findings"]) || !isText(row.area)) {
      throw new Error(`Expected area, status, evidence and findings at index ${index}.`);
    }
    if (!remaining.delete(row.area))
      throw new Error(`Unknown or duplicate review area at index ${index}.`);
    if (!isStatus(row.status)) throw new Error(`Invalid status for ${row.area}.`);
    if (typeof row.evidence !== "string")
      throw new Error(`Expected evidence text for ${row.area}.`);
    if (!Array.isArray(row.findings) || !row.findings.every(isIdentifier)) {
      throw new Error(`Expected a list of finding IDs for ${row.area}.`);
    }
    if ((row.status === "not-applicable" || row.status === "out-of-scope") && row.findings.length) {
      throw new Error(`Excluded check at index ${index} contains open findings.`);
    }
    groups[row.status].push(row.area);
    if (!isText(row.evidence)) missingEvidence.push(row.area);
    else if (row.status === "reviewed") reviewed.set(row.area, row.evidence.trim());
    for (const id of row.findings) {
      const key = id.trim();
      const affected = findings.get(key) ?? new Set<string>();
      affected.add(row.area);
      findings.set(key, affected);
    }
  }

  // Only emit known area names and counts. Free-form evidence may contain confidential material.
  const scopeMissing = !isText(input.scope);
  const revisionMissing = !isIdentifier(revision);
  const incomplete =
    scopeMissing ||
    revisionMissing ||
    !groups.reviewed.length ||
    remaining.size > 0 ||
    missingEvidence.length > 0 ||
    groups.unverified.length > 0 ||
    (profile !== undefined && groups["out-of-scope"].length > 0);
  const summary = {
    ...(profile && { profile: profile.name, requiredDecisions: profile.ids.length }),
    scopeMissing,
    revisionMissing,
    legacyFormat,
    missingAreas: [...remaining],
    missingEvidence,
    groups,
    openFindings: findings.size,
    incomplete,
  };

  return { summary, scope: input.scope, revision: revision.trim(), reviewed, findings };
}

export function summarize(input: unknown, level?: Level) {
  return assess(input, level).summary;
}

function describeFindings(source: Map<string, Set<string>>, ids: Set<string>) {
  const affected = new Set<string>();
  for (const id of ids) {
    for (const area of source.get(id) ?? []) affected.add(area);
  }
  return { count: ids.size, areas: [...affected].sort() };
}

export function compareReviews(base: unknown, head: unknown, level?: Level) {
  const before = assess(base, level);
  const after = assess(head, level);

  if (before.summary.scopeMissing || before.scope !== after.scope) {
    throw new Error("Comparison requires the same nonempty scope.");
  }
  if (
    before.summary.revisionMissing ||
    after.summary.revisionMissing ||
    before.revision === after.revision
  ) {
    throw new Error("Comparison requires two distinct revision labels.");
  }

  const previous = new Set(before.findings.keys());
  const current = new Set(after.findings.keys());

  const priorAreas = new Set(before.reviewed.keys());
  const currentAreas = new Set(after.reviewed.keys());
  const coverageLost = [...priorAreas.difference(currentAreas)].sort();
  const coverageGained = [...currentAreas.difference(priorAreas)].sort();

  // A repeated observation can be legitimate. Only the reviewer can verify its provenance.
  const unchangedEvidence = [...currentAreas]
    .filter((area) => before.reviewed.get(area) === after.reviewed.get(area))
    .sort();
  const newExclusions = (["not-applicable", "out-of-scope"] as const)
    .flatMap((status) =>
      after.summary.groups[status].filter((area) => !before.summary.groups[status].includes(area)),
    )
    .sort();

  const noLongerListed = describeFindings(before.findings, previous.difference(current));

  // Disappearance alone cannot establish a fix or justify narrowing the scope.
  const needsReview =
    before.summary.incomplete ||
    after.summary.incomplete ||
    current.size > 0 ||
    coverageLost.length > 0 ||
    newExclusions.length > 0 ||
    noLongerListed.count > 0;

  return {
    baselineIncomplete: before.summary.incomplete,
    current: after.summary,

    coverageLost,
    coverageGained,
    newExclusions,
    unchangedEvidence,

    newlyListed: describeFindings(after.findings, current.difference(previous)),
    retained: describeFindings(after.findings, current.intersection(previous)),
    noLongerListed,

    needsReview,
  };
}

function parseReview(source: string): unknown {
  // JSON.parse keeps only the last occurrence of a repeated key. Count the surviving
  // object members and compare with the original separators outside JSON strings.
  let members = 0;
  const review: unknown = JSON.parse(source, (_key, value: unknown) => {
    if (value !== null && typeof value === "object" && !Array.isArray(value))
      members += Object.keys(value).length;
    return value;
  });

  for (const [token] of source.matchAll(/"(?:[^"\\]|\\.)*"|:/g)) {
    if (token === ":") members--;
  }

  if (members !== 0) throw new Error("Duplicate JSON field.");
  return review;
}

function readReview(path: string): unknown {
  const bytes = readFileSync(path);
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : "utf-8";
  try {
    return parseReview(new TextDecoder(encoding, { fatal: true }).decode(bytes));
  } catch {
    throw new Error("Expected valid UTF-8 or BOM-prefixed UTF-16LE JSON with unique field names.");
  }
}

function readCurrentReview(path: string, expectedRevision?: string) {
  const review = readReview(path);
  if (
    expectedRevision !== undefined &&
    (!review ||
      typeof review !== "object" ||
      !Object.hasOwn(review, "revision") ||
      !("revision" in review) ||
      review.revision !== expectedRevision)
  )
    throw new Error("The review does not match the expected revision.");
  return review;
}

function main(args: string[]) {
  const usage =
    "Usage: node scripts/coverage.mts [--asvs 1|2|3] [--expect-revision <id>] (--template | <review.json> | --compare <base.json> <head.json>)";
  let level: Level | undefined;
  if (args[0] === "--asvs") {
    const levels = { "1": 1, "2": 2, "3": 3 } as const;
    const value = args[1];
    if (value !== "1" && value !== "2" && value !== "3") throw new Error(usage);
    level = levels[value];
    args = args.slice(2);
  }
  let expectedRevision: string | undefined;
  if (args[0] === "--expect-revision") {
    expectedRevision = args[1];
    if (!isIdentifier(expectedRevision) || expectedRevision.startsWith("--"))
      throw new Error(usage);
    args = args.slice(2);
  }
  const [path, base, head] = args;
  if (path === "--compare") {
    if (!base || !head || args.length !== 3) throw new Error(usage);
    const comparison = compareReviews(
      readReview(base),
      readCurrentReview(head, expectedRevision),
      level,
    );
    console.log(JSON.stringify(comparison, null, 2));
    if (comparison.needsReview) process.exitCode = 1;
    return;
  }
  if (!path || args.length !== 1) throw new Error(usage);
  if (path === "--template") {
    if (expectedRevision !== undefined) throw new Error(usage);
    console.log(JSON.stringify(createTemplate(level), null, 2));
    return;
  }
  const result = summarize(readCurrentReview(path, expectedRevision), level);
  console.log(JSON.stringify(result, null, 2));
  if (result.incomplete || result.openFindings) process.exitCode = 1;
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(
      error instanceof Error && !("code" in error) ? error.message : "Could not read the review.",
    );
    process.exitCode = 2;
  }
}
