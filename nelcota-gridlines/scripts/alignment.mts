import type { FlexLine, MeasuredItem } from "./geometry.mts";
import { styleHints } from "./lengths.mts";
import type { Measurement } from "./measurement.mts";

type FlexCentres = { x: number; y: number; key: string }[];
type Row = { centre: number; items: MeasuredItem[]; flexCentres?: FlexCentres };

type AlignmentLine = number | undefined;

export type AlignmentLines = {
  lead: AlignmentLine;
  iconCentre: AlignmentLine;

  label: AlignmentLine;
  box: AlignmentLine;
  trailing: AlignmentLine;
  trailCentre: AlignmentLine;
};

type Outlier = { y: number; edge: string; px: number; line: number; item: string };
type NumericEdge = "left" | "label" | "right" | "iconCentre" | "trailCentre";
type Guide = { value: number; keys: string[]; total: number };
type Guides = Record<keyof AlignmentLines, Guide | undefined>;

type AlignmentRow = {
  y: number;

  left: number;
  leftKind: MeasuredItem["kind"];
  lt: string;
  iconCentre: AlignmentLine;

  label: AlignmentLine;
  labelText: string | undefined;

  right: number;
  rightKind: MeasuredItem["kind"];
  rt: string;
  trailCentre: number;
  centreSpread: number;
};

export type Direction = "ltr" | "rtl";

export type Alignment = {
  direction: Direction;
  lines: AlignmentLines;
  outliers: Outlier[];
  rows: AlignmentRow[];
};

// Rows whose items all run in the other direction, such as a dir="rtl" row in an LTR container.
export type OppositeRows = { y: number; item: string }[];

