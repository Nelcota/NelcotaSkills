import type { Geometry } from "./geometry.mts";
import type { Measurement } from "./measurement.mts";
import type { GridlinesDiagnostic } from "./probe.mts";

export type ReferenceMeasurement = Measurement & { axis: "x" | "y" };

export function measureReferences(input: unknown, geometry: Geometry, tolerance: number) {
  const diagnostics: GridlinesDiagnostic[] = [];
  const targets = new Map<Element, ReferenceMeasurement[]>();
  if (input === undefined) return { targets, diagnostics };
  if (!Array.isArray(input)) throw new TypeError("alignment must be an array of rules");

  function visibleBounds(element: Element) {
    const bounds = element.getBoundingClientRect();
    return bounds.width && bounds.height && geometry.isVisible(element) ? bounds : undefined;
  }

  const rules: unknown[] = input;
  for (const rule of rules) {
    if (typeof rule !== "object" || rule === null ||
        !("selector" in rule) || !("reference" in rule) || !("edge" in rule)) {
      throw new TypeError("Each alignment rule needs selector, reference and edge");
    }
    const { selector, reference, edge } = rule;
    if (typeof selector !== "string" || !selector.trim() ||
        typeof reference !== "string" || !reference.trim() ||
        (edge !== "left" && edge !== "right" && edge !== "top" && edge !== "bottom" &&
         edge !== "center-x" && edge !== "center-y")) {
      throw new TypeError("Alignment needs two CSS selectors and a left, right, top, bottom, center-x or center-y edge");
    }

    const anchors = document.querySelectorAll(reference);
    const anchor = anchors.length === 1 ? anchors[0] : undefined;
    const anchorBounds = anchor && visibleBounds(anchor);
    if (!anchor || !anchorBounds) {
      diagnostics.push({ source: "ALIGNMENT", selector: reference, reason: "reference must match exactly one visible element" });
      continue;
    }

    const coordinate = (bounds: DOMRect): number => {
      if (edge === "center-x") return bounds.left + bounds.width / 2;
      if (edge === "center-y") return bounds.top + bounds.height / 2;
      return bounds[edge];
    };
    const expectedPx = Number(coordinate(anchorBounds).toFixed(2));
    const horizontal = edge === "left" || edge === "right" || edge === "center-x";
    const matches = [...document.querySelectorAll(selector)]
      .flatMap((element) => {
        const bounds = visibleBounds(element);
        return bounds && element !== anchor ? [{ element, bounds, key: geometry.elementKey(element) }] : [];
      });
    if (!matches.length) {
      diagnostics.push({ source: "ALIGNMENT", selector, reason: "target matched no visible elements distinct from the reference" });
    }

    const ambiguous = geometry.ambiguousKeys(matches.map(({ key }) => key));
    const anchorKey = geometry.elementKey(anchor);
    for (const { element, bounds, key } of matches) {
      const measuredPx = Number(coordinate(bounds).toFixed(2));
      const x = bounds.left + bounds.width / 2;
      const y = bounds.top + bounds.height / 2;
      const label = element.id ? `#${element.id}` : geometry.elementName(element);
      const measurement: ReferenceMeasurement = {
        axis: horizontal ? "x" : "y",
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
  return { targets, diagnostics };
}
