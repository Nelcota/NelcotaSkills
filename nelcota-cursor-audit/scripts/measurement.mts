import type { Locator, Page } from "playwright";
import { classifyInspection } from "./inspection.mts";
import type { Inspection, Point, PointerHit } from "./inspection.mts";
import type { Check, CursorPlan, Drag, Viewport } from "./plan.mts";

type DragFailure = {
  status: "unmeasured";
  reason: string;
};

type DragMeasurement = {
  status: "measured";
  during: Inspection;
  after: Inspection;
};

type DragResult = { status: "skipped" } | DragFailure | DragMeasurement;

type PointFailure = {
  status: "unmeasured";
  reasonCode: "outside-viewport" | "no-visible-box" | "inspection-error";
  reason: string;
  point?: Point;
  hover?: never;
  drag?: never;
};

type PointMeasurement = {
  status?: never;
  hover: Inspection;
  drag?: DragResult;
};

export type PointResult = {
  label: string;
  selector: string;
} & (PointFailure | PointMeasurement);

export async function measureChecks(
  page: Page,
  plan: CursorPlan,
  allowDrag: boolean,
): Promise<PointResult[]> {
  const results: PointResult[] = [];

  for (const check of plan.checks) {
    try {
      const result = await measurePoint(page, check, plan.viewport, allowDrag);
      results.push(result);
    } catch (error) {
      results.push({
        label: check.label ?? check.selector,
        selector: check.selector,
        status: "unmeasured",
        reasonCode: "inspection-error",
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return results;
}

export function hasFailed(result: PointResult): boolean {
  if (result.status === "unmeasured") return true;
  if (inspectionFailed(result.hover)) return true;

  const { drag } = result;

  if (drag?.status === "unmeasured") return true;
  if (drag?.status !== "measured") return false;

  return inspectionFailed(drag.during) || inspectionFailed(drag.after);
}

function inspectionFailed(inspection: Inspection): boolean {
  return inspection.status === "mismatch" || inspection.status === "unmeasured";
}

async function measurePoint(
  page: Page,
  check: Check,
  viewport: Viewport,
  allowDrag: boolean,
): Promise<PointResult> {
  const { selector, label = selector, expect, drag } = check;
  const locator = page.locator(selector);

  await locator.scrollIntoViewIfNeeded();

  const box = await locator.boundingBox();

  if (!box || !box.width || !box.height) {
    return {
      label,
      selector,
      status: "unmeasured",
      reasonCode: "no-visible-box",
      reason: "Selector has no visible box",
    };
  }

  const [offsetX, offsetY] = check.at ?? [0.5, 0.5];
  const point = {
    x: box.x + box.width * offsetX,
    y: box.y + box.height * offsetY,
  };

  if (!isInViewport(point, viewport)) {
    return {
      label,
      selector,
      point,
      status: "unmeasured",
      reasonCode: "outside-viewport",
      reason: "Sample point is outside the viewport",
    };
  }

  await page.mouse.move(point.x, point.y);

  const hover = await inspectPoint(locator, point, expect);
  const result = { label, selector, hover };

  if (!drag) {
    return result;
  }

  if (!allowDrag) {
    return { ...result, drag: { status: "skipped" } };
  }

  return { ...result, drag: await measureDrag(page, locator, hover, drag, viewport) };
}

async function measureDrag(
  page: Page,
  locator: Locator,
  hover: Inspection,
  drag: Drag,
  viewport: Viewport,
): Promise<DragFailure | DragMeasurement> {
  if (hover.status === "unmeasured" || hover.disabled) {
    return { status: "unmeasured", reason: "Drag start is covered or disabled" };
  }

  const [dx, dy] = drag.by;
  const end = { x: hover.point.x + dx, y: hover.point.y + dy };

  if (!isInViewport(end, viewport)) {
    return { status: "unmeasured", reason: "Drag end is outside the viewport" };
  }

  let during: Inspection;
  await page.mouse.down();

  try {
    await page.mouse.move(end.x, end.y, { steps: 8 });
    during = await inspectPoint(locator, end, drag.expectDuring, false);
  } finally {
    await page.mouse.up();
  }

  const after = await inspectPoint(locator, end, drag.expectAfter, false);

  return { status: "measured", during, after };
}

function isInViewport({ x, y }: Point, { width, height }: Viewport): boolean {
  return x >= 0 && x < width && y >= 0 && y < height;
}

async function inspectPoint(
  locator: Locator,
  point: Point,
  expected?: string,
  requireTarget = true,
): Promise<Inspection> {
  const hit = await locator.evaluate(readPointerTarget, point);
  return classifyInspection(hit, point, expected, requireTarget);
}

// Playwright serializes this function and runs it in the browser.
function readPointerTarget(control: Element, { x, y }: Point): PointerHit | null {
  let hit = document.elementFromPoint(x, y);

  if (!hit) {
    return null;
  }

  while (hit.shadowRoot) {
    const inner = hit.shadowRoot.elementFromPoint(x, y);

    if (!inner || inner === hit) break;

    hit = inner;
  }

  let withinSelector = false;
  let disabled: PointerHit["disabled"] = null;

  for (let element: Element | null = hit; element;) {
    if (element === control) withinSelector = true;

    if (!disabled && element.matches(":disabled")) disabled = "native";
    if (!disabled && element.matches('[aria-disabled="true"]')) disabled = "aria";

    const root: Node = element.getRootNode();
    const host: Element | null = root instanceof ShadowRoot ? root.host : null;
    element = element.assignedSlot ?? element.parentElement ?? host;
  }

  // A disabled item can pass hit testing through to the menu behind it.
  // Keep the actual cursor and hit target alongside the selected item's disabled state.
  const disabledControl = control.closest(':disabled, [aria-disabled="true"]');
  const disabledPointerPassThrough = disabledControl && !withinSelector &&
    hit.contains(control) && getComputedStyle(control).pointerEvents === "none";

  if (disabledPointerPassThrough) {
    disabled = disabledControl.matches(":disabled") ? "native" : "aria";
  }

  return {
    cursor: getComputedStyle(hit).cursor,
    target: { tag: hit.localName, id: hit.id || null },
    withinSelector,
    ...(disabledPointerPassThrough && { disabledPointerPassThrough: true }),
    disabled,
  };
}
