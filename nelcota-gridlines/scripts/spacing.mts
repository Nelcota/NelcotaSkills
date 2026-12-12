import { createLengths, styleHints } from "./lengths.mts";
import type { Length } from "./lengths.mts";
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
  hints: string[];
  distributed: boolean;
  keys: [string, string];
  ambiguous: boolean;
  edge: number;
  nextStart: number;
  overlap: Range;
};

export type SpacingReport = { expected: SpacingTargets; gaps: Gap[] };

type SpacingItem = { element: Element; bounds: DOMRect; name: string; key: string };
type Range = [start: number, end: number];

type SpacingGeometry = Pick<
  Geometry,
  | "query"
  | "visibleBounds"
  | "elementName"
  | "flowChildren"
  | "inFlowBounds"
  | "elementKey"
  | "ambiguousKeys"
>;

export function createSpacing(geometry: SpacingGeometry, tolerance: number) {
  const lengths = createLengths();

  function readRule(rule: unknown): { selector: string; expected: Partial<Record<Axis, Length>> } {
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

    if (
      (row !== undefined && !lengths.valid(row)) ||
      (column !== undefined && !lengths.valid(column))
    ) {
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
    const diagnostics: { selector: string; reason: string }[] = [];
    const tokens = new Map<Element, Partial<Record<Axis, string>>>();
    const unresolved = new Map<Element, Set<Axis>>();
    const requested = new Map<Element, Set<Axis>>();
    for (const { selector, expected, matches } of plan) {
      for (const container of matches) {
        if (!geometry.visibleBounds(container)) continue;
        const entries = expectations.get(container) ?? [];
        for (const axis of ["row", "column"] as const) {
          const input = expected[axis];
          if (input === undefined) continue;
          const axes = requested.get(container) ?? new Set<Axis>();
          axes.add(axis);
          requested.set(container, axes);
          const value = lengths.resolve(container, input);
          if (value === undefined) {
            diagnostics.push({ selector, reason: `cannot resolve ${axis} token ${input} in` });
            const failed = unresolved.get(container) ?? new Set<Axis>();
            failed.add(axis);
            unresolved.set(container, failed);
            continue;
          }
          if (typeof input === "string")
            tokens.set(container, { ...tokens.get(container), [axis]: input });
          entries.push({ axis, selector, value });
        }
        expectations.set(container, entries);
      }
    }

    const targets = new Map<Element, SpacingTargets>();
    const conflicts = new Map<Element, Set<Axis>>();
    for (const [container, entries] of expectations) {
      const expected: SpacingTargets = {};
      const conflicting = new Set<Axis>();
      for (const [axis, rules] of Map.groupBy(entries, ({ axis }) => axis)) {
        if (unresolved.get(container)?.has(axis)) continue;
        const values = new Set(rules.map(({ value }) => value));
        if (values.size === 1) {
          for (const value of values) expected[axis] = value;
        } else {
          conflicting.add(axis);
          const selector = container.id ? "#" + container.id : geometry.elementName(container);
          const details = rules.map(({ selector, value }) => `${selector} (${value}px)`).join(", ");
          diagnostics.push({ selector, reason: `conflicting ${axis} expectations in ${details}` });
        }
      }
      targets.set(container, expected);
      if (conflicting.size) conflicts.set(container, conflicting);
    }
    return { plan, targets, conflicts, diagnostics, tokens, unresolved, requested };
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
    const neighbours: DOMRect[] = [];

    for (let index = fromIndex + 1; index < ordered.length; index++) {
      const neighbour = ordered[index]!;
      const to = neighbour.bounds;
      const start = to[edges.crossStart];
      const end = to[edges.crossEnd];
      const overlap = open.find(
        ([left, right]) => Math.min(right, end) - Math.max(left, start) > tolerance,
      );

      if (!overlap) continue;

      // A shorter neighbour blocks a later item in its own band, but leaves other columns open.
      const behind = neighbours.some(
        (box) =>
          to[edges.start] >= box[edges.end] - tolerance &&
          Math.min(box[edges.crossEnd], end) - Math.max(box[edges.crossStart], start) > tolerance,
      );
      open = remainingRanges(open, [start, end]);
      if (behind) {
        if (!open.length) break;
        continue;
      }
      neighbours.push(to);

      const edge = Math.min(from[edges.end], to[edges.end]);
      const nextStart = to[edges.start];
      const px = nextStart - edge;
      const miss = Math.abs(px - expected) > tolerance;

      const sides =
        physicalAxis === "x" ? ["margin-right", "margin-left"] : ["margin-bottom", "margin-top"];
      const distributed = [item, neighbour].some(
        ({ element }, i) => String(element.computedStyleMap?.().get(sides[i]!)) === "auto",
      );
      const hints = [item, neighbour].flatMap(({ element, name }, i) =>
        styleHints(element)
          .filter(
            (hint) =>
              hint.startsWith(sides[i]! + ":") || /^(transform|translate|top|left):/.test(hint),
          )
          .map((hint) => name + " " + hint),
      );
      measurements.push({
        hints,
        distributed,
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
    const children = [...geometry.flowChildren(container)];
    const keys = children.map((child) => geometry.elementKey(child));

    for (const [index, child] of children.entries()) {
      const bounds = geometry.inFlowBounds(child);
      if (!bounds) continue;

      items.push({
        element: child,
        bounds,
        name: `${child.id ? `#${child.id}` : geometry.elementName(child)} [${index + 1}]`,
        key: keys[index]!,
      });
    }

    const measurements: MeasuredGap[] = [];
    // Scrolling can replace a pair with identically labelled siblings outside the original clip.
    const ambiguous = geometry.ambiguousKeys(keys);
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
