import type { Measurement } from "./measurement.mts";

export type ComparableMeasurement = Pick<
  Measurement, "key" | "location" | "measuredPx" | "expectedPx" | "miss" | "ambiguous"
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
};

function viewportInfo({ name, width, height }: ViewportReport) {
  return { name, width, height };
}

export function gridlineDeviations(
  measurements: ComparableMeasurement[],
  evidence: ReadonlyMap<ComparableMeasurement, string>,
): Deviation[] {
  return measurements.filter(({ miss }) => miss).map((measurement) => {
    const { key, location, measuredPx, expectedPx } = measurement;
    const image = evidence.get(measurement);
    return { key, location, changePx: Number((measuredPx - expectedPx).toFixed(2)),
      ...(image && { evidence: image }) };
  });
}

function compareMeasurements(previous: ViewportReport, current: ViewportReport) {
  const added: Deviation[] = [];
  const resolved: (Deviation & { after: ComparableMeasurement })[] = [];
  const persistent: { before: Deviation; after: Deviation }[] = [];
  const unverified: {
    before: Deviation | ComparableMeasurement | undefined;
    after: Deviation | ComparableMeasurement | undefined;
    reason: "legacy-manifest" | "not-remeasured" | "ambiguous" | "reference-changed" | "alternate-guide";
  }[] = [];

  if (previous.measurements == null || current.measurements == null) {
    // Version 1 only records failing checks, so a missing deviation proves nothing.
    unverified.push(
      ...previous.deviations.map((before) => ({ before, after: undefined, reason: "legacy-manifest" as const })),
      ...current.deviations.map((after) => ({ before: undefined, after, reason: "legacy-manifest" as const })),
    );
    return { added, resolved, persistent, unverified };
  }

  const beforeDeviations = Map.groupBy(previous.deviations, ({ key }) => key);
  const afterDeviations = Map.groupBy(current.deviations, ({ key }) => key);
  const beforeMeasurements = Map.groupBy(previous.measurements, ({ key }) => key);
  const afterMeasurements = Map.groupBy(current.measurements, ({ key }) => key);
  const keys = new Set([...beforeDeviations.keys(), ...afterDeviations.keys()]);

  for (const key of keys) {
    const [beforeMiss] = beforeDeviations.get(key) ?? [];
    const [afterMiss] = afterDeviations.get(key) ?? [];
    const beforeChecks = beforeMeasurements.get(key) ?? [];
    const afterChecks = afterMeasurements.get(key) ?? [];
    const [before] = beforeChecks;
    const [after] = afterChecks;

    if (beforeChecks.length > 1 || afterChecks.length > 1 || before?.ambiguous || after?.ambiguous) {
      unverified.push({ before: before ?? beforeMiss, after: after ?? afterMiss, reason: "ambiguous" });
      continue;
    }

    if (before && after && before.expectedPx !== after.expectedPx) {
      unverified.push({ before, after, reason: "reference-changed" });
      continue;
    }

    if (beforeMiss == null) {
      if (afterMiss) added.push(afterMiss);
      continue;
    }

    if (after == null) {
      unverified.push({ before: beforeMiss, after, reason: "not-remeasured" });
      continue;
    }

    if (afterMiss) {
      persistent.push({ before: beforeMiss, after: afterMiss });
      continue;
    }

    if (Math.abs(after.measuredPx - after.expectedPx) <= 1) {
      resolved.push({ ...beforeMiss, after });
      continue;
    }

    unverified.push({ before: beforeMiss, after, reason: "alternate-guide" });
  }
  return { added, resolved, persistent, unverified };
}

export function compareManifests(before: ViewportReport[], after: ViewportReport[]) {
  const identity = ({ name, width, height }: ViewportReport) => JSON.stringify([name, width, height]);
  const baseline = new Map(before.map((viewport) => [identity(viewport), viewport]));
  const current = new Map(after.map((viewport) => [identity(viewport), viewport]));
  const unmeasured: { name: string; width: number; height: number; before: number; after: number }[] = [];
  const incomplete: { name: string; width: number; height: number; before: string[]; after: string[] }[] = [];

  const comparisons = after.flatMap((viewport) => {
    const previous = baseline.get(identity(viewport));
    if (!previous) return [];

    if (!previous.measured || !viewport.measured) {
      unmeasured.push({ ...viewportInfo(viewport), before: previous.measured, after: viewport.measured });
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
    missingInBefore: after.filter((viewport) => !baseline.has(identity(viewport))).map(viewportInfo),
    missingInAfter: before.filter((viewport) => !current.has(identity(viewport))).map(viewportInfo),
    unmeasured,
    incomplete,
  };
}
