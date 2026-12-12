import type { JSHandle, Locator, Page } from "playwright";
import type { BrowserDiscovery } from "./discovery.mts";
import { classifyInspection } from "./inspection.mts";
import type { Inspection, Point, PointerHit } from "./inspection.mts";
import type { Check, CursorPlan, Drag, Viewport } from "./plan.mts";

type DragFailure = {
  status: "unmeasured";
  reasonCode: "drag-start-unavailable" | "drag-end-outside-viewport";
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
  reasonCode: "outside-viewport" | "no-visible-box" | "inspection-error" | "target-changed";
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

type PointOutcome = {
  label: string;
  selector: string;
} & (PointFailure | PointMeasurement);

export type PointResult = PointOutcome & { source: "planned" | "discovered" };

type TargetIdentity = { snapshot: BrowserDiscovery | null; index: number };
type LiveTarget = { snapshot: JSHandle<BrowserDiscovery | null>; index: number };
const targetChanged = "The measured control changed after discovery";

export async function measureChecks(
  page: Page,
  plan: CursorPlan,
  allowDrag: boolean,
  snapshot?: LiveTarget["snapshot"],
): Promise<PointResult[]> {
  const results: PointResult[] = [];
  const source = snapshot ? "discovered" : "planned";

  for (const [index, check] of plan.checks.entries()) {
    try {
      const result = await measurePoint(
        page,
        check,
        plan.viewport,
        allowDrag,
        snapshot && { snapshot, index },
      );
      results.push({ ...result, source });
    } catch (error) {
      results.push({
        label: check.label ?? check.selector,
        selector: check.selector,
        source,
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

  // Native drag feedback cannot be read. It only fails the run when the plan expects a cursor during the drag.
  const nativeObservation =
    drag.during.reasonCode === "native-drag" && drag.during.expected === null;
  return (!nativeObservation && inspectionFailed(drag.during)) || inspectionFailed(drag.after);
}

function inspectionFailed(inspection: Inspection): boolean {
  return inspection.status === "mismatch" || inspection.status === "unmeasured";
}

function matchesDiscoveredTarget(locator: Locator, identity: LiveTarget): Promise<boolean> {
  return locator.evaluateAll(
    (elements, { snapshot, index }) =>
      elements.length === 1 && Boolean(elements[0] && snapshot?.matches(index, elements[0])),
    identity,
  );
}

async function measurePoint(
  page: Page,
  check: Check,
  viewport: Viewport,
  allowDrag: boolean,
  identity?: LiveTarget,
): Promise<PointOutcome> {
  const { selector, label = selector, expect, drag } = check;
  const locator = page.locator(selector);

  if (identity && !(await matchesDiscoveredTarget(locator, identity))) {
    return {
      label,
      selector,
      status: "unmeasured",
      reasonCode: "target-changed",
      reason: targetChanged,
    };
  }

  await locator.scrollIntoViewIfNeeded();

  const box = await locator.boundingBox();

  // Scrolling can recycle a row before the pointer moves.
  if (identity && !(await matchesDiscoveredTarget(locator, identity))) {
    return {
      label,
      selector,
      status: "unmeasured",
      reasonCode: "target-changed",
      reason: targetChanged,
    };
  }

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

  const hover = await inspectPoint(locator, point, expect, true, identity);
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
    return {
      status: "unmeasured",
      reasonCode: "drag-start-unavailable",
      reason: "Drag start is covered or disabled",
    };
  }

  const [dx, dy] = drag.by;
  const end = { x: hover.point.x + dx, y: hover.point.y + dy };

  if (!isInViewport(end, viewport)) {
    return {
      status: "unmeasured",
      reasonCode: "drag-end-outside-viewport",
      reason: "Drag end is outside the viewport",
    };
  }

  // During native drag and drop, the browser or OS shows its own drag feedback instead of the CSS cursor.
  // A dragstart that the page cancels does not start it, so the cursor stays measurable.
  await page.evaluate(watchNativeDrag, dragMarker);
  let during: Inspection;
  await page.mouse.down();

  try {
    await page.mouse.move(end.x, end.y, { steps: 8 });
    during = (await page.evaluate(startedNativeDrag, dragMarker))
      ? {
          point: end,
          expected: drag.expectDuring ?? null,
          status: "unmeasured",
          reasonCode: "native-drag",
          reason: "Native drag and drop shows browser or OS feedback; verify the cursor visually",
        }
      : await inspectPoint(locator, end, drag.expectDuring, false);
  } finally {
    await page.mouse.up();
    await page.evaluate(stopWatchingNativeDrag, dragMarker).catch(() => {});
  }

  const after = await inspectPoint(locator, end, drag.expectAfter, false);

  return { status: "measured", during, after };
}

const dragMarker = "nelcota-cursor-audit:dragstart";
type DragWatch = { event: DragEvent | null; listener: (event: DragEvent) => void };

// Playwright serializes these functions and runs them in the browser.
function watchNativeDrag(marker: string): void {
  const store = globalThis as unknown as Record<symbol, DragWatch | undefined>;
  const key = Symbol.for(marker);
  const watch: DragWatch = {
    event: null,
    listener: (event) => {
      watch.event ??= event;
    },
  };
  if (store[key]) removeEventListener("dragstart", store[key].listener, true);
  store[key] = watch;
  addEventListener("dragstart", watch.listener, true);
}

function startedNativeDrag(marker: string): boolean {
  const watch = (globalThis as unknown as Record<symbol, DragWatch | undefined>)[
    Symbol.for(marker)
  ];
  // The capture listener runs first, so defaultPrevented is read after every page handler has run.
  return Boolean(watch?.event && !watch.event.defaultPrevented);
}

function stopWatchingNativeDrag(marker: string): void {
  const store = globalThis as unknown as Record<symbol, DragWatch | undefined>;
  const key = Symbol.for(marker);
  if (store[key]) removeEventListener("dragstart", store[key].listener, true);
  delete store[key];
}

function isInViewport({ x, y }: Point, { width, height }: Viewport): boolean {
  return x >= 0 && x < width && y >= 0 && y < height;
}

async function inspectPoint(
  locator: Locator,
  point: Point,
  expected?: string,
  requireTarget = true,
  identity?: LiveTarget,
): Promise<Inspection> {
  const hit = await locator.evaluateAll(readPointerTarget, { point, identity, requireTarget });
  const unmeasured = { point, expected: expected ?? null, status: "unmeasured" } as const;
  if (hit === "target-changed") {
    return { ...unmeasured, reasonCode: "target-changed", reason: targetChanged };
  }
  if (hit && "missingTarget" in hit) {
    const { selectorMatches } = hit;
    return selectorMatches
      ? {
          ...unmeasured,
          selectorMatches,
          reasonCode: "selector-count",
          reason: `The selector matched ${selectorMatches} elements instead of one`,
        }
      : {
          ...unmeasured,
          selectorMatches,
          reasonCode: "target-missing",
          reason: "The selected control left the document before the cursor was read",
        };
  }
  return classifyInspection(hit, point, expected, requireTarget);
}

async function readPointerTarget(
  elements: Element[],
  {
    point: { x, y },
    identity,
    requireTarget,
  }: { point: Point; identity: TargetIdentity | undefined; requireTarget: boolean },
): Promise<
  PointerHit | "target-changed" | { missingTarget: true; selectorMatches: number } | null
> {
  const control = elements.length === 1 ? elements[0] : undefined;
  // The content was verified before the pointer moved. The hover itself may change labels or add tooltips.
  if (identity && (!control || !identity.snapshot?.confirm(identity.index, control)))
    return "target-changed";
  if (!control && requireTarget) return { missingTarget: true, selectorMatches: elements.length };

  function composedParent(element: Element): Element | null {
    const root: Node = element.getRootNode();
    return (
      element.assignedSlot ??
      element.parentElement ??
      (root instanceof ShadowRoot ? root.host : null)
    );
  }

  const isVisible = (element: Element) =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true });

  // The hover can start fading in a control, such as a row action, that starts at zero opacity.
  // Let finite opacity or visibility transitions and animations on the control and its ancestors finish before
  // judging it. Animations of other properties cannot make it visible. The wait is capped at two seconds per
  // control across all of its samples.
  if (control && !isVisible(control)) {
    const fades = new Set(["opacity", "visibility", "all"]);
    const affectsVisibility = (animation: Animation) => {
      if (animation instanceof CSSTransition) return fades.has(animation.transitionProperty);
      const effect = animation.effect;
      return (
        effect instanceof KeyframeEffect &&
        effect
          .getKeyframes()
          .some((keyframe) => Object.keys(keyframe).some((property) => fades.has(property)))
      );
    };
    const running: Animation[] = [];
    for (let element: Element | null = control; element; element = composedParent(element)) {
      running.push(
        ...element
          .getAnimations()
          .filter(
            (animation) =>
              animation.playState === "running" &&
              Number.isFinite(animation.effect?.getComputedTiming().endTime) &&
              affectsVisibility(animation),
          ),
      );
    }
    const store = globalThis as unknown as Record<symbol, WeakMap<Element, number> | undefined>;
    const budgets = (store[Symbol.for("nelcota-cursor-audit:fade-in-budget")] ??= new WeakMap());
    const budget = budgets.get(control) ?? 2_000;
    if (running.length && budget > 0) {
      const started = performance.now();
      await Promise.race([
        Promise.all(running.map((animation) => animation.finished.catch(() => {}))),
        new Promise((resolve) => setTimeout(resolve, budget)),
      ]);
      budgets.set(control, budget - (performance.now() - started));
    }
  }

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
  // A disabled fieldset matches :disabled, but its first legend and its non-form content stay enabled.
  // The form controls it disables match :disabled themselves.
  const nativeDisabled = ":disabled:not(fieldset)";

  for (let element: Element | null = hit; element; element = composedParent(element)) {
    if (element === control) withinSelector = true;

    if (!disabled && element.matches(nativeDisabled)) disabled = "native";
    if (!disabled && element.matches('[aria-disabled="true"]')) disabled = "aria";
  }

  // A disabled item can pass hit testing through to the menu or surface behind it.
  // Keep the actual cursor and hit target alongside the selected item's disabled state.
  let disabledControl: Element | null = null;
  let hitContainsControl = false;
  for (let element: Element | null = control ?? null; element; element = composedParent(element)) {
    disabledControl ??= element.matches(`${nativeDisabled}, [aria-disabled="true"]`)
      ? element
      : null;
    if (element === hit) hitContainsControl = true;
  }
  const disabledPointerPassThrough = Boolean(
    control &&
    disabledControl &&
    !withinSelector &&
    hitContainsControl &&
    getComputedStyle(control).pointerEvents === "none",
  );

  if (disabledPointerPassThrough && disabledControl) {
    disabled = disabledControl.matches(nativeDisabled) ? "native" : "aria";
  }

  return {
    cursor: getComputedStyle(hit).cursor,
    target: { tag: hit.localName, id: hit.id || null },
    withinSelector,
    ...(withinSelector && control && !isVisible(control) && { invisibleTarget: true }),
    ...(disabledPointerPassThrough && { disabledPointerPassThrough: true }),
    ...(!control && { selectorMatches: elements.length }),
    disabled,
  };
}
