import type { Measurement } from "./measurement.mts";
import type { GridlinesCoverage } from "./probe.mts";

export type ComparableMeasurement = Pick<
  Measurement,
  | "key"
  | "location"
  | "measuredPx"
  | "expectedPx"
  | "miss"
  | "ambiguous"
  | "referenceKeys"
  | "physicalAxis"
  | "category"
  | "basis"
  | "confidence"
  | "token"
  | "support"
  | "hints"
  | "cause"
>;

type Deviation = {
  key: string;
  location: string;
  changePx: number;
  evidence?: string;
};

export type ViewportReport = {
  name: string;
  width: number;
  height: number;

  report: string;
  screenshot: string;

  measured: number;
  diagnostics: string[];
  deviations: Deviation[];
  measurements?: ComparableMeasurement[];

  coverage?: GridlinesCoverage[];
  coverageReport?: string;
  findingsReport?: string;
};

function viewportInfo({ name, width, height }: ViewportReport) {
  return { name, width, height };
}

export function gridlineDeviations(
  measurements: ComparableMeasurement[],
  evidence: ReadonlyMap<ComparableMeasurement, string>,
): Deviation[] {
  return measurements
    .filter(({ miss }) => miss)
    .map((measurement) => {
      const { key, location, measuredPx, expectedPx } = measurement;
      const image = evidence.get(measurement);
      return {
        key,
        location,
        changePx: Number((measuredPx - expectedPx).toFixed(2)),
        ...(image && { evidence: image }),
      };
    });
}

function compareMeasurements(previous: ViewportReport, current: ViewportReport) {
  const added: Deviation[] = [];
  const missingChecks: string[] = [];
  const resolved: (Deviation & { after: ComparableMeasurement })[] = [];
  const persistent: {
    before: Deviation;
    after: Deviation;
    trend: "improved" | "worsened" | "stable";
  }[] = [];
  const unverified: {
    before: Deviation | ComparableMeasurement | undefined;
    after: Deviation | ComparableMeasurement | undefined;
    reason:
      | "legacy-manifest"
      | "no-baseline"
      | "not-remeasured"
      | "ambiguous"
      | "reference-changed"
      | "reference-unrecorded"
      | "alternate-guide";
  }[] = [];

  if (previous.measurements == null || current.measurements == null) {
    // Version 1 only records failing checks, so a missing deviation proves nothing.
    unverified.push(
      ...previous.deviations.map((before) => ({
        before,
        after: undefined,
        reason: "legacy-manifest" as const,
      })),
      ...current.deviations.map((after) => ({
        before: undefined,
        after,
        reason: "legacy-manifest" as const,
      })),
    );
    return { added, resolved, persistent, unverified, missingChecks };
  }

  const beforeDeviations = Map.groupBy(previous.deviations, ({ key }) => key);
  const afterDeviations = Map.groupBy(current.deviations, ({ key }) => key);
  const beforeMeasurements = Map.groupBy(previous.measurements, ({ key }) => key);
  const afterMeasurements = Map.groupBy(current.measurements, ({ key }) => key);
  const keys = new Set([...beforeDeviations.keys(), ...afterDeviations.keys()]);

  // Passing gaps can lose coverage or silently switch design tokens between plans.
  for (const [key, checks] of beforeMeasurements) {
    if (keys.has(key)) continue;
    const next = afterMeasurements.get(key) ?? [];
    for (const check of checks.slice(next.length)) missingChecks.push(check.location);
    const [before] = checks;
    const [after] = next;
    if (
      before &&
      after &&
      (measurementKind(key) === "spacing" ||
        (before.category === "padding" && before.basis === "rule")) &&
      (before.expectedPx !== after.expectedPx ||
        before.physicalAxis !== after.physicalAxis ||
        before.token !== after.token)
    ) {
      unverified.push({ before, after, reason: "reference-changed" });
    }
  }

  for (const key of keys) {
    const [beforeMiss] = beforeDeviations.get(key) ?? [];
    const [afterMiss] = afterDeviations.get(key) ?? [];
    const beforeChecks = beforeMeasurements.get(key) ?? [];
    const afterChecks = afterMeasurements.get(key) ?? [];
    const [before] = beforeChecks;
    const [after] = afterChecks;

    if (
      beforeChecks.length > 1 ||
      afterChecks.length > 1 ||
      before?.ambiguous ||
      after?.ambiguous
    ) {
      unverified.push({
        before: before ?? beforeMiss,
        after: after ?? afterMiss,
        reason: "ambiguous",
      });
      continue;
    }

    if (!before || !after) {
      unverified.push({
        before: beforeMiss ?? before,
        after: afterMiss ?? after,
        reason: !before ? "no-baseline" : "not-remeasured",
      });
      continue;
    }

    const previousReferences = before.referenceKeys;
    const currentReferences = after.referenceKeys;
    const kind = measurementKind(key);
    if (kind === "spacing" && (!before.physicalAxis || !after.physicalAxis)) {
      unverified.push({ before, after, reason: "reference-unrecorded" });
      continue;
    }
    if (
      before.expectedPx !== after.expectedPx ||
      before.token !== after.token ||
      (before.basis && after.basis && before.basis !== after.basis) ||
      (before.physicalAxis && after.physicalAxis && before.physicalAxis !== after.physicalAxis) ||
      (previousReferences &&
        currentReferences &&
        JSON.stringify(previousReferences.toSorted()) !==
          JSON.stringify(currentReferences.toSorted()))
    ) {
      unverified.push({ before, after, reason: "reference-changed" });
      continue;
    }
    if (
      (!previousReferences?.length || !currentReferences?.length) &&
      (kind === "inferred" || before.basis === "peers" || after.basis === "peers")
    ) {
      unverified.push({ before, after, reason: "reference-unrecorded" });
      continue;
    }

    const beforeError = Math.abs(before.measuredPx - before.expectedPx);
    const afterError = Math.abs(after.measuredPx - after.expectedPx);
    if ((!beforeMiss && beforeError > 1) || (!afterMiss && afterError > 1)) {
      unverified.push({ before, after, reason: "alternate-guide" });
      continue;
    }
    if (beforeMiss && afterMiss) {
      const change = afterError - beforeError;
      const trend = change > 1 ? "worsened" : change < -1 ? "improved" : "stable";
      persistent.push({ before: beforeMiss, after: afterMiss, trend });
    } else if (beforeMiss) {
      resolved.push({ ...beforeMiss, after });
    } else if (afterMiss) {
      added.push(afterMiss);
    }
  }
  return { added, resolved, persistent, unverified, missingChecks };
}

