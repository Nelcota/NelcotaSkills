import type { MeasuredItem } from "./geometry.mts";

type Row = { centre: number; items: MeasuredItem[]; flexCentres?: number[] };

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

  function groupRows(items: MeasuredItem[], flexCentres: number[]): Row[] {
    if (flexCentres.length > 1 && items.length) {
      // A non-wrapping flex line is known even when its item centres are far apart.
      return [{ centre: Math.min(...flexCentres), flexCentres, items }];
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

  function measureRow(row: Row, bounds: DOMRect): AlignmentRow {
    const leftmost = row.items.reduce((first, second) =>
      first.bounds.left <= second.bounds.left ? first : second,
    );
    const rightmost = row.items.reduce((first, second) =>
      first.bounds.right >= second.bounds.right ? first : second,
    );
    const centres = row.flexCentres ?? row.items.map((item) => centreY(item.bounds));
    const label = findLabel(row.items, leftmost);
    const leftBounds = leftmost.bounds;
    const rightBounds = rightmost.bounds;

    return {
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
      centreSpread: +(Math.max(...centres) - Math.min(...centres)).toFixed(1),
    };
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

  function findOutliers(
    row: AlignmentRow,
    lines: AlignmentLines,
    reachesTrailing: RowFilter,
  ): Outlier[] {
    const outliers: Outlier[] = [];
    const leftText = row.lt;
    const rightText = row.rt;
    const leadingLine = row.leftKind === "box" ? lines.box : lines.lead;
    const onKnownLine = [lines.lead, lines.box, lines.label].some((line) => near(row.left, line));

    if (leadingLine !== undefined && !onKnownLine && !near(row.iconCentre, lines.iconCentre)) {
      outliers.push({ y: row.y, edge: "leading", px: row.left, line: leadingLine, item: leftText });
    }

    if (
      row.label !== undefined &&
      row.labelText !== undefined &&
      lines.label !== undefined &&
      !near(row.label, lines.label)
    ) {
      outliers.push({
        y: row.y,
        edge: "label",
        px: row.label,
        line: lines.label,
        item: row.labelText,
      });
    }

    if (
      row.iconCentre !== undefined &&
      lines.iconCentre !== undefined &&
      !near(row.iconCentre, lines.iconCentre)
    ) {
      outliers.push({
        y: row.y,
        edge: "icon-column",
        px: row.iconCentre,
        line: lines.iconCentre,
        item: leftText,
      });
    }

    if (
      reachesTrailing(row) &&
      lines.trailing !== undefined &&
      !near(row.right, lines.trailing) &&
      !near(row.trailCentre, lines.trailCentre)
    ) {
      outliers.push({
        y: row.y,
        edge: "trailing",
        px: row.right,
        line: lines.trailing,
        item: rightText,
      });
    }

    if (row.centreSpread > 1) {
      outliers.push({
        y: row.y,
        edge: "vertical-centre",
        px: row.centreSpread,
        line: 0,
        item: `${leftText} … ${rightText}`,
      });
    }

    return outliers;
  }

  return function measureAlignment(
    items: MeasuredItem[],
    bounds: DOMRect,
    flexCentres: number[],
  ): Alignment {
    const rows = groupRows(items, flexCentres).map((row) => measureRow(row, bounds));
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

    const outliers = rows.flatMap((row) => findOutliers(row, lines, reachesTrailing));

    return { lines, outliers, rows };
  };
}
