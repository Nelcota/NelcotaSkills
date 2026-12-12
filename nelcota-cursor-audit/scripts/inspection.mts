export type Point = {
  x: number;
  y: number;
};

export type PointerHit = {
  cursor: string;
  target: {
    tag: string;
    id: string | null;
  };
  withinSelector: boolean;
  invisibleTarget?: true;
  disabledPointerPassThrough?: true;
  selectorMatches?: number;
  disabled: "native" | "aria" | null;
};

export type Inspection = Partial<PointerHit> & {
  point: Point;
  expected: string | null;
  status: "unmeasured" | "observed" | "match" | "mismatch";
  reasonCode?:
    | "no-hit"
    | "covered"
    | "iframe-content"
    | "target-changed"
    | "invisible-target"
    | "selector-count"
    | "target-missing"
    | "native-drag";
  reason?: string;
};

export function classifyInspection(
  hit: PointerHit | null,
  point: Point,
  expected?: string,
  requireTarget = true,
): Inspection {
  const sample = { point, expected: expected ?? null, ...hit };

  if (!hit) {
    return {
      ...sample,
      status: "unmeasured",
      reasonCode: "no-hit",
      reason: "No element at the sample point",
    };
  }

  if (requireTarget && !hit.withinSelector && !hit.disabledPointerPassThrough) {
    return {
      ...sample,
      status: "unmeasured",
      reasonCode: "covered",
      reason: "An element outside the selected control covers the sample point",
    };
  }

  if (hit.target.tag === "iframe") {
    return {
      ...sample,
      status: "unmeasured",
      reasonCode: "iframe-content",
      reason: "The sample point is inside an iframe; inspect its document separately",
    };
  }

  if (hit.invisibleTarget) {
    return {
      ...sample,
      status: "unmeasured",
      reasonCode: "invisible-target",
      reason: "The invisible selected control intercepts the pointer",
    };
  }

  if (expected === undefined) {
    return { ...sample, status: "observed" };
  }

  return { ...sample, status: hit.cursor === expected ? "match" : "mismatch" };
}