function measurementKind(key: string): "spacing" | "inferred" | "other" {
  try {
    const parts: unknown = JSON.parse(key);
    if (!Array.isArray(parts) || parts[0] === "reference") return "other";
    if (parts[1] === "spacing") return "spacing";
    if (parts[1] === "inferred" && parts[2] !== "vertical-centre") return "inferred";
    return "other";
  } catch {
    return "other";
  }
}

export function compareManifests(before: ViewportReport[], after: ViewportReport[]) {
  const identity = ({ name, width, height }: ViewportReport) =>
    JSON.stringify([name, width, height]);
  const baseline = new Map(before.map((viewport) => [identity(viewport), viewport]));
  const current = new Map(after.map((viewport) => [identity(viewport), viewport]));
  const unmeasured: {
    name: string;
    width: number;
    height: number;
    before: number;
    after: number;
  }[] = [];
  const incomplete: {
    name: string;
    width: number;
    height: number;
    before: string[];
    after: string[];
  }[] = [];

  const comparisons = after.flatMap((viewport) => {
    const previous = baseline.get(identity(viewport));
    if (!previous) return [];

    if (!previous.measured || !viewport.measured) {
      unmeasured.push({
        ...viewportInfo(viewport),
        before: previous.measured,
        after: viewport.measured,
      });
      return [];
    }

    if (previous.diagnostics.length || viewport.diagnostics.length) {
      incomplete.push({
        ...viewportInfo(viewport),
        before: previous.diagnostics,
        after: viewport.diagnostics,
      });
      return [];
    }

    return [{ ...viewportInfo(viewport), ...compareMeasurements(previous, viewport) }];
  });

  return {
    comparisons,
    missingInBefore: after
      .filter((viewport) => !baseline.has(identity(viewport)))
      .map(viewportInfo),
    missingInAfter: before.filter((viewport) => !current.has(identity(viewport))).map(viewportInfo),
    unmeasured,
    incomplete,
  };
}
