import type { Geometry } from "./geometry.mts";

type Axis = "row" | "column";
type SpacingTargets = Partial<Record<Axis, number>>;

type Gap = {
  axis: Axis;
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

export function createSpacing(geometry: Geometry, tolerance: number) {
  function validGap(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value) && value >= 0;
  }

  function readRule(rule: unknown): { selector: string; expected: SpacingTargets } {
    const message = "Each spacing rule needs a selector and at least one non-negative gap in px";

    if (typeof rule !== "object" || rule === null || !("selector" in rule)) {
      throw new TypeError(message);
    }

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

    const targets = new Map<Element, SpacingTargets>();
    const unmatchedSelectors: string[] = [];
    const hiddenSelectors: string[] = [];
    const inputRules: unknown[] = rules;

    for (const rule of inputRules) {
      const { selector, expected } = readRule(rule);
      const matches = document.querySelectorAll(selector);

      if (!matches.length) {
        unmatchedSelectors.push(selector);
        continue;
      }

      const visible = [...matches].filter((container) => {
        const { width, height } = container.getBoundingClientRect();
        return width > 0 && height > 0 && geometry.isVisible(container);
      });
      if (!visible.length) hiddenSelectors.push(selector);
      for (const container of visible) {
        targets.set(container, { ...targets.get(container), ...expected });
      }
    }

    return { targets, unmatchedSelectors, hiddenSelectors };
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

  function axisEdges(axis: Axis) {
    if (axis === "row") {
      return { start: "top", end: "bottom", crossStart: "left", crossEnd: "right" } as const;
    }

    return { start: "left", end: "right", crossStart: "top", crossEnd: "bottom" } as const;
  }

  function measureNeighbours(
    ordered: SpacingItem[],
    fromIndex: number,
    item: SpacingItem,
    { axis, expected }: { axis: Axis; expected: number },
    measurements: MeasuredGap[],
    ambiguous: Set<string>,
  ) {
    const edges = axisEdges(axis);
    const from = item.bounds;

    // A spanning item can have one neighbour per uncovered part of its edge.
    let open: Range[] = [[from[edges.crossStart], from[edges.crossEnd]]];

    for (const [index, neighbour] of ordered.entries()) {
      if (index <= fromIndex) continue;

      const to = neighbour.bounds;
      const start = to[edges.crossStart];
      const end = to[edges.crossEnd];
      const overlap = open.find(
        ([left, right]) => Math.min(right, end) - Math.max(left, start) > tolerance,
      );

      if (!overlap) continue;

      open = remainingRanges(open, [start, end]);

      const edge = Math.min(from[edges.end], to[edges.end]);
      const nextStart = to[edges.start];
      const px = +(nextStart - edge).toFixed(2);
      const miss = Math.abs(px - expected) > tolerance;

      measurements.push({
        gap: { axis, px, expected, from: item.name, to: neighbour.name, miss },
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

    for (const [index, child] of [...container.children].entries()) {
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

    for (const [axis, target] of Object.entries(expected)) {
      if (axis !== "row" && axis !== "column") continue;

      const { start } = axisEdges(axis);
      const ordered = items.toSorted((first, second) => first.bounds[start] - second.bounds[start]);
      const targetGap = { axis, expected: target } as const;

      for (const [index, item] of ordered.entries()) {
        measureNeighbours(ordered, index, item, targetGap, measurements, ambiguous);
      }
    }

    return measurements;
  }

  return { readTargets, measure };
}
