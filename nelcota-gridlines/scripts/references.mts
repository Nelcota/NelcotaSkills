import { styleHints } from "./lengths.mts";
import type { Geometry } from "./geometry.mts";
import type { Measurement } from "./measurement.mts";
import { rejectUnknownKeys } from "./plan.mts";
import type { GridlinesCoverage, GridlinesDiagnostic } from "./probe.mts";

export type ReferenceMeasurement = Measurement & { axis: "x" | "y" };

type ReferenceGeometry = Pick<
  Geometry,
  "query" | "visibleBounds" | "elementName" | "skipReason" | "elementKey" | "ambiguousKeys"
>;

export function measureReferences(input: unknown, geometry: ReferenceGeometry, tolerance: number) {
  const diagnostics: GridlinesDiagnostic[] = [];
  const coverage: GridlinesCoverage[] = [];
  const targets = new Map<Element, ReferenceMeasurement[]>();
  if (input === undefined) return { targets, diagnostics, coverage };
  if (!Array.isArray(input)) throw new TypeError("alignment must be an array of rules");

  const rules: unknown[] = input;
  for (const rule of rules) {
    if (
      typeof rule !== "object" ||
      rule === null ||
      !("selector" in rule) ||
      !("reference" in rule) ||
      !("edge" in rule)
    ) {
      throw new TypeError("Each alignment rule needs selector, reference and edge");
    }
    rejectUnknownKeys(rule, ["selector", "reference", "edge"], "alignment rule");
    const { selector, reference, edge } = rule;
    if (
      typeof selector !== "string" ||
      !selector.trim() ||
      typeof reference !== "string" ||
      !reference.trim() ||
      (edge !== "left" &&
        edge !== "right" &&
        edge !== "top" &&
        edge !== "bottom" &&
        edge !== "center-x" &&
        edge !== "center-y")
    ) {
      throw new TypeError(
        "Alignment needs two CSS selectors and a left, right, top, bottom, center-x or center-y edge",
      );
    }

    const selected = geometry.query(selector);
    const entry: GridlinesCoverage = {
      source: "ALIGNMENT",
      selector,
      reference,
      edge,
      matched: selected.length,
      measured: 0,
      skipped: [],
    };
    coverage.push(entry);
    const name = (element: Element) =>
      element.id ? "#" + element.id : geometry.elementName(element);
    const anchors = geometry.query(reference);
    const anchor = anchors.length === 1 ? anchors[0] : undefined;
    const anchorBounds = anchor && geometry.visibleBounds(anchor);
    if (!anchor || !anchorBounds) {
      diagnostics.push({
        source: "ALIGNMENT",
        selector: reference,
        reason: "reference must match exactly one element, and that element must be visible",
      });
      entry.skipped = selected.map((element) => ({
        target: name(element),
        reason: "reference-unavailable",
      }));
      continue;
    }

    const coordinate = (bounds: DOMRect): number => {
      if (edge === "center-x") return bounds.left + bounds.width / 2;
      if (edge === "center-y") return bounds.top + bounds.height / 2;
      return bounds[edge];
    };
    const expectedPx = coordinate(anchorBounds);
    const horizontal = edge === "left" || edge === "right" || edge === "center-x";
    const matches = selected.flatMap((element) => {
      const bounds = geometry.visibleBounds(element);
      if (!bounds || element === anchor) {
        entry.skipped.push({
          target: name(element),
          reason: element === anchor ? "same-as-reference" : geometry.skipReason(element),
        });
        return [];
      }
      return [{ element, bounds, key: geometry.elementKey(element) }];
    });
    entry.measured = matches.length;
    if (!matches.length) {
      diagnostics.push({
        source: "ALIGNMENT",
        selector,
        reason: "target matched no visible elements distinct from the reference",
      });
    } else if (entry.skipped.some(({ reason }) => reason !== "clipped")) {
      diagnostics.push({
        source: "ALIGNMENT",
        selector,
        reason: `measured ${entry.measured}/${entry.matched} targets for ${edge} against ${reference} in`,
      });
    }

    const ambiguous = geometry.ambiguousKeys(
      selected.map((element) => geometry.elementKey(element)),
    );
    const anchorKey = geometry.elementKey(anchor);
    for (const { element, bounds, key } of matches) {
      const measuredPx = coordinate(bounds);
      const x = bounds.left + bounds.width / 2;
      const y = bounds.top + bounds.height / 2;
      const label = name(element);
      const measurement: ReferenceMeasurement = {
        category: "alignment",
        basis: "rule",
        confidence: "high",
        ...(Math.abs(measuredPx - expectedPx) > tolerance && { hints: styleHints(element) }),
        axis: horizontal ? "x" : "y",
        physicalAxis: horizontal ? "x" : "y",
        key: JSON.stringify(["reference", selector, key, reference, anchorKey, edge]),
        location: `${selector} / ${label} / ${edge} against ${reference}`,
        measuredPx,
        expectedPx,
        miss: Math.abs(measuredPx - expectedPx) > tolerance,
        point: horizontal ? { x: measuredPx, y } : { x, y: measuredPx },
        referencePoint: horizontal ? { x: expectedPx, y } : { x, y: expectedPx },
        ...(ambiguous.has(key) && { ambiguous: true }),
      };
      const checks = targets.get(element) ?? [];
      if (!checks.some(({ key }) => key === measurement.key)) checks.push(measurement);
      targets.set(element, checks);
    }
  }
  return { targets, diagnostics, coverage };
}
