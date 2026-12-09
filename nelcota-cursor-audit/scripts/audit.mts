import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import type { Locator, Page } from "playwright";

type Pair = [number, number];
type Point = { x: number; y: number };
type Viewport = { width: number; height: number };

type Drag = { by: Pair; expectDuring?: string | undefined; expectAfter?: string | undefined };
type Check = {
  selector: string;
  label?: string | undefined;
  expect?: string | undefined;
  at?: Pair | undefined;
  drag?: Drag | undefined;
};
export type CursorPlan = { viewport: Viewport; checks: Check[] };

type Inspection = {
  point: Point;
  expected: string | null;
  status: "unmeasured" | "observed" | "match" | "mismatch";
  reasonCode?: "no-hit" | "covered" | "iframe-content";
  reason?: string;
  cursor?: string;
  target?: { tag: string; id: string | null };
  withinSelector?: boolean;
  disabled?: "native" | "aria" | null;
};
type DragResult =
  | { status: "skipped" }
  | { status: "unmeasured"; reason: string }
  | { status: "measured"; during: Inspection; after: Inspection };
export type PointResult = { label: string; selector: string } & (
  | {
      status: "unmeasured";
      reasonCode: "outside-viewport" | "no-visible-box" | "inspection-error";
      reason: string;
      point?: Point;
      hover?: never;
      drag?: never;
    }
  | { status?: never; hover: Inspection; drag?: DragResult }
);

const [url, planPath, option, ...extra] = process.argv.slice(2);

if (!url || !planPath || (option && option !== "--allow-drag") || extra.length) {
  console.error("usage: node audit.mts <url> <plan.json> [--allow-drag]");
  process.exit(2);
}

const pair = (value: unknown): value is Pair =>
  Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);
const isText = (value: unknown) => typeof value === "string" && value.trim().length > 0;
const isExpected = (value: unknown): value is string | undefined =>
  value === undefined || isText(value);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isSize = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const inViewport = ({ x, y }: Point, { width, height }: Viewport) =>
  x >= 0 && x < width && y >= 0 && y < height;

async function inspectAt(
  locator: Locator,
  point: Point,
  expected?: string,
  requireTarget = true,
): Promise<Inspection> {
  const result = await locator.evaluate((control, { x, y }) => {
    let hit = document.elementFromPoint(x, y);
    if (!hit) return null;

    while (hit.shadowRoot) {
      const inner = hit.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === hit) break;
      hit = inner;
    }

    let withinSelector = false;
    let unavailable: Element | undefined;

    for (let element: Element | null = hit; element;) {
      if (element === control) withinSelector = true;
      if (!unavailable && element.matches(':disabled, [aria-disabled="true"]'))
        unavailable = element;
      const root = element.getRootNode();
      element =
        element.assignedSlot ??
        element.parentElement ??
        (root instanceof ShadowRoot ? root.host : null);
    }

    return {
      cursor: getComputedStyle(hit).cursor,
      target: { tag: hit.localName, id: hit.id || null },
      withinSelector,
      disabled: unavailable?.matches(":disabled")
        ? ("native" as const)
        : unavailable
          ? ("aria" as const)
          : null,
    };
  }, point);

  const sample = { point, expected: expected ?? null, ...result };
  if (!result) {
    return {
      ...sample,
      status: "unmeasured",
      reasonCode: "no-hit",
      reason: "No element at the sample point",
    };
  }
  if (requireTarget && !result.withinSelector) {
    return {
      ...sample,
      status: "unmeasured",
      reasonCode: "covered",
      reason: "An element outside the selected control covers the sample point",
    };
  }
  if (result.target.tag === "iframe") {
    return {
      ...sample,
      status: "unmeasured",
      reasonCode: "iframe-content",
      reason: "The sample point is inside an iframe; inspect its document separately",
    };
  }

  return {
    ...sample,
    status: expected === undefined ? "observed" : result.cursor === expected ? "match" : "mismatch",
  };
}

