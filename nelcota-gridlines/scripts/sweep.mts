import type { ViewportReport } from "./comparison.mts";
import { dimension } from "./plan.mts";

export function sweepWidths(input: string) {
  const widths = input.split(",").map((s) => (/^[1-9]\d*$/.test(s) ? Number(s) : NaN));
  if (widths.length < 2 || !widths.every(dimension) || new Set(widths).size !== widths.length) {
    throw new Error(
      "--sweep needs distinct comma-separated widths from 200 to 4000, e.g. 390,768,1440",
    );
  }
  return widths.sort((a, b) => a - b);
}

export function transitions(viewports: ViewportReport[]) {
  const sorted = viewports.toSorted((a, b) => a.width - b.width);
  return sorted.flatMap((after, i) => {
    const before = sorted[i - 1];
    if (!before) return [];
    const difference = (a: ViewportReport, b: ViewportReport) => {
      const counts = new Map<string, number>();
      for (const { key } of b.deviations) counts.set(key, (counts.get(key) ?? 0) + 1);
      return a.deviations.flatMap(({ key, location }) => {
        const remaining = counts.get(key) ?? 0;
        if (!remaining) return [location];
        counts.set(key, remaining - 1);
        return [];
      });
    };
    const appeared = difference(after, before);
    const disappeared = difference(before, after);
    const incomplete =
      !before.measured ||
      !after.measured ||
      !!before.diagnostics.length ||
      !!after.diagnostics.length;
    if (!appeared.length && !disappeared.length && !incomplete) return [];
    return [{ from: before.width, to: after.width, appeared, disappeared, incomplete }];
  });
}

export function nextWidth(reports: ViewportReport[]) {
  const widest = transitions(reports)
    .filter((range) => !range.incomplete && range.to - range.from > 1)
    .sort((a, b) => b.to - b.from - (a.to - a.from))[0];
  return widest && Math.floor((widest.from + widest.to) / 2);
}
