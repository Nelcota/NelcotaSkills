import type { GridlinesReport } from "./probe.mts";

type Deviation = {
  key: string;
  location: string;
  changePx: number;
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
};

function viewportInfo({ name, width, height }: ViewportReport) {
  return { name, width, height };
}

export function gridlineDeviations(reports: GridlinesReport[]): Deviation[] {
  const occurrence = new Map<string, number>();
  const deviations: Deviation[] = [];

  function collect(identity: string[], location: string, changePx: number) {
    const group = JSON.stringify(identity);
    const index = (occurrence.get(group) ?? 0) + 1;
    occurrence.set(group, index);

    deviations.push({
      key: JSON.stringify([...identity, index]),
      location,
      changePx: Number(changePx.toFixed(2)),
    });
  }

  for (const { container, outliers, spacing } of reports) {
    for (const { item, edge, px, line } of outliers) {
      collect([container, "alignment", edge, item], `${container} / ${item} / ${edge}`, px - line);
    }

    for (const { axis, from, to, px, expected, miss } of spacing?.gaps ?? []) {
      if (!miss) continue;

      collect([container, "spacing", axis, from, to], `${container} / ${from} to ${to} / ${axis}`, px - expected);
    }
  }

  return deviations;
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

    const previousKeys = new Map(previous.deviations.map((item) => [item.key, item]));
    const currentKeys = new Set(viewport.deviations.map((item) => item.key));
    const added: Deviation[] = [];
    const persistent: { before: Deviation; after: Deviation }[] = [];

    for (const item of viewport.deviations) {
      const original = previousKeys.get(item.key);

      if (original) {
        persistent.push({ before: original, after: item });
        continue;
      }

      added.push(item);
    }

    return [{
      ...viewportInfo(viewport),
      added,
      resolved: previous.deviations.filter((item) => !currentKeys.has(item.key)),
      persistent,
    }];
  });

  return {
    comparisons,
    missingInBefore: after.filter((viewport) => !baseline.has(identity(viewport))).map(viewportInfo),
    missingInAfter: before.filter((viewport) => !current.has(identity(viewport))).map(viewportInfo),
    unmeasured,
    incomplete,
  };
}
