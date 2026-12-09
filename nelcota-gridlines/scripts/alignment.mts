import type { MeasuredItem } from "./geometry.mts";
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

export type Alignment = { lines: AlignmentLines; outliers: Outlier[]; rows: AlignmentRow[] };

export function createAlignment(tolerance: number) {
  function centreY({ top, bottom }: DOMRect): number {
    return (top + bottom) / 2;
  }

  function groupRows(items: MeasuredItem[], flexCentres: FlexCentres): Row[] {
    if (flexCentres.length > 1 && items.length) {
      // A non-wrapping flex line is known even when its item centres are far apart.
      return [{ centre: Math.min(...flexCentres.map(({ y }) => y)), flexCentres, items }];
    }

    const rows: Row[] = [];
    const ordered = items.toSorted(
      (first, second) => centreY(first.bounds) - centreY(second.bounds),
    );

    for (const item of ordered) {
      const centre = centreY(item.bounds);
      const row = rows.find((candidate) => Math.abs(candidate.centre - centre) < 6);

      if (row) {
        row.items.push(item);
        continue;
      }

      rows.push({ centre, items: [item] });
    }

    return rows;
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
    const centres = row.flexCentres ?? row.items.map(({ bounds, key }) => ({
      x: (bounds.left + bounds.right) / 2,
      y: centreY(bounds),
      key,
    }));
    const top = centres.reduce((first, second) => first.y <= second.y ? first : second);
    const bottom = centres.reduce((first, second) => first.y >= second.y ? first : second);
    const label = findLabel(row.items, leftmost);
    const leftBounds = leftmost.bounds;
    const rightBounds = rightmost.bounds;

    const values: AlignmentRow = {
      y: Math.round(row.centre - bounds.top),
      left: Math.round(leftBounds.left - bounds.left),
      leftKind: leftmost.kind,
      lt: leftmost.label,
      iconCentre:
        leftmost.kind === "icon"
          ? Math.round((leftBounds.left + leftBounds.right) / 2 - bounds.left)
          : undefined,
      label: label ? Math.round(label.bounds.left - bounds.left) : undefined,
      labelText: label?.label,
      right: Math.round(bounds.right - rightBounds.right),
      rightKind: rightmost.kind,
      rt: rightmost.label,
      trailCentre: Math.round(bounds.right - (rightBounds.left + rightBounds.right) / 2),
      centreSpread: +(bottom.y - top.y).toFixed(1),
    };
    return { values, leftmost, rightmost, label, centres, top, bottom, source: row };
  }

  type RowFilter = (row: AlignmentRow) => boolean;

  function near(value: AlignmentLine, line: AlignmentLine): boolean {
    return value !== undefined && line !== undefined && Math.abs(value - line) <= tolerance;
  }

  function dominantEdge(rows: AlignmentRow[], key: NumericEdge): AlignmentLine {
    const counts: Record<number, number> = {};

    for (const row of rows) {
      const value = row[key];
      if (value === undefined) continue;

      counts[value] = (counts[value] || 0) + 1;
    }

    const first = Object.entries(counts).sort((left, right) => right[1] - left[1])[0];
    return first ? Number(first[0]) : undefined;
  }

  function sharedCentre(rows: AlignmentRow[], key: NumericEdge): AlignmentLine {
    const line = dominantEdge(rows, key);
    const rowsOnLine = rows.filter((row) => near(row[key], line)).length;

    // Two rows must share a centre before it is used as a guide.
    return rowsOnLine >= 2 ? line : undefined;
  }

  function checkRow(
    { values: row, leftmost, rightmost, label, centres, top, bottom, source }: ReturnType<typeof measureRow>,
    lines: AlignmentLines,
    reachesTrailing: RowFilter,
    bounds: DOMRect,
    container: { key: string; name: string },
    ambiguous: Set<string>,
  ) {
    const checks: { outlier: Outlier; measurement: Measurement }[] = [];
    function add(
      edge: string, item: MeasuredItem, px: number, line: number,
      side: "left" | "right", matchesAnotherGuide = false,
    ) {
      const origin = bounds[side];
      const direction = side === "left" ? 1 : -1;
      const y = centreY(item.bounds);
      checks.push({
        outlier: { y: row.y, edge, px, line, item: item.label },
        measurement: {
          key: JSON.stringify([container.key, "inferred", edge, item.kind, item.key]),
          location: `${container.name} / ${item.label} / ${edge}`,
          measuredPx: px,
          expectedPx: line,
          miss: !matchesAnotherGuide && !near(px, line),
          point: { x: origin + direction * px, y },
          referencePoint: { x: origin + direction * line, y },
          ...(ambiguous.has(item.key) && { ambiguous: true }),
        },
      });
    }
    const leadingLine = row.leftKind === "box" ? lines.box : lines.lead;
    const onKnownLine = [lines.lead, lines.box, lines.label].some((line) => near(row.left, line));

    if (leadingLine !== undefined) {
      add("leading", leftmost, row.left, leadingLine, "left",
        onKnownLine || near(row.iconCentre, lines.iconCentre));
    }
    if (row.label !== undefined && label && lines.label !== undefined) {
      add("label", label, row.label, lines.label, "left");
    }
    if (row.iconCentre !== undefined && lines.iconCentre !== undefined) {
      add("icon-column", leftmost, row.iconCentre, lines.iconCentre, "left");
    }
    if (reachesTrailing(row) && lines.trailing !== undefined) {
      add("trailing", rightmost, row.right, lines.trailing, "right",
        near(row.trailCentre, lines.trailCentre));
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
          miss: row.centreSpread > tolerance,
          point: { x: bottom.x, y: bottom.y },
          referencePoint: { x: top.x, y: top.y },
          ...((new Set(keys).size < keys.length || (!source.flexCentres &&
            keys.some((key) => ambiguous.has(key)))) && { ambiguous: true }),
        },
      });
    }

    return checks;
  }

  return function measureAlignment(
    items: MeasuredItem[],
    bounds: DOMRect,
    flexCentres: FlexCentres,
    container: { key: string; name: string },
    ambiguous: Set<string>,
  ): Alignment & { measurements: Measurement[] } {
    const measuredRows = groupRows(items, flexCentres).map((row) => measureRow(row, bounds));
    const rows = measuredRows.map(({ values }) => values);
    // Ragged-right text participates only when it reaches the trailing quarter.
    const reachesTrailing = (row: AlignmentRow) => row.right < bounds.width / 4;
    const trailingRows = rows.filter(reachesTrailing);

    const lines: AlignmentLines = {
      lead: dominantEdge(
        rows.filter((row) => row.leftKind !== "box"),
        "left",
      ),
      iconCentre: sharedCentre(rows, "iconCentre"),
      label: dominantEdge(rows, "label"),
      box: dominantEdge(
        rows.filter((row) => row.leftKind === "box"),
        "left",
      ),
      trailing: dominantEdge(trailingRows, "right"),
      trailCentre: sharedCentre(trailingRows, "trailCentre"),
    };

    const checks = measuredRows.flatMap((row) =>
      checkRow(row, lines, reachesTrailing, bounds, container, ambiguous));
    const outliers = checks.filter(({ measurement }) => measurement.miss).map(({ outlier }) => outlier);
    return { lines, outliers, rows, measurements: checks.map(({ measurement }) => measurement) };
  };
}
