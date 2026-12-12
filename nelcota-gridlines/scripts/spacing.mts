import type { Geometry } from "./geometry.mts";
import { rejectUnknownKeys } from "./plan.mts";

type Axis = "row" | "column";
type SpacingTargets = Partial<Record<Axis, number>>;

type Gap = {
  axis: Axis;
  physicalAxis: "x" | "y";
  px: number;
  expected: number;
  from: string;
  to: string;
  miss: boolean;
};

export type MeasuredGap = {
  gap: Gap;
  keys: [string, string];
  ambiguous: boolean;
  edge: number;
  nextStart: number;
  overlap: Range;
};

export type SpacingReport = { expected: SpacingTargets; gaps: Gap[] };

type SpacingItem = { bounds: DOMRect; name: string; key: string };
type Range = [start: number, end: number];

type SpacingGeometry = Pick<Geometry,
  "query" | "visibleBounds" | "elementName" | "flowChildren" | "inFlowBounds" | "elementKey" | "ambiguousKeys"
>;

export function createSpacing(geometry: SpacingGeometry, tolerance: number) {
  function validGap(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
  }

  function readRule(rule: unknown): { selector: string; expected: SpacingTargets } {
    const message = "Each spacing rule needs a selector and at least one non-negative gap in px";

    if (typeof rule !== "object" || rule === null || !("selector" in rule)) {
      throw new TypeError(message);
    }

    rejectUnknownKeys(rule, ["selector", "row", "column"], "spacing rule");
    const { selector } = rule;
    const row = "row" in rule ? rule.row : undefined;
    const column = "column" in rule ? rule.column : undefined;

    if (
      typeof selector !== "string" ||
      !selector.trim() ||
      (row === undefined && column === undefined)
    ) {
      throw new TypeError(message);
    }

    if ((row !== undefined && !validGap(row)) || (column !== undefined && !validGap(column))) {
      throw new TypeError(message);
    }

    const expected = {
      ...(row !== undefined && { row }),
      ...(column !== undefined && { column }),
    };

    return { selector, expected };
  }

  function readTargets(input: unknown) {
    const rules: unknown = input ?? [];

    if (!Array.isArray(rules) || input === null) {
      throw new TypeError("spacing must be an array of rules");
    }

    const plan = (rules as unknown[]).map((rule) => {
      const entry = readRule(rule);
      return { ...entry, matches: geometry.query(entry.selector) };
    });
    const expectations = new Map<Element, { axis: Axis; selector: string; value: number }[]>();
    for (const { selector, expected, matches } of plan) {
      for (const container of matches) {
        if (!geometry.visibleBounds(container)) continue;
        const entries = expectations.get(container) ?? [];
        for (const axis of ["row", "column"] as const) {
          const value = expected[axis];
          if (value !== undefined) entries.push({ axis, selector, value });
        }
        expectations.set(container, entries);
      }
    }

    const targets = new Map<Element, SpacingTargets>();
    const conflicts = new Map<Element, Set<Axis>>();
    const diagnostics: { selector: string; reason: string }[] = [];
    for (const [container, entries] of expectations) {
      const expected: SpacingTargets = {};
      const conflicting = new Set<Axis>();
      for (const [axis, rules] of Map.groupBy(entries, ({ axis }) => axis)) {
        const values = new Set(rules.map(({ value }) => value));
        if (values.size === 1) {
          for (const value of values) expected[axis] = value;
        }
        else {
          conflicting.add(axis);
          const selector = container.id ? "#" + container.id : geometry.elementName(container);
          const details = rules.map(({ selector, value }) => `${selector} (${value}px)`).join(", ");
          diagnostics.push({ selector, reason: `conflicting ${axis} expectations in ${details}` });
        }
      }
      targets.set(container, expected);
      if (conflicting.size) conflicts.set(container, conflicting);
    }
    return { plan, targets, conflicts, diagnostics };
  }

  function remainingRanges(ranges: Range[], [start, end]: Range): Range[] {
    return ranges.flatMap<Range>((range) => {
      const [left, right] = range;

      if (right <= start || left >= end) {
        return [range];
      }

      const uncovered: Range[] = [
        [left, start],
        [end, right],
      ];
      return uncovered.filter(([from, to]) => to - from > tolerance);
    });
  }

  function axisEdges(physicalAxis: "x" | "y") {
    if (physicalAxis === "y") {
      return { start: "top", end: "bottom", crossStart: "left", crossEnd: "right" } as const;
    }

    return { start: "left", end: "right", crossStart: "top", crossEnd: "bottom" } as const;
  }

  function measureNeighbours(
    ordered: SpacingItem[],
    fromIndex: number,
    item: SpacingItem,
    { axis, physicalAxis, expected }: { axis: Axis; physicalAxis: "x" | "y"; expected: number },
    measurements: MeasuredGap[],
    ambiguous: Set<string>,
  ) {
    const edges = axisEdges(physicalAxis);
    const from = item.bounds;

    // A spanning item can have one neighbour per uncovered part of its edge.
    let open: Range[] = [[from[edges.crossStart], from[edges.crossEnd]]];
    // The nearest measured neighbour's far edge. An item starting beyond it is not a neighbour,
    // even across a band that a shorter neighbour leaves open.
    let nearestEnd = Infinity;

    for (const [index, neighbour] of ordered.entries()) {
      if (index <= fromIndex) continue;

      const to = neighbour.bounds;
      // Items are ordered by start, so every later item also lies beyond.
      if (to[edges.start] >= nearestEnd - tolerance) break;

      const start = to[edges.crossStart];
      const end = to[edges.crossEnd];
      const overlap = open.find(
        ([left, right]) => Math.min(right, end) - Math.max(left, start) > tolerance,
      );

      if (!overlap) continue;

      open = remainingRanges(open, [start, end]);
      nearestEnd = Math.min(nearestEnd, to[edges.end]);

      const edge = Math.min(from[edges.end], to[edges.end]);
      const nextStart = to[edges.start];
      const px = nextStart - edge;
      const miss = Math.abs(px - expected) > tolerance;

      measurements.push({
        gap: { axis, physicalAxis, px, expected, from: item.name, to: neighbour.name, miss },
        keys: [item.key, neighbour.key],
        ambiguous: ambiguous.has(item.key) || ambiguous.has(neighbour.key),
        edge,
        nextStart,
        overlap: [Math.max(overlap[0], start), Math.min(overlap[1], end)],
      });

      if (!open.length) break;
    }
  }

  function measure(container: Element, expected: SpacingTargets): MeasuredGap[] {
    const items: SpacingItem[] = [];

    for (const [index, child] of [...geometry.flowChildren(container)].entries()) {
      const bounds = geometry.inFlowBounds(child);
      if (!bounds) continue;

      items.push({
        bounds,
        name: `${child.id ? `#${child.id}` : geometry.elementName(child)} [${index + 1}]`,
        key: geometry.elementKey(child),
      });
    }

    const measurements: MeasuredGap[] = [];
    const ambiguous = geometry.ambiguousKeys(items.map(({ key }) => key));
    const horizontalWriting = getComputedStyle(container).writingMode === "horizontal-tb";

    for (const [axis, target] of Object.entries(expected)) {
      if (axis !== "row" && axis !== "column") continue;

      const physicalAxis = (axis === "column") === horizontalWriting ? "x" : "y";
      const { start } = axisEdges(physicalAxis);
      const ordered = items.toSorted((first, second) => first.bounds[start] - second.bounds[start]);
      const targetGap = { axis, physicalAxis, expected: target } as const;

      for (const [index, item] of ordered.entries()) {
        measureNeighbours(ordered, index, item, targetGap, measurements, ambiguous);
      }
    }

    return measurements;
  }

  return { readTargets, measure };
}