export function createAlignment(tolerance: number) {
  function centreY({ top, bottom }: DOMRect): number {
    return (top + bottom) / 2;
  }

  function groupRows(items: MeasuredItem[], flexLines: FlexLine[]): Row[] {
    const rows: Row[] = [];
    const assigned = new Set(flexLines.flatMap((line) => line.items));
    const ordered = items
      .filter((item) => !assigned.has(item))
      .toSorted((first, second) => centreY(first.bounds) - centreY(second.bounds));

    for (const item of ordered) {
      const centre = centreY(item.bounds);
      const row = rows.find((candidate) => Math.abs(candidate.centre - centre) < 6);

      if (row) {
        row.items.push(item);
        continue;
      }

      rows.push({ centre, items: [item] });
    }

    return [
      ...rows,
      ...flexLines.map((line) => ({
        centre: Math.min(...line.centres.map(({ y }) => y)),
        flexCentres: line.centres,
        items: line.items,
      })),
    ].sort((a, b) => a.centre - b.centre);
  }

  function findLabel(items: MeasuredItem[], leftmost: MeasuredItem): MeasuredItem | undefined {
    if (leftmost.kind !== "icon") return;

    return items
      .filter((item) => item.kind === "text" && item.bounds.left > leftmost.bounds.right)
      .sort((first, second) => first.bounds.left - second.bounds.left)[0];
  }

  function measureRow(row: Row, bounds: DOMRect) {
    const leftmost = row.items.reduce((first, second) =>
      first.bounds.left <= second.bounds.left ? first : second,
    );
    const rightmost = row.items.reduce((first, second) =>
      first.bounds.right >= second.bounds.right ? first : second,
    );
    const centres =
      row.flexCentres ??
      row.items.map(({ bounds, key }) => ({
        x: (bounds.left + bounds.right) / 2,
        y: centreY(bounds),
        key,
      }));
    const top = centres.reduce((first, second) => (first.y <= second.y ? first : second));
    const bottom = centres.reduce((first, second) => (first.y >= second.y ? first : second));
    const label = findLabel(row.items, leftmost);
    const leftBounds = leftmost.bounds;
    const rightBounds = rightmost.bounds;

    const values: AlignmentRow = {
      y: Math.round(row.centre - bounds.top),

      left: leftBounds.left - bounds.left,
      leftKind: leftmost.kind,
      lt: leftmost.label,
      iconCentre:
        leftmost.kind === "icon"
          ? (leftBounds.left + leftBounds.right) / 2 - bounds.left
          : undefined,

      label: label ? label.bounds.left - bounds.left : undefined,
      labelText: label?.label,

      right: bounds.right - rightBounds.right,
      rightKind: rightmost.kind,
      rt: rightmost.label,
      trailCentre: bounds.right - (rightBounds.left + rightBounds.right) / 2,
      centreSpread: bottom.y - top.y,
    };

    return { values, leftmost, rightmost, label, centres, top, bottom, source: row };
  }

  type RowFilter = (row: AlignmentRow) => boolean;

  function near(value: AlignmentLine, line: AlignmentLine): boolean {
    return value !== undefined && line !== undefined && Math.abs(value - line) <= tolerance;
  }

  function dominantEdge(
    rows: ReturnType<typeof measureRow>[],
    edge: NumericEdge,
    minimum = 1,
  ): Guide | undefined {
    const samples = rows
      .flatMap(({ values, leftmost, rightmost, label }) => {
        const value = values[edge];
        const item =
          edge === "right" || edge === "trailCentre"
            ? rightmost
            : edge === "label"
              ? label
              : leftmost;
        return value !== undefined && item ? [{ value, key: item.key }] : [];
      })
      .sort((a, b) => a.value - b.value);
    let best: { value: number; start: number; end: number; exact: number } | undefined;
    let start = 0;
    let end = 0;
    let index = 0;
    for (let sample = samples[index]; sample; sample = samples[index]) {
      const { value } = sample;
      let next = index + 1;
      while (samples[next]?.value === value) next++;
      while (start < index && !near(samples[start]?.value, value)) start++;
      while (end < samples.length && near(samples[end]?.value, value)) end++;
      const exact = next - index;
      if (
        !best ||
        end - start > best.end - best.start ||
        (end - start === best.end - best.start && exact > best.exact)
      ) {
        best = { value, start, end, exact };
      }
      index = next;
    }
    if (!best || best.end - best.start < minimum) return;
    return {
      value: best.value,
      total: samples.length,
      keys: samples
        .slice(best.start, best.end)
        .map(({ key }) => key)
        .sort(),
    };
  }

  function checkRow(
    {
      values: row,
      leftmost,
      rightmost,
      label,
      centres,
      top,
      bottom,
      source,
    }: ReturnType<typeof measureRow>,
    guides: Guides,
    reachesTrailing: RowFilter,
    bounds: DOMRect,
    container: { key: string; name: string },
    ambiguous: Set<string>,
    flip: (x: number) => number,
  ) {
    const checks: { outlier: Outlier; measurement: Measurement }[] = [];
    function add(
      edge: string,
      item: MeasuredItem,
      px: number,
      guide: Guide,
      side: "left" | "right",
      matchesAnotherGuide = false,
    ) {
      const origin = bounds[side];
      const line = guide.value;
      const direction = side === "left" ? 1 : -1;
      const y = centreY(item.bounds);
      const at = (offset: number) => ({ x: flip(origin + direction * offset), y });
      const miss = !matchesAnotherGuide && !near(px, line);
      const majority = guide.keys.length > guide.total / 2;
      checks.push({
        outlier: { y: row.y, edge, px, line, item: item.label },
        measurement: {
          key: JSON.stringify([container.key, "inferred", edge, item.kind, item.key]),
          location: `${container.name} / ${item.label} / ${edge}`,
          measuredPx: px,
          expectedPx: line,
          physicalAxis: "x",
          referenceKeys: guide.keys.filter((key) => key !== item.key),
          miss,
          category: item.optical ? "optical" : "alignment",
          basis: item.optical ? "ink" : "peers",
          support: { matching: guide.keys.length, total: guide.total },
          confidence:
            !majority || item.optical ? "low" : guide.keys.length >= 3 ? "high" : "medium",
          ...(miss && { hints: styleHints(item.element) }),
          point: at(px),
          referencePoint: at(line),
          ...((ambiguous.has(item.key) || guide.keys.some((key) => ambiguous.has(key))) && {
            ambiguous: true,
          }),
        },
      });
    }
    const leadingLine = row.leftKind === "box" ? guides.box : guides.lead;
    const onKnownLine = [guides.lead, guides.box, guides.label].some((guide) =>
      near(row.left, guide?.value),
    );

    if (leadingLine !== undefined) {
      add(
        "leading",
        leftmost,
        row.left,
        leadingLine,
        "left",
        onKnownLine || near(row.iconCentre, guides.iconCentre?.value),
      );
    }
    if (row.label !== undefined && label && guides.label !== undefined) {
      add("label", label, row.label, guides.label, "left");
    }
    if (row.iconCentre !== undefined && guides.iconCentre !== undefined) {
      add("icon-column", leftmost, row.iconCentre, guides.iconCentre, "left");
    }
    if (reachesTrailing(row) && guides.trailing !== undefined) {
      add(
        "trailing",
        rightmost,
        row.right,
        guides.trailing,
        "right",
        near(row.trailCentre, guides.trailCentre?.value),
      );
    }

    if (centres.length > 1) {
      const keys = centres.map(({ key }) => key).sort();
      const item = `${row.lt} … ${row.rt}`;
      checks.push({
        outlier: { y: row.y, edge: "vertical-centre", px: row.centreSpread, line: 0, item },
        measurement: {
          key: JSON.stringify([container.key, "inferred", "vertical-centre", keys]),
          location: `${container.name} / ${item} / vertical-centre`,
          measuredPx: row.centreSpread,
          expectedPx: 0,
          category: "alignment",
          basis: "geometry",
          confidence: source.flexCentres ? "medium" : "low",
          physicalAxis: "y",
          miss: row.centreSpread > tolerance,
          point: { x: flip(bottom.x), y: bottom.y },
          referencePoint: { x: flip(top.x), y: top.y },
          ...((new Set(keys).size < keys.length ||
            (!source.flexCentres && keys.some((key) => ambiguous.has(key)))) && {
            ambiguous: true,
          }),
        },
      });
    }

    return checks;
  }

  return function measureAlignment(
    items: MeasuredItem[],
    bounds: DOMRect,
    flexLines: FlexLine[],
    container: { key: string; name: string },
    ambiguous: Set<string>,
    direction: Direction = "ltr",
  ): Alignment & { measurements: Measurement[]; opposite: OppositeRows } {
    // RTL rows are mirrored so leading, icon and label offsets count from the inline start.
    const rtl = direction === "rtl";
    const flip = (x: number) => (rtl ? bounds.left + bounds.right - x : x);
    const mirrored = new Map<MeasuredItem, MeasuredItem>();
    const mirror = (item: MeasuredItem): MeasuredItem => {
      if (!rtl) return item;
      const { right, top, width, height } = item.bounds;
      const copy = mirrored.get(item) ?? {
        ...item,
        bounds: new DOMRect(flip(right), top, width, height),
      };
      mirrored.set(item, copy);
      return copy;
    };
    const inlineFlexLines = flexLines.map((line) => ({
      items: line.items.map(mirror),
      centres: line.centres.map((centre) => ({ ...centre, x: flip(centre.x) })),
    }));
    const measuredRows = groupRows(items.map(mirror), inlineFlexLines).map((row) =>
      measureRow(row, bounds),
    );
    const rows = measuredRows.map(({ values }) => values);
    // Ragged-right text participates only when it reaches the trailing quarter.
    const reachesTrailing = (row: AlignmentRow) => row.right < bounds.width / 4;
    const trailingRows = measuredRows.filter(({ values }) => reachesTrailing(values));
    const guides: Guides = {
      lead: dominantEdge(
        measuredRows.filter(({ values }) => values.leftKind !== "box"),
        "left",
      ),
      iconCentre: dominantEdge(measuredRows, "iconCentre", 2),
      label: dominantEdge(measuredRows, "label"),
      box: dominantEdge(
        measuredRows.filter(({ values }) => values.leftKind === "box"),
        "left",
      ),
      trailing: dominantEdge(trailingRows, "right"),
      trailCentre: dominantEdge(trailingRows, "trailCentre", 2),
    };
    const lines: AlignmentLines = {
      lead: guides.lead?.value,
      box: guides.box?.value,
      label: guides.label?.value,
      trailing: guides.trailing?.value,
      iconCentre: guides.iconCentre?.value,
      trailCentre: guides.trailCentre?.value,
    };

    const checks = measuredRows.flatMap((row) =>
      checkRow(row, guides, reachesTrailing, bounds, container, ambiguous, flip),
    );
    const outliers = checks
      .filter(({ measurement }) => measurement.miss)
      .map(({ outlier }) => outlier);
    const opposite = measuredRows
      .filter(({ source }) =>
        source.items.every(({ element }) => getComputedStyle(element).direction !== direction),
      )
      .map(({ values }) => ({ y: values.y, item: values.lt }));
    return {
      direction,
      lines,
      outliers,
      rows,
      measurements: checks.map(({ measurement }) => measurement),
      opposite,
    };
  };
}