async function auditPoint(
  page: Page,
  check: Check,
  viewport: Viewport,
  allowDrag: boolean,
): Promise<PointResult> {
  const locator = page.locator(check.selector);
  await locator.scrollIntoViewIfNeeded();

  const box = await locator.boundingBox();
  const [u, v] = check.at ?? [0.5, 0.5];
  const identity = { label: check.label ?? check.selector, selector: check.selector };
  if (!box || !box.width || !box.height) {
    return {
      ...identity,
      status: "unmeasured",
      reasonCode: "no-visible-box",
      reason: "Selector has no visible box",
    };
  }
  const point = { x: box.x + box.width * u, y: box.y + box.height * v };
  if (!inViewport(point, viewport)) {
    return {
      ...identity,
      point,
      status: "unmeasured",
      reasonCode: "outside-viewport",
      reason: "Sample point is outside the viewport",
    };
  }

  await page.mouse.move(point.x, point.y);
  const hover = await inspectAt(locator, point, check.expect);
  const result = { ...identity, hover };

  if (!check.drag) return result;
  if (!allowDrag) return { ...result, drag: { status: "skipped" } };
  if (hover.status === "unmeasured" || hover.disabled) {
    return {
      ...result,
      drag: { status: "unmeasured", reason: "Drag start is covered or disabled" },
    };
  }

  const [dx, dy] = check.drag.by;
  const end = { x: point.x + dx, y: point.y + dy };

  if (!inViewport(end, viewport)) {
    return {
      ...result,
      drag: { status: "unmeasured", reason: "Drag end is outside the viewport" },
    };
  }

  await page.mouse.down();
  let during: Inspection;

  try {
    await page.mouse.move(end.x, end.y, { steps: 8 });
    during = await inspectAt(locator, end, check.drag.expectDuring, false);
  } finally {
    await page.mouse.up();
  }

  const after = await inspectAt(locator, end, check.drag.expectAfter, false);
  return { ...result, drag: { status: "measured", during, after } };
}

function parsePlan(value: unknown): CursorPlan {
  if (!isRecord(value)) throw new Error("Plan must be an object");
  const { checks, viewport = { width: 1440, height: 900 } } = value;
  if (!isRecord(viewport) || !isSize(viewport.width) || !isSize(viewport.height)) {
    throw new Error("viewport needs positive integer width and height");
  }
  if (!Array.isArray(checks) || !checks.length) throw new Error("Plan needs at least one check");
  const inputChecks: unknown[] = checks;
  const validated = inputChecks.map((check, index): Check => {
    if (
      !isRecord(check) ||
      typeof check.selector !== "string" ||
      !isText(check.selector) ||
      !isExpected(check.label) ||
      !isExpected(check.expect) ||
      (check.at !== undefined &&
        (!pair(check.at) || check.at.some((value) => value < 0 || value >= 1)))
    ) {
      throw new Error(`Invalid selector, label, expect or at in check ${index + 1}`);
    }

    const { selector, label, expect, at, drag } = check;
    const point = { selector, label, expect, at };
    if (drag === undefined) return point;
    if (
      !isRecord(drag) ||
      !pair(drag.by) ||
      !drag.by.some(Boolean) ||
      !isExpected(drag.expectDuring) ||
      !isExpected(drag.expectAfter)
    ) {
      throw new Error(`Invalid drag in check ${index + 1}`);
    }

    return {
      ...point,
      drag: { by: drag.by, expectDuring: drag.expectDuring, expectAfter: drag.expectAfter },
    };
  });
  return { viewport: { width: viewport.width, height: viewport.height }, checks: validated };
}

async function main(url: string, planPath: string) {
  const { checks, viewport } = parsePlan(JSON.parse(readFileSync(planPath, "utf8")));
  const require = createRequire(join(resolve(process.env.PW_DIR || process.cwd()), "package.json"));
  const { chromium }: typeof import("playwright") = require("playwright");
  const executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const results: PointResult[] = [];

  try {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(5_000);
    await page.goto(url, { waitUntil: "load" });

    for (const check of checks) {
      try {
        results.push(await auditPoint(page, check, viewport, option === "--allow-drag"));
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
  } finally {
    await browser.close();
  }

  console.log(JSON.stringify({ url, viewport, checks: results }, null, 2));
  const failed = results.some(({ status, hover, drag }) => {
    const inspections = drag?.status === "measured" ? [hover, drag.during, drag.after] : [hover];
    return (
      status === "unmeasured" ||
      drag?.status === "unmeasured" ||
      inspections.some((item) => item?.status === "mismatch" || item?.status === "unmeasured")
    );
  });
  if (failed) process.exitCode = 1;
}

main(url, planPath).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
